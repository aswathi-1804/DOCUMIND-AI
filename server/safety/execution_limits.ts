import { CONFIG } from '../config.ts';

export interface ExecutionBudget {
  maxIterations: number;
  maxToolCalls: number;
  taskTimeoutMs: number;
  toolTimeoutMs: number;
}

export const DEFAULT_BUDGET: ExecutionBudget = {
  maxIterations: CONFIG.limits.maxIterations,
  maxToolCalls: CONFIG.limits.maxToolCalls,
  taskTimeoutMs: CONFIG.limits.taskTimeoutMs,
  toolTimeoutMs: CONFIG.limits.toolTimeoutMs,
};

const activeCancellations = new Map<string, boolean>();

export function registerTaskExecution(taskId: string): void {
  activeCancellations.set(taskId, false);
}

export function requestTaskCancellation(taskId: string): void {
  activeCancellations.set(taskId, true);
}

export function isTaskCancelled(taskId: string): boolean {
  return activeCancellations.get(taskId) === true;
}

export function clearTaskExecution(taskId: string): void {
  activeCancellations.delete(taskId);
}

export async function runWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label} exceeded execution timeout (${timeoutMs}ms).`));
    }, timeoutMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}
