from dataclasses import dataclass, field
from enum import Enum
from typing import List, Optional
from datetime import datetime


class ThreadState(str, Enum):
    OPEN = "open"
    CLOSED = "closed"
    ARCHIVED = "archived"


@dataclass
class EmailMessage:
    message_id: str
    subject: str
    from_addr: str
    to_addrs: List[str]
    cc_addrs: List[str] = field(default_factory=list)
    in_reply_to: Optional[str] = None
    references: List[str] = field(default_factory=list)
    body: str = ""
    timestamp: datetime = field(default_factory=datetime.utcnow)


@dataclass
class EmailThread:
    thread_id: str
    root_message: EmailMessage
    participants: List[str] = field(default_factory=list)
    state: ThreadState = ThreadState.OPEN
    message_count: int = 1
    last_updated: datetime = field(default_factory=datetime.utcnow)
    messages: List[EmailMessage] = field(default_factory=lambda: [root_message])
