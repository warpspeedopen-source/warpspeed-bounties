from fastapi import FastAPI, HTTPException, Query
from typing import Optional, List
from .models import EmailThread, EmailMessage, ThreadState
from .thread_manager import ThreadManager

app = FastAPI(title="Email Threads API", version="1.0.0")
manager = ThreadManager()


@app.get("/api/emails/threads", response_model=List[EmailThread])
def list_threads(
    state: Optional[ThreadState] = Query(None),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    return manager.list_threads(state=state, limit=limit, offset=offset)


@app.get("/api/emails/threads/{thread_id}", response_model=EmailThread)
def get_thread(thread_id: str):
    thread = manager.get_thread(thread_id)
    if not thread:
        raise HTTPException(status_code=404, detail="Thread not found")
    return thread


@app.post("/api/emails/threads", response_model=EmailThread)
def create_thread(message: EmailMessage):
    if manager.get_thread(message.message_id):
        raise HTTPException(status_code=409, detail="Thread already exists")
    return manager.create_thread(message)


@app.put("/api/emails/threads/{thread_id}", response_model=EmailThread)
def update_thread(thread_id: str, state: ThreadState):
    thread = manager.update_thread_state(thread_id, state)
    if not thread:
        raise HTTPException(status_code=404, detail="Thread not found")
    return thread


@app.delete("/api/emails/threads/{thread_id}")
def delete_thread(thread_id: str):
    if not manager.delete_thread(thread_id):
        raise HTTPException(status_code=404, detail="Thread not found")
    return {"detail": "Thread deleted"}
