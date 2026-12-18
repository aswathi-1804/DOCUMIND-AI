import time
from typing import Dict, Any, List, Optional
from backend.config import settings
from backend.safety.execution_limits import is_cancelled, register_task, clear_task
from backend.tools.tool_registry import execute_tool


def run_execution_loop(
    task_id: str,
    user_id: str,
    user_request: str,
    max_iterations: Optional[int] = None,
) -> Dict[str, Any]:
    register_task(task_id)
    limit = max_iterations or settings.max_iterations
    traces: List[Dict[str, Any]] = []
    selected_tools: List[str] = []
    start = time.monotonic()

    try:
        if not settings.gemini_configured:
            return {
                "status": "failed",
                "final_response": "GEMINI_API_KEY is not configured.",
                "selected_tools": selected_tools,
                "traces": traces,
                "error_message": "Missing GEMINI_API_KEY",
            }

        from google import genai
        from google.genai import types

        client = genai.Client(api_key=settings.gemini_api_key)
        tool_decls = types.Tool(
            function_declarations=[
                types.FunctionDeclaration(name="document_search", description="Search uploaded documents"),
                types.FunctionDeclaration(name="document_summarizer", description="Summarize a document"),
                types.FunctionDeclaration(name="calculator", description="Calculate math expression"),
                types.FunctionDeclaration(name="save_notes", description="Save or verify notes"),
                types.FunctionDeclaration(name="report_generator", description="Generate PDF/DOCX report"),
                types.FunctionDeclaration(name="web_search", description="Search external web"),
            ]
        )

        contents: List[Any] = [user_request]
        for iteration in range(1, limit + 1):
            if is_cancelled(task_id):
                return {
                    "status": "cancelled",
                    "final_response": "Task cancelled by user.",
                    "selected_tools": selected_tools,
                    "traces": traces,
                }
            if time.monotonic() - start > settings.task_timeout_sec:
                raise TimeoutError("Task exceeded configured timeout.")

            resp = client.models.generate_content(
                model=settings.gemini_model,
                contents=contents,
                config=types.GenerateContentConfig(tools=[tool_decls]),
            )

            fn_calls = getattr(resp, "function_calls", None) or []
            if not fn_calls:
                return {
                    "status": "completed",
                    "final_response": (resp.text or "").strip(),
                    "selected_tools": selected_tools,
                    "traces": traces,
                }

            for call in fn_calls:
                if call.name not in selected_tools:
                    selected_tools.append(call.name)
                outcome = execute_tool(user_id, task_id, call.name, dict(call.args or {}))
                traces.append({"iteration": iteration, "tool_name": call.name, "outcome": outcome})
                contents.append(types.Part.from_function_response(name=call.name, response=outcome))

        raise RuntimeError(f"Execution exceeded max iterations ({limit}).")
    except Exception as exc:
        return {
            "status": "failed",
            "final_response": f"Agent execution failed: {exc}",
            "selected_tools": selected_tools,
            "traces": traces,
            "error_message": str(exc),
        }
    finally:
        clear_task(task_id)
