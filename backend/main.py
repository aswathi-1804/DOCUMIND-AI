from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.config import settings
from backend.database.db import init_db, db_session
from backend.api import agent_routes, memory_routes, task_routes, tool_routes

app = FastAPI(title="DocuMind Agent API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    init_db()


app.include_router(agent_routes.router)
app.include_router(memory_routes.router)
app.include_router(task_routes.router)
app.include_router(tool_routes.router)


@app.get("/api/evaluation/metrics")
def evaluation_metrics():
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT COUNT(*) as total,
                   SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
                   SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
                   AVG(execution_time_ms) as avg_ms
            FROM tasks
            """
        ).fetchone()
    total = row["total"] or 0
    return {
        "total_tasks": total,
        "task_completion_rate": round((row["completed"] or 0) / total * 100, 1) if total else None,
        "error_rate": round((row["failed"] or 0) / total * 100, 1) if total else None,
        "average_execution_time_ms": round(row["avg_ms"] or 0),
    }


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "DocuMind Agent FastAPI Backend",
        "gemini_configured": settings.gemini_configured,
        "gemini_model": settings.gemini_model,
    }
