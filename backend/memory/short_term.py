import uuid
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from backend.database.db import db_session


def add_short_term_memory(user_id: str, key_label: str, content: str, source_task_id: Optional[str] = None) -> Dict[str, Any]:
    mem_id = f"mem_{uuid.uuid4().hex[:12]}"
    now = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO memories (id, user_id, memory_type, category, key_label, content, source_task_id, approved, created_at, updated_at)
            VALUES (?, ?, 'short_term', 'task_context', ?, ?, ?, 1, ?, ?)
            """,
            (mem_id, user_id, key_label, content, source_task_id, now, now),
        )
        row = conn.execute("SELECT * FROM memories WHERE id = ?", (mem_id,)).fetchone()
    return dict(row)


def get_short_term_memories(user_id: str, limit: int = 10) -> List[Dict[str, Any]]:
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM memories WHERE user_id = ? AND memory_type = 'short_term' ORDER BY updated_at DESC LIMIT ?",
            (user_id, limit),
        ).fetchall()
    return [dict(r) for r in rows]
