from fastapi import APIRouter, HTTPException
from backend.database.db import db_session

router = APIRouter(prefix="/api/tasks", tags=["tasks"])
DEFAULT_USER_ID = "user_default"


@router.get("")
def list_tasks():
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM tasks WHERE user_id = ? ORDER BY created_at DESC LIMIT 100",
            (DEFAULT_USER_ID,),
        ).fetchall()
    return {"tasks": [dict(r) for r in rows]}


@router.get("/{task_id}")
def get_task(task_id: str):
    with db_session() as conn:
        task = conn.execute("SELECT * FROM tasks WHERE id = ? AND user_id = ?", (task_id, DEFAULT_USER_ID)).fetchone()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")
        steps = conn.execute("SELECT * FROM task_steps WHERE task_id = ? ORDER BY step_index ASC", (task_id,)).fetchall()
    return {**dict(task), "steps": [dict(s) for s in steps]}
