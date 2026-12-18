from typing import List, Optional, Literal
from pydantic import BaseModel, Field


class AgentRunRequest(BaseModel):
    user_request: str = Field(..., min_length=1, max_length=8000)
    conversation_id: Optional[str] = None
    document_ids: List[str] = Field(default_factory=list)
    allowed_tools: Optional[List[str]] = None


class MemoryCreateRequest(BaseModel):
    memory_type: Literal["short_term", "long_term"] = "long_term"
    category: str = Field(default="preference", min_length=1, max_length=80)
    key_label: str = Field(..., min_length=1, max_length=160)
    content: str = Field(..., min_length=1, max_length=5000)


class MemoryUpdateRequest(BaseModel):
    key_label: Optional[str] = Field(default=None, max_length=160)
    content: Optional[str] = Field(default=None, max_length=5000)
    category: Optional[str] = Field(default=None, max_length=80)
    memory_type: Optional[Literal["short_term", "long_term"]] = None


class ApprovalRequest(BaseModel):
    approved: bool
