import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

export const CONFIG = {
  port: Number(process.env.PORT || 3000),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-4-hydrogen').trim(),
  embeddingModel: (process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-2').trim(),
  databaseFile: path.resolve(process.cwd(), 'documind_agent.db'),
  uploadsDir: path.resolve(process.cwd(), 'uploads'),
  reportsDir: path.resolve(process.cwd(), 'generated_reports'),
  frontendOrigin: (process.env.FRONTEND_ORIGIN || 'http://localhost:3000').trim(),
  defaultUserId: 'user_default',
  limits: {
    maxIterations: 8,
    maxToolCalls: 12,
    taskTimeoutMs: 600_000,
    toolTimeoutMs: 180_000,
    maxFileSizeBytes: 5 * 1024 * 1024,
  },
} as const;

export function isGeminiConfigured(): boolean {
  return Boolean(CONFIG.geminiApiKey && CONFIG.geminiApiKey !== 'MY_GEMINI_API_KEY');
}
