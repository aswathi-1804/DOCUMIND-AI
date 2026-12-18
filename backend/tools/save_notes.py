import json
import uuid
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
from backend.database.db import db_session


def run_save_notes(
    user_id: str,
    action: str,
    note_id: Optional[str] = None,
    title: Optional[str] = None,
    content: Optional[str] = None,
    tags: Optional[List[str]] = None,
    source_doc_ids: Optional[List[str]] = None,
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        if action == "list":
            rows = conn.execute(
                "SELECT * FROM saved_notes WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50",
                (user_id,),
            ).fetchall()
            return {"action": "list", "count": len(rows), "notes": [dict(r) for r in rows]}

        if action == "get":
            row = conn.execute(
                "SELECT * FROM saved_notes WHERE id = ? AND user_id = ?",
                (note_id, user_id),
            ).fetchone()
            if not row:
                raise ValueError(f"Note '{note_id}' not found.")
            return {"action": "get", "verified": True, "note": dict(row)}

        if action == "create":
            if not title or not content:
                raise ValueError("title and content are required.")
            new_id = f"note_{uuid.uuid4().hex[:12]}"
            conn.execute(
                """
                INSERT INTO saved_notes (id, user_id, title, content, tags, source_doc_ids, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_id,
                    user_id,
                    title.strip(),
                    content.strip(),
                    json.dumps(tags or []),
                    json.dumps(source_doc_ids or []),
                    now,
                    now,
                ),
            )
            created = conn.execute("SELECT * FROM saved_notes WHERE id = ?", (new_id,)).fetchone()
            return {"action": "create", "verified": True, "note": dict(created)}

        if action == "update":
            existing = conn.execute(
                "SELECT * FROM saved_notes WHERE id = ? AND user_id = ?",
                (note_id, user_id),
            ).fetchone()
            if not existing:
                raise ValueError(f"Note '{note_id}' not found.")
            conn.execute(
                "UPDATE saved_notes SET title = ?, content = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                (title or existing["title"], content or existing["content"], now, note_id, user_id),
            )
            updated = conn.execute("SELECT * FROM saved_notes WHERE id = ?", (note_id,)).fetchone()
            return {"action": "update", "verified": True, "note": dict(updated)}

        if action == "delete":
            cur = conn.execute("DELETE FROM saved_notes WHERE id = ? AND user_id = ?", (note_id, user_id))
            if cur.rowcount == 0:
                raise ValueError(f"Note '{note_id}' not found.")
            return {"action": "delete", "deleted": True, "note_id": note_id}

    raise ValueError(f"Unsupported action: {action}")
