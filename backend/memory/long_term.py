import uuid
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from backend.database.db import db_session


def save_long_term_memory(user_id: str, category: str, key_label: str, content: str) -> Dict[str, Any]:
    mem_id = f"mem_{uuid.uuid4().hex[:12]}"
    now = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO memories (id, user_id, memory_type, category, key_label, content, source_task_id, approved, created_at, updated_at)
            VALUES (?, ?, 'long_term', ?, ?, ?, NULL, 1, ?, ?)
            """,
            (mem_id, user_id, category, key_label, content, now, now),
        )
        row = conn.execute("SELECT * FROM memories WHERE id = ?", (mem_id,)).fetchone()
    return dict(row)


def list_long_term_memories(user_id: str, search: Optional[str] = None) -> List[Dict[str, Any]]:
    with db_session() as conn:
        if search:
            pat = f"%{search.lower()}%"
            rows = conn.execute(
                """
                SELECT * FROM memories
                WHERE user_id = ? AND memory_type = 'long_term'
                  AND (LOWER(key_label) LIKE ? OR LOWER(content) LIKE ? OR LOWER(category) LIKE ?)
                ORDER BY updated_at DESC
                """,
                (user_id, pat, pat, pat),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM memories WHERE user_id = ? AND memory_type = 'long_term' ORDER BY updated_at DESC",
                (user_id,),
            ).fetchall()
    return [dict(r) for r in rows]


def update_long_term_memory(user_id: str, memory_id: str, key_label: Optional[str] = None, content: Optional[str] = None) -> Optional[Dict[str, Any]]:
    now = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        existing = conn.execute("SELECT * FROM memories WHERE id = ? AND user_id = ?", (memory_id, user_id)).fetchone()
        if not existing:
            return None
        conn.execute(
            "UPDATE memories SET key_label = ?, content = ?, updated_at = ? WHERE id = ? AND user_id = ?",
            (key_label or existing["key_label"], content or existing["content"], now, memory_id, user_id),
        )
        row = conn.execute("SELECT * FROM memories WHERE id = ?", (memory_id,)).fetchone()
    return dict(row)


def delete_long_term_memory(user_id: str, memory_id: str) -> bool:
    with db_session() as conn:
        cur = conn.execute("DELETE FROM memories WHERE id = ? AND user_id = ?", (memory_id, user_id))
    return cur.rowcount > 0
