from typing import List, Dict, Any


def plan_task(user_request: str, available_tools: List[str]) -> Dict[str, Any]:
    lower = user_request.lower()
    steps: List[Dict[str, Any]] = []
    if any(k in lower for k in ("search", "paper", "document", "compare")) and "document_search" in available_tools:
        steps.append({"title": "Search Documents", "tool_name": "document_search", "depends_on": []})
    if any(k in lower for k in ("summar", "methodology", "gap", "compare")) and "document_summarizer" in available_tools:
        steps.append({"title": "Summarize Papers", "tool_name": "document_summarizer", "depends_on": [0] if steps else []})
    if any(k in lower for k in ("note", "save")) and "save_notes" in available_tools:
        steps.append({"title": "Save Notes", "tool_name": "save_notes", "depends_on": [len(steps) - 1] if steps else []})
    if any(k in lower for k in ("report", "pdf", "docx")) and "report_generator" in available_tools:
        steps.append({"title": "Generate Report", "tool_name": "report_generator", "depends_on": [len(steps) - 1] if steps else []})
    if not steps:
        steps.append({"title": "Analyze Request", "tool_name": available_tools[0] if available_tools else None, "depends_on": []})
    return {"understanding": f"Execute workflow for: {user_request}", "steps": steps}
