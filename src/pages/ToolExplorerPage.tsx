import { useEffect, useState } from 'react';
import { CheckCircle2, Play, Wrench, XCircle } from 'lucide-react';
import { api } from '../api/client';
import type { ToolCatalogItem } from '../types';

const DEFAULT_TEST_ARGS: Record<string, string> = {
  document_search: JSON.stringify({ query: 'methodology experimental results', top_k: 3 }, null, 2),
  document_summarizer: JSON.stringify({ document_id: 'Paper_1', mode: 'short' }, null, 2),
  calculator: JSON.stringify({ expression: '(91.8 - 71.2) / 71.2 * 100' }, null, 2),
  save_notes: JSON.stringify({ action: 'list' }, null, 2),
  report_generator: JSON.stringify(
    {
      title: 'Tool Explorer Test Report',
      report_type: 'summary',
      summary: 'Direct verification test from the DocuMind Agent Tool Explorer.',
      sections: [{ heading: 'Verification', body: 'PDF and DOCX generation pipeline verified.' }],
      export_formats: ['pdf', 'docx'],
    },
    null,
    2
  ),
  web_search: JSON.stringify({ query: 'long context sparse attention benchmarks 2025', max_results: 3 }, null, 2),
};

export function ToolExplorerPage() {
  const [tools, setTools] = useState<ToolCatalogItem[]>([]);
  const [selectedName, setSelectedName] = useState<string>('document_search');
  const [argsJson, setArgsJson] = useState<string>(DEFAULT_TEST_ARGS.document_search);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const load = async () => {
    const res = await api.getTools();
    setTools(res.tools);
  };

  useEffect(() => {
    load();
  }, []);

  const activeTool = tools.find((t) => t.name === selectedName) || tools[0];

  const handleSelectTool = (name: string) => {
    setSelectedName(name);
    setArgsJson(DEFAULT_TEST_ARGS[name] || '{}');
    setTestResult(null);
  };

  const handleRunTest = async () => {
    if (!activeTool) return;
    setRunning(true);
    setTestResult(null);
    try {
      const parsed = JSON.parse(argsJson) as Record<string, unknown>;
      const res = await api.testTool(activeTool.name, parsed);
      setTestResult(JSON.stringify(res, null, 2));
      await load();
    } catch (err) {
      setTestResult(JSON.stringify({ error: err instanceof Error ? err.message : 'Test failed' }, null, 2));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Backend Tool Registry & Explorer
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Inspect schema contracts, connection readiness, execution history, and test registered backend tools directly.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Tool List */}
        <div className="lg:col-span-4 space-y-3">
          {tools.map((tool) => (
            <button
              key={tool.name}
              onClick={() => handleSelectTool(tool.name)}
              className={`w-full text-left p-4 rounded-xl border transition-colors ${
                activeTool?.name === tool.name
                  ? 'border-blue-500/60 bg-blue-50/70 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tool.display_name}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium">
                  {tool.status === 'connected' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  )}
                  <span className="text-slate-700 dark:text-slate-300">
                    {tool.status === 'connected' ? 'Connected' : 'Setup Required'}
                  </span>
                </span>
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1">
                {tool.name} · {tool.category}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-2">
                {tool.stats.total_runs} runs · {tool.stats.success_count} ok · {tool.stats.failure_count} failed
              </div>
            </button>
          ))}
        </div>

        {/* Selected Tool Details + Direct Tester */}
        {activeTool && (
          <div className="lg:col-span-8 space-y-6">
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      {activeTool.display_name}
                    </h2>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    {activeTool.description}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Input Parameter Schema
                  </div>
                  <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto max-h-56">
                    {JSON.stringify(activeTool.parameters, null, 2)}
                  </pre>
                </div>
                <div className="space-y-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Output Format
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 font-mono text-[11px] text-slate-700 dark:text-slate-300 break-words">
                      {activeTool.output_format}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Run Direct Backend Test
                    </div>
                    <textarea
                      rows={5}
                      value={argsJson}
                      onChange={(e) => setArgsJson(e.target.value)}
                      className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs text-slate-900 dark:text-slate-100"
                    />
                    <button
                      onClick={handleRunTest}
                      disabled={running}
                      className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F172A] text-white dark:bg-blue-600 hover:opacity-90 disabled:opacity-50"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {running ? 'Executing...' : `Test ${activeTool.name}`}
                    </button>
                  </div>
                </div>
              </div>

              {testResult && (
                <div>
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Live Execution Output
                  </div>
                  <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto max-h-60">
                    {testResult}
                  </pre>
                </div>
              )}
            </div>

            {/* Execution History */}
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Recent Tool Execution History
              </h3>
              {activeTool.history.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                  No executions recorded for {activeTool.name} yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Execution ID</th>
                        <th className="py-2 pr-3 font-medium">Status</th>
                        <th className="py-2 pr-3 font-medium">Duration</th>
                        <th className="py-2 pr-3 font-medium">Arguments</th>
                        <th className="py-2 font-medium">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {activeTool.history.map((h) => (
                        <tr key={h.id}>
                          <td className="py-2.5 pr-3 font-mono text-slate-800 dark:text-slate-200">
                            {h.id}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-slate-700 dark:text-slate-300">
                            {h.status}
                          </td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {h.duration_ms}ms
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 max-w-xs truncate">
                            {h.arguments_json}
                          </td>
                          <td className="py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {new Date(h.created_at).toLocaleTimeString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
