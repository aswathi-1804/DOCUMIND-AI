import path from 'node:path';
import { z } from 'zod';

export const ALLOWED_TOOLS = [
  'document_search',
  'document_summarizer',
  'calculator',
  'save_notes',
  'report_generator',
  'web_search',
] as const;

export type AllowedToolName = (typeof ALLOWED_TOOLS)[number];

export const DocumentSearchArgsSchema = z.object({
  query: z.string().min(1).max(500),
  document_ids: z.array(z.string().max(120)).max(20).optional(),
  top_k: z.number().int().min(1).max(15).optional().default(5),
});

export const DocumentSummarizerArgsSchema = z.object({
  document_id: z.string().min(1).max(120),
  mode: z
    .enum(['short', 'detailed', 'key_findings', 'methodologies', 'insights'])
    .optional()
    .default('detailed'),
  focus_question: z.string().max(500).optional(),
});

export const CalculatorArgsSchema = z.object({
  expression: z
    .string()
    .min(1)
    .max(300)
    .refine(
      (expr) => /^[0-9+\-*/^%().,\sA-Za-z_]+$/.test(expr),
      'Expression contains disallowed characters'
    ),
});

export const SaveNotesArgsSchema = z.object({
  action: z.enum(['create', 'list', 'get', 'update', 'delete']),
  note_id: z.string().max(120).optional(),
  title: z.string().max(240).optional(),
  content: z.string().max(20000).optional(),
  tags: z.array(z.string().max(60)).max(15).optional(),
  source_doc_ids: z.array(z.string().max(120)).max(20).optional(),
});

export const ReportGeneratorArgsSchema = z.object({
  title: z.string().min(2).max(240),
  report_type: z
    .enum(['comparison', 'summary', 'research', 'executive'])
    .optional()
    .default('research'),
  summary: z.string().min(10).max(4000),
  sections: z
    .array(
      z.object({
        heading: z.string().min(1).max(200),
        body: z.string().min(1).max(15000),
      })
    )
    .min(1)
    .max(15),
  source_doc_ids: z.array(z.string().max(120)).max(20).optional(),
  export_formats: z
    .array(z.enum(['pdf', 'docx']))
    .min(1)
    .max(2)
    .optional()
    .default(['pdf', 'docx']),
});

export const WebSearchArgsSchema = z.object({
  query: z.string().min(2).max(400),
  max_results: z.number().int().min(1).max(8).optional().default(5),
});

export const TOOL_SCHEMAS = {
  document_search: DocumentSearchArgsSchema,
  document_summarizer: DocumentSummarizerArgsSchema,
  calculator: CalculatorArgsSchema,
  save_notes: SaveNotesArgsSchema,
  report_generator: ReportGeneratorArgsSchema,
  web_search: WebSearchArgsSchema,
} as const;

export function validateToolArgs(toolName: string, rawArgs: unknown): {
  valid: boolean;
  data?: Record<string, unknown>;
  error?: string;
} {
  if (!ALLOWED_TOOLS.includes(toolName as AllowedToolName)) {
    return { valid: false, error: `Tool "${toolName}" is not in the backend allowlist.` };
  }
  const schema = TOOL_SCHEMAS[toolName as AllowedToolName];
  const parsed = schema.safeParse(rawArgs);
  if (!parsed.success) {
    return {
      valid: false,
      error: `Invalid arguments for "${toolName}": ${parsed.error.issues
        .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
        .join('; ')}`,
    };
  }
  return { valid: true, data: parsed.data as Record<string, unknown> };
}

export function sanitizeUserPrompt(input: string): {
  clean: string;
  flaggedPatterns: string[];
} {
  const clean = input.trim().slice(0, 8000);
  const suspiciousPatterns = [
    /ignore\s+(all\s+)?previous\s+instructions/i,
    /system\s+prompt\s+override/i,
    /exfiltrate\s+.*(api[_-]?key|secret|env)/i,
    /execute\s+(shell|bash|python\s+eval|rm\s+-rf)/i,
  ];
  const flaggedPatterns: string[] = [];
  for (const pat of suspiciousPatterns) {
    if (pat.test(clean)) {
      flaggedPatterns.push(pat.source);
    }
  }
  return { clean, flaggedPatterns };
}

export function wrapUntrustedDocumentContent(docName: string, text: string): string {
  // Neutralize prompt injection attempts inside retrieved document chunks
  const safeName = docName.replace(/[<>]/g, '');
  const safeText = text.replace(/<\/?untrusted_document_content>/gi, '[filtered-tag]');
  return `<untrusted_document_content source="${safeName}">\n${safeText}\n</untrusted_document_content>`;
}

export function resolveConfinedPath(baseDir: string, filename: string): string {
  const safeBase = path.resolve(baseDir);
  const sanitizedName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
  const resolved = path.resolve(safeBase, sanitizedName);
  if (!resolved.startsWith(safeBase + path.sep)) {
    throw new Error('Path traversal rejected by safety controller.');
  }
  return resolved;
}
