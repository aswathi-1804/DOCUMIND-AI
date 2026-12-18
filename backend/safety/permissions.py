from typing import Dict, Any, Set, Tuple
from backend.safety.validators import ALLOWED_TOOLS


def check_tool_permission(
    user_id: str,
    tool_name: str,
    args: Dict[str, Any],
    approved_keys: Set[str] | None = None,
) -> Tuple[bool, bool, str]:
    """Returns (allowed, requires_approval, reason)."""
    if not user_id:
        return False, False, "Missing authenticated user_id."
    if tool_name not in ALLOWED_TOOLS:
        return False, False, f"Tool '{tool_name}' is not allowlisted."

    approved = approved_keys or set()
    if tool_name == "save_notes" and args.get("action") == "delete":
        key = f"save_notes:delete:{args.get('note_id', '')}"
        if key not in approved:
            return False, True, f"Deleting saved note '{args.get('note_id')}' requires explicit confirmation."
    return True, False, ""
