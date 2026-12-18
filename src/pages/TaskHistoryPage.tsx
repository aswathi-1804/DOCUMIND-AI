import { useEffect, useState } from 'react';
import { Download, FileText, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import type { GeneratedReportItem, NavModule, SavedNoteItem, TaskItem } from '../types';

export function TaskHistoryPage({
  onInspectTask,
}: {
  onInspectTask: (taskId: string, dest: NavModule) => void;
}) {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [notes, setNotes] = useState<SavedNoteItem[]>([]);
  const [reports, setReports] = useState<GeneratedReportItem[]>([]);
  const [tab, setTab] = useState<'tasks' | 'reports' | 'notes'>('tasks');

  const load = async () => {
    const [tRes, nRes, rRes] = await Promise.all([api.getTasks(), api.getNotes(), api.getReports()]);
    setTasks(tRes.tasks);
    setNotes(nRes.notes);
    setReports(rRes.reports);
  };

  useEffect(() => {
    load();
  }, []);

  const handleDeleteNote = async (id: string) => {
    await api.deleteNote(id);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Task History, Notes & Deliverables
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Browse completed agent workflows, generated PDF/DOCX reports, and saved SQLite research notes.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
          {(['tasks', 'reports', 'notes'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === t
                  ? 'bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t === 'tasks'
                ? `Tasks (${tasks.length})`
                : t === 'reports'
                  ? `Reports (${reports.length})`
                  : `Saved Notes (${notes.length})`}
            </button>
          ))}
        </div>
      </div>

      {tab === 'tasks' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
          {tasks.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No historical tasks recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-3 px-4 font-medium">Task ID</th>
                    <th className="py-3 px-4 font-medium">Request</th>
                    <th className="py-3 px-4 font-medium">Tools Used</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Duration</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tasks.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">{t.id}</td>
                      <td className="py-3 px-4 text-slate-900 dark:text-slate-100 max-w-md truncate">
                        {t.user_request}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400">
                        {t.selected_tools.join(', ') || '—'}
                      </td>
                      <td className="py-3 px-4 font-medium capitalize text-slate-800 dark:text-slate-200">
                        {t.status}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {t.execution_time_ms}ms
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        <button
                          onClick={() => onInspectTask(t.id, 'planner')}
                          className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                        >
                          Plan
                        </button>
                        <button
                          onClick={() => onInspectTask(t.id, 'workspace')}
                          className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                        >
                          Trace
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reports.length === 0 ? (
            <div className="md:col-span-2 p-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-center text-sm text-slate-500 dark:text-slate-400">
              No reports generated yet. Ask the agent to compare papers or generate a report.
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {rep.report_type.toUpperCase()} · {rep.format.toUpperCase()} ·{' '}
                    {new Date(rep.created_at).toLocaleString()}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    {rep.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3">{rep.summary}</p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] font-mono text-slate-500 truncate">{rep.file_name}</span>
                  <a
                    href={`/api/reports/${rep.id}/download`}
                    download={rep.file_name}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0F172A] text-white dark:bg-blue-600 hover:opacity-90 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download {rep.format.toUpperCase()}
                  </a>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'notes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {notes.length === 0 ? (
            <div className="md:col-span-2 p-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-center text-sm text-slate-500 dark:text-slate-400">
              No saved notes yet.
            </div>
          ) : (
            notes.map((n) => (
              <div
                key={n.id}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{n.title}</h3>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {n.id} · {new Date(n.updated_at).toLocaleString()}
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteNote(n.id)}
                    className="text-slate-400 hover:text-red-500 p-1"
                    title="Delete note"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {n.content}
                </p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
