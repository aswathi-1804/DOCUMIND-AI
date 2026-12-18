from typing import Dict, Any, List, Optional
from backend.config import settings

try:
    from google import genai
    from google.genai import types
except ImportError:  # pragma: no cover
    genai = None
    types = None


def get_client():
    if not settings.gemini_configured:
        raise RuntimeError("GEMINI_API_KEY is not configured.")
    if genai is None:
        raise RuntimeError("google-genai package is not installed.")
    return genai.Client(api_key=settings.gemini_api_key)


def generate_text(prompt: str, system_instruction: Optional[str] = None) -> str:
    client = get_client()
    config = types.GenerateContentConfig(system_instruction=system_instruction) if system_instruction and types else None
    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=prompt,
        config=config,
    )
    return (response.text or "").strip()


def run_web_search_grounded(query: str, max_results: int = 5) -> Dict[str, Any]:
    client = get_client()
    config = types.GenerateContentConfig(tools=[types.Tool(google_search=types.GoogleSearch())]) if types else None
    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=f"Search external web sources and summarize up to {max_results} findings for: {query}",
        config=config,
    )
    return {
        "status": "ok",
        "source_type": "external_web",
        "query": query,
        "summary": (response.text or "").strip(),
        "sources": [],
    }
