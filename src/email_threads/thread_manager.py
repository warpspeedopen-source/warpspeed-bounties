from typing import Dict, List, Optional
from .models import EmailThread, EmailMessage, ThreadState


class ThreadManager:
    """Manages email threads with grouping by In-Reply-To and References headers."""

    def __init__(self):
        self._threads: Dict[str, EmailThread] = {}

    def create_thread(self, message: EmailMessage) -> EmailThread:
        thread = EmailThread(thread_id=message.message_id, root_message=message)
        thread.participants = [message.from_addr] + message.to_addrs
        self._threads[thread.thread_id] = thread
        return thread

    def add_message_to_thread(self, thread_id: str, message: EmailMessage) -> Optional[EmailThread]:
        thread = self._threads.get(thread_id)
        if not thread:
            return None
        thread.messages.append(message)
        thread.message_count = len(thread.messages)
        if message.from_addr not in thread.participants:
            thread.participants.append(message.from_addr)
        for addr in message.to_addrs:
            if addr not in thread.participants:
                thread.participants.append(addr)
        thread.last_updated = message.timestamp
        return thread

    def get_thread(self, thread_id: str) -> Optional[EmailThread]:
        return self._threads.get(thread_id)

    def list_threads(self, state: Optional[ThreadState] = None, limit: int = 50, offset: int = 0) -> List[EmailThread]:
        threads = list(self._threads.values())
        if state:
            threads = [t for t in threads if t.state == state]
        threads.sort(key=lambda t: t.last_updated, reverse=True)
        return threads[offset:offset + limit]

    def update_thread_state(self, thread_id: str, new_state: ThreadState) -> Optional[EmailThread]:
        thread = self._threads.get(thread_id)
        if thread:
            thread.state = new_state
            thread.last_updated = __import__('datetime').datetime.utcnow()
        return thread

    def delete_thread(self, thread_id: str) -> bool:
        if thread_id in self._threads:
            del self._threads[thread_id]
            return True
        return False
