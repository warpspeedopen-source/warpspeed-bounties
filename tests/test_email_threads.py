import pytest
from datetime import datetime
from src.email_threads.thread_manager import ThreadManager
from src.email_threads.models import EmailMessage, EmailThread, ThreadState


def test_create_thread():
    tm = ThreadManager()
    msg = EmailMessage(message_id="msg-1", subject="Hello", from_addr="a@b.com", to_addrs=["c@d.com"])
    thread = tm.create_thread(msg)
    assert thread.thread_id == "msg-1"
    assert thread.message_count == 1
    assert "a@b.com" in thread.participants
    assert "c@d.com" in thread.participants


def test_add_message_to_thread():
    tm = ThreadManager()
    msg1 = EmailMessage(message_id="msg-1", subject="Hello", from_addr="a@b.com", to_addrs=["c@d.com"])
    thread = tm.create_thread(msg1)
    msg2 = EmailMessage(message_id="msg-2", subject="Re: Hello", from_addr="c@d.com", to_addrs=["a@b.com"], in_reply_to="msg-1")
    thread = tm.add_message_to_thread(thread.thread_id, msg2)
    assert thread.message_count == 2
    assert thread.last_updated == msg2.timestamp


def test_update_thread_state():
    tm = ThreadManager()
    msg = EmailMessage(message_id="msg-1", subject="Hi", from_addr="x@y.com", to_addrs=[])
    tm.create_thread(msg)
    thread = tm.update_thread_state("msg-1", ThreadState.CLOSED)
    assert thread.state == ThreadState.CLOSED


def test_delete_thread():
    tm = ThreadManager()
    msg = EmailMessage(message_id="msg-1", subject="Hi", from_addr="x@y.com", to_addrs=[])
    tm.create_thread(msg)
    assert tm.delete_thread("msg-1") is True
    assert tm.get_thread("msg-1") is None


def test_list_threads_with_state_filter():
    tm = ThreadManager()
    m1 = EmailMessage(message_id="t1", subject="A", from_addr="a@b.com", to_addrs=[])
    m2 = EmailMessage(message_id="t2", subject="B", from_addr="c@d.com", to_addrs=[])
    tm.create_thread(m1)
    tm.create_thread(m2)
    tm.update_thread_state("t1", ThreadState.CLOSED)
    open_threads = tm.list_threads(state=ThreadState.OPEN)
    assert len(open_threads) == 1
    assert open_threads[0].thread_id == "t2"
