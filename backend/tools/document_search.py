from typing import Dict, Any, List, Optional
from backend.services.rag_service import search_documents
from backend.safety.validators import wrap_untrusted_document


def run_document_search(
    user_id: str,
    query: str,
    document_ids: Optional[List[str]] = None,
    top_k: int = 5,
) -> Dict[str, Any]:
    hits = search_documents(user_id=user_id, query=query, document_ids=document_ids, top_k=top_k)
    return {
        "source_type": "uploaded_document",
        "query": query,
        "total_hits": len(hits),
        "results": [
            {
                **hit,
                "wrapped_for_llm": wrap_untrusted_document(
                    f"{hit['document_name']} (p.{hit['page_number']})",
                    hit["excerpt"],
                ),
            }
            for hit in hits
        ],
    }
