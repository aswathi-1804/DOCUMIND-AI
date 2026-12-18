import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { CONFIG } from '../config.ts';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }

  fs.mkdirSync(CONFIG.uploadsDir, { recursive: true });
  fs.mkdirSync(CONFIG.reportsDir, { recursive: true });

  const db = new DatabaseSync(CONFIG.databaseFile);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'analyst',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      document_ids TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      task_id TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      memory_type TEXT NOT NULL,
      category TEXT NOT NULL,
      key_label TEXT NOT NULL,
      content TEXT NOT NULL,
      source_task_id TEXT,
      approved INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS memory_history (
      id TEXT PRIMARY KEY,
      memory_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      action TEXT NOT NULL,
      previous_content TEXT,
      new_content TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      conversation_id TEXT,
      user_request TEXT NOT NULL,
      task_understanding TEXT,
      status TEXT NOT NULL,
      current_step TEXT,
      execution_plan TEXT NOT NULL DEFAULT '[]',
      selected_tools TEXT NOT NULL DEFAULT '[]',
      tool_results TEXT NOT NULL DEFAULT '[]',
      final_response TEXT,
      error_message TEXT,
      execution_time_ms INTEGER DEFAULT 0,
      iteration_count INTEGER DEFAULT 0,
      tool_call_count INTEGER DEFAULT 0,
      approval_required INTEGER DEFAULT 0,
      pending_approval_payload TEXT,
      cancelled INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      completed_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS task_steps (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      step_index INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      tool_name TEXT,
      depends_on TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL,
      input_payload TEXT,
      output_payload TEXT,
      error_message TEXT,
      duration_ms INTEGER DEFAULT 0,
      started_at TEXT,
      completed_at TEXT,
      FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tool_executions (
      id TEXT PRIMARY KEY,
      task_id TEXT,
      user_id TEXT NOT NULL,
      tool_name TEXT NOT NULL,
      arguments_json TEXT NOT NULL,
      result_json TEXT,
      status TEXT NOT NULL,
      error_message TEXT,
      duration_ms INTEGER DEFAULT 0,
      retry_count INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS saved_notes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '[]',
      source_doc_ids TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS generated_reports (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      task_id TEXT,
      title TEXT NOT NULL,
      report_type TEXT NOT NULL,
      format TEXT NOT NULL,
      summary TEXT NOT NULL,
      content_markdown TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_name TEXT NOT NULL,
      source_doc_ids TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      page_count INTEGER NOT NULL DEFAULT 1,
      chunk_count INTEGER NOT NULL DEFAULT 0,
      embedding_model TEXT NOT NULL DEFAULT 'lexical',
      is_sample INTEGER NOT NULL DEFAULT 0,
      content_text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS document_chunks (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      chunk_index INTEGER NOT NULL,
      page_number INTEGER NOT NULL DEFAULT 1,
      content TEXT NOT NULL,
      embedding_json TEXT,
      token_estimate INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS workflows (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      trigger_type TEXT NOT NULL DEFAULT 'manual',
      task_template TEXT NOT NULL,
      tools_json TEXT NOT NULL,
      steps_json TEXT NOT NULL,
      output_format TEXT NOT NULL DEFAULT 'markdown',
      is_builtin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS evaluation_runs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      case_id TEXT NOT NULL,
      case_name TEXT NOT NULL,
      passed INTEGER NOT NULL,
      expected_tools TEXT NOT NULL,
      actual_tools TEXT NOT NULL,
      duration_ms INTEGER NOT NULL,
      details TEXT NOT NULL,
      safety_check INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO users (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)`
  ).run(CONFIG.defaultUserId, 'Research Analyst', 'analyst@documind.local', 'admin', now);

  seedBuiltInWorkflows(db, CONFIG.defaultUserId, now);
  dbInstance = db;
  return db;
}

function seedBuiltInWorkflows(db: DatabaseSync, userId: string, now: string): void {
  const countRow = db
    .prepare('SELECT COUNT(*) as cnt FROM workflows WHERE user_id = ? AND is_builtin = 1')
    .get(userId) as { cnt: number };

  if (countRow && countRow.cnt > 0) {
    return;
  }

  const builtins = [
    {
      id: 'wf_research_paper_analyzer',
      name: 'Research Paper Analyzer',
      description: 'Extracts methodology, key findings, limitations, and metrics from an uploaded research paper and saves structured notes.',
      trigger_type: 'manual',
      task_template: 'Search the selected research paper, summarize its methodology and key findings, and save a structured research note.',
      tools_json: JSON.stringify(['document_search', 'document_summarizer', 'save_notes']),
      steps_json: JSON.stringify([
        { order: 1, tool: 'document_search', action: 'Retrieve methodology, results, and limitations sections' },
        { order: 2, tool: 'document_summarizer', action: 'Synthesize key findings and experimental design' },
        { order: 3, tool: 'save_notes', action: 'Persist structured analysis note to SQLite' },
      ]),
      output_format: 'markdown_and_note',
    },
    {
      id: 'wf_doc_summarization',
      name: 'Document Summarization Workflow',
      description: 'Produces an executive summary and actionable bullet points for any uploaded document.',
      trigger_type: 'manual',
      task_template: 'Summarize the selected document with both a concise executive brief and detailed key insights.',
      tools_json: JSON.stringify(['document_search', 'document_summarizer']),
      steps_json: JSON.stringify([
        { order: 1, tool: 'document_search', action: 'Index and retrieve primary document passages' },
        { order: 2, tool: 'document_summarizer', action: 'Generate executive summary and key takeaways' },
      ]),
      output_format: 'markdown',
    },
    {
      id: 'wf_multi_doc_comparison',
      name: 'Multi-Document Comparison',
      description: 'Compares methodologies, benchmarks, and research gaps across two or more uploaded documents and generates a report.',
      trigger_type: 'manual',
      task_template: 'Compare my two uploaded research papers, summarize their methodologies, identify research gaps, and generate a comparison report.',
      tools_json: JSON.stringify(['document_search', 'document_summarizer', 'report_generator']),
      steps_json: JSON.stringify([
        { order: 1, tool: 'document_search', action: 'Retrieve passages from both selected documents' },
        { order: 2, tool: 'document_summarizer', action: 'Extract methodologies and findings per paper' },
        { order: 3, tool: 'report_generator', action: 'Compile comparison report and export PDF/DOCX' },
      ]),
      output_format: 'pdf_and_docx',
    },
    {
      id: 'wf_research_report_gen',
      name: 'Research Report Generator',
      description: 'Synthesizes uploaded documents with quantitative calculations into a downloadable PDF and DOCX deliverable.',
      trigger_type: 'manual',
      task_template: 'Analyze the selected documents, compute any quantitative percentage deltas, and generate a formal research report.',
      tools_json: JSON.stringify(['document_search', 'calculator', 'report_generator']),
      steps_json: JSON.stringify([
        { order: 1, tool: 'document_search', action: 'Extract quantitative metrics and benchmarks' },
        { order: 2, tool: 'calculator', action: 'Verify numerical comparisons and deltas' },
        { order: 3, tool: 'report_generator', action: 'Generate downloadable PDF and DOCX report' },
      ]),
      output_format: 'pdf_and_docx',
    },
    {
      id: 'wf_notes_organizer',
      name: 'Notes and Knowledge Organizer',
      description: 'Reviews saved notes and document highlights, categorizes research insights, and consolidates structured takeaways.',
      trigger_type: 'manual',
      task_template: 'List existing saved notes, search the documents for related supporting evidence, and save a consolidated synthesis note.',
      tools_json: JSON.stringify(['save_notes', 'document_search', 'document_summarizer']),
      steps_json: JSON.stringify([
        { order: 1, tool: 'save_notes', action: 'Retrieve existing notes for context' },
        { order: 2, tool: 'document_search', action: 'Cross-reference supporting document chunks' },
        { order: 3, tool: 'save_notes', action: 'Store organized synthesis note' },
      ]),
      output_format: 'note',
    },
  ];

  const stmt = db.prepare(`
    INSERT INTO workflows (id, user_id, name, description, trigger_type, task_template, tools_json, steps_json, output_format, is_builtin, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  for (const wf of builtins) {
    stmt.run(
      wf.id,
      userId,
      wf.name,
      wf.description,
      wf.trigger_type,
      wf.task_template,
      wf.tools_json,
      wf.steps_json,
      wf.output_format,
      now,
      now
    );
  }
}
