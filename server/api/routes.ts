import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import { CONFIG, isGeminiConfigured } from '../config.ts';
import { getDb } from '../database/db.ts';
import { orchestrateAgentTask } from '../agent/orchestrator.ts';
import { getTaskDetails, listTasks, taskEventBus } from '../agent/state_manager.ts';
import { requestTaskCancellation } from '../safety/execution_limits.ts';
import {
  createMemory,
  deleteMemory,
  getMemoryHistory,
  listMemories,
  updateMemory,
} from '../memory/memory_service.ts';
import { extractTextFromBuffer, ingestDocument } from '../services/rag_service.ts';
import { executeRegisteredTool, getToolCatalogWithStats } from '../tools/tool_registry.ts';
import { computeEvaluationMetrics, runEvaluationSuite } from '../evaluation/evaluator.ts';
import { resolveConfinedPath } from '../safety/validators.ts';

export function createApiRouter() {
  const router = express.Router();
  const userId = CONFIG.defaultUserId;

  // Health & Configuration Status (never exposes secret values)
  router.get('/health', (_req: Request, res: Response) => {
    const db = getDb();
    const docCount = (db.prepare('SELECT COUNT(*) as cnt FROM documents WHERE user_id = ?').get(userId) as { cnt: number }).cnt;
    res.json({
      status: 'ok',
      service: 'DocuMind Agent API',
      gemini_configured: isGeminiConfigured(),
      gemini_model: CONFIG.geminiModel,
      embedding_model: CONFIG.embeddingModel,
      database: 'sqlite',
      documents_indexed: docCount,
      limits: CONFIG.limits,
      timestamp: new Date().toISOString(),
    });
  });

  // Dashboard Metrics (strictly from real SQLite records)
  router.get('/dashboard/metrics', (_req: Request, res: Response) => {
    const db = getDb();
    const taskStats = db
      .prepare(
        `SELECT
          COUNT(*) as total_tasks,
          SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_tasks,
          SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_tasks,
          SUM(CASE WHEN status IN ('pending', 'running', 'awaiting_approval') THEN 1 ELSE 0 END) as active_tasks,
          AVG(CASE WHEN execution_time_ms > 0 THEN execution_time_ms ELSE NULL END) as avg_execution_time_ms
         FROM tasks WHERE user_id = ?`
      )
      .get(userId) as {
        total_tasks: number;
        completed_tasks: number | null;
        failed_tasks: number | null;
        active_tasks: number | null;
        avg_execution_time_ms: number | null;
      };

    const toolCountRow = db
      .prepare('SELECT COUNT(*) as cnt FROM tool_executions WHERE user_id = ?')
      .get(userId) as { cnt: number };

    const recentTasks = listTasks(userId, 8);
    const recentConversations = db
      .prepare(
        `SELECT c.*, (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) as message_count
         FROM conversations c WHERE c.user_id = ? ORDER BY c.updated_at DESC LIMIT 6`
      )
      .all(userId);

    const toolStats = db
      .prepare(
        `SELECT tool_name,
          COUNT(*) as total,
          SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as succeeded,
          SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) as failed,
          AVG(duration_ms) as avg_ms
         FROM tool_executions WHERE user_id = ?
         GROUP BY tool_name
         ORDER BY total DESC`
      )
      .all(userId);

    const completionSeries = db
      .prepare(
        `SELECT substr(created_at, 1, 10) as day,
          SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
          SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
          COUNT(*) as total
         FROM tasks WHERE user_id = ?
         GROUP BY day
         ORDER BY day ASC
         LIMIT 14`
      )
      .all(userId);

    res.json({
      total_tasks: taskStats?.total_tasks ?? 0,
      completed_tasks: taskStats?.completed_tasks ?? 0,
      failed_tasks: taskStats?.failed_tasks ?? 0,
      active_tasks: taskStats?.active_tasks ?? 0,
      tool_execution_count: toolCountRow?.cnt ?? 0,
      avg_execution_time_ms: Math.round(taskStats?.avg_execution_time_ms ?? 0),
      recent_activities: recentTasks,
      recent_conversations: recentConversations,
      tool_usage_stats: toolStats,
      completion_chart: completionSeries,
    });
  });

  // Agent Run
  const RunSchema = z.object({
    user_request: z.string().min(1).max(8000),
    conversation_id: z.string().nullable().optional(),
    document_ids: z.array(z.string()).optional(),
    allowed_tools: z.array(z.string()).optional(),
  });

  router.post('/agent/run', async (req: Request, res: Response) => {
    const parsed = RunSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues.map((i) => i.message).join('; ') });
      return;
    }

    try {
      const result = await orchestrateAgentTask({
        userId,
        userRequest: parsed.data.user_request,
        conversationId: parsed.data.conversation_id ?? null,
        documentIds: parsed.data.document_ids,
        allowedTools: parsed.data.allowed_tools,
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Agent execution error.';
      res.status(500).json({ error: msg });
    }
  });

  // Approve Pending Sensitive Action and Resume Task
  router.post('/agent/approve/:task_id', async (req: Request, res: Response) => {
    const taskId = String(req.params.task_id || '');
    const task = getTaskDetails(userId, taskId) as
      | {
          id: string;
          status: string;
          user_request: string;
          conversation_id: string | null;
          pending_approval_payload: { approval_key?: string } | null;
        }
      | null;

    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    if (task.status !== 'awaiting_approval') {
      res.status(400).json({ error: 'Task is not awaiting approval.' });
      return;
    }

    const approved = Boolean(req.body?.approved);
    const db = getDb();

    if (!approved) {
      db.prepare(
        `UPDATE tasks SET status = 'cancelled', current_step = 'Rejected by user', final_response = 'Sensitive operation was rejected by user confirmation policy.', completed_at = ? WHERE id = ? AND user_id = ?`
      ).run(new Date().toISOString(), taskId, userId);
      res.json({ taskId, status: 'cancelled', message: 'Operation rejected by user.' });
      return;
    }

    const approvalKey = task.pending_approval_payload?.approval_key;
    const approvedSet = new Set<string>(approvalKey ? [approvalKey] : []);

    try {
      const result = await orchestrateAgentTask({
        userId,
        userRequest: task.user_request,
        conversationId: task.conversation_id,
        approvedActions: approvedSet,
      });
      db.prepare(`UPDATE tasks SET status = 'completed', current_step = 'Approved and re-dispatched', completed_at = ? WHERE id = ?`).run(
        new Date().toISOString(),
        taskId
      );
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Approval resume failed.' });
    }
  });

  // Cancel Active Task
  router.post('/agent/cancel/:task_id', (req: Request, res: Response) => {
    const taskId = String(req.params.task_id || '');
    const db = getDb();
    const task = db
      .prepare('SELECT id, status FROM tasks WHERE id = ? AND user_id = ?')
      .get(taskId, userId) as { id: string; status: string } | undefined;

    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    requestTaskCancellation(taskId);
    db.prepare(
      `UPDATE tasks SET status = 'cancelled', cancelled = 1, current_step = 'Cancelled by user', completed_at = ? WHERE id = ? AND user_id = ?`
    ).run(new Date().toISOString(), taskId, userId);

    res.json({ task_id: taskId, status: 'cancelled' });
  });

  // SSE Real-time Execution Monitor Stream
  router.get('/agent/stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const taskIdFilter = typeof req.query.task_id === 'string' ? req.query.task_id : null;
    const listener = (event: unknown) => {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    const eventName = taskIdFilter ? `task:${taskIdFilter}` : 'all';
    taskEventBus.on(eventName, listener);

    const keepAlive = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      taskEventBus.off(eventName, listener);
    });
  });

  router.get('/agent/tasks/:task_id', (req: Request, res: Response) => {
    const details = getTaskDetails(userId, String(req.params.task_id || ''));
    if (!details) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.json(details);
  });

  router.get('/agent/history', (_req: Request, res: Response) => {
    res.json({ tasks: listTasks(userId, 50) });
  });

  router.get('/tasks', (_req: Request, res: Response) => {
    res.json({ tasks: listTasks(userId, 100) });
  });

  router.get('/tasks/:task_id', (req: Request, res: Response) => {
    const details = getTaskDetails(userId, String(req.params.task_id || ''));
    if (!details) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.json(details);
  });

  // Tools Explorer & Direct Execution Test
  router.get('/agent/tools', (_req: Request, res: Response) => {
    res.json({ tools: getToolCatalogWithStats(userId) });
  });

  router.post('/agent/tools/:tool_name/test', async (req: Request, res: Response) => {
    const toolName = String(req.params.tool_name || '');
    const outcome = await executeRegisteredTool({
      userId,
      taskId: null,
      toolName,
      rawArgs: req.body?.arguments ?? {},
      approvedActions: req.body?.confirm_destructive ? new Set([`save_notes:delete:${String(req.body?.arguments?.note_id || '')}`]) : undefined,
    });
    res.status(outcome.ok ? 200 : outcome.requiresApproval ? 409 : 400).json(outcome);
  });

  // Memory Center Routes
  router.get('/memory', (req: Request, res: Response) => {
    const memoryType = typeof req.query.type === 'string' ? req.query.type : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    res.json({
      memories: listMemories(userId, { memoryType, search }),
      history: getMemoryHistory(userId),
    });
  });

  const MemoryCreateSchema = z.object({
    memory_type: z.enum(['short_term', 'long_term']).default('long_term'),
    category: z.string().min(1).max(80).default('preference'),
    key_label: z.string().min(1).max(160),
    content: z.string().min(1).max(5000),
  });

  router.post('/memory', (req: Request, res: Response) => {
    const parsed = MemoryCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues.map((i) => i.message).join('; ') });
      return;
    }
    const created = createMemory({
      userId,
      memoryType: parsed.data.memory_type,
      category: parsed.data.category,
      keyLabel: parsed.data.key_label,
      content: parsed.data.content,
    });
    res.status(201).json({ memory: created });
  });

  router.put('/memory/:memory_id', (req: Request, res: Response) => {
    const memoryId = String(req.params.memory_id || '');
    const updated = updateMemory(userId, memoryId, {
      keyLabel: req.body?.key_label,
      content: req.body?.content,
      category: req.body?.category,
      memoryType: req.body?.memory_type,
    });
    if (!updated) {
      res.status(404).json({ error: 'Memory not found.' });
      return;
    }
    res.json({ memory: updated });
  });

  router.delete('/memory/:memory_id', (req: Request, res: Response) => {
    const ok = deleteMemory(userId, String(req.params.memory_id || ''));
    if (!ok) {
      res.status(404).json({ error: 'Memory not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // Conversations & Messages
  router.get('/conversations', (_req: Request, res: Response) => {
    const db = getDb();
    const conversations = db
      .prepare('SELECT * FROM conversations WHERE user_id = ? ORDER BY updated_at DESC LIMIT 40')
      .all(userId);
    res.json({ conversations });
  });

  router.get('/conversations/:id', (req: Request, res: Response) => {
    const db = getDb();
    const convId = String(req.params.id || '');
    const conv = db
      .prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ?')
      .get(convId, userId);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const messages = db
      .prepare('SELECT * FROM messages WHERE conversation_id = ? AND user_id = ? ORDER BY created_at ASC')
      .all(convId, userId);
    res.json({ conversation: conv, messages });
  });

  router.delete('/conversations/:id', (req: Request, res: Response) => {
    const db = getDb();
    const result = db
      .prepare('DELETE FROM conversations WHERE id = ? AND user_id = ?')
      .run(String(req.params.id || ''), userId);
    res.json({ deleted: result.changes > 0 });
  });

  // Preserved DocuMind AI Document Library & RAG Ingestion
  router.get('/documents', (_req: Request, res: Response) => {
    const db = getDb();
    const docs = db
      .prepare(
        `SELECT id, user_id, filename, mime_type, size_bytes, page_count, chunk_count, embedding_model, is_sample, created_at
         FROM documents WHERE user_id = ? ORDER BY created_at DESC`
      )
      .all(userId);
    res.json({ documents: docs });
  });

  const UploadDocSchema = z.object({
    filename: z.string().min(1).max(200),
    mime_type: z.string().max(120).default('text/plain'),
    content_base64: z.string().min(1),
  });

  router.post('/documents/upload', async (req: Request, res: Response) => {
    const parsed = UploadDocSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid upload payload.' });
      return;
    }
    const buf = Buffer.from(parsed.data.content_base64, 'base64');
    if (buf.length > CONFIG.limits.maxFileSizeBytes) {
      res.status(413).json({ error: 'File exceeds 5MB maximum upload limit.' });
      return;
    }

    const safeName = path.basename(parsed.data.filename).replace(/[^a-zA-Z0-9._ -]/g, '_');
    const { text, pageCount } = extractTextFromBuffer(safeName, parsed.data.mime_type, buf);
    const doc = await ingestDocument({
      userId,
      filename: safeName,
      mimeType: parsed.data.mime_type,
      contentText: text,
      pageCount,
      sizeBytes: buf.length,
      isSample: false,
    });
    res.status(201).json({ document: doc });
  });

  router.delete('/documents/:id', (req: Request, res: Response) => {
    const db = getDb();
    const result = db
      .prepare('DELETE FROM documents WHERE id = ? AND user_id = ?')
      .run(String(req.params.id || ''), userId);
    res.json({ deleted: result.changes > 0 });
  });

  // Saved Notes & Generated Reports
  router.get('/notes', (_req: Request, res: Response) => {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM saved_notes WHERE user_id = ? ORDER BY updated_at DESC')
      .all(userId);
    res.json({ notes: rows });
  });

  router.delete('/notes/:id', (req: Request, res: Response) => {
    const db = getDb();
    const result = db
      .prepare('DELETE FROM saved_notes WHERE id = ? AND user_id = ?')
      .run(String(req.params.id || ''), userId);
    res.json({ deleted: result.changes > 0 });
  });

  router.get('/reports', (_req: Request, res: Response) => {
    const db = getDb();
    const reports = db
      .prepare(
        `SELECT id, task_id, title, report_type, format, summary, content_markdown, file_name, source_doc_ids, created_at
         FROM generated_reports WHERE user_id = ? ORDER BY created_at DESC`
      )
      .all(userId);
    res.json({ reports });
  });

  router.get('/reports/:id/download', (req: Request, res: Response) => {
    const db = getDb();
    const report = db
      .prepare('SELECT file_path, file_name, format FROM generated_reports WHERE id = ? AND user_id = ?')
      .get(String(req.params.id || ''), userId) as
      | { file_path: string; file_name: string; format: string }
      | undefined;

    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }

    try {
      const confined = resolveConfinedPath(CONFIG.reportsDir, report.file_name);
      if (!fs.existsSync(confined)) {
        res.status(404).json({ error: 'Report file missing from disk.' });
        return;
      }
      res.download(confined, report.file_name);
    } catch {
      res.status(403).json({ error: 'Access denied.' });
    }
  });

  // Automation Studio Workflows
  router.get('/workflows', (_req: Request, res: Response) => {
    const db = getDb();
    const catalog = getToolCatalogWithStats(userId);
    const connectedMap = new Map(catalog.map((t) => [t.name, t.status === 'connected']));

    const rows = db
      .prepare('SELECT * FROM workflows WHERE user_id = ? ORDER BY is_builtin DESC, updated_at DESC')
      .all(userId) as Array<Record<string, unknown>>;

    const workflows = rows.map((wf) => {
      const tools = JSON.parse(String(wf.tools_json || '[]')) as string[];
      const missingTools = tools.filter((t) => !connectedMap.get(t as never));
      return {
        ...wf,
        tools,
        steps: JSON.parse(String(wf.steps_json || '[]')),
        executable: missingTools.length === 0,
        missing_tools: missingTools,
      };
    });

    res.json({ workflows });
  });

  const WorkflowCreateSchema = z.object({
    name: z.string().min(2).max(160),
    description: z.string().min(2).max(1000),
    trigger_type: z.enum(['manual', 'on_upload']).default('manual'),
    task_template: z.string().min(5).max(3000),
    tools: z.array(z.string()).min(1).max(6),
    steps: z.array(z.object({ order: z.number(), tool: z.string(), action: z.string() })).min(1),
    output_format: z.string().default('markdown'),
  });

  router.post('/workflows', (req: Request, res: Response) => {
    const parsed = WorkflowCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues.map((i) => i.message).join('; ') });
      return;
    }
    const db = getDb();
    const id = `wf_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO workflows (id, user_id, name, description, trigger_type, task_template, tools_json, steps_json, output_format, is_builtin, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(
      id,
      userId,
      parsed.data.name,
      parsed.data.description,
      parsed.data.trigger_type,
      parsed.data.task_template,
      JSON.stringify(parsed.data.tools),
      JSON.stringify(parsed.data.steps),
      parsed.data.output_format,
      now,
      now
    );
    res.status(201).json({ id, created: true });
  });

  router.post('/workflows/:id/run', async (req: Request, res: Response) => {
    const db = getDb();
    const wf = db
      .prepare('SELECT * FROM workflows WHERE id = ? AND user_id = ?')
      .get(String(req.params.id || ''), userId) as Record<string, unknown> | undefined;

    if (!wf) {
      res.status(404).json({ error: 'Workflow not found.' });
      return;
    }

    const tools = JSON.parse(String(wf.tools_json || '[]')) as string[];
    const catalog = getToolCatalogWithStats(userId);
    const missing = tools.filter((t) => catalog.find((c) => c.name === t)?.status !== 'connected');
    if (missing.length > 0) {
      res.status(400).json({
        error: `Workflow cannot execute because required tools are not connected: ${missing.join(', ')}`,
      });
      return;
    }

    const customInput = typeof req.body?.input === 'string' && req.body.input.trim()
      ? req.body.input.trim()
      : String(wf.task_template);

    const documentIds = Array.isArray(req.body?.document_ids) ? (req.body.document_ids as string[]) : undefined;

    try {
      const result = await orchestrateAgentTask({
        userId,
        userRequest: customInput,
        documentIds,
        allowedTools: tools,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Workflow execution failed.' });
    }
  });

  router.delete('/workflows/:id', (req: Request, res: Response) => {
    const db = getDb();
    const result = db
      .prepare('DELETE FROM workflows WHERE id = ? AND user_id = ? AND is_builtin = 0')
      .run(String(req.params.id || ''), userId);
    res.json({ deleted: result.changes > 0 });
  });

  // Evaluation Center
  router.get('/evaluation/metrics', (_req: Request, res: Response) => {
    res.json(computeEvaluationMetrics(userId));
  });

  router.post('/evaluation/run', async (req: Request, res: Response) => {
    const caseIds = Array.isArray(req.body?.case_ids) ? (req.body.case_ids as string[]) : undefined;
    const runs = await runEvaluationSuite(userId, caseIds);
    res.json({ runs, metrics: computeEvaluationMetrics(userId) });
  });

  return router;
}
