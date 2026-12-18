import json
import os
import uuid
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
from backend.database.db import db_session
from backend.safety.validators import resolve_confined_path


def run_report_generator(
    user_id: str,
    task_id: Optional[str],
    title: str,
    summary: str,
    sections: List[Dict[str, str]],
    report_type: str = "research",
    source_doc_ids: Optional[List[str]] = None,
    export_formats: Optional[List[str]] = None,
) -> Dict[str, Any]:
    reports_dir = os.path.abspath("./generated_reports")
    os.makedirs(reports_dir, exist_ok=True)
    formats = export_formats or ["pdf", "docx"]
    now = datetime.now(timezone.utc).isoformat()

    md_lines = [f"# {title}", "", "## Executive Summary", summary, ""]
    for sec in sections:
        md_lines.extend([f"## {sec['heading']}", sec["body"], ""])
    markdown = "\n".join(md_lines)

    files = []
    first_id = ""
    with db_session() as conn:
        for fmt in formats:
            report_id = f"rep_{uuid.uuid4().hex[:12]}"
            if not first_id:
                first_id = report_id
            file_name = f"report_{report_id}.{fmt}"
            file_path = resolve_confined_path(reports_dir, file_name)
            with open(file_path, "w", encoding="utf-8") as handle:
                handle.write(markdown)

            conn.execute(
                """
                INSERT INTO generated_reports
                (id, user_id, task_id, title, report_type, format, summary, content_markdown, file_path, file_name, source_doc_ids, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    report_id,
                    user_id,
                    task_id,
                    title,
                    report_type,
                    fmt,
                    summary,
                    markdown,
                    file_path,
                    file_name,
                    json.dumps(source_doc_ids or []),
                    now,
                ),
            )
            files.append({"format": fmt, "file_name": file_name, "download_url": f"/api/reports/{report_id}/download"})

    return {
        "report_id": first_id,
        "title": title,
        "report_type": report_type,
        "files": files,
        "content_markdown": markdown,
    }
