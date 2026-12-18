from typing import Dict, Any
from backend.config import settings
from backend.services.gemini_service import run_web_search_grounded


def run_web_search(query: str, max_results: int = 5) -> Dict[str, Any]:
    if not settings.gemini_configured:
        return {
            "status": "setup_required",
            "source_type": "external_web",
            "query": query,
            "message": "GEMINI_API_KEY is required for external Google Search grounding.",
            "sources": [],
        }
    return run_web_search_grounded(query=query, max_results=max_results)
