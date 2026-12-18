import { useEffect, useState } from 'react';
import { CheckCircle2, Moon, ShieldCheck, Sun, XCircle } from 'lucide-react';
import { api } from '../api/client';
import type { HealthInfo } from '../types';

export function SettingsPage({
  theme,
  onToggleTheme,
}: {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}) {
  const [health, setHealth] = useState<HealthInfo | null>(null);

  useEffect(() => {
    api.getHealth().then(setHealth).catch(() => {});
  }, []);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Platform Settings & Guardrails
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Inspect active server configuration, execution limits, and interface preferences. API keys remain strictly server-side.
        </p>
      </div>

      {/* Appearance */}
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Interface Theme</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Switch between Deep Navy dark mode and crisp white light mode.
          </p>
        </div>
        <button
          onClick={onToggleTheme}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          {theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        </button>
      </div>

      {/* Backend Runtime & AI Configuration */}
      {health && (
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Backend Runtime & Gemini Configuration
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Gemini API Connection</div>
              <div className="mt-1 font-semibold inline-flex items-center gap-1.5 text-slate-900 dark:text-white">
                {health.gemini_configured ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Configured via Server Environment
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    Setup Required (GEMINI_API_KEY)
                  </>
                )}
              </div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Active Reasoning Model</div>
              <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-white">
                {health.gemini_model}
              </div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Embedding Model</div>
              <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-white">
                {health.embedding_model}
              </div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Persistence Engine</div>
              <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-white">
                SQLite · {health.documents_indexed} documents indexed
              </div>
            </div>
          </div>

          <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 pt-2">
            Enforced Execution Limits & Safety Controls
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Max Iterations</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                {health.limits.maxIterations}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Max Tool Calls</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                {health.limits.maxToolCalls}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Tool Timeout</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                {health.limits.toolTimeoutMs / 1000}s
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Task Timeout</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                {health.limits.taskTimeoutMs / 1000}s
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Safety Policy Summary */}
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          Verified Security & Agent Guardrails
        </div>
        <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5 list-disc pl-5 pt-1">
          <li>All tool arguments validated strictly against backend Zod / Pydantic schemas before execution.</li>
          <li>Calculator uses an isolated recursive-descent AST parser with zero eval() or arbitrary code execution.</li>
          <li>Retrieved document chunks are wrapped in untrusted content delimiters to mitigate prompt injection.</li>
          <li>Destructive actions such as note deletion pause execution and require explicit user confirmation.</li>
          <li>Parameterized SQLite queries enforce user ownership across tasks, notes, memories, and reports.</li>
        </ul>
      </div>
    </div>
  );
}
