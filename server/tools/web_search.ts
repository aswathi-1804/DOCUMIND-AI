import { isGeminiConfigured } from '../config.ts';
import { runGroundedWebSearch } from '../services/gemini_service.ts';

export async function executeWebSearch(args: {
  query: string;
  max_results?: number;
}): Promise<Record<string, unknown>> {
  if (!isGeminiConfigured()) {
    return {
      status: 'setup_required',
      source_type: 'external_web',
      query: args.query,
      message:
        'External web search uses Google Search grounding via the Gemini API and requires GEMINI_API_KEY to be configured in Settings > Secrets.',
      sources: [],
    };
  }

  const res = await runGroundedWebSearch(args.query, args.max_results ?? 5);
  return {
    status: 'ok',
    source_type: 'external_web',
    query: args.query,
    summary: res.summary,
    sources: res.sources.map((s) => ({
      title: s.title,
      url: s.url,
      source_type: 'external_web',
    })),
    note: 'External web results are explicitly separated from uploaded private documents.',
  };
}
