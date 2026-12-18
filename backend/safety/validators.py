import os
import re
from typing import Dict, Any, Tuple

ALLOWED_TOOLS = {
    "document_search",
    "document_summarizer",
    "calculator",
    "save_notes",
    "report_generator",
    "web_search",
}

try:
    from pydantic import BaseModel, Field, ValidationError

    class DocumentSearchInput(BaseModel):
        query: str = Field(..., min_length=1, max_length=500)
        document_ids: list[str] = Field(default_factory=list)
        top_k: int = Field(default=5, ge=1, le=15)

    class DocumentSummarizerInput(BaseModel):
        document_id: str = Field(..., min_length=1, max_length=120)
        mode: str = Field(default="detailed", pattern="^(short|detailed|key_findings|methodologies|insights)$")
        focus_question: str | None = Field(default=None, max_length=500)

    class CalculatorInput(BaseModel):
        expression: str = Field(..., min_length=1, max_length=300)

    class SaveNotesInput(BaseModel):
        action: str = Field(..., pattern="^(create|list|get|update|delete)$")
        note_id: str | None = Field(default=None, max_length=120)
        title: str | None = Field(default=None, max_length=240)
        content: str | None = Field(default=None, max_length=20000)
        tags: list[str] = Field(default_factory=list)
        source_doc_ids: list[str] = Field(default_factory=list)

    class ReportSection(BaseModel):
        heading: str = Field(..., min_length=1, max_length=200)
        body: str = Field(..., min_length=1, max_length=15000)

    class ReportGeneratorInput(BaseModel):
        title: str = Field(..., min_length=2, max_length=240)
        report_type: str = Field(default="research", pattern="^(comparison|summary|research|executive)$")
        summary: str = Field(..., min_length=10, max_length=4000)
        sections: list[ReportSection] = Field(..., min_length=1, max_length=15)
        source_doc_ids: list[str] = Field(default_factory=list)
        export_formats: list[str] = Field(default_factory=lambda: ["pdf", "docx"])

    class WebSearchInput(BaseModel):
        query: str = Field(..., min_length=2, max_length=400)
        max_results: int = Field(default=5, ge=1, le=8)

    SCHEMA_MAP = {
        "document_search": DocumentSearchInput,
        "document_summarizer": DocumentSummarizerInput,
        "calculator": CalculatorInput,
        "save_notes": SaveNotesInput,
        "report_generator": ReportGeneratorInput,
        "web_search": WebSearchInput,
    }
    _HAS_PYDANTIC = True
except ImportError:  # pragma: no cover
    _HAS_PYDANTIC = False


def validate_tool_arguments(tool_name: str, raw_args: Dict[str, Any]) -> Tuple[bool, Dict[str, Any], str]:
    if tool_name not in ALLOWED_TOOLS:
        return False, {}, f"Tool '{tool_name}' is not in the backend allowlist."
    if _HAS_PYDANTIC:
        schema_cls = SCHEMA_MAP[tool_name]
        try:
            validated = schema_cls(**raw_args)
            if tool_name == "calculator" and not re.match(r"^[0-9+\-*/^%().,\sA-Za-z_]+$", validated.expression):
                return False, {}, "Expression contains disallowed characters."
            return True, validated.model_dump(), ""
        except ValidationError as exc:
            return False, {}, str(exc)
    # Fallback validation when pydantic is absent
    if tool_name == "calculator":
        expr = str(raw_args.get("expression", ""))
        if not expr or not re.match(r"^[0-9+\-*/^%().,\sA-Za-z_]+$", expr):
            return False, {}, "Expression contains disallowed characters."
    return True, dict(raw_args), ""


def sanitize_prompt(prompt: str) -> Tuple[str, list[str]]:
    clean = prompt.strip()[:8000]
    patterns = [
        r"ignore\s+(all\s+)?previous\s+instructions",
        r"system\s+prompt\s+override",
        r"exfiltrate\s+.*(api[_-]?key|secret|env)",
    ]
    flagged = [p for p in patterns if re.search(p, clean, re.IGNORECASE)]
    return clean, flagged


def wrap_untrusted_document(doc_name: str, content: str) -> str:
    safe_name = doc_name.replace("<", "").replace(">", "")
    safe_content = re.sub(r"</?untrusted_document_content>", "[filtered-tag]", content, flags=re.IGNORECASE)
    return f'<untrusted_document_content source="{safe_name}">\n{safe_content}\n</untrusted_document_content>'


def resolve_confined_path(base_dir: str, filename: str) -> str:
    safe_base = os.path.realpath(base_dir)
    clean_name = re.sub(r"[^a-zA-Z0-9._-]", "_", os.path.basename(filename))
    resolved = os.path.realpath(os.path.join(safe_base, clean_name))
    if not resolved.startswith(safe_base + os.sep):
        raise PermissionError("Path traversal rejected.")
    return resolved
