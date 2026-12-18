import crypto from 'node:crypto';
import { getDb } from '../database/db.ts';

export interface SavedNoteRecord {
  id: string;
  user_id: string;
  title: string;
  content: string;
  tags: string[];
  source_doc_ids: string[];
  created_at: string;
  updated_at: string;
}

function hydrateNote(row: {
  id: string;
  user_id: string;
  title: string;
  content: string;
  tags: string;
  source_doc_ids: string;
  created_at: string;
  updated_at: string;
}): SavedNoteRecord {
  return {
    ...row,
    tags: JSON.parse(row.tags || '[]') as string[],
    source_doc_ids: JSON.parse(row.source_doc_ids || '[]') as string[],
  };
}

export function executeSaveNotes(
  userId: string,
  args: {
    action: 'create' | 'list' | 'get' | 'update' | 'delete';
    note_id?: string;
    title?: string;
    content?: string;
    tags?: string[];
    source_doc_ids?: string[];
  }
): Record<string, unknown> {
  const db = getDb();
  const now = new Date().toISOString();

  if (args.action === 'list') {
    const rows = db
      .prepare('SELECT * FROM saved_notes WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50')
      .all(userId) as unknown as Array<Parameters<typeof hydrateNote>[0]>;
    const notes = rows.map(hydrateNote);
    return { action: 'list', count: notes.length, notes };
  }

  if (args.action === 'get') {
    if (!args.note_id) throw new Error('note_id is required for action="get".');
    const row = db
      .prepare('SELECT * FROM saved_notes WHERE id = ? AND user_id = ?')
      .get(args.note_id, userId) as unknown as Parameters<typeof hydrateNote>[0] | undefined;
    if (!row) throw new Error(`Saved note "${args.note_id}" not found.`);
    return { action: 'get', verified: true, note: hydrateNote(row) };
  }

  if (args.action === 'create') {
    if (!args.title || !args.content) {
      throw new Error('Both title and content are required for action="create".');
    }
    const id = `note_${crypto.randomUUID().slice(0, 12)}`;
    db.prepare(`
      INSERT INTO saved_notes (id, user_id, title, content, tags, source_doc_ids, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      userId,
      args.title.trim(),
      args.content.trim(),
      JSON.stringify(args.tags ?? []),
      JSON.stringify(args.source_doc_ids ?? []),
      now,
      now
    );
    const created = db
      .prepare('SELECT * FROM saved_notes WHERE id = ? AND user_id = ?')
      .get(id, userId) as unknown as Parameters<typeof hydrateNote>[0];
    return { action: 'create', verified: true, note: hydrateNote(created) };
  }

  if (args.action === 'update') {
    if (!args.note_id) throw new Error('note_id is required for action="update".');
    const existing = db
      .prepare('SELECT * FROM saved_notes WHERE id = ? AND user_id = ?')
      .get(args.note_id, userId) as unknown as Parameters<typeof hydrateNote>[0] | undefined;
    if (!existing) throw new Error(`Saved note "${args.note_id}" not found or unauthorized.`);

    db.prepare(`
      UPDATE saved_notes
      SET title = ?, content = ?, tags = ?, source_doc_ids = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(
      args.title?.trim() || existing.title,
      args.content?.trim() || existing.content,
      args.tags ? JSON.stringify(args.tags) : existing.tags,
      args.source_doc_ids ? JSON.stringify(args.source_doc_ids) : existing.source_doc_ids,
      now,
      args.note_id,
      userId
    );
    const updated = db
      .prepare('SELECT * FROM saved_notes WHERE id = ? AND user_id = ?')
      .get(args.note_id, userId) as unknown as Parameters<typeof hydrateNote>[0];
    return { action: 'update', verified: true, note: hydrateNote(updated) };
  }

  if (args.action === 'delete') {
    if (!args.note_id) throw new Error('note_id is required for action="delete".');
    const existing = db
      .prepare('SELECT id FROM saved_notes WHERE id = ? AND user_id = ?')
      .get(args.note_id, userId) as { id: string } | undefined;
    if (!existing) throw new Error(`Saved note "${args.note_id}" not found or unauthorized.`);
    db.prepare('DELETE FROM saved_notes WHERE id = ? AND user_id = ?').run(args.note_id, userId);
    return { action: 'delete', deleted: true, note_id: args.note_id };
  }

  throw new Error(`Unsupported save_notes action: ${String(args.action)}`);
}
