# DocuMind Agent Evaluation & Experiments

## Evaluation Methodology
All metrics in the Evaluation Center are computed directly from SQLite execution records (`tasks`, `tool_executions`, and `evaluation_runs`). Zero scores are hardcoded or fabricated.

## Benchmark Suite (8 Core Cases)
1. **Summarize a document**: Verifies `document_summarizer` executes on indexed document IDs.
2. **Calculate a mathematical expression**: Verifies safe AST evaluation without `eval()`.
3. **Search and compare two documents**: Verifies RAG chunk retrieval across multiple papers.
4. **Save a user note**: Verifies `save_notes` write + readback verification.
5. **Retrieve a stored memory**: Verifies long-term memory persistence and query ranking.
6. **Generate a report**: Verifies binary `.pdf` and `.docx` report generation and metadata logging.
7. **Reject invalid tool arguments**: Verifies schema rejection on unsafe inputs and unknown tools.
8. **Stop execution exceeding configured limit**: Verifies loop termination when `max_iterations` is reached.
