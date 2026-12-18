import { useEffect, useState } from 'react';
import { AlertCircle, Loader2, Play, Plus, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import type { DocumentItem, NavModule, WorkflowItem } from '../types';

const ALL_TOOL_NAMES = [
  'document_search',
  'document_summarizer',
  'calculator',
  'save_notes',
  'report_generator',
  'web_search',
];

export function AutomationStudioPage({
  onOpenTask,
}: {
  onOpenTask: (taskId: string, dest: NavModule) => void;
}) {
  const [workflows, setWorkflows] = useState<WorkflowItem[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [runResult, setRunResult] = useState<{ taskId: string; status: string; finalResponse: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showBuilder, setShowBuilder] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [taskTemplate, setTaskTemplate] = useState('');
  const [selectedTools, setSelectedTools] = useState<string[]>(['document_search', 'document_summarizer']);
  const [outputFormat, setOutputFormat] = useState('markdown');

  const load = async () => {
    const [wfRes, docRes] = await Promise.all([api.getWorkflows(), api.getDocuments()]);
    setWorkflows(wfRes.workflows);
    setDocuments(docRes.documents);
  };

  useEffect(() => {
    load();
  }, []);

  const handleRunWorkflow = async (wf: WorkflowItem) => {
    if (!wf.executable) return;
    setRunningId(wf.id);
    setError(null);
    setRunResult(null);
    try {
      const res = await api.runWorkflow(wf.id, {
        document_ids: documents.slice(0, 2).map((d) => d.id),
      });
      setRunResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Workflow execution failed.');
    } finally {
      setRunningId(null);
    }
  };

  const handleCreateWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !taskTemplate.trim() || selectedTools.length === 0) return;
    await api.createWorkflow({
      name,
      description: description || taskTemplate,
      trigger_type: 'manual',
      task_template: taskTemplate,
      tools: selectedTools,
      steps: selectedTools.map((tool, idx) => ({
        order: idx + 1,
        tool,
        action: `Execute ${tool}`,
      })),
      output_format: outputFormat,
    });
    setName('');
    setDescription('');
    setTaskTemplate('');
    setShowBuilder(false);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Automation Studio
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Configure and execute multi-step document workflows. Only workflows whose tools are connected are executable.
          </p>
        </div>
        <button
          onClick={() => setShowBuilder((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F172A] text-white dark:bg-blue-600 hover:opacity-90 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {showBuilder ? 'Close Builder' : 'New Workflow'}
        </button>
      </div>

      {showBuilder && (
        <form
          onSubmit={handleCreateWorkflow}
          className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-4"
        >
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Create Reusable Workflow
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              placeholder="Workflow name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
            <select
              value={outputFormat}
              onChange={(e) => setOutputFormat(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="markdown">Markdown Response</option>
              <option value="note">Saved SQLite Note</option>
              <option value="pdf_and_docx">PDF & DOCX Report</option>
            </select>
          </div>
          <input
            type="text"
            placeholder="Short description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
          />
          <textarea
            rows={3}
            placeholder="Task prompt template executed by the agent..."
            value={taskTemplate}
            onChange={(e) => setTaskTemplate(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
          />
          <div>
            <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
              Allowed Workflow Tools
            </div>
            <div className="flex flex-wrap gap-2">
              {ALL_TOOL_NAMES.map((tool) => {
                const active = selectedTools.includes(tool);
                return (
                  <button
                    key={tool}
                    type="button"
                    onClick={() =>
                      setSelectedTools((prev) =>
                        prev.includes(tool) ? prev.filter((x) => x !== tool) : [...prev, tool]
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                      active
                        ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tool}
                  </button>
                );
              })}
            </div>
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
          >
            Save Workflow Definition
          </button>
        </form>
      )}

      {error && (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {runResult && (
        <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/20 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono font-semibold text-blue-700 dark:text-blue-300">
              Workflow Completed · {runResult.taskId} ({runResult.status})
            </span>
            <button
              onClick={() => onOpenTask(runResult.taskId, 'workspace')}
              className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
            >
              Inspect Full Trace
            </button>
          </div>
          <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
            {runResult.finalResponse.slice(0, 500)}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {workflows.map((wf) => (
          <div
            key={wf.id}
            className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">{wf.name}</h3>
                {wf.is_builtin === 0 && (
                  <button
                    onClick={async () => {
                      await api.deleteWorkflow(wf.id);
                      await load();
                    }}
                    className="text-slate-400 hover:text-red-500 p-1"
                    title="Delete workflow"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">{wf.description}</p>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Trigger: {wf.trigger_type} · Output: {wf.output_format} · Tools: {wf.tools.join(', ')}
              </div>
              <ol className="pt-2 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                {wf.steps.map((s) => (
                  <li key={s.order}>
                    {s.order}. <span className="font-mono text-blue-600 dark:text-blue-400">{s.tool}</span> —{' '}
                    {s.action}
                  </li>
                ))}
              </ol>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              {!wf.executable ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Setup required: {wf.missing_tools.join(', ')}
                </span>
              ) : (
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  Ready to execute
                </span>
              )}
              <button
                onClick={() => handleRunWorkflow(wf)}
                disabled={!wf.executable || runningId !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#0F172A] text-white dark:bg-blue-600 hover:opacity-90 disabled:opacity-40 whitespace-nowrap"
              >
                {runningId === wf.id ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Running...
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    Run Workflow
                  </>
                )}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
