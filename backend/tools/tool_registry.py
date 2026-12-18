from typing import Dict, Any, Callable, Optional, Set
from backend.safety.validators import validate_tool_arguments
from backend.safety.permissions import check_tool_permission
from backend.tools.calculator import run_calculator
from backend.tools.document_search import run_document_search
from backend.tools.summarizer import run_document_summarizer
from backend.tools.save_notes import run_save_notes
from backend.tools.report_generator import run_report_generator
from backend.tools.web_search import run_web_search

TOOL_HANDLERS: Dict[str, Callable[..., Any]] = {
    "document_search": run_document_search,
    "document_summarizer": run_document_summarizer,
    "calculator": run_calculator,
    "save_notes": run_save_notes,
    "report_generator": run_report_generator,
    "web_search": run_web_search,
}


def execute_tool(
    user_id: str,
    task_id: Optional[str],
    tool_name: str,
    raw_args: Dict[str, Any],
    approved_keys: Optional[Set[str]] = None,
) -> Dict[str, Any]:
    valid, clean_args, err = validate_tool_arguments(tool_name, raw_args)
    if not valid:
        return {"ok": False, "error": err}

    allowed, requires_approval, reason = check_tool_permission(user_id, tool_name, clean_args, approved_keys)
    if requires_approval:
        return {"ok": False, "requires_approval": True, "error": reason}
    if not allowed:
        return {"ok": False, "error": reason}

    if tool_name == "calculator":
        return {"ok": True, "result": run_calculator(clean_args["expression"])}
    if tool_name == "document_search":
        return {"ok": True, "result": run_document_search(user_id, **clean_args)}
    if tool_name == "document_summarizer":
        return {"ok": True, "result": run_document_summarizer(user_id, **clean_args)}
    if tool_name == "save_notes":
        return {"ok": True, "result": run_save_notes(user_id, **clean_args)}
    if tool_name == "report_generator":
        return {"ok": True, "result": run_report_generator(user_id, task_id, **clean_args)}
    if tool_name == "web_search":
        return {"ok": True, "result": run_web_search(**clean_args)}
    return {"ok": False, "error": f"Unhandled tool {tool_name}"}
