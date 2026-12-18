import { useEffect, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import type { TaskItem } from '../types';

interface SseLog {
  taskId: string;
  stage: string;
  status: string;
  message: string;
  toolName?: string;
  toolArgs?: unknown;
  toolResult?: unknown;
  timestamp: string;
}

export function ExecutionMonitorPage() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [liveEvents, setLiveEvents] = useState<SseLog[]>([]);
  const [sseConnected, setSseConnected] = useState(false);

  const loadTasks = async () => {
    const res = await api.getTasks();
    setTasks(res.tasks);
    if (res.tasks.length > 0 && !selectedTask) {
      const detail = await api.getTask(res.tasks[0].id);
      setSelectedTask(detail);
    } else if (selectedTask) {
      const detail = await api.getTask(selectedTask.id);
      setSelectedTask(detail);
    }
  };

  useEffect(() => {
    loadTasks();
    const es = new EventSource('/api/agent/stream');
    es.onopen = () => setSseConnected(true);
    es.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as SseLog;
        setLiveEvents((prev) => [parsed, ...prev].slice(0, 60));
        loadTasks();
      } catch {
        // Ignore keepalive comments
      }
    };
    es.onerror = () => setSseConnected(false);

    const poll = setInterval(loadTasks, 6000);
    return () => {
      es.close();
      clearInterval(poll);
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Execution Monitor
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Real-time Server-Sent Events (SSE) stream and SQLite audit log of tool invocations, durations, retries, and errors.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-slate-600 dark:text-slate-300">
            SSE Stream: {sseConnected ? 'Connected' : 'Reconnecting'}
          </span>
          <button
            onClick={loadTasks}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Live SSE Feed */}
        <div className="lg:col-span-5 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Live Backend Event Stream
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">{liveEvents.length} events</span>
          </div>
          {liveEvents.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-10 text-center">
              Listening on `/api/agent/stream`. Run a task in Agent Workspace or Automation Studio to observe real-time events here.
            </p>
          ) : (
            <div className="space-y-2 max-h-[520px] overflow-y-auto">
              {liveEvents.map((ev, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{ev.taskId} · {ev.stage}</span>
                    <span>{new Date(ev.timestamp).toLocaleTimeString()}</span>
                  </div>
                  <div className="font-medium text-slate-900 dark:text-slate-100">{ev.message}</div>
                  {ev.toolName && (
                    <div className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                      Function: {ev.toolName}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Detailed Task Tool Execution Log */}
        <div className="lg:col-span-7 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Task Telemetry Inspector
            </h2>
            <select
              value={selectedTask?.id || ''}
              onChange={async (e) => {
                if (e.target.value) {
                  setSelectedTask(await api.getTask(e.target.value));
                }
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-800 dark:text-slate-200"
            >
              {tasks.length === 0 && <option value="">No tasks recorded</option>}
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} ({t.status})
                </option>
              ))}
            </select>
          </div>

          {!selectedTask ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-12 text-center">
              No execution records found in SQLite.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400">Status</div>
                  <div className="font-semibold mt-1 capitalize text-slate-900 dark:text-white">
                    {selectedTask.status}
                  </div>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400">Current Action</div>
                  <div className="font-medium mt-1 truncate text-slate-900 dark:text-white">
                    {selectedTask.current_step || '—'}
                  </div>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400">Duration</div>
                  <div className="font-mono tabular-nums font-semibold mt-1 text-slate-900 dark:text-white">
                    {selectedTask.execution_time_ms}ms
                  </div>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400">Iterations / Calls</div>
                  <div className="font-mono tabular-nums font-semibold mt-1 text-slate-900 dark:text-white">
                    {selectedTask.iteration_count} / {selectedTask.tool_call_count}
                  </div>
                </div>
              </div>

              {selectedTask.error_message && (
                <div className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                  Error: {selectedTask.error_message}
                </div>
              )}

              <div className="space-y-3 max-h-[400px] overflow-y-auto">
                {(selectedTask.tool_executions || []).length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                    No tool calls recorded for this task.
                  </p>
                ) : (
                  selectedTask.tool_executions!.map((exec) => (
                    <div
                      key={exec.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                          {exec.tool_name}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {exec.status} · {exec.duration_ms}ms · retries: {exec.retry_count}
                        </span>
                      </div>
                      <pre className="p-2 rounded bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto">
                        Args: {exec.arguments_json}
                      </pre>
                      {exec.result_json && (
                        <pre className="p-2 rounded bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto max-h-36">
                          Result: {exec.result_json}
                        </pre>
                      )}
                      {exec.error_message && (
                        <div className="text-red-600 dark:text-red-400">Error: {exec.error_message}</div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
