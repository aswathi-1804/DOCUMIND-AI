import json
import uuid
from datetime import datetime, timezone
from typing import Dict, Any, Optional, List
from backend.database.db import db_session


def create_task(user_id: str, user_request: str, conversation_id: Optional[str] = None) -> str:
    task_id = f"task_{uuid.uuid4().hex[:12]}"
    now = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO tasks (id, user_id, conversation_id, user_request, status, current_step, created_at)
            VALUES (?, ?, ?, ?, 'pending', 'Task received', ?)
            """,
            (task_id, user_id, conversation_id, user_request, now),
        )
    return task_id


def update_task_completion(
    user_id: str,
    task_id: str,
    status: str,
    final_response: str,
    selected_tools: List[str],
    tool_results: List[Dict[str, Any]],
    execution_time_ms: int,
    error_message: Optional[str] = None,
) -> None:
    now = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        conn.execute(
            """
            UPDATE tasks
            SET status = ?, current_step = ?, final_response = ?, selected_tools = ?,
                tool_results = ?, execution_time_ms = ?, error_message = ?, completed_at = ?
            WHERE id = ? AND user_id = ?
            """,
            (
                status,
                status,
                final_response,
                json.dumps(selected_tools),
                json.dumps(tool_results),
                execution_time_ms,
                error_message,
                now,
                task_id,
                user_id,
            ),
        )
