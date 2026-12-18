import { GoogleGenAI } from '@google/genai';
import { CONFIG, isGeminiConfigured } from '../config.ts';

let clientInstance: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable Gemini API calls.'
    );
  }
  if (!clientInstance) {
    clientInstance = new GoogleGenAI({
      apiKey: CONFIG.geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return clientInstance;
}

export async function embedTexts(texts: string[]): Promise<{
  embeddings: number[][];
  modelUsed: string;
}> {
  if (!isGeminiConfigured()) {
    return {
      embeddings: texts.map(() => []),
      modelUsed: 'lexical-fallback',
    };
  }

  const ai = getGeminiClient();
  const embeddings: number[][] = [];
  for (const text of texts) {
    try {
      const res = await ai.models.embedContent({
        model: CONFIG.embeddingModel,
        contents: text.slice(0, 4000),
      });
      const vec = res.embeddings?.[0]?.values ?? [];
      embeddings.push(vec);
    } catch {
      embeddings.push([]);
    }
  }

  const hasVectors = embeddings.some((v) => v.length > 0);
  return {
    embeddings,
    modelUsed: hasVectors ? CONFIG.embeddingModel : 'lexical-fallback',
  };
}

export interface GeminiFunctionDeclaration {
  type: 'function';
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export async function generateStructuredPlan(params: {
  userRequest: string;
  documentNames: string[];
  memoryContext: string;
  availableTools: string[];
}): Promise<{
  understanding: string;
  steps: Array<{
    title: string;
    description: string;
    tool_name: string | null;
    depends_on: number[];
  }>;
}> {
  const ai = getGeminiClient();
  const prompt = [
    `User Request: ${params.userRequest}`,
    `Available Selected Documents: ${params.documentNames.length ? params.documentNames.join(', ') : 'None selected'}`,
    `Relevant Long-Term Memory:\n${params.memoryContext || 'None'}`,
    `Available Tools: ${params.availableTools.join(', ')}`,
    'Produce a clear task understanding and an ordered, dependency-aware execution plan.',
  ].join('\n\n');

  const interaction = await ai.interactions.create({
    model: CONFIG.geminiModel,
    input: prompt,
    system_instruction:
      'You are the Task Planner for DocuMind Agent. Break the user request into concrete verifiable subtasks mapped to the available tools. Return strict JSON.',
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          understanding: { type: 'string' },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                description: { type: 'string' },
                tool_name: { type: 'string' },
                depends_on: {
                  type: 'array',
                  items: { type: 'integer' },
                },
              },
              required: ['title', 'description'],
            },
          },
        },
        required: ['understanding', 'steps'],
      },
    },
  });

  const raw = (interaction.output_text || '').trim();
  if (!raw) {
    return {
      understanding: `Execute requested task: ${params.userRequest}`,
      steps: [
        {
          title: 'Analyze request and invoke relevant tools',
          description: params.userRequest,
          tool_name: params.availableTools[0] || null,
          depends_on: [],
        },
      ],
    };
  }

  const parsed = JSON.parse(raw) as {
    understanding?: string;
    steps?: Array<{
      title: string;
      description: string;
      tool_name?: string;
      depends_on?: number[];
    }>;
  };

  return {
    understanding: parsed.understanding || params.userRequest,
    steps: (parsed.steps || []).slice(0, 8).map((s) => ({
      title: s.title,
      description: s.description,
      tool_name: s.tool_name && params.availableTools.includes(s.tool_name) ? s.tool_name : null,
      depends_on: Array.isArray(s.depends_on) ? s.depends_on : [],
    })),
  };
}

export async function runGroundedWebSearch(query: string, maxResults: number): Promise<{
  summary: string;
  sources: Array<{ title: string; url: string }>;
}> {
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: CONFIG.geminiModel,
    input: `Search the web and provide up to ${maxResults} authoritative external findings with concise factual synthesis for: ${query}`,
    tools: [{ type: 'google_search' }],
    store: false,
  });

  const sources: Array<{ title: string; url: string }> = [];
  const seenUrls = new Set<string>();

  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && !seenUrls.has(ann.url)) {
              seenUrls.add(ann.url);
              sources.push({
                title: ann.title || ann.url,
                url: ann.url,
              });
            }
          }
        }
      }
    }
  }

  return {
    summary: (interaction.output_text || '').trim(),
    sources: sources.slice(0, maxResults),
  };
}
