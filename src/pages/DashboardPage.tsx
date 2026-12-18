import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, FileText, Play, XCircle } from 'lucide-react';
import { api } from '../api/client';
import type { DashboardMetrics, NavModule } from '../types';

export function DashboardPage({
  onNavigate,
  onSelectTask,
}: {
  onNavigate: (mod: NavModule) => void;
  onSelectTask: (taskId: string) => void;
}) {
  const [data, setData] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setError(null);
      const res = await api.getDashboard();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] animate-pulse"
            />
          ))}
        </div>
        <div className="h-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-xl border border-red-200 dark:border-red-900/50 bg-white dark:bg-[#0F172A] text-sm text-red-600 dark:text-red-400">
        {error || 'Dashboard data unavailable.'}
      </div>
    );
  }

  const metrics = [
    { label: 'Total Agent Tasks', value: String(data.total_tasks) },
    { label: 'Completed Tasks', value: String(data.completed_tasks) },
    { label: 'Failed Tasks', value: String(data.failed_tasks) },
    { label: 'Active Tasks', value: String(data.active_tasks) },
    { label: 'Tool Executions', value: String(data.tool_execution_count) },
    {
      label: 'Avg Execution Time',
      value: data.avg_execution_time_ms > 0 ? `${(data.avg_execution_time_ms / 1000).toFixed(2)}s` : '—',
    },
  ];

  const maxChartTotal = Math.max(1, ...data.completion_chart.map((d) => d.total));
  const maxToolTotal = Math.max(1, ...data.tool_usage_stats.map((t) => t.total));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Operations Overview
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Live SQLite telemetry across agent runs, tool invocations, and document workflows.
          </p>
        </div>
        <button
          onClick={() => onNavigate('workspace')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#0F172A] text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
        >
          <Play className="w-4 h-4" />
          Launch Agent Task
        </button>
      </div>

      {/* 6 KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {metrics.map((m) => (
          <div
            key={m.label}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              {m.label}
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {m.value}
            </div>
          </div>
        ))}
      </div>

      {/* Empty State when no tasks have been run yet */}
      {data.total_tasks === 0 && data.tool_execution_count === 0 ? (
        <div className="p-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-center">
          <FileText className="w-10 h-10 mx-auto text-slate-400 dark:text-slate-500" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
            No Agent Executions Recorded Yet
          </h2>
          <p className="mt-2 max-w-lg mx-auto text-sm text-slate-600 dark:text-slate-400">
            All metrics are computed strictly from real SQLite task and tool execution records. Run your first
            multi-step task in Agent Workspace or trigger a verification test in Evaluation Center.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              onClick={() => onNavigate('workspace')}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#0F172A] text-white dark:bg-blue-600 hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              Open Agent Workspace
            </button>
            <button
              onClick={() => onNavigate('evaluation')}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              Run Evaluation Suite
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Task Completion Chart */}
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Task Completion Trend
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Completed vs Failed by Day
              </span>
            </div>
            {data.completion_chart.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                No daily task series available yet.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-end gap-3 h-44 pt-4 border-b border-slate-200 dark:border-slate-800 pb-2">
                  {data.completion_chart.map((point) => {
                    const compH = Math.round((point.completed / maxChartTotal) * 100);
                    const failH = Math.round((point.failed / maxChartTotal) * 100);
                    return (
                      <div key={point.day} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                        <div className="w-full max-w-[36px] h-32 flex flex-col justify-end gap-0.5">
                          {point.failed > 0 && (
                            <div
                              style={{ height: `${Math.max(8, failH)}%` }}
                              className="w-full bg-red-500/80 rounded-t-sm"
                              title={`Failed: ${point.failed}`}
                            />
                          )}
                          {point.completed > 0 && (
                            <div
                              style={{ height: `${Math.max(10, compH)}%` }}
                              className="w-full bg-blue-600 dark:bg-blue-500 rounded-t-sm"
                              title={`Completed: ${point.completed}`}
                            />
                          )}
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                          {point.day.slice(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 dark:bg-blue-500" />
                    Completed
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-red-500/80" />
                    Failed
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Tool Usage Statistics */}
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Tool Usage Statistics
              </h2>
              <button
                onClick={() => onNavigate('tools')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                Inspect Registry
              </button>
            </div>
            {data.tool_usage_stats.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                No tool executions recorded yet.
              </div>
            ) : (
              <div className="space-y-3">
                {data.tool_usage_stats.map((tool) => {
                  const pct = Math.round((tool.total / maxToolTotal) * 100);
                  return (
                    <div key={tool.tool_name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                          {tool.tool_name}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {tool.total} runs · {tool.succeeded} ok · {Math.round(tool.avg_ms || 0)}ms avg
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-[#0F172A] dark:bg-blue-500 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Recent Activities & Conversations */}
      {(data.recent_activities.length > 0 || data.recent_conversations.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Recent Agent Activities
              </h2>
              <button
                onClick={() => onNavigate('history')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                All History <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.recent_activities.map((task) => (
                <button
                  key={task.id}
                  onClick={() => {
                    onSelectTask(task.id);
                    onNavigate('planner');
                  }}
                  className="w-full py-3 text-left flex items-start justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {task.user_request}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {task.id} · {task.selected_tools.length} tools · {(task.execution_time_ms / 1000).toFixed(2)}s
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium shrink-0 mt-0.5 text-slate-700 dark:text-slate-300">
                    {task.status === 'completed' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : task.status === 'failed' ? (
                      <XCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    )}
                    {task.status}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Recent Conversations
              </h2>
              <button
                onClick={() => onNavigate('workspace')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                Open Workspace <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {data.recent_conversations.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                No conversations started yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.recent_conversations.map((conv) => (
                  <button
                    key={conv.id}
                    onClick={() => onNavigate('workspace')}
                    className="w-full py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {conv.title}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {conv.message_count ?? 0} messages · {new Date(conv.updated_at).toLocaleString()}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
