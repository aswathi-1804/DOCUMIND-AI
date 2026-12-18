import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { getDb } from '../database/db.ts';

export type TaskStatus =
  | 'pending'
  | 'running'
  | 'awaiting_approval'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type StepStatus = 'pending' | 'running' | 'completed' | 'failed' | 'awaiting_approval' | 'cancelled';

export interface PlanStepInput {
  title: string;
  description: string;
  tool_name: string | null;
  depends_on: number[];
}

export interface ExecutionEvent {
  taskId: string;
  stage: string;
  status: TaskStatus;
  message: string;
  toolName?: string;
  toolArgs?: unknown;
  toolResult?: unknown;
  timestamp: string;
}

export const taskEventBus = new EventEmitter();
taskEventBus.setMaxListeners(100);

export function emitTaskEvent(event: ExecutionEvent): void {
  taskEventBus.emit(`task:${event.taskId}`, event);
  taskEventBus.emit('all', event);
}

export function createTaskRecord(params: {
  userId: string;
  conversationId: string | null;
  userRequest: string;
}): string {
  const db = getDb();
  const taskId = `task_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO tasks (
      id, user_id, conversation_id, user_request, task_understanding, status,
      current_step, execution_plan, selected_tools, tool_results,
      final_response, error_message, execution_time_ms, iteration_count,
      tool_call_count, approval_required, pending_approval_payload, cancelled,
      created_at, completed_at
    ) VALUES (?, ?, ?, ?, NULL, 'pending', 'Task received', '[]', '[]', '[]', NULL, NULL, 0, 0, 0, 0, NULL, 0, ?, NULL)
  `).run(taskId, params.userId, params.conversationId, params.userRequest, now);

  emitTaskEvent({
    taskId,
    stage: 'task_received',
    status: 'pending',
    message: 'Task received and queued for planning.',
    timestamp: now,
  });

  return taskId;
}

export function updateTaskPlanning(params: {
  taskId: string;
  userId: string;
  understanding: string;
  steps: PlanStepInput[];
}): Array<{ id: string; step_index: number; title: string; tool_name: string | null }> {
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE tasks
    SET status = 'running', task_understanding = ?, current_step = ?, execution_plan = ?
    WHERE id = ? AND user_id = ?
  `).run(
    params.understanding,
    'Execution plan generated',
    JSON.stringify(params.steps),
    params.taskId,
    params.userId
  );

  const insertStep = db.prepare(`
    INSERT INTO task_steps (
      id, task_id, step_index, title, description, tool_name, depends_on,
      status, input_payload, output_payload, error_message, duration_ms, started_at, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NULL, NULL, NULL, 0, NULL, NULL)
  `);

  const createdSteps: Array<{ id: string; step_index: number; title: string; tool_name: string | null }> = [];
  params.steps.forEach((step, idx) => {
    const stepId = `step_${crypto.randomUUID().slice(0, 12)}`;
    insertStep.run(
      stepId,
      params.taskId,
      idx,
      step.title,
      step.description,
      step.tool_name,
      JSON.stringify(step.depends_on || [])
    );
    createdSteps.push({ id: stepId, step_index: idx, title: step.title, tool_name: step.tool_name });
  });

  emitTaskEvent({
    taskId: params.taskId,
    stage: 'task_planned',
    status: 'running',
    message: `Generated ${params.steps.length}-step execution plan.`,
    timestamp: now,
  });

  return createdSteps;
}

export function updatePlanStepStatus(params: {
  taskId: string;
  toolName: string;
  status: StepStatus;
  inputPayload?: unknown;
  outputPayload?: unknown;
  errorMessage?: string;
  durationMs?: number;
}): void {
  const db = getDb();
  const now = new Date().toISOString();

  // Only mark a matching pending/running step after real execution
  const step = db
    .prepare(
      `SELECT id, status FROM task_steps
       WHERE task_id = ? AND (tool_name = ? OR tool_name IS NULL) AND status IN ('pending', 'running', 'awaiting_approval')
       ORDER BY step_index ASC LIMIT 1`
    )
    .get(params.taskId, params.toolName) as { id: string; status: string } | undefined;

  if (!step) return;

  db.prepare(`
    UPDATE task_steps
    SET status = ?,
        input_payload = COALESCE(?, input_payload),
        output_payload = COALESCE(?, output_payload),
        error_message = ?,
        duration_ms = ?,
        started_at = COALESCE(started_at, ?),
        completed_at = CASE WHEN ? IN ('completed', 'failed', 'cancelled') THEN ? ELSE completed_at END
    WHERE id = ?
  `).run(
    params.status,
    params.inputPayload !== undefined ? JSON.stringify(params.inputPayload) : null,
    params.outputPayload !== undefined ? JSON.stringify(params.outputPayload) : null,
    params.errorMessage ?? null,
    params.durationMs ?? 0,
    now,
    params.status,
    now,
    step.id
  );
}

export function getTaskDetails(userId: string, taskId: string) {
  const db = getDb();
  const task = db
    .prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?')
    .get(taskId, userId) as Record<string, unknown> | undefined;

  if (!task) return null;

  const steps = db
    .prepare('SELECT * FROM task_steps WHERE task_id = ? ORDER BY step_index ASC')
    .all(taskId);
  const toolExecutions = db
    .prepare('SELECT * FROM tool_executions WHERE task_id = ? AND user_id = ? ORDER BY created_at ASC')
    .all(taskId, userId);

  return {
    ...task,
    execution_plan: JSON.parse(String(task.execution_plan || '[]')),
    selected_tools: JSON.parse(String(task.selected_tools || '[]')),
    tool_results: JSON.parse(String(task.tool_results || '[]')),
    pending_approval_payload: task.pending_approval_payload
      ? JSON.parse(String(task.pending_approval_payload))
      : null,
    steps,
    tool_executions: toolExecutions,
  };
}

export function listTasks(userId: string, limit = 50) {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM tasks WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(userId, limit) as Array<Record<string, unknown>>;

  return rows.map((t) => ({
    ...t,
    execution_plan: JSON.parse(String(t.execution_plan || '[]')),
    selected_tools: JSON.parse(String(t.selected_tools || '[]')),
    tool_results: JSON.parse(String(t.tool_results || '[]')),
    pending_approval_payload: t.pending_approval_payload
      ? JSON.parse(String(t.pending_approval_payload))
      : null,
  }));
}
