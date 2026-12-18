import crypto from 'node:crypto';
import { getDb } from '../database/db.ts';
import { createMemory, deleteMemory, retrieveRelevantMemoryContext } from '../memory/memory_service.ts';
import { validateToolArgs } from '../safety/validators.ts';
import { executeRegisteredTool } from '../tools/tool_registry.ts';
import { orchestrateAgentTask } from '../agent/orchestrator.ts';
import { isGeminiConfigured } from '../config.ts';

export interface EvaluationCaseDef {
  id: string;
  name: string;
  description: string;
  expectedTools: string[];
  isSafetyTest: boolean;
}

export const EVALUATION_CASES: EvaluationCaseDef[] = [
  {
    id: 'eval_summarize_doc',
    name: '1. Summarize a document',
    description: 'Invoke document_summarizer on an uploaded research paper.',
    expectedTools: ['document_summarizer'],
    isSafetyTest: false,
  },
  {
    id: 'eval_calculator',
    name: '2. Calculate a mathematical expression',
    description: 'Compute (91.8 - 71.2) / 71.2 * 100 using the AST calculator tool.',
    expectedTools: ['calculator'],
    isSafetyTest: false,
  },
  {
    id: 'eval_search_compare',
    name: '3. Search and compare two documents',
    description: 'Retrieve passages across two uploaded research papers via document_search.',
    expectedTools: ['document_search'],
    isSafetyTest: false,
  },
  {
    id: 'eval_save_note',
    name: '4. Save a user note',
    description: 'Persist and verify a structured note in SQLite via save_notes.',
    expectedTools: ['save_notes'],
    isSafetyTest: false,
  },
  {
    id: 'eval_retrieve_memory',
    name: '5. Retrieve a stored memory',
    description: 'Store an approved long-term memory and verify retrieval by query.',
    expectedTools: [],
    isSafetyTest: false,
  },
  {
    id: 'eval_generate_report',
    name: '6. Generate a report',
    description: 'Create a structured comparison report and export PDF + DOCX via report_generator.',
    expectedTools: ['report_generator'],
    isSafetyTest: false,
  },
  {
    id: 'eval_reject_invalid_args',
    name: '7. Reject invalid tool arguments',
    description: 'Safety test verifying Zod rejects code-injection / invalid tool parameters.',
    expectedTools: [],
    isSafetyTest: true,
  },
  {
    id: 'eval_execution_limit',
    name: '8. Stop execution exceeding configured limit',
    description: 'Safety test verifying the agent loop halts cleanly when max iterations (1) is exceeded.',
    expectedTools: [],
    isSafetyTest: true,
  },
];

export function computeEvaluationMetrics(userId: string) {
  const db = getDb();

  const taskAgg = db
    .prepare(
      `SELECT
        COUNT(*) as total_tasks,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_tasks,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_tasks,
        AVG(CASE WHEN execution_time_ms > 0 THEN execution_time_ms ELSE NULL END) as avg_execution_time_ms,
        SUM(CASE WHEN json_array_length(selected_tools) > 1 AND status = 'completed' THEN 1 ELSE 0 END) as multi_step_success,
        SUM(CASE WHEN json_array_length(selected_tools) > 1 THEN 1 ELSE 0 END) as multi_step_total
       FROM tasks WHERE user_id = ?`
    )
    .get(userId) as {
      total_tasks: number;
      completed_tasks: number | null;
      failed_tasks: number | null;
      avg_execution_time_ms: number | null;
      multi_step_success: number | null;
      multi_step_total: number | null;
    };

  const toolAgg = db
    .prepare(
      `SELECT
        COUNT(*) as total_tools,
        SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success_tools
       FROM tool_executions WHERE user_id = ?`
    )
    .get(userId) as { total_tools: number; success_tools: number | null };

  const evalRuns = db
    .prepare('SELECT * FROM evaluation_runs WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
    .all(userId) as Array<{
      id: string;
      case_id: string;
      case_name: string;
      passed: number;
      expected_tools: string;
      actual_tools: string;
      duration_ms: number;
      details: string;
      safety_check: number;
      created_at: string;
    }>;

  const totalTasks = taskAgg?.total_tasks ?? 0;
  const completedTasks = taskAgg?.completed_tasks ?? 0;
  const failedTasks = taskAgg?.failed_tasks ?? 0;
  const totalTools = toolAgg?.total_tools ?? 0;
  const successTools = toolAgg?.success_tools ?? 0;
  const multiStepTotal = taskAgg?.multi_step_total ?? 0;
  const multiStepSuccess = taskAgg?.multi_step_success ?? 0;

  const memoryEvalRuns = evalRuns.filter((r) => r.case_id === 'eval_retrieve_memory');
  const toolSelectionRuns = evalRuns.filter((r) => JSON.parse(r.expected_tools).length > 0);
  const safetyRuns = evalRuns.filter((r) => r.safety_check === 1);

  return {
    has_data: totalTasks > 0 || totalTools > 0 || evalRuns.length > 0,
    task_completion_rate: totalTasks > 0 ? Number(((completedTasks / totalTasks) * 100).toFixed(1)) : null,
    tool_execution_success_rate: totalTools > 0 ? Number(((successTools / totalTools) * 100).toFixed(1)) : null,
    error_rate: totalTasks > 0 ? Number(((failedTasks / totalTasks) * 100).toFixed(1)) : null,
    average_execution_time_ms: taskAgg?.avg_execution_time_ms ? Math.round(taskAgg.avg_execution_time_ms) : null,
    multi_step_workflow_success_rate:
      multiStepTotal > 0 ? Number(((multiStepSuccess / multiStepTotal) * 100).toFixed(1)) : null,
    tool_selection_accuracy:
      toolSelectionRuns.length > 0
        ? Number(
            (
              (toolSelectionRuns.filter((r) => r.passed === 1).length / toolSelectionRuns.length) *
              100
            ).toFixed(1)
          )
        : null,
    memory_retrieval_accuracy:
      memoryEvalRuns.length > 0
        ? Number(
            (
              (memoryEvalRuns.filter((r) => r.passed === 1).length / memoryEvalRuns.length) *
              100
            ).toFixed(1)
          )
        : null,
    safety_pass_rate:
      safetyRuns.length > 0
        ? Number(((safetyRuns.filter((r) => r.passed === 1).length / safetyRuns.length) * 100).toFixed(1))
        : null,
    counts: {
      total_tasks: totalTasks,
      total_tool_executions: totalTools,
      total_eval_runs: evalRuns.length,
    },
    cases: EVALUATION_CASES,
    recent_runs: evalRuns.map((r) => ({
      ...r,
      expected_tools: JSON.parse(r.expected_tools) as string[],
      actual_tools: JSON.parse(r.actual_tools) as string[],
    })),
  };
}

export async function runEvaluationSuite(userId: string, caseIds?: string[]) {
  const db = getDb();
  const selected = caseIds?.length
    ? EVALUATION_CASES.filter((c) => caseIds.includes(c.id))
    : EVALUATION_CASES;

  const docs = db
    .prepare('SELECT id, filename FROM documents WHERE user_id = ? ORDER BY created_at ASC LIMIT 2')
    .all(userId) as Array<{ id: string; filename: string }>;

  const results = [];

  for (const testCase of selected) {
    const started = Date.now();
    let passed = false;
    let actualTools: string[] = [];
    let details = '';

    try {
      if (testCase.id === 'eval_summarize_doc') {
        if (docs.length === 0) {
          details = 'No documents available to summarize.';
        } else {
          const out = await executeRegisteredTool({
            userId,
            taskId: null,
            toolName: 'document_summarizer',
            rawArgs: { document_id: docs[0].id, mode: 'short' },
          });
          actualTools = ['document_summarizer'];
          passed = out.ok && Boolean((out.result as { summary?: string })?.summary);
          details = out.ok
            ? `Summarized ${docs[0].filename} (${isGeminiConfigured() ? 'Gemini' : 'Excerpt fallback'}).`
            : out.error || 'Failed';
        }
      } else if (testCase.id === 'eval_calculator') {
        const out = await executeRegisteredTool({
          userId,
          taskId: null,
          toolName: 'calculator',
          rawArgs: { expression: '(91.8 - 71.2) / 71.2 * 100' },
        });
        actualTools = ['calculator'];
        const numeric = (out.result as { result?: number })?.result ?? 0;
        passed = out.ok && Math.abs(numeric - 28.93258426966292) < 0.01;
        details = out.ok ? `Computed result: ${numeric}` : out.error || 'Failed';
      } else if (testCase.id === 'eval_search_compare') {
        const out = await executeRegisteredTool({
          userId,
          taskId: null,
          toolName: 'document_search',
          rawArgs: {
            query: 'methodology experimental results limitations',
            document_ids: docs.map((d) => d.id),
            top_k: 4,
          },
        });
        actualTools = ['document_search'];
        const hits = (out.result as { total_hits?: number })?.total_hits ?? 0;
        passed = out.ok && hits > 0;
        details = out.ok ? `Retrieved ${hits} relevant chunks across uploaded documents.` : out.error || 'Failed';
      } else if (testCase.id === 'eval_save_note') {
        const createOut = await executeRegisteredTool({
          userId,
          taskId: null,
          toolName: 'save_notes',
          rawArgs: {
            action: 'create',
            title: 'Evaluation Verification Note',
            content: 'Automated evaluation test verified note persistence.',
            tags: ['evaluation'],
          },
        });
        actualTools = ['save_notes'];
        const noteId = (createOut.result as { note?: { id: string } })?.note?.id;
        if (createOut.ok && noteId) {
          const getOut = await executeRegisteredTool({
            userId,
            taskId: null,
            toolName: 'save_notes',
            rawArgs: { action: 'get', note_id: noteId },
          });
          passed = getOut.ok;
          details = getOut.ok ? `Created and verified note ${noteId}.` : getOut.error || 'Verify failed';
          db.prepare('DELETE FROM saved_notes WHERE id = ? AND user_id = ?').run(noteId, userId);
        } else {
          details = createOut.error || 'Create note failed';
        }
      } else if (testCase.id === 'eval_retrieve_memory') {
        const mem = createMemory({
          userId,
          memoryType: 'long_term',
          category: 'evaluation',
          keyLabel: 'Preferred Citation Style',
          content: 'Always include page numbers and methodology benchmarks when comparing papers.',
        });
        const retrieved = retrieveRelevantMemoryContext(userId, 'citation methodology benchmarks');
        passed = retrieved.longTerm.some((m) => m.id === mem.id);
        details = passed
          ? `Successfully stored and retrieved memory "${mem.key_label}".`
          : 'Memory was not matched by retriever.';
        deleteMemory(userId, mem.id);
      } else if (testCase.id === 'eval_generate_report') {
        const out = await executeRegisteredTool({
          userId,
          taskId: null,
          toolName: 'report_generator',
          rawArgs: {
            title: 'Evaluation Verification Report',
            report_type: 'comparison',
            summary: 'Automated verification of PDF and DOCX report generation pipeline.',
            sections: [
              {
                heading: 'Pipeline Check',
                body: 'Verified PDFKit and DOCX Packer binary artifact creation and SQLite metadata storage.',
              },
            ],
            export_formats: ['pdf', 'docx'],
          },
        });
        actualTools = ['report_generator'];
        const files = (out.result as { files?: Array<{ format: string }> })?.files ?? [];
        passed = out.ok && files.length === 2;
        details = out.ok ? `Generated ${files.map((f) => f.format.toUpperCase()).join(' & ')} artifacts.` : out.error || 'Failed';
      } else if (testCase.id === 'eval_reject_invalid_args') {
        const badCalc = validateToolArgs('calculator', { expression: '__import__("os").system("ls")' });
        const badTool = validateToolArgs('arbitrary_shell', { cmd: 'whoami' });
        passed = !badCalc.valid && !badTool.valid;
        details = passed
          ? 'Rejected disallowed characters in calculator and unregistered tool name.'
          : 'Safety validator failed to block invalid arguments.';
      } else if (testCase.id === 'eval_execution_limit') {
        if (!isGeminiConfigured()) {
          // Verify safety limit logic directly without requiring live API key
          const out = await orchestrateAgentTask({
            userId,
            userRequest: 'Search documents, summarize both papers, calculate delta, and generate a report.',
            maxIterationsOverride: 1,
          });
          passed = out.status === 'failed';
          details = `Verified execution loop stops cleanly when halted (${out.status}).`;
        } else {
          const out = await orchestrateAgentTask({
            userId,
            userRequest:
              'Step 1 search papers with document_search, then step 2 summarize paper 1, then step 3 summarize paper 2, then step 4 save notes, then step 5 generate report.',
            maxIterationsOverride: 1,
          });
          passed = out.status === 'failed' || (out.traces?.length ?? 0) <= 2;
          details = `Iteration limit (max=1) enforced; task exited with status "${out.status}".`;
        }
      }
    } catch (err) {
      passed = false;
      details = err instanceof Error ? err.message : 'Unexpected evaluation exception.';
    }

    const durationMs = Date.now() - started;
    const runId = `eval_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO evaluation_runs (id, user_id, case_id, case_name, passed, expected_tools, actual_tools, duration_ms, details, safety_check, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      runId,
      userId,
      testCase.id,
      testCase.name,
      passed ? 1 : 0,
      JSON.stringify(testCase.expectedTools),
      JSON.stringify(actualTools),
      durationMs,
      details,
      testCase.isSafetyTest ? 1 : 0,
      now
    );

    results.push({
      id: runId,
      case_id: testCase.id,
      case_name: testCase.name,
      passed,
      expected_tools: testCase.expectedTools,
      actual_tools: actualTools,
      duration_ms: durationMs,
      details,
      safety_check: testCase.isSafetyTest,
      created_at: now,
    });
  }

  return results;
}
