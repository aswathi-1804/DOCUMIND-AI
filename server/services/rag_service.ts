import crypto from 'node:crypto';
import { getDb } from '../database/db.ts';
import { CONFIG } from '../config.ts';
import { embedTexts } from './gemini_service.ts';

export interface DocumentRecord {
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

export interface SearchHit {
  chunk_id: string;
  document_id: string;
  document_name: string;
  page_number: number;
  chunk_index: number;
  score: number;
  excerpt: string;
}

export function extractTextFromBuffer(
  filename: string,
  mimeType: string,
  buffer: Buffer
): { text: string; pageCount: number } {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') {
    const rawLatin = buffer.toString('latin1');
    // Extract readable PDF text operators cleanly without shell/external unsafe execution
    const matches: string[] = [];
    const parenRegex = /\(([^()\\]{3,200})\)/g;
    let m: RegExpExecArray | null;
    while ((m = parenRegex.exec(rawLatin)) !== null) {
      const cleaned = m[1].replace(/[^\x20-\x7E\n]/g, ' ').trim();
      if (cleaned.length >= 3 && /[a-zA-Z]/.test(cleaned)) {
        matches.push(cleaned);
      }
    }
    const pageMatches = rawLatin.match(/\/Type\s*\/Page\b/g);
    const pageCount = Math.max(1, pageMatches ? pageMatches.length : 1);
    const extracted =
      matches.length > 0
        ? matches.join(' ')
        : buffer.toString('utf8').replace(/[^\x20-\x7E\n\r\t]/g, ' ').trim();
    return {
      text: extracted || `Uploaded PDF document: ${filename}`,
      pageCount,
    };
  }

  const text = buffer.toString('utf8').replace(/\r\n/g, '\n').trim();
  const estimatedPages = Math.max(1, Math.ceil(text.length / 2600));
  return { text, pageCount: estimatedPages };
}

export function chunkDocumentText(
  text: string,
  pageCount: number,
  chunkSize = 900,
  overlap = 150
): Array<{ chunkIndex: number; pageNumber: number; content: string; tokenEstimate: number }> {
  const normalized = text.replace(/\n{3,}/g, '\n\n').trim();
  if (!normalized) return [];

  const chunks: Array<{
    chunkIndex: number;
    pageNumber: number;
    content: string;
    tokenEstimate: number;
  }> = [];

  let start = 0;
  let index = 0;
  const totalLen = normalized.length;

  while (start < totalLen) {
    let end = Math.min(start + chunkSize, totalLen);
    if (end < totalLen) {
      const lastPeriod = normalized.lastIndexOf('.', end);
      const lastNewline = normalized.lastIndexOf('\n', end);
      const boundary = Math.max(lastPeriod, lastNewline);
      if (boundary > start + Math.floor(chunkSize * 0.5)) {
        end = boundary + 1;
      }
    }

    const slice = normalized.slice(start, end).trim();
    if (slice.length > 0) {
      const ratio = start / Math.max(1, totalLen);
      const pageNumber = Math.min(pageCount, Math.max(1, Math.floor(ratio * pageCount) + 1));
      chunks.push({
        chunkIndex: index,
        pageNumber,
        content: slice,
        tokenEstimate: Math.ceil(slice.length / 4),
      });
      index += 1;
    }

    if (end >= totalLen) break;
    start = Math.max(end - overlap, start + 1);
  }

  return chunks;
}

export async function ingestDocument(params: {
  userId: string;
  filename: string;
  mimeType: string;
  contentText: string;
  pageCount: number;
  sizeBytes: number;
  isSample?: boolean;
}): Promise<DocumentRecord> {
  const db = getDb();
  const docId = `doc_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  const chunks = chunkDocumentText(params.contentText, params.pageCount);
  const { embeddings, modelUsed } = await embedTexts(chunks.map((c) => c.content));

  db.prepare(`
    INSERT INTO documents (id, user_id, filename, mime_type, size_bytes, page_count, chunk_count, embedding_model, is_sample, content_text, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    docId,
    params.userId,
    params.filename,
    params.mimeType,
    params.sizeBytes,
    params.pageCount,
    chunks.length,
    modelUsed,
    params.isSample ? 1 : 0,
    params.contentText,
    now
  );

  const insertChunk = db.prepare(`
    INSERT INTO document_chunks (id, document_id, user_id, chunk_index, page_number, content, embedding_json, token_estimate, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  chunks.forEach((chunk, idx) => {
    const vec = embeddings[idx] || [];
    insertChunk.run(
      `chk_${crypto.randomUUID().slice(0, 12)}`,
      docId,
      params.userId,
      chunk.chunkIndex,
      chunk.pageNumber,
      chunk.content,
      JSON.stringify(vec),
      chunk.tokenEstimate,
      now
    );
  });

  return {
    id: docId,
    user_id: params.userId,
    filename: params.filename,
    mime_type: params.mimeType,
    size_bytes: params.sizeBytes,
    page_count: params.pageCount,
    chunk_count: chunks.length,
    embedding_model: modelUsed,
    is_sample: params.isSample ? 1 : 0,
    created_at: now,
  };
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function lexicalOverlapScore(query: string, content: string): number {
  const stopWords = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'into', 'how', 'what']);
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !stopWords.has(t));
  if (tokens.length === 0) return 0.1;
  const lowerContent = content.toLowerCase();
  let hits = 0;
  for (const tok of tokens) {
    if (lowerContent.includes(tok)) hits += 1;
  }
  return hits / tokens.length;
}

export async function searchDocumentsRag(params: {
  userId: string;
  query: string;
  documentIds?: string[];
  topK?: number;
}): Promise<SearchHit[]> {
  const db = getDb();
  const topK = params.topK ?? 5;

  let rows: Array<{
    chunk_id: string;
    document_id: string;
    filename: string;
    page_number: number;
    chunk_index: number;
    content: string;
    embedding_json: string | null;
  }>;

  if (params.documentIds && params.documentIds.length > 0) {
    const placeholders = params.documentIds.map(() => '?').join(', ');
    rows = db
      .prepare(
        `SELECT dc.id as chunk_id, dc.document_id, d.filename, dc.page_number, dc.chunk_index, dc.content, dc.embedding_json
         FROM document_chunks dc
         JOIN documents d ON d.id = dc.document_id
         WHERE dc.user_id = ? AND dc.document_id IN (${placeholders})`
      )
      .all(params.userId, ...params.documentIds) as typeof rows;
  } else {
    rows = db
      .prepare(
        `SELECT dc.id as chunk_id, dc.document_id, d.filename, dc.page_number, dc.chunk_index, dc.content, dc.embedding_json
         FROM document_chunks dc
         JOIN documents d ON d.id = dc.document_id
         WHERE dc.user_id = ?`
      )
      .all(params.userId) as typeof rows;
  }

  if (rows.length === 0) return [];

  const { embeddings } = await embedTexts([params.query]);
  const queryVec = embeddings[0] || [];

  const scored = rows.map((row) => {
    let vecScore = 0;
    if (queryVec.length > 0 && row.embedding_json) {
      try {
        const chunkVec = JSON.parse(row.embedding_json) as number[];
        vecScore = cosineSimilarity(queryVec, chunkVec);
      } catch {
        vecScore = 0;
      }
    }
    const lexScore = lexicalOverlapScore(params.query, row.content);
    const combined = queryVec.length > 0 ? vecScore * 0.72 + lexScore * 0.28 : lexScore;
    return {
      chunk_id: row.chunk_id,
      document_id: row.document_id,
      document_name: row.filename,
      page_number: row.page_number,
      chunk_index: row.chunk_index,
      score: Number(combined.toFixed(4)),
      excerpt: row.content,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

export async function ensureSampleDocumentsSeeded(): Promise<void> {
  const db = getDb();
  const row = db
    .prepare('SELECT COUNT(*) as cnt FROM documents WHERE user_id = ?')
    .get(CONFIG.defaultUserId) as { cnt: number };
  if (row && row.cnt > 0) {
    return;
  }

  const paper1 = `# Adaptive Sparse Attention in Long-Context Transformers (2025)
Authors: Elena Vance, Marcus Thorne, Priya Nair — Neural Systems Lab

Abstract:
Scaling transformer architectures to 256K-token document sequences remains bottlenecked by quadratic O(N^2) attention memory. We introduce Adaptive Block-Sparse Attention (ABSA), a dynamic routing mechanism that scores semantic block salience prior to key-value materialization. Across LongBench and NarrativeQA benchmarks, ABSA achieves 98.4% of dense attention accuracy while reducing peak GPU memory by 61.5% and cutting inference latency by 2.4x.

1. Methodology:
Our methodology combines three stages: (a) Hierarchical Token Pooling with mean-pooled block descriptors of size B=64; (b) Lightweight Gated Salience Scoring trained via differentiable top-k relaxation; and (c) Hybrid Local-Global Windowing retaining a 512-token sliding local window alongside top-12% global semantic blocks. Models were evaluated on 8xH100 clusters using BF16 precision across sequence lengths from 16K to 256K tokens.

2. Experimental Results:
- LongBench Multi-Doc QA F1: 64.8 (Dense baseline: 65.4, FlashAttention-2: 65.3, StreamingLLM: 54.1)
- Peak VRAM at 128K context: 18.2 GB (Dense: 47.3 GB)
- Throughput: 1,420 tokens/sec vs 590 tokens/sec dense.

3. Limitations & Research Gaps:
- ABSA requires a calibration pass when transferred zero-shot to code-generation domains with non-local symbol references.
- Dynamic block eviction lacks formal guarantees for adversarial needle-in-a-haystack queries distributed across >8 disconnected paragraphs.
- Multimodal vision-document tokens were not evaluated in this study.`;

  const paper2 = `# Hybrid Retrieval-Augmented Agents for Enterprise Knowledge Graphs (2026)
Authors: David Chen, Sophia Alverez, Henrik Lindqvist — Applied Intelligence Institute

Abstract:
Standard single-pass Retrieval-Augmented Generation (RAG) struggles with multi-hop enterprise queries requiring structured synthesis across policy manuals, financial tables, and research memos. We propose GraphRAG-Agent, an iterative tool-augmented agent combining dense vector retrieval, entity-relation graph traversal, and verified symbolic calculation. Evaluated on EnterpriseBench-MultiHop, GraphRAG-Agent improves answer faithfulness from 71.2% to 91.8% and reduces numerical hallucination by 84%.

1. Methodology:
GraphRAG-Agent executes a bounded ReAct-style planning loop: (a) Intent Decomposition into atomic sub-queries; (b) Hybrid Vector + BM25 + Knowledge Graph Neighbor Expansion (2-hop ego subgraph); (c) Sandboxed AST Symbolic Calculator verification for all financial ratios; and (d) Provenance Citation Grounding enforcing chunk-level attribution before response emission. Experiments ran against 12,400 enterprise PDF and Markdown documents using 512-token overlapping chunks.

2. Experimental Results:
- Multi-Hop Answer Faithfulness: 91.8% (Standard Naive RAG: 71.2%, BM25-only: 63.5%)
- Numerical Calculation Accuracy: 99.1% with symbolic calculator tool vs 68.4% LLM-only arithmetic
- Average Tool Calls per Complex Query: 3.6 calls, median latency 2.8 seconds.

3. Limitations & Research Gaps:
- Graph construction incurs high upfront ingestion cost (4.2x indexing time over flat vector chunks).
- Temporal drift: stale entity links persist if incremental document updates are not re-indexed atomically.
- Cross-document contradiction detection between conflicting policy versions remains semi-manual.`;

  await ingestDocument({
    userId: CONFIG.defaultUserId,
    filename: 'Paper_1_Adaptive_Sparse_Attention_2025.md',
    mimeType: 'text/markdown',
    contentText: paper1,
    pageCount: 4,
    sizeBytes: Buffer.byteLength(paper1, 'utf8'),
    isSample: true,
  });

  await ingestDocument({
    userId: CONFIG.defaultUserId,
    filename: 'Paper_2_Hybrid_RAG_Agents_2026.md',
    mimeType: 'text/markdown',
    contentText: paper2,
    pageCount: 4,
    sizeBytes: Buffer.byteLength(paper2, 'utf8'),
    isSample: true,
  });
}
