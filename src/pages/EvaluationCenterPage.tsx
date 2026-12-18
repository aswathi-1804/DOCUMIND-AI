import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Play, ShieldAlert, XCircle } from 'lucide-react';
import { api } from '../api/client';
import type { EvaluationMetrics } from '../types';

export function EvaluationCenterPage() {
  const [metrics, setMetrics] = useState<EvaluationMetrics | null>(null);
  const [runningSuite, setRunningSuite] = useState(false);
  const [runningCaseId, setRunningCaseId] = useState<string | null>(null);

  const load = async () => {
    const res = await api.getEvaluationMetrics();
    setMetrics(res);
  };

  useEffect(() => {
    load();
  }, []);

  const handleRunAll = async () => {
    setRunningSuite(true);
    try {
      const res = await api.runEvaluationSuite();
      setMetrics(res.metrics);
    } finally {
      setRunningSuite(false);
    }
  };

  const handleRunSingle = async (caseId: string) => {
    setRunningCaseId(caseId);
    try {
      const res = await api.runEvaluationSuite([caseId]);
      setMetrics(res.metrics);
    } finally {
      setRunningCaseId(null);
    }
  };

  if (!metrics) {
    return (
      <div className="h-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] animate-pulse" />
    );
  }

  const fmtPct = (val: number | null) => (val === null ? '—' : `${val}%`);

  const kpis = [
    { label: 'Tool Selection Accuracy', value: fmtPct(metrics.tool_selection_accuracy) },
    { label: 'Task Completion Rate', value: fmtPct(metrics.task_completion_rate) },
    { label: 'Tool Success Rate', value: fmtPct(metrics.tool_execution_success_rate) },
    {
      label: 'Avg Execution Time',
      value:
        metrics.average_execution_time_ms === null
          ? '—'
          : `${(metrics.average_execution_time_ms / 1000).toFixed(2)}s`,
    },
    { label: 'Memory Retrieval Accuracy', value: fmtPct(metrics.memory_retrieval_accuracy) },
    { label: 'Multi-Step Workflow Success', value: fmtPct(metrics.multi_step_workflow_success_rate) },
    { label: 'Error Rate', value: fmtPct(metrics.error_rate) },
    { label: 'Safety Pass Rate', value: fmtPct(metrics.safety_pass_rate) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Evaluation Center
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            All metrics are computed strictly from real SQLite task, tool, and test-runner records. Zero fabricated scores.
          </p>
        </div>
        <button
          onClick={handleRunAll}
          disabled={runningSuite || runningCaseId !== null}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F172A] text-white dark:bg-blue-600 hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {runningSuite ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Running 8 Test Cases...
            </>
          ) : (
            <>
              <Play className="w-4 h-4" />
              Run Full Evaluation Suite
            </>
          )}
        </button>
      </div>

      {/* 8 Real Evaluation Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">{k.label}</div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {k.value}
            </div>
          </div>
        ))}
      </div>

      {/* 8 Test Runner Cases */}
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Automated Verification Test Suite (8 Benchmark Cases)
        </h2>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {metrics.cases.map((c) => {
            const lastRun = metrics.recent_runs.find((r) => r.case_id === c.id);
            return (
              <div
                key={c.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    {c.isSafetyTest && <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
                    <span>{c.name}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{c.description}</p>
                  {lastRun && (
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      Last Run: {lastRun.details} ({lastRun.duration_ms}ms)
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {lastRun && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium">
                      {lastRun.passed === 1 ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          <span className="text-emerald-700 dark:text-emerald-400">Passed</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
                          <span className="text-red-700 dark:text-red-400">Failed</span>
                        </>
                      )}
                    </span>
                  )}
                  <button
                    onClick={() => handleRunSingle(c.id)}
                    disabled={runningSuite || runningCaseId !== null}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    {runningCaseId === c.id ? 'Running...' : 'Run Test'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
