import { searchDocumentsRag } from '../services/rag_service.ts';
import { wrapUntrustedDocumentContent } from '../safety/validators.ts';

export async function executeDocumentSearch(
  userId: string,
  args: { query: string; document_ids?: string[]; top_k?: number }
): Promise<{
  source_type: 'uploaded_document';
  query: string;
  total_hits: number;
  results: Array<{
    document_id: string;
    document_name: string;
    page_number: number;
    chunk_index: number;
    relevance_score: number;
    excerpt: string;
    wrapped_for_llm: string;
  }>;
}> {
  const hits = await searchDocumentsRag({
    userId,
    query: args.query,
    documentIds: args.document_ids,
    topK: args.top_k ?? 5,
  });

  return {
    source_type: 'uploaded_document',
    query: args.query,
    total_hits: hits.length,
    results: hits.map((h) => ({
      document_id: h.document_id,
      document_name: h.document_name,
      page_number: h.page_number,
      chunk_index: h.chunk_index,
      relevance_score: h.score,
      excerpt: h.excerpt,
      wrapped_for_llm: wrapUntrustedDocumentContent(
        `${h.document_name} (p.${h.page_number}, chunk ${h.chunk_index})`,
        h.excerpt
      ),
    })),
  };
}
