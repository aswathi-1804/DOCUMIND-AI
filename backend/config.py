import os
from dataclasses import dataclass

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass


@dataclass(frozen=True)
class Settings:
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen").strip()
    embedding_model: str = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-2").strip()
    database_url: str = os.getenv("DATABASE_URL", "sqlite:///./documind_agent.db").strip()
    frontend_origin: str = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000").strip()
    max_iterations: int = int(os.getenv("AGENT_MAX_ITERATIONS", "8"))
    max_tool_calls: int = int(os.getenv("AGENT_MAX_TOOL_CALLS", "12"))
    tool_timeout_sec: int = int(os.getenv("AGENT_TOOL_TIMEOUT_SEC", "30"))
    task_timeout_sec: int = int(os.getenv("AGENT_TASK_TIMEOUT_SEC", "90"))

    @property
    def sqlite_path(self) -> str:
        prefix = "sqlite:///"
        if self.database_url.startswith(prefix):
            return self.database_url[len(prefix):]
        return "./documind_agent.db"

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key and self.gemini_api_key != "MY_GEMINI_API_KEY")


settings = Settings()
