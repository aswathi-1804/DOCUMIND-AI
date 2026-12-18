import crypto from 'node:crypto';
import { isGeminiConfigured } from '../config.ts';
import { getDb } from '../database/db.ts';
import { runWithTimeout, DEFAULT_BUDGET } from '../safety/execution_limits.ts';
import { checkToolPermission } from '../safety/permissions.ts';
import { validateToolArgs, type AllowedToolName } from '../safety/validators.ts';
import type { GeminiFunctionDeclaration } from '../services/gemini_service.ts';
import { executeCalculator } from './calculator.ts';
import { executeDocumentSearch } from './document_search.ts';
import { executeDocumentSummarizer } from './document_summarizer.ts';
import { executeReportGenerator } from './report_generator.ts';
import { executeSaveNotes } from './save_notes.ts';
import { executeWebSearch } from './web_search.ts';

export interface ToolDefinition {
  name: AllowedToolName;
  display_name: string;
  description: string;
  category: string;
  requires_gemini: boolean;
  output_format: string;
  parameters: Record<string, unknown>;
}

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    name: 'document_search',
    display_name: 'Document Search',
    description:
      'Search uploaded documents via RAG vector and keyword retrieval. Returns relevant chunks, document names, page numbers, and chunk indices.',
    category: 'Document Intelligence',
    requires_gemini: false,
    output_format: 'JSON { source_type, query, total_hits, results: [{ document_id, document_name, page_number, chunk_index, relevance_score, excerpt }] }',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Natural language search query or keywords to retrieve matching document passages.',
        },
        document_ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional list of document IDs to restrict search scope.',
        },
        top_k: {
          type: 'integer',
          description: 'Maximum number of matching passages to return (1-15). Default is 5.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'document_summarizer',
    display_name: 'Document Summarizer',
    description:
      'Summarize a specific uploaded document or extract key findings, methodologies, or research insights.',
    category: 'Document Intelligence',
    requires_gemini: true,
    output_format: 'JSON { document_id, document_name, mode, page_count, summary, source_type }',
    parameters: {
      type: 'object',
      properties: {
        document_id: {
          type: 'string',
          description: 'The document ID (e.g. doc_...) or filename to analyze.',
        },
        mode: {
          type: 'string',
          enum: ['short', 'detailed', 'key_findings', 'methodologies', 'insights'],
          description: 'Analytical summary mode.',
        },
        focus_question: {
          type: 'string',
          description: 'Optional specific question or focus area to emphasize.',
        },
      },
      required: ['document_id'],
    },
  },
  {
    name: 'calculator',
    display_name: 'Calculator',
    description:
      'Perform validated mathematical calculations safely using an AST expression parser (no eval). Supports arithmetic, powers, sqrt, log, ln, min, max, round, and trig functions.',
    category: 'Quantitative Reasoning',
    requires_gemini: false,
    output_format: 'JSON { expression, result, formatted }',
    parameters: {
      type: 'object',
      properties: {
        expression: {
          type: 'string',
          description: 'Mathematical expression such as "(91.8 - 71.2) / 71.2 * 100" or "sqrt(144) + 2^3".',
        },
      },
      required: ['expression'],
    },
  },
  {
    name: 'save_notes',
    display_name: 'Save Notes',
    description:
      'Create, list, retrieve, update, or delete structured research notes and document summaries stored in SQLite.',
    category: 'Knowledge Persistence',
    requires_gemini: false,
    output_format: 'JSON { action, verified, note | notes }',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['create', 'list', 'get', 'update', 'delete'],
          description: 'Operation to perform on saved notes.',
        },
        note_id: {
          type: 'string',
          description: 'Note ID (required for get, update, delete).',
        },
        title: {
          type: 'string',
          description: 'Short title for the note (required for create).',
        },
        content: {
          type: 'string',
          description: 'Markdown or plain text body of the note (required for create).',
        },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional topic tags.',
        },
        source_doc_ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional source document IDs referenced by this note.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'report_generator',
    display_name: 'Report Generator',
    description:
      'Generate structured comparison, summary, or research reports and export downloadable PDF and DOCX files with stored metadata.',
    category: 'Deliverable Generation',
    requires_gemini: false,
    output_format: 'JSON { report_id, title, report_type, files: [{ format, file_name, download_url }], content_markdown }',
    parameters: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Report title.',
        },
        report_type: {
          type: 'string',
          enum: ['comparison', 'summary', 'research', 'executive'],
          description: 'Category of structured report.',
        },
        summary: {
          type: 'string',
          description: 'Executive summary paragraph.',
        },
        sections: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              heading: { type: 'string' },
              body: { type: 'string' },
            },
            required: ['heading', 'body'],
          },
          description: 'Ordered report sections with headings and detailed body prose.',
        },
        source_doc_ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'Source document IDs analyzed.',
        },
        export_formats: {
          type: 'array',
          items: { type: 'string', enum: ['pdf', 'docx'] },
          description: 'File formats to export. Defaults to ["pdf", "docx"].',
        },
      },
      required: ['title', 'summary', 'sections'],
    },
  },
  {
    name: 'web_search',
    display_name: 'Web Search',
    description:
      'Search external web sources using Gemini Google Search grounding. Explicitly separates external web citations from uploaded private documents.',
    category: 'External Knowledge',
    requires_gemini: true,
    output_format: 'JSON { status, source_type: "external_web", query, summary, sources: [{ title, url }] }',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'External web search query.',
        },
        max_results: {
          type: 'integer',
          description: 'Maximum citations to return (1-8).',
        },
      },
      required: ['query'],
    },
  },
];

export function getGeminiFunctionDeclarations(allowedSubset?: string[]): GeminiFunctionDeclaration[] {
  return TOOL_DEFINITIONS.filter(
    (t) => !allowedSubset || allowedSubset.length === 0 || allowedSubset.includes(t.name)
  ).map((t) => ({
    type: 'function',
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  }));
}

export function getToolCatalogWithStats(userId: string) {
  const db = getDb();
  const geminiReady = isGeminiConfigured();

  return TOOL_DEFINITIONS.map((tool) => {
    const stats = db
      .prepare(
        `SELECT
          COUNT(*) as total_runs,
          SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success_count,
          SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) as failure_count,
          AVG(duration_ms) as avg_duration_ms
         FROM tool_executions
         WHERE user_id = ? AND tool_name = ?`
      )
      .get(userId, tool.name) as {
        total_runs: number;
        success_count: number | null;
        failure_count: number | null;
        avg_duration_ms: number | null;
      };

    const history = db
      .prepare(
        `SELECT id, task_id, arguments_json, result_json, status, error_message, duration_ms, created_at
         FROM tool_executions
         WHERE user_id = ? AND tool_name = ?
         ORDER BY created_at DESC
         LIMIT 10`
      )
      .all(userId, tool.name);

    const status = tool.requires_gemini && !geminiReady ? 'setup_required' : 'connected';

    return {
      ...tool,
      status,
      stats: {
        total_runs: stats?.total_runs ?? 0,
        success_count: stats?.success_count ?? 0,
        failure_count: stats?.failure_count ?? 0,
        avg_duration_ms: Math.round(stats?.avg_duration_ms ?? 0),
      },
      history,
    };
  });
}

export interface ToolExecutionOutcome {
  ok: boolean;
  requiresApproval?: boolean;
  approvalReason?: string;
  result?: unknown;
  error?: string;
  durationMs: number;
}

export async function executeRegisteredTool(params: {
  userId: string;
  taskId: string | null;
  toolName: string;
  rawArgs: unknown;
  approvedActions?: Set<string>;
}): Promise<ToolExecutionOutcome> {
  const started = Date.now();
  const db = getDb();
  const execId = `tex_${crypto.randomUUID().slice(0, 12)}`;
  const approved = params.approvedActions ?? new Set<string>();

  const validation = validateToolArgs(params.toolName, params.rawArgs);
  if (!validation.valid || !validation.data) {
    const durationMs = Date.now() - started;
    db.prepare(`
      INSERT INTO tool_executions (id, task_id, user_id, tool_name, arguments_json, result_json, status, error_message, duration_ms, retry_count, created_at)
      VALUES (?, ?, ?, ?, ?, NULL, 'error', ?, ?, 0, ?)
    `).run(
      execId,
      params.taskId,
      params.userId,
      params.toolName,
      JSON.stringify(params.rawArgs ?? {}),
      validation.error || 'Validation failed',
      durationMs,
      new Date().toISOString()
    );
    return { ok: false, error: validation.error, durationMs };
  }

  const perm = checkToolPermission(params.userId, params.toolName, validation.data, approved);
  if (perm.requiresApproval) {
    const durationMs = Date.now() - started;
    db.prepare(`
      INSERT INTO tool_executions (id, task_id, user_id, tool_name, arguments_json, result_json, status, error_message, duration_ms, retry_count, created_at)
      VALUES (?, ?, ?, ?, ?, NULL, 'awaiting_approval', ?, ?, 0, ?)
    `).run(
      execId,
      params.taskId,
      params.userId,
      params.toolName,
      JSON.stringify(validation.data),
      perm.reason || 'Approval required',
      durationMs,
      new Date().toISOString()
    );
    return {
      ok: false,
      requiresApproval: true,
      approvalReason: perm.reason,
      error: perm.reason,
      durationMs,
    };
  }

  if (!perm.allowed) {
    const durationMs = Date.now() - started;
    db.prepare(`
      INSERT INTO tool_executions (id, task_id, user_id, tool_name, arguments_json, result_json, status, error_message, duration_ms, retry_count, created_at)
      VALUES (?, ?, ?, ?, ?, NULL, 'error', ?, ?, 0, ?)
    `).run(
      execId,
      params.taskId,
      params.userId,
      params.toolName,
      JSON.stringify(validation.data),
      perm.reason || 'Permission denied',
      durationMs,
      new Date().toISOString()
    );
    return { ok: false, error: perm.reason, durationMs };
  }

  try {
    const runTool = async () => {
      switch (params.toolName as AllowedToolName) {
        case 'document_search':
          return await executeDocumentSearch(params.userId, validation.data as Parameters<typeof executeDocumentSearch>[1]);
        case 'document_summarizer':
          return await executeDocumentSummarizer(
            params.userId,
            validation.data as Parameters<typeof executeDocumentSummarizer>[1]
          );
        case 'calculator':
          return executeCalculator(validation.data as { expression: string });
        case 'save_notes':
          return executeSaveNotes(params.userId, validation.data as Parameters<typeof executeSaveNotes>[1]);
        case 'report_generator':
          return await executeReportGenerator(
            params.userId,
            params.taskId,
            validation.data as Parameters<typeof executeReportGenerator>[2]
          );
        case 'web_search':
          return await executeWebSearch(validation.data as Parameters<typeof executeWebSearch>[0]);
      }
    };

    const result = await runWithTimeout(
      runTool(),
      DEFAULT_BUDGET.toolTimeoutMs,
      `Tool "${params.toolName}"`
    );

    const durationMs = Date.now() - started;
    db.prepare(`
      INSERT INTO tool_executions (id, task_id, user_id, tool_name, arguments_json, result_json, status, error_message, duration_ms, retry_count, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'success', NULL, ?, 0, ?)
    `).run(
      execId,
      params.taskId,
      params.userId,
      params.toolName,
      JSON.stringify(validation.data),
      JSON.stringify(result),
      durationMs,
      new Date().toISOString()
    );

    return { ok: true, result, durationMs };
  } catch (err) {
    const durationMs = Date.now() - started;
    const message = err instanceof Error ? err.message : 'Unknown tool execution error.';
    db.prepare(`
      INSERT INTO tool_executions (id, task_id, user_id, tool_name, arguments_json, result_json, status, error_message, duration_ms, retry_count, created_at)
      VALUES (?, ?, ?, ?, ?, NULL, 'error', ?, ?, 0, ?)
    `).run(
      execId,
      params.taskId,
      params.userId,
      params.toolName,
      JSON.stringify(validation.data),
      message,
      durationMs,
      new Date().toISOString()
    );
    return { ok: false, error: message, durationMs };
  }
}
