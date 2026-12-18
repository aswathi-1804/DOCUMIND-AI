import crypto from 'node:crypto';
import { getDb } from '../database/db.ts';
import { createMemory, retrieveRelevantMemoryContext } from '../memory/memory_service.ts';
import { sanitizeUserPrompt } from '../safety/validators.ts';
import { createExecutionPlan } from './planner.ts';
import { runAgentExecutionLoop } from './execution_loop.ts';
import { createTaskRecord, emitTaskEvent, updateTaskPlanning } from './state_manager.ts';
import { ALLOWED_TOOLS } from '../safety/validators.ts';

export async function orchestrateAgentTask(params: {
  userId: string;
  userRequest: string;
  conversationId?: string | null;
  documentIds?: string[];
  allowedTools?: string[];
  approvedActions?: Set<string>;
  maxIterationsOverride?: number;
}) {
  const db = getDb();
  const startedAt = Date.now();
  const { clean, flaggedPatterns } = sanitizeUserPrompt(params.userRequest);

  if (!clean) {
    throw new Error('User request cannot be empty.');
  }

  let conversationId = params.conversationId || null;
  const now = new Date().toISOString();

  if (!conversationId) {
    conversationId = `conv_${crypto.randomUUID().slice(0, 12)}`;
    const title = clean.length > 64 ? `${clean.slice(0, 61)}...` : clean;
    db.prepare(`
      INSERT INTO conversations (id, user_id, title, document_ids, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(conversationId, params.userId, title, JSON.stringify(params.documentIds ?? []), now, now);
  } else {
    db.prepare(`
      UPDATE conversations SET updated_at = ?, document_ids = ? WHERE id = ? AND user_id = ?
    `).run(now, JSON.stringify(params.documentIds ?? []), conversationId, params.userId);
  }

  const taskId = createTaskRecord({
    userId: params.userId,
    conversationId,
    userRequest: clean,
  });

  // Save user message
  db.prepare(`
    INSERT INTO messages (id, conversation_id, user_id, role, content, task_id, created_at)
    VALUES (?, ?, ?, 'user', ?, ?, ?)
  `).run(`msg_${crypto.randomUUID().slice(0, 12)}`, conversationId, params.userId, clean, taskId, now);

  if (flaggedPatterns.length > 0) {
    const blockedMsg =
      'Request blocked by safety validator: detected prompt-injection or unauthorized system instruction override pattern.';
    db.prepare(`
      UPDATE tasks SET status = 'failed', current_step = 'Blocked by safety guard', error_message = ?, final_response = ?, completed_at = ?
      WHERE id = ?
    `).run(blockedMsg, blockedMsg, new Date().toISOString(), taskId);

    db.prepare(`
      INSERT INTO messages (id, conversation_id, user_id, role, content, task_id, created_at)
      VALUES (?, ?, ?, 'assistant', ?, ?, ?)
    `).run(
      `msg_${crypto.randomUUID().slice(0, 12)}`,
      conversationId,
      params.userId,
      blockedMsg,
      taskId,
      new Date().toISOString()
    );

    return { taskId, conversationId, status: 'failed', finalResponse: blockedMsg };
  }

  // Load selected documents
  let selectedDocs: Array<{ id: string; filename: string }> = [];
  if (params.documentIds && params.documentIds.length > 0) {
    const placeholders = params.documentIds.map(() => '?').join(', ');
    selectedDocs = db
      .prepare(`SELECT id, filename FROM documents WHERE user_id = ? AND id IN (${placeholders})`)
      .all(params.userId, ...params.documentIds) as Array<{ id: string; filename: string }>;
  } else {
    selectedDocs = db
      .prepare('SELECT id, filename FROM documents WHERE user_id = ? ORDER BY created_at DESC LIMIT 10')
      .all(params.userId) as Array<{ id: string; filename: string }>;
  }

  // Retrieve memory & conversation context
  const memoryCtx = retrieveRelevantMemoryContext(params.userId, clean);
  const convMsgs = db
    .prepare('SELECT role, content FROM messages WHERE conversation_id = ? AND user_id = ? ORDER BY created_at ASC LIMIT 12')
    .all(conversationId, params.userId) as Array<{ role: string; content: string }>;

  // Store short-term task context (not permanent long-term memory!)
  createMemory({
    userId: params.userId,
    memoryType: 'short_term',
    category: 'task_context',
    keyLabel: `Task ${taskId}`,
    content: clean.slice(0, 400),
    sourceTaskId: taskId,
    approved: true,
  });

  // Plan execution steps
  const availableTools = params.allowedTools?.length ? params.allowedTools : [...ALLOWED_TOOLS];
  const plan = await createExecutionPlan({
    userRequest: clean,
    documentNames: selectedDocs.map((d) => d.filename),
    memoryContext: memoryCtx.formattedContext,
    availableTools,
  });

  updateTaskPlanning({
    taskId,
    userId: params.userId,
    understanding: plan.understanding,
    steps: plan.steps,
  });

  // Execute custom agent loop
  const loopResult = await runAgentExecutionLoop({
    taskId,
    userId: params.userId,
    userRequest: clean,
    understanding: plan.understanding,
    selectedDocuments: selectedDocs,
    memoryContext: memoryCtx.formattedContext,
    conversationHistory: convMsgs,
    allowedTools: availableTools,
    approvedActions: params.approvedActions,
    maxIterationsOverride: params.maxIterationsOverride,
  });

  const elapsedMs = Date.now() - startedAt;
  const completedAt = loopResult.status === 'awaiting_approval' ? null : new Date().toISOString();

  db.prepare(`
    UPDATE tasks
    SET status = ?,
        current_step = ?,
        selected_tools = ?,
        tool_results = ?,
        final_response = ?,
        error_message = ?,
        execution_time_ms = ?,
        iteration_count = ?,
        tool_call_count = ?,
        approval_required = ?,
        pending_approval_payload = ?,
        cancelled = ?,
        completed_at = ?
    WHERE id = ? AND user_id = ?
  `).run(
    loopResult.status,
    loopResult.status === 'completed'
      ? 'Final response delivered'
      : loopResult.status === 'awaiting_approval'
        ? 'Awaiting user confirmation'
        : loopResult.status === 'cancelled'
          ? 'Cancelled'
          : 'Failed',
    JSON.stringify(loopResult.selectedTools),
    JSON.stringify(loopResult.traces),
    loopResult.finalResponse,
    loopResult.errorMessage ?? null,
    elapsedMs,
    loopResult.iterationCount,
    loopResult.toolCallCount,
    loopResult.status === 'awaiting_approval' ? 1 : 0,
    loopResult.pendingApprovalPayload ? JSON.stringify(loopResult.pendingApprovalPayload) : null,
    loopResult.status === 'cancelled' ? 1 : 0,
    completedAt,
    taskId,
    params.userId
  );

  db.prepare(`
    INSERT INTO messages (id, conversation_id, user_id, role, content, task_id, created_at)
    VALUES (?, ?, ?, 'assistant', ?, ?, ?)
  `).run(
    `msg_${crypto.randomUUID().slice(0, 12)}`,
    conversationId,
    params.userId,
    loopResult.finalResponse,
    taskId,
    new Date().toISOString()
  );

  emitTaskEvent({
    taskId,
    stage: 'orchestration_finished',
    status: loopResult.status,
    message: `Task finished with status "${loopResult.status}" in ${elapsedMs}ms.`,
    timestamp: new Date().toISOString(),
  });

  return {
    taskId,
    conversationId,
    status: loopResult.status,
    understanding: plan.understanding,
    finalResponse: loopResult.finalResponse,
    selectedTools: loopResult.selectedTools,
    traces: loopResult.traces,
    executionTimeMs: elapsedMs,
    pendingApprovalPayload: loopResult.pendingApprovalPayload,
  };
}
