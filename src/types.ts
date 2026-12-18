export type NavModule =
  | 'dashboard'
  | 'workspace'
  | 'planner'
  | 'tools'
  | 'monitor'
  | 'memory'
  | 'history'
  | 'automation'
  | 'evaluation'
  | 'settings';

export interface HealthInfo {
  status: string;
  service: string;
  gemini_configured: boolean;
  gemini_model: string;
  embedding_model: string;
  database: string;
  documents_indexed: number;
  limits: {
    maxIterations: number;
    maxToolCalls: number;
    taskTimeoutMs: number;
    toolTimeoutMs: number;
    maxFileSizeBytes: number;
  };
  timestamp: string;
}

export interface DocumentItem {
  id: string;
  user_id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  page_count: number;
  chunk_count: number;
  embedding_model: string;
  is_sample: number;
  created_at: string;
}

export interface ConversationItem {
  id: string;
  user_id: string;
  title: string;
  document_ids: string;
  created_at: string;
  updated_at: string;
  message_count?: number;
}

export interface MessageItem {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  task_id: string | null;
  created_at: string;
}

export interface TraceItem {
  iteration: number;
  tool_name: string;
  arguments: Record<string, unknown>;
  result: unknown;
  status: 'success' | 'error' | 'awaiting_approval';
  duration_ms: number;
  next_action: string;
}

export interface TaskStepItem {
  id: string;
  task_id: string;
  step_index: number;
  title: string;
  description: string;
  tool_name: string | null;
  depends_on: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'awaiting_approval' | 'cancelled';
  input_payload: string | null;
  output_payload: string | null;
  error_message: string | null;
  duration_ms: number;
  started_at: string | null;
  completed_at: string | null;
}

export interface TaskItem {
  id: string;
  user_id: string;
  conversation_id: string | null;
  user_request: string;
  task_understanding: string | null;
  status: 'pending' | 'running' | 'awaiting_approval' | 'completed' | 'failed' | 'cancelled';
  current_step: string | null;
  execution_plan: Array<{
    title: string;
    description: string;
    tool_name: string | null;
    depends_on: number[];
  }>;
  selected_tools: string[];
  tool_results: TraceItem[];
  final_response: string | null;
  error_message: string | null;
  execution_time_ms: number;
  iteration_count: number;
  tool_call_count: number;
  approval_required: number;
  pending_approval_payload: {
    tool_name?: string;
    arguments?: Record<string, unknown>;
    reason?: string;
    approval_key?: string;
  } | null;
  cancelled: number;
  created_at: string;
  completed_at: string | null;
  steps?: TaskStepItem[];
  tool_executions?: Array<{
    id: string;
    tool_name: string;
    arguments_json: string;
    result_json: string | null;
    status: string;
    error_message: string | null;
    duration_ms: number;
    retry_count: number;
    created_at: string;
  }>;
}

export interface ToolCatalogItem {
  name: string;
  display_name: string;
  description: string;
  category: string;
  requires_gemini: boolean;
  output_format: string;
  parameters: Record<string, unknown>;
  status: 'connected' | 'setup_required';
  stats: {
    total_runs: number;
    success_count: number;
    failure_count: number;
    avg_duration_ms: number;
  };
  history: Array<{
    id: string;
    task_id: string | null;
    arguments_json: string;
    result_json: string | null;
    status: string;
    error_message: string | null;
    duration_ms: number;
    created_at: string;
  }>;
}

export interface MemoryItem {
  id: string;
  user_id: string;
  memory_type: 'short_term' | 'long_term';
  category: string;
  key_label: string;
  content: string;
  source_task_id: string | null;
  approved: number;
  created_at: string;
  updated_at: string;
}

export interface MemoryHistoryItem {
  id: string;
  memory_id: string;
  action: string;
  previous_content: string | null;
  new_content: string | null;
  created_at: string;
}

export interface SavedNoteItem {
  id: string;
  title: string;
  content: string;
  tags: string;
  source_doc_ids: string;
  created_at: string;
  updated_at: string;
}

export interface GeneratedReportItem {
  id: string;
  task_id: string | null;
  title: string;
  report_type: string;
  format: string;
  summary: string;
  content_markdown: string;
  file_name: string;
  created_at: string;
}

export interface WorkflowItem {
  id: string;
  name: string;
  description: string;
  trigger_type: string;
  task_template: string;
  tools: string[];
  steps: Array<{ order: number; tool: string; action: string }>;
  output_format: string;
  is_builtin: number;
  executable: boolean;
  missing_tools: string[];
}

export interface DashboardMetrics {
  total_tasks: number;
  completed_tasks: number;
  failed_tasks: number;
  active_tasks: number;
  tool_execution_count: number;
  avg_execution_time_ms: number;
  recent_activities: TaskItem[];
  recent_conversations: ConversationItem[];
  tool_usage_stats: Array<{
    tool_name: string;
    total: number;
    succeeded: number;
    failed: number;
    avg_ms: number;
  }>;
  completion_chart: Array<{
    day: string;
    completed: number;
    failed: number;
    total: number;
  }>;
}

export interface EvaluationMetrics {
  has_data: boolean;
  task_completion_rate: number | null;
  tool_execution_success_rate: number | null;
  error_rate: number | null;
  average_execution_time_ms: number | null;
  multi_step_workflow_success_rate: number | null;
  tool_selection_accuracy: number | null;
  memory_retrieval_accuracy: number | null;
  safety_pass_rate: number | null;
  counts: {
    total_tasks: number;
    total_tool_executions: number;
    total_eval_runs: number;
  };
  cases: Array<{
    id: string;
    name: string;
    description: string;
    expectedTools: string[];
    isSafetyTest: boolean;
  }>;
  recent_runs: Array<{
    id: string;
    case_id: string;
    case_name: string;
    passed: number;
    expected_tools: string[];
    actual_tools: string[];
    duration_ms: number;
    details: string;
    safety_check: number;
    created_at: string;
  }>;
}
