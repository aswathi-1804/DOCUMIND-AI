import type {
  ConversationItem,
  DashboardMetrics,
  DocumentItem,
  EvaluationMetrics,
  GeneratedReportItem,
  HealthInfo,
  MemoryHistoryItem,
  MemoryItem,
  MessageItem,
  SavedNoteItem,
  TaskItem,
  ToolCatalogItem,
  WorkflowItem,
} from '../types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.detail || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getHealth: () => request<HealthInfo>('/api/health'),
  getDashboard: () => request<DashboardMetrics>('/api/dashboard/metrics'),

  getDocuments: () => request<{ documents: DocumentItem[] }>('/api/documents'),
  uploadDocument: (payload: { filename: string; mime_type: string; content_base64: string }) =>
    request<{ document: DocumentItem }>('/api/documents/upload', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteDocument: (id: string) => request<{ deleted: boolean }>(`/api/documents/${id}`, { method: 'DELETE' }),

  getConversations: () => request<{ conversations: ConversationItem[] }>('/api/conversations'),
  getConversation: (id: string) =>
    request<{ conversation: ConversationItem; messages: MessageItem[] }>(`/api/conversations/${id}`),
  deleteConversation: (id: string) =>
    request<{ deleted: boolean }>(`/api/conversations/${id}`, { method: 'DELETE' }),

  runAgent: (payload: {
    user_request: string;
    conversation_id?: string | null;
    document_ids?: string[];
    allowed_tools?: string[];
  }) =>
    request<{
      taskId: string;
      conversationId: string;
      status: TaskItem['status'];
      understanding?: string;
      finalResponse: string;
      selectedTools?: string[];
      traces?: TaskItem['tool_results'];
      executionTimeMs?: number;
      pendingApprovalPayload?: TaskItem['pending_approval_payload'];
    }>('/api/agent/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  cancelTask: (taskId: string) =>
    request<{ task_id: string; status: string }>(`/api/agent/cancel/${taskId}`, { method: 'POST' }),

  approveTask: (taskId: string, approved: boolean) =>
    request<{ taskId: string; status: string; finalResponse?: string; message?: string }>(
      `/api/agent/approve/${taskId}`,
      {
        method: 'POST',
        body: JSON.stringify({ approved }),
      }
    ),

  getTasks: () => request<{ tasks: TaskItem[] }>('/api/tasks'),
  getTask: (taskId: string) => request<TaskItem>(`/api/tasks/${taskId}`),

  getTools: () => request<{ tools: ToolCatalogItem[] }>('/api/agent/tools'),
  testTool: (toolName: string, args: Record<string, unknown>, confirmDestructive = false) =>
    request<{ ok: boolean; result?: unknown; error?: string; durationMs: number; requiresApproval?: boolean }>(
      `/api/agent/tools/${toolName}/test`,
      {
        method: 'POST',
        body: JSON.stringify({ arguments: args, confirm_destructive: confirmDestructive }),
      }
    ),

  getMemories: (type?: string, search?: string) => {
    const params = new URLSearchParams();
    if (type) params.set('type', type);
    if (search) params.set('search', search);
    const qs = params.toString();
    return request<{ memories: MemoryItem[]; history: MemoryHistoryItem[] }>(
      `/api/memory${qs ? `?${qs}` : ''}`
    );
  },
  createMemory: (payload: {
    memory_type: 'short_term' | 'long_term';
    category: string;
    key_label: string;
    content: string;
  }) =>
    request<{ memory: MemoryItem }>('/api/memory', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMemory: (id: string, payload: Partial<MemoryItem>) =>
    request<{ memory: MemoryItem }>(`/api/memory/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteMemory: (id: string) =>
    request<{ deleted: boolean }>(`/api/memory/${id}`, { method: 'DELETE' }),

  getNotes: () => request<{ notes: SavedNoteItem[] }>('/api/notes'),
  deleteNote: (id: string) => request<{ deleted: boolean }>(`/api/notes/${id}`, { method: 'DELETE' }),

  getReports: () => request<{ reports: GeneratedReportItem[] }>('/api/reports'),

  getWorkflows: () => request<{ workflows: WorkflowItem[] }>('/api/workflows'),
  createWorkflow: (payload: {
    name: string;
    description: string;
    trigger_type: 'manual' | 'on_upload';
    task_template: string;
    tools: string[];
    steps: Array<{ order: number; tool: string; action: string }>;
    output_format: string;
  }) =>
    request<{ id: string; created: boolean }>('/api/workflows', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  runWorkflow: (id: string, payload?: { input?: string; document_ids?: string[] }) =>
    request<{
      taskId: string;
      conversationId: string;
      status: string;
      finalResponse: string;
    }>(`/api/workflows/${id}/run`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),
  deleteWorkflow: (id: string) =>
    request<{ deleted: boolean }>(`/api/workflows/${id}`, { method: 'DELETE' }),

  getEvaluationMetrics: () => request<EvaluationMetrics>('/api/evaluation/metrics'),
  runEvaluationSuite: (caseIds?: string[]) =>
    request<{ runs: EvaluationMetrics['recent_runs']; metrics: EvaluationMetrics }>('/api/evaluation/run', {
      method: 'POST',
      body: JSON.stringify({ case_ids: caseIds }),
    }),
};
