from fastapi import APIRouter, HTTPException
from backend.agent.orchestrator import orchestrate_task
from backend.database.db import db_session
from backend.database.models import AgentRunRequest, ApprovalRequest
from backend.safety.execution_limits import cancel_task

router = APIRouter(prefix="/api/agent", tags=["agent"])
DEFAULT_USER_ID = "user_default"


@router.post("/run")
def run_agent(payload: AgentRunRequest):
    return orchestrate_task(
        user_id=DEFAULT_USER_ID,
        user_request=payload.user_request,
        conversation_id=payload.conversation_id,
    )


@router.post("/cancel/{task_id}")
def cancel_agent_task(task_id: str):
    cancel_task(task_id)
    with db_session() as conn:
        cur = conn.execute(
            "UPDATE tasks SET status = 'cancelled', cancelled = 1 WHERE id = ? AND user_id = ?",
            (task_id, DEFAULT_USER_ID),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Task not found")
    return {"task_id": task_id, "status": "cancelled"}


@router.get("/tasks/{task_id}")
def get_agent_task(task_id: str):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM tasks WHERE id = ? AND user_id = ?", (task_id, DEFAULT_USER_ID)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Task not found")
    return dict(row)


@router.get("/history")
def get_agent_history():
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM tasks WHERE user_id = ? ORDER BY created_at DESC LIMIT 50",
            (DEFAULT_USER_ID,),
        ).fetchall()
    return {"tasks": [dict(r) for r in rows]}


@router.post("/approve/{task_id}")
def approve_task(task_id: str, payload: ApprovalRequest):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM tasks WHERE id = ? AND user_id = ?", (task_id, DEFAULT_USER_ID)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Task not found")
        if not payload.approved:
            conn.execute("UPDATE tasks SET status = 'cancelled' WHERE id = ?", (task_id,))
            return {"task_id": task_id, "status": "cancelled"}
    return orchestrate_task(user_id=DEFAULT_USER_ID, user_request=row["user_request"], conversation_id=row["conversation_id"])
