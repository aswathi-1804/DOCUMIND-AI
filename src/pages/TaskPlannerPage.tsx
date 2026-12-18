import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, GitBranch, Loader2, Square, XCircle } from 'lucide-react';
import { api } from '../api/client';
import type { TaskItem } from '../types';

export function TaskPlannerPage({ selectedTaskId }: { selectedTaskId?: string | null }) {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(selectedTaskId || null);
  const [detail, setDetail] = useState<TaskItem | null>(null);
  const [loading, setLoading] = useState(true);

  const loadTasks = async () => {
    try {
      const res = await api.getTasks();
      setTasks(res.tasks);
      const target = activeId || selectedTaskId || res.tasks[0]?.id || null;
      if (target) {
        setActiveId(target);
        const d = await api.getTask(target);
        setDetail(d);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, [selectedTaskId]);

  const selectTask = async (id: string) => {
    setActiveId(id);
    const d = await api.getTask(id);
    setDetail(d);
  };

  const handleCancel = async (id: string) => {
    await api.cancelTask(id);
    await loadTasks();
  };

  const steps = detail?.steps || [];
  const completedCount = steps.filter((s) => s.status === 'completed').length;
  const progressPct = steps.length > 0 ? Math.round((completedCount / steps.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Task Planner & Dependency Graph
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Steps advance to completed only after verified backend tool execution succeeds.
        </p>
      </div>

      {loading ? (
        <div className="h-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] animate-pulse" />
      ) : tasks.length === 0 ? (
        <div className="p-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-center text-sm text-slate-500 dark:text-slate-400">
          No planned tasks yet. Submit a task in Agent Workspace to inspect its decomposition and step verification.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 space-y-2 max-h-[620px] overflow-y-auto">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1 mb-2">
              Tasks ({tasks.length})
            </h2>
            {tasks.map((t) => (
              <button
                key={t.id}
                onClick={() => selectTask(t.id)}
                className={`w-full text-left p-3 rounded-lg border text-xs transition-colors ${
                  activeId === t.id
                    ? 'border-blue-500/60 bg-blue-50/70 dark:bg-blue-950/30 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="font-medium truncate">{t.user_request}</div>
                <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{t.id}</span>
                  <span>{t.status}</span>
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 space-y-6">
            {detail && (
              <>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div className="space-y-1">
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {detail.id} · Status: {detail.status}
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {detail.user_request}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      <span className="font-medium text-slate-800 dark:text-slate-200">Identified Outcome:</span>{' '}
                      {detail.task_understanding || 'Pending analysis'}
                    </p>
                  </div>
                  {(detail.status === 'running' || detail.status === 'pending') && (
                    <button
                      onClick={() => handleCancel(detail.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap shrink-0"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      Cancel Task
                    </button>
                  )}
                </div>

                {/* Progress Bar */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Verified Step Progress
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {completedCount} / {steps.length} steps ({progressPct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 dark:bg-blue-500 transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                {detail.error_message && (
                  <div className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                    Error: {detail.error_message}
                  </div>
                )}

                {/* Steps & Dependencies */}
                <div className="space-y-3">
                  {steps.map((step) => {
                    const deps = JSON.parse(step.depends_on || '[]') as number[];
                    return (
                      <div
                        key={step.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex items-start justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                            <span className="font-mono text-xs text-slate-500">
                              #{step.step_index + 1}
                            </span>
                            <span>{step.title}</span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {step.description}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            <span>Tool: {step.tool_name || 'Reasoning'}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <GitBranch className="w-3 h-3" />
                              Depends on: {deps.length ? deps.map((d) => `#${d + 1}`).join(', ') : 'None'}
                            </span>
                            {step.duration_ms > 0 && (
                              <>
                                <span>·</span>
                                <span className="tabular-nums">{step.duration_ms}ms</span>
                              </>
                            )}
                          </div>
                          {step.error_message && (
                            <div className="text-xs text-red-600 dark:text-red-400 pt-1">
                              Step Error: {step.error_message}
                            </div>
                          )}
                        </div>
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium shrink-0">
                          {step.status === 'completed' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : step.status === 'failed' ? (
                            <XCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
                          ) : step.status === 'running' ? (
                            <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
                          ) : (
                            <Clock className="w-4 h-4 text-slate-400" />
                          )}
                          <span className="capitalize text-slate-700 dark:text-slate-300">{step.status}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
