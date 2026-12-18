import { useEffect, useState } from 'react';
import { Edit2, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import type { MemoryHistoryItem, MemoryItem } from '../types';

export function MemoryCenterPage() {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [history, setHistory] = useState<MemoryHistoryItem[]>([]);
  const [tab, setTab] = useState<'all' | 'long_term' | 'short_term'>('all');
  const [search, setSearch] = useState('');

  const [keyLabel, setKeyLabel] = useState('');
  const [category, setCategory] = useState('preference');
  const [content, setContent] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  const load = async () => {
    const res = await api.getMemories(tab === 'all' ? undefined : tab, search || undefined);
    setMemories(res.memories);
    setHistory(res.history);
  };

  useEffect(() => {
    load();
  }, [tab, search]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyLabel.trim() || !content.trim()) return;
    if (editingId) {
      await api.updateMemory(editingId, {
        key_label: keyLabel,
        category,
        content,
      });
      setEditingId(null);
    } else {
      await api.createMemory({
        memory_type: 'long_term',
        category,
        key_label: keyLabel,
        content,
      });
    }
    setKeyLabel('');
    setContent('');
    await load();
  };

  const handleEdit = (m: MemoryItem) => {
    setEditingId(m.id);
    setKeyLabel(m.key_label);
    setCategory(m.category);
    setContent(m.content);
  };

  const handleDelete = async (id: string) => {
    await api.deleteMemory(id);
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Persistent Memory Center
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Inspect short-term task context and manage user-approved long-term memories stored in SQLite. Conversations are never auto-promoted without explicit control.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Create / Edit Approved Long-Term Memory */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-4 h-fit"
        >
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {editingId ? 'Edit Stored Memory' : 'Save Approved Long-Term Memory'}
          </h2>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="preference">User Preference</option>
              <option value="fact">Approved Fact</option>
              <option value="instruction">Saved Instruction</option>
              <option value="domain">Reusable Domain Context</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Memory Label
            </label>
            <input
              type="text"
              value={keyLabel}
              onChange={(e) => setKeyLabel(e.target.value)}
              placeholder="e.g., Report Citation Standard"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Memory Content
            </label>
            <textarea
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="e.g., Always include methodology comparisons and page references in generated reports."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F172A] text-white dark:bg-blue-600 hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" />
              {editingId ? 'Update Memory' : 'Save Memory'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setKeyLabel('');
                  setContent('');
                }}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        {/* Memory List + Audit History */}
        <div className="lg:col-span-8 space-y-6">
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
                {(['all', 'long_term', 'short_term'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      tab === t
                        ? 'bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {t === 'all' ? 'All Memories' : t === 'long_term' ? 'Long-Term' : 'Short-Term'}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search stored memory..."
                  className="pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {memories.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
                No matching memories stored yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {memories.map((m) => (
                  <div key={m.id} className="py-3 flex items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {m.key_label}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {m.content}
                      </p>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {m.memory_type === 'long_term' ? 'Long-Term' : 'Short-Term'} · {m.category} · Updated{' '}
                        {new Date(m.updated_at).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleEdit(m)}
                        title="Edit memory"
                        className="p-1.5 text-slate-400 hover:text-blue-500"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(m.id)}
                        title="Delete memory"
                        className="p-1.5 text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Memory Audit History
            </h3>
            {history.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                No memory mutations logged yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto text-xs">
                {history.slice(0, 15).map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                  >
                    <span className="font-mono text-slate-700 dark:text-slate-300 truncate">
                      {h.action.toUpperCase()} · {h.memory_id} · {h.new_content || h.previous_content}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(h.created_at).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
