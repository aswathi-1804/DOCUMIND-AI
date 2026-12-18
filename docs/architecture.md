# DocuMind Agent Architecture

## Overview
DocuMind Agent extends the DocuMind AI RAG pipeline into an autonomous multi-step agent architecture combining Gemini Function Calling, bounded loop orchestration, SQLite persistence, and verifiable tool execution.

## Core Components
1. **RAG Pipeline (`rag_service`)**: Preserves document ingestion, sliding-window chunking with page tracking, and `gemini-embedding-2` vector similarity + lexical hybrid retrieval.
2. **Task Planner (`planner`)**: Decomposes complex requests into dependency-aware subtasks mapped to registered tools.
3. **Agent Execution Loop (`execution_loop`)**: Iteratively calls Gemini with tool declarations, validates function arguments via Zod/Pydantic, enforces iteration/tool/timeout budgets, pauses on destructive actions, and emits live SSE events.
4. **Tool Registry (`tool_registry`)**: Allowlisted 6-tool registry (`document_search`, `document_summarizer`, `calculator`, `save_notes`, `report_generator`, `web_search`).
5. **Memory Subsystem (`memory_service`)**: Separates ephemeral short-term task context from user-approved long-term memories with full edit/delete/audit controls.
6. **Safety Controller (`safety/`)**: Enforces tool allowlisting, schema validation, prompt-injection delimiters (`<untrusted_document_content>`), path confinement, and human approval gates.
