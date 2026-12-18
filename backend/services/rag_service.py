from typing import List, Dict, Any, Optional
from backend.database.db import db_session


def search_documents(
    user_id: str,
    query: str,
    document_ids: Optional[List[str]] = None,
    top_k: int = 5,
) -> List[Dict[str, Any]]:
    terms = [t for t in query.lower().split() if len(t) > 2]
    with db_session() as conn:
        if document_ids:
            placeholders = ",".join("?" for _ in document_ids)
            rows = conn.execute(
                f"""
                SELECT dc.id as chunk_id, dc.document_id, d.filename as document_name,
                       dc.page_number, dc.chunk_index, dc.content as excerpt
                FROM document_chunks dc
                JOIN documents d ON d.id = dc.document_id
                WHERE dc.user_id = ? AND dc.document_id IN ({placeholders})
                """,
                (user_id, *document_ids),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT dc.id as chunk_id, dc.document_id, d.filename as document_name,
                       dc.page_number, dc.chunk_index, dc.content as excerpt
                FROM document_chunks dc
                JOIN documents d ON d.id = dc.document_id
                WHERE dc.user_id = ?
                """,
                (user_id,),
            ).fetchall()

    scored = []
    for r in rows:
        text_lower = r["excerpt"].lower()
        hits = sum(1 for t in terms if t in text_lower)
        score = round(hits / max(1, len(terms)), 4)
        scored.append({**dict(r), "relevance_score": score})

    scored.sort(key=lambda item: item["relevance_score"], reverse=True)
    return scored[:top_k]
