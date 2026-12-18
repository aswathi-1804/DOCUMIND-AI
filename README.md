# DocuMind Agent — Autonomous Document Intelligence & Productivity Agent

DocuMind Agent transforms a standard document question-answering RAG system (**DocuMind AI**) into an autonomous multi-step AI productivity agent capable of task understanding, dependency-aware planning, Gemini Function Calling, persistent SQLite memory, safety validation, and deliverable generation (PDF/DOCX reports and structured notes).

## Problem Statement
Traditional single-turn RAG chatbots retrieve text chunks and generate one-off answers, but they cannot plan multi-step analytical workflows, perform verified calculations, persist structured research notes, export formatted deliverables, or enforce safety boundaries around untrusted documents.

## Objectives
- Preserve and extend DocuMind AI's document upload, chunking, embedding (`gemini-embedding-2`), and vector retrieval pipeline.
- Execute real multi-step workflows via Gemini Function Calling inside a bounded, inspectable agent loop.
- Persist conversations, task plans, step states, tool execution logs, memories, notes, and reports in SQLite.
- Enforce strict safety validation, prompt-injection isolation, user ownership, and human-in-the-loop approval for destructive operations.

## Key Features
- **Agent Workspace**: Conversational multi-step agent with document selector, Markdown + code block rendering, copy actions, task cancellation, and an 8-stage Execution Inspector panel.
- **Task Planner**: Dependency-aware subtask tracking where steps transition to `completed` only after verified tool execution.
- **Tool Explorer (6 Registered Tools)**:
  1. `document_search` — Hybrid vector (`gemini-embedding-2`) + lexical RAG search with page citations.
  2. `document_summarizer` — Short, detailed, methodology, key findings, and research gap analysis.
  3. `calculator` — Safe recursive-descent AST evaluator (zero `eval()`).
  4. `save_notes` — SQLite CRUD with verification and approval-gated deletion.
  5. `report_generator` — Real binary `.pdf` (PDFKit / ReportLab) and `.docx` report generation.
  6. `web_search` — Gemini Google Search grounding explicitly separated from private uploaded documents.
- **Execution Monitor**: Real-time Server-Sent Events (SSE) + SQLite polling trace viewer.
- **Memory Center**: Separate short-term task context and user-approved long-term memories with search and audit history.
- **Automation Studio**: 5 pre-built workflows plus custom workflow builder validated against connected tools.
- **Evaluation Center**: Real SQLite metrics + 8-case automated test runner.

## Technology Stack
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Lucide React
- **Live Full-Stack Runtime**: Express + Node.js (`node:sqlite`, `@google/genai`, `pdfkit`, `docx`, `zod`)
- **Python Reference Backend**: FastAPI, Pydantic, Google Gen AI Python SDK (`google-genai`), SQLite (`backend/`)
- **AI Models**: Configurable via `GEMINI_MODEL` (default `gemini-4-hydrogen`) and `gemini-embedding-2`

## Architecture Diagram

```mermaid
flowchart TD
    UI[React + TypeScript Workspace] -->|REST & SSE /api/*| API[API Gateway / Express & FastAPI]
    API --> Safety[Safety Controller: Validators, Allowlist, Limits]
    Safety --> Orch[Agent Orchestrator]
    Orch --> Mem[Memory Retriever: Short-Term & Long-Term SQLite]
    Orch --> Plan[Task Planner: Subtask Graph]
    Orch --> Loop[Bounded Execution Loop]
    Loop <-->|Function Calling| Gemini[Google Gemini Interactions API]
    Loop --> Reg[Backend Tool Registry]
    Reg --> T1[document_search / RAG]
    Reg --> T2[document_summarizer]
    Reg --> T3[calculator AST]
    Reg --> T4[save_notes]
    Reg --> T5[report_generator PDF/DOCX]
    Reg --> T6[web_search Grounded]
    T1 --> DB[(SQLite Database & Vector Chunks)]
    T4 --> DB
    T5 --> DB
    Orch --> DB
```

## Folder Structure
```text
├── server.ts                  # Live full-stack Node/Express + Vite server (port 3000)
├── server/                    # Live TypeScript backend modules (agent, tools, memory, safety, rag, evaluation)
├── backend/                   # Python FastAPI backend architecture
│   ├── main.py
│   ├── config.py
│   ├── requirements.txt
│   ├── agent/                 # agent_core.py, planner.py, orchestrator.py, execution_loop.py, state_manager.py
│   ├── tools/                 # tool_registry.py + 6 tool modules
│   ├── memory/                # short_term.py, long_term.py, memory_retriever.py
│   ├── services/              # gemini_service.py, rag_service.py
│   ├── database/              # db.py, models.py
│   ├── safety/                # permissions.py, validators.py, execution_limits.py
│   └── api/                   # agent_routes.py, memory_routes.py, task_routes.py, tool_routes.py
├── src/                       # React + TypeScript + Tailwind frontend (10 modules)
├── tests/                     # Python unit & safety tests
├── docs/                      # Architecture and experiment documentation
└── .env.example               # Environment configuration template
```

## Environment Configuration
Copy `.env.example` to `.env` and configure:
```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-4-hydrogen
DATABASE_URL=sqlite:///./documind_agent.db
FRONTEND_ORIGIN=http://localhost:3000
```

## Startup Instructions

### Option A: Live Full-Stack App (Node + Vite on Port 3000)
```bash
npm install
npm run dev
```

### Option B: Python FastAPI Backend
```bash
python -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload --port 8000
```

## API Documentation
- `POST /api/agent/run` — Execute multi-step agent task
- `POST /api/agent/cancel/{task_id}` — Cancel an active task
- `POST /api/agent/approve/{task_id}` — Approve or reject a destructive operation
- `GET /api/agent/tasks/{task_id}` — Fetch task state, steps, and tool traces
- `GET /api/agent/history` — List historical agent runs
- `GET /api/agent/tools` — List registered tools and execution stats
- `GET /api/memory`, `POST /api/memory`, `PUT /api/memory/{id}`, `DELETE /api/memory/{id}` — Memory management
- `GET /api/tasks`, `GET /api/tasks/{task_id}` — Task planner & step inspection
- `GET /api/evaluation/metrics`, `POST /api/evaluation/run` — Evaluation metrics and test suite
- `GET /api/health` — Backend configuration and database status

## Testing Instructions
Run the Python backend test suite:
```bash
python3 -m unittest discover -s tests -v
```
Run frontend TypeScript check & production build:
```bash
npm run lint && npm run build
```

## Limitations & Future Enhancements
- PDF extraction in offline environments parses embedded text streams; scanned image-only PDFs benefit from multimodal OCR pass.
- Multi-user authentication currently uses a scoped workspace profile (`user_default`); OAuth/JWT multi-tenant login can be layered onto the existing `users` ownership checks.
- Future enhancements include scheduled background workflow triggers and multi-agent parallel sub-task execution.
