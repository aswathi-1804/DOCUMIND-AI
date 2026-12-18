import { isGeminiConfigured } from '../config.ts';
import { generateStructuredPlan } from '../services/gemini_service.ts';
import type { PlanStepInput } from './state_manager.ts';

export async function createExecutionPlan(params: {
  userRequest: string;
  documentNames: string[];
  memoryContext: string;
  availableTools: string[];
}): Promise<{
  understanding: string;
  steps: PlanStepInput[];
}> {
  if (!isGeminiConfigured() || process.env.USE_LLM_PLANNER !== 'true') {
    return buildDeterministicFallbackPlan(params.userRequest, params.availableTools);
  }

  try {
    const plan = await generateStructuredPlan(params);
    if (plan.steps.length > 0) {
      return plan;
    }
  } catch {
    // Fall back to deterministic structural plan when planner call fails
  }

  return buildDeterministicFallbackPlan(params.userRequest, params.availableTools);
}

function buildDeterministicFallbackPlan(
  userRequest: string,
  availableTools: string[]
): { understanding: string; steps: PlanStepInput[] } {
  const lower = userRequest.toLowerCase();
  const steps: PlanStepInput[] = [];

  if (/search|paper|document|find|compare|methodology|gap/.test(lower) && availableTools.includes('document_search')) {
    steps.push({
      title: 'Search Uploaded Documents',
      description: 'Retrieve relevant chunks and citations from selected documents.',
      tool_name: 'document_search',
      depends_on: [],
    });
  }

  if (/summar|methodology|finding|insight|compare/.test(lower) && availableTools.includes('document_summarizer')) {
    steps.push({
      title: 'Synthesize Document Content',
      description: 'Analyze document methodologies, key findings, and research gaps.',
      tool_name: 'document_summarizer',
      depends_on: steps.length > 0 ? [0] : [],
    });
  }

  if (/calculat|math|percent|ratio|sum|average|sqrt|[0-9]+\s*[\+\-\*\/]/.test(lower) && availableTools.includes('calculator')) {
    steps.push({
      title: 'Compute Quantitative Metrics',
      description: 'Validate numerical expression using the safe AST calculator.',
      tool_name: 'calculator',
      depends_on: [],
    });
  }

  if (/note|save/.test(lower) && availableTools.includes('save_notes')) {
    steps.push({
      title: 'Persist Research Note',
      description: 'Store structured note in SQLite and verify saved record.',
      tool_name: 'save_notes',
      depends_on: steps.length > 0 ? [steps.length - 1] : [],
    });
  }

  if (/report|pdf|docx|comparison/.test(lower) && availableTools.includes('report_generator')) {
    steps.push({
      title: 'Generate Deliverable Report',
      description: 'Compile structured report and export downloadable PDF/DOCX.',
      tool_name: 'report_generator',
      depends_on: steps.length > 0 ? [steps.length - 1] : [],
    });
  }

  if (/web|latest|online|external/.test(lower) && availableTools.includes('web_search')) {
    steps.push({
      title: 'External Web Search',
      description: 'Search external sources with clear source separation.',
      tool_name: 'web_search',
      depends_on: [],
    });
  }

  if (steps.length === 0) {
    steps.push({
      title: 'Execute Requested Analysis',
      description: userRequest,
      tool_name: availableTools[0] || null,
      depends_on: [],
    });
  }

  return {
    understanding: `Execute multi-step workflow for: "${userRequest}"`,
    steps,
  };
}
