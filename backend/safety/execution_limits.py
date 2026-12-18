from dataclasses import dataclass
from typing import Dict
from backend.config import settings


@dataclass(frozen=True)
class ExecutionLimits:
    max_iterations: int = settings.max_iterations
    max_tool_calls: int = settings.max_tool_calls
    tool_timeout_sec: int = settings.tool_timeout_sec
    task_timeout_sec: int = settings.task_timeout_sec


_CANCELLATIONS: Dict[str, bool] = {}


def register_task(task_id: str) -> None:
    _CANCELLATIONS[task_id] = False


def cancel_task(task_id: str) -> None:
    _CANCELLATIONS[task_id] = True


def is_cancelled(task_id: str) -> bool:
    return _CANCELLATIONS.get(task_id, False)


def clear_task(task_id: str) -> None:
    _CANCELLATIONS.pop(task_id, None)
