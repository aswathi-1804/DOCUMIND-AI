from typing import Dict, Any, Optional
from backend.config import settings
from backend.database.db import db_session
from backend.safety.validators import wrap_untrusted_document
from backend.services.gemini_service import generate_text


def run_document_summarizer(
    user_id: str,
    document_id: str,
    mode: str = "detailed",
    focus_question: Optional[str] = None,
) -> Dict[str, Any]:
    with db_session() as conn:
        row = conn.execute(
            "SELECT id, filename, page_count, content_text FROM documents WHERE user_id = ? AND id = ?",
            (user_id, document_id),
        ).fetchone()
        if not row:
            raise ValueError(f"Document '{document_id}' not found.")

    wrapped = wrap_untrusted_document(row["filename"], row["content_text"][:24000])
    if not settings.gemini_configured:
        return {
            "document_id": row["id"],
            "document_name": row["filename"],
            "mode": mode,
            "page_count": row["page_count"],
            "summary": row["content_text"][:750],
            "source_type": "uploaded_document",
        }

    prompt = f"Analyze {row['filename']} in mode '{mode}'. {focus_question or ''}\n\n{wrapped}"
    summary = generate_text(prompt, system_instruction="Summarize faithfully from document text only.")
    return {
        "document_id": row["id"],
        "document_name": row["filename"],
        "mode": mode,
        "page_count": row["page_count"],
        "summary": summary,
        "source_type": "uploaded_document",
    }
