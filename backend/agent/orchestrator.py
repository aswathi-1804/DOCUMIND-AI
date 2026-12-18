import time
from typing import Dict, Any, Optional
from backend.agent.planner import plan_task
from backend.agent.execution_loop import run_execution_loop
from backend.agent.state_manager import create_task, update_task_completion
from backend.memory.memory_retriever import retrieve_memory_context
from backend.safety.validators import ALLOWED_TOOLS, sanitize_prompt


def orchestrate_task(user_id: str, user_request: str, conversation_id: Optional[str] = None) -> Dict[str, Any]:
    start_ms = time.monotonic()
    clean_req, flagged = sanitize_prompt(user_request)
    task_id = create_task(user_id, clean_req, conversation_id)

    if flagged:
        update_task_completion(
            user_id, task_id, "failed", "Blocked by safety validator.", [], [], 0, "Prompt injection detected"
        )
        return {"task_id": task_id, "status": "failed", "final_response": "Blocked by safety validator."}

    _ = retrieve_memory_context(user_id, clean_req)
    _ = plan_task(clean_req, sorted(ALLOWED_TOOLS))
    loop_out = run_execution_loop(task_id=task_id, user_id=user_id, user_request=clean_req)
    elapsed_ms = int((time.monotonic() - start_ms) * 1000)

    update_task_completion(
        user_id=user_id,
        task_id=task_id,
        status=loop_out["status"],
        final_response=loop_out["final_response"],
        selected_tools=loop_out["selected_tools"],
        tool_results=loop_out["traces"],
        execution_time_ms=elapsed_ms,
        error_message=loop_out.get("error_message"),
    )
    return {"task_id": task_id, **loop_out, "execution_time_ms": elapsed_ms}
