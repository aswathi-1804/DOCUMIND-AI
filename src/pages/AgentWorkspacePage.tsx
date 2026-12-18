import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertTriangle,
  Check,
  Copy,
  FileText,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../api/client';
import type { ConversationItem, DocumentItem, MessageItem, TaskItem } from '../types';

const EXAMPLE_PROMPT =
  'Compare my two uploaded research papers, summarize their methodologies, identify research gaps and generate a comparison report.';

export function AgentWorkspacePage({
  initialTaskId,
  onTaskUpdated,
}: {
  initialTaskId?: string | null;
  onTaskUpdated?: (taskId: string) => void;
}) {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [activeTask, setActiveTask] = useState<TaskItem | null>(null);

  const [prompt, setPrompt] = useState('');
  const [running, setRunning] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadLibraryAndHistory = async () => {
    try {
      const [docsRes, convsRes] = await Promise.all([api.getDocuments(), api.getConversations()]);
      setDocuments(docsRes.documents);
      if (selectedDocIds.length === 0 && docsRes.documents.length > 0) {
        setSelectedDocIds(docsRes.documents.slice(0, 2).map((d) => d.id));
      }
      setConversations(convsRes.conversations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workspace data.');
    }
  };

  useEffect(() => {
    loadLibraryAndHistory();
  }, []);

  useEffect(() => {
    if (initialTaskId) {
      api
        .getTask(initialTaskId)
        .then((t) => setActiveTask(t))
        .catch(() => {});
    }
  }, [initialTaskId]);

  const openConversation = async (convId: string) => {
    try {
      setError(null);
      const res = await api.getConversation(convId);
      setActiveConvId(convId);
      setMessages(res.messages);
      const lastTaskMsg = [...res.messages].reverse().find((m) => m.task_id);
      if (lastTaskMsg?.task_id) {
        const t = await api.getTask(lastTaskMsg.task_id);
        setActiveTask(t);
      } else {
        setActiveTask(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load conversation.');
    }
  };

  const handleNewConversation = () => {
    setActiveConvId(null);
    setMessages([]);
    setActiveTask(null);
    setError(null);
  };

  const handleUploadFile = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64 = btoa(binary);
      const res = await api.uploadDocument({
        filename: file.name,
        mime_type: file.type || 'text/plain',
        content_base64: base64,
      });
      await loadLibraryAndHistory();
      setSelectedDocIds((prev) => [...prev, res.document.id]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDocument = async (id: string) => {
    try {
      await api.deleteDocument(id);
      setSelectedDocIds((prev) => prev.filter((d) => d !== id));
      await loadLibraryAndHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete document.');
    }
  };

  const toggleDoc = (id: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleRunTask = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? prompt).trim();
    if (!text || running) return;

    setRunning(true);
    setError(null);
    if (!overridePrompt) setPrompt('');

    const optimisticMsg: MessageItem = {
      id: `temp_${Date.now()}`,
      conversation_id: activeConvId || 'pending',
      role: 'user',
      content: text,
      task_id: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const res = await api.runAgent({
        user_request: text,
        conversation_id: activeConvId,
        document_ids: selectedDocIds,
      });

      setActiveConvId(res.conversationId);
      onTaskUpdated?.(res.taskId);

      const [convRes, taskDetails, convList] = await Promise.all([
        api.getConversation(res.conversationId),
        api.getTask(res.taskId),
        api.getConversations(),
      ]);

      setMessages(convRes.messages);
      setActiveTask(taskDetails);
      setConversations(convList.conversations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Agent execution error.');
    } finally {
      setRunning(false);
    }
  };

  const handleCancelActiveTask = async () => {
    if (!activeTask) return;
    try {
      await api.cancelTask(activeTask.id);
      const updated = await api.getTask(activeTask.id);
      setActiveTask(updated);
      setRunning(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel task.');
    }
  };

  const handleApprovalDecision = async (approved: boolean) => {
    if (!activeTask) return;
    setRunning(true);
    try {
      const res = await api.approveTask(activeTask.id, approved);
      const updated = await api.getTask(res.taskId || activeTask.id);
      setActiveTask(updated);
      if (activeConvId) {
        const convRes = await api.getConversation(activeConvId);
        setMessages(convRes.messages);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval submission failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 min-h-[calc(100vh-8.5rem)]">
      {/* Left Rail: Conversations + Preserved DocuMind RAG Library */}
      <div className="xl:col-span-3 flex flex-col gap-4">
        {/* Document Library & Upload */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Document Knowledge Base
            </h2>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#0F172A] text-white dark:bg-blue-600 hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              Upload
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.csv,.json,.pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUploadFile(f);
                e.target.value = '';
              }}
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select documents to include in RAG retrieval and agent analysis.
          </p>
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {documents.map((doc) => {
              const checked = selectedDocIds.includes(doc.id);
              return (
                <div
                  key={doc.id}
                  className={`p-2.5 rounded-lg border text-xs transition-colors flex items-start gap-2.5 ${
                    checked
                      ? 'border-blue-500/60 bg-blue-50/60 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleDoc(doc.id)}
                    aria-label={`Select ${doc.filename}`}
                    className="mt-0.5 rounded border-slate-300 dark:border-slate-700"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {doc.filename}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                      {doc.page_count}p · {doc.chunk_count} chunks · {doc.embedding_model}
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteDocument(doc.id)}
                    title="Delete document"
                    className="text-slate-400 hover:text-red-500 p-0.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Conversations */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex-1 flex flex-col gap-3 min-h-[220px]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Conversations
            </h2>
            <button
              onClick={handleNewConversation}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              New Chat
            </button>
          </div>
          <div className="space-y-1.5 overflow-y-auto flex-1">
            {conversations.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                Start a conversation below to record agent sessions.
              </p>
            ) : (
              conversations.map((conv) => (
                <button
                  key={conv.id}
                  onClick={() => openConversation(conv.id)}
                  className={`w-full text-left p-2.5 rounded-lg text-xs transition-colors ${
                    activeConvId === conv.id
                      ? 'bg-slate-900 text-white dark:bg-blue-600/20 dark:text-blue-200 border border-blue-500/40'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="font-medium truncate">{conv.title}</div>
                  <div className="text-[11px] opacity-70 font-mono mt-0.5">
                    {new Date(conv.updated_at).toLocaleDateString()}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Center: Conversational Agent Thread & Input */}
      <div className="xl:col-span-5 flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Agent Conversation
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {selectedDocIds.length} document{selectedDocIds.length === 1 ? '' : 's'} attached · Multi-step tool execution
            </p>
          </div>
          {running && activeTask && (
            <button
              onClick={handleCancelActiveTask}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop Task
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 max-h-[540px]">
          {messages.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-4">
              <FileText className="w-9 h-9 mx-auto text-blue-600 dark:text-blue-400" />
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Autonomous Document Intelligence
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  Assign a multi-step research, comparison, calculation, or report generation task. Every tool call is validated and traced on the right.
                </p>
              </div>
              <button
                onClick={() => setPrompt(EXAMPLE_PROMPT)}
                className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 hover:border-blue-500/60 transition-colors max-w-md mx-auto block"
              >
                <div className="text-xs font-semibold text-blue-600 dark:text-blue-400 mb-1">
                  Try Benchmark Multi-Step Task
                </div>
                <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  “{EXAMPLE_PROMPT}”
                </div>
              </button>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`p-3.5 rounded-xl border text-sm ${
                  msg.role === 'user'
                    ? 'bg-slate-900 text-white border-slate-800 ml-8 dark:bg-blue-600/15 dark:border-blue-500/30 dark:text-slate-100'
                    : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 mr-4 text-slate-800 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5 text-xs opacity-75">
                  <span className="font-medium">
                    {msg.role === 'user' ? 'User Request' : 'DocuMind Agent'}
                  </span>
                  {msg.role === 'assistant' && (
                    <button
                      onClick={() => handleCopy(msg.id, msg.content)}
                      className="inline-flex items-center gap-1 hover:opacity-100"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  )}
                </div>
                <div className="prose prose-sm dark:prose-invert max-w-none break-words">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                </div>
              </div>
            ))
          )}

          {running && (
            <div className="flex items-center gap-2.5 p-3 rounded-lg border border-blue-200 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 text-xs text-blue-700 dark:text-blue-300">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              Executing Gemini Function Calling workflow and validating tool outputs...
            </div>
          )}

          {activeTask?.status === 'awaiting_approval' && activeTask.pending_approval_payload && (
            <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 space-y-3">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Confirmation Required for Sensitive Operation
                  </h4>
                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">
                    {activeTask.pending_approval_payload.reason}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleApprovalDecision(true)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-amber-600 text-white hover:bg-amber-500"
                >
                  Approve and Continue
                </button>
                <button
                  onClick={() => handleApprovalDecision(false)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Reject
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleRunTask();
          }}
          className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40"
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleRunTask();
                }
              }}
              placeholder="Instruct DocuMind Agent (e.g., Compare my uploaded papers, summarize methodologies, save notes, or generate a report)..."
              className="flex-1 resize-none rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={running || !prompt.trim()}
              className="px-4 py-2.5 rounded-lg bg-[#0F172A] text-white dark:bg-blue-600 hover:opacity-90 disabled:opacity-40 text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              Run
            </button>
          </div>
        </form>
      </div>

      {/* Right Rail: 8-Stage Execution Inspector */}
      <div className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Agent Execution Inspector
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {activeTask ? `${activeTask.id} · ${activeTask.status}` : 'Awaiting task execution'}
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 max-h-[620px]">
          {!activeTask ? (
            <div className="py-16 text-center text-xs text-slate-500 dark:text-slate-400">
              Run an agent task to inspect all 8 execution stages: Task received, Understanding, Execution plan, Tool selection, Arguments, Results, Next action, and Final response.
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <InspectorStage index="01" title="Task Received" content={activeTask.user_request} />
              <InspectorStage
                index="02"
                title="Task Understanding"
                content={activeTask.task_understanding || 'Analyzing intent...'}
              />
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
                <div className="font-semibold text-slate-900 dark:text-white mb-1.5">
                  03. Execution Plan
                </div>
                <ol className="space-y-1.5 text-slate-700 dark:text-slate-300">
                  {activeTask.execution_plan.map((step, i) => (
                    <li key={i} className="flex items-start justify-between gap-2">
                      <span>
                        {i + 1}. {step.title}
                      </span>
                      {step.tool_name && (
                        <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400 shrink-0">
                          {step.tool_name}
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </div>

              {/* Tool Iterations: Stages 4, 5, 6, 7 */}
              {activeTask.tool_results.length > 0 ? (
                activeTask.tool_results.map((trace, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        04. Selected Tool (Pass {trace.iteration}):{' '}
                        <span className="font-mono text-blue-600 dark:text-blue-400">{trace.tool_name}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-500">
                        {trace.status} · {trace.duration_ms}ms
                      </span>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        05. Tool Arguments
                      </div>
                      <pre className="p-2 rounded bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto">
                        {JSON.stringify(trace.arguments, null, 2)}
                      </pre>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        06. Tool Execution Result
                      </div>
                      <pre className="p-2 rounded bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto max-h-40">
                        {JSON.stringify(trace.result, null, 2)}
                      </pre>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400">
                      <span className="font-medium text-slate-800 dark:text-slate-200">07. Next Action:</span>{' '}
                      {trace.next_action}
                    </div>
                  </div>
                ))
              ) : (
                <InspectorStage
                  index="04–07"
                  title="Tool Execution Trace"
                  content="No external tools invoked for this turn."
                />
              )}

              <InspectorStage
                index="08"
                title="Final Response"
                content={
                  activeTask.final_response
                    ? `${activeTask.final_response.slice(0, 320)}${activeTask.final_response.length > 320 ? '...' : ''}`
                    : activeTask.error_message || 'Pending completion...'
                }
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function InspectorStage({ index, title, content }: { index: string; title: string; content: string }) {
  return (
    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
      <div className="font-semibold text-slate-900 dark:text-white mb-1">
        {index}. {title}
      </div>
      <div className="text-slate-700 dark:text-slate-300 leading-relaxed break-words">{content}</div>
    </div>
  );
}
