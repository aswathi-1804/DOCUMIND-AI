from fastapi import APIRouter, HTTPException
from backend.database.models import MemoryCreateRequest, MemoryUpdateRequest
from backend.memory.long_term import (
    delete_long_term_memory,
    list_long_term_memories,
    save_long_term_memory,
    update_long_term_memory,
)
from backend.memory.short_term import add_short_term_memory, get_short_term_memories

router = APIRouter(prefix="/api/memory", tags=["memory"])
DEFAULT_USER_ID = "user_default"


@router.get("")
def get_memories(search: str | None = None):
    return {
        "long_term": list_long_term_memories(DEFAULT_USER_ID, search=search),
        "short_term": get_short_term_memories(DEFAULT_USER_ID),
    }


@router.post("")
def create_memory(payload: MemoryCreateRequest):
    if payload.memory_type == "short_term":
        mem = add_short_term_memory(DEFAULT_USER_ID, payload.key_label, payload.content)
    else:
        mem = save_long_term_memory(DEFAULT_USER_ID, payload.category, payload.key_label, payload.content)
    return {"memory": mem}


@router.put("/{memory_id}")
def edit_memory(memory_id: str, payload: MemoryUpdateRequest):
    updated = update_long_term_memory(DEFAULT_USER_ID, memory_id, payload.key_label, payload.content)
    if not updated:
        raise HTTPException(status_code=404, detail="Memory not found")
    return {"memory": updated}


@router.delete("/{memory_id}")
def remove_memory(memory_id: str):
    if not delete_long_term_memory(DEFAULT_USER_ID, memory_id):
        raise HTTPException(status_code=404, detail="Memory not found")
    return {"deleted": True}
