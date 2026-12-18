from typing import Dict, Any
from backend.memory.short_term import get_short_term_memories
from backend.memory.long_term import list_long_term_memories


def retrieve_memory_context(user_id: str, query: str) -> Dict[str, Any]:
    terms = [t for t in query.lower().split() if len(t) > 2]
    long_term = list_long_term_memories(user_id)

    def score(mem: Dict[str, Any]) -> int:
        hay = f"{mem['key_label']} {mem['category']} {mem['content']}".lower()
        return sum(1 for t in terms if t in hay)

    ranked = sorted(long_term, key=score, reverse=True)[:5]
    short_term = get_short_term_memories(user_id, limit=4)
    return {"long_term": ranked, "short_term": short_term}
