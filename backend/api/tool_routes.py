from fastapi import APIRouter
from backend.config import settings
from backend.safety.validators import ALLOWED_TOOLS

router = APIRouter(prefix="/api/agent/tools", tags=["tools"])


@router.get("")
def list_tools():
    return {
        "tools": [
            {
                "name": name,
                "status": "setup_required" if name in ("document_summarizer", "web_search") and not settings.gemini_configured else "connected",
            }
            for name in sorted(ALLOWED_TOOLS)
        ]
    }
