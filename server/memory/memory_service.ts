import crypto from 'node:crypto';
import { getDb } from '../database/db.ts';

export interface MemoryRecord {
  id: string;
  user_id: string;
  memory_type: 'short_term' | 'long_term';
  category: string;
  key_label: string;
  content: string;
  source_task_id: string | null;
  approved: number;
  created_at: string;
  updated_at: string;
}

export function listMemories(
  userId: string,
  filters?: { memoryType?: string; search?: string }
): MemoryRecord[] {
  const db = getDb();
  let query = `SELECT * FROM memories WHERE user_id = ?`;
  const args: Array<string> = [userId];

  if (filters?.memoryType && (filters.memoryType === 'short_term' || filters.memoryType === 'long_term')) {
    query += ` AND memory_type = ?`;
    args.push(filters.memoryType);
  }
  if (filters?.search && filters.search.trim()) {
    query += ` AND (LOWER(key_label) LIKE ? OR LOWER(content) LIKE ? OR LOWER(category) LIKE ?)`;
    const pattern = `%${filters.search.trim().toLowerCase()}%`;
    args.push(pattern, pattern, pattern);
  }

  query += ` ORDER BY updated_at DESC`;
  return db.prepare(query).all(...args) as unknown as MemoryRecord[];
}

export function createMemory(params: {
  userId: string;
  memoryType: 'short_term' | 'long_term';
  category: string;
  keyLabel: string;
  content: string;
  sourceTaskId?: string | null;
  approved?: boolean;
}): MemoryRecord {
  const db = getDb();
  const id = `mem_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO memories (id, user_id, memory_type, category, key_label, content, source_task_id, approved, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.userId,
    params.memoryType,
    params.category.trim() || 'general',
    params.keyLabel.trim(),
    params.content.trim(),
    params.sourceTaskId ?? null,
    params.approved === false ? 0 : 1,
    now,
    now
  );

  db.prepare(`
    INSERT INTO memory_history (id, memory_id, user_id, action, previous_content, new_content, created_at)
    VALUES (?, ?, ?, 'created', NULL, ?, ?)
  `).run(`mh_${crypto.randomUUID().slice(0, 12)}`, id, params.userId, params.content.trim(), now);

  return db.prepare('SELECT * FROM memories WHERE id = ? AND user_id = ?').get(id, params.userId) as unknown as MemoryRecord;
}

export function updateMemory(
  userId: string,
  memoryId: string,
  updates: { keyLabel?: string; content?: string; category?: string; memoryType?: 'short_term' | 'long_term' }
): MemoryRecord | null {
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM memories WHERE id = ? AND user_id = ?')
    .get(memoryId, userId) as unknown as MemoryRecord | undefined;
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextKey = updates.keyLabel?.trim() || existing.key_label;
  const nextContent = updates.content?.trim() || existing.content;
  const nextCat = updates.category?.trim() || existing.category;
  const nextType = updates.memoryType || existing.memory_type;

  db.prepare(`
    UPDATE memories
    SET key_label = ?, content = ?, category = ?, memory_type = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(nextKey, nextContent, nextCat, nextType, now, memoryId, userId);

  db.prepare(`
    INSERT INTO memory_history (id, memory_id, user_id, action, previous_content, new_content, created_at)
    VALUES (?, ?, ?, 'updated', ?, ?, ?)
  `).run(`mh_${crypto.randomUUID().slice(0, 12)}`, memoryId, userId, existing.content, nextContent, now);

  return db.prepare('SELECT * FROM memories WHERE id = ? AND user_id = ?').get(memoryId, userId) as unknown as MemoryRecord;
}

export function deleteMemory(userId: string, memoryId: string): boolean {
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM memories WHERE id = ? AND user_id = ?')
    .get(memoryId, userId) as unknown as MemoryRecord | undefined;
  if (!existing) return false;

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO memory_history (id, memory_id, user_id, action, previous_content, new_content, created_at)
    VALUES (?, ?, ?, 'deleted', ?, NULL, ?)
  `).run(`mh_${crypto.randomUUID().slice(0, 12)}`, memoryId, userId, existing.content, now);

  db.prepare('DELETE FROM memories WHERE id = ? AND user_id = ?').run(memoryId, userId);
  return true;
}

export function getMemoryHistory(userId: string, memoryId?: string): Array<{
  id: string;
  memory_id: string;
  action: string;
  previous_content: string | null;
  new_content: string | null;
  created_at: string;
}> {
  const db = getDb();
  if (memoryId) {
    return db
      .prepare('SELECT id, memory_id, action, previous_content, new_content, created_at FROM memory_history WHERE user_id = ? AND memory_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(userId, memoryId) as unknown as Array<{
        id: string;
        memory_id: string;
        action: string;
        previous_content: string | null;
        new_content: string | null;
        created_at: string;
      }>;
  }
  return db
    .prepare('SELECT id, memory_id, action, previous_content, new_content, created_at FROM memory_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(userId) as unknown as Array<{
      id: string;
      memory_id: string;
      action: string;
      previous_content: string | null;
      new_content: string | null;
      created_at: string;
    }>;
}

export function retrieveRelevantMemoryContext(userId: string, query: string): {
  longTerm: MemoryRecord[];
  shortTerm: MemoryRecord[];
  formattedContext: string;
} {
  const all = listMemories(userId);
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);

  const scoreItem = (m: MemoryRecord) => {
    const hay = `${m.key_label} ${m.category} ${m.content}`.toLowerCase();
    let hits = 0;
    for (const t of terms) {
      if (hay.includes(t)) hits += 1;
    }
    return hits;
  };

  const longTerm = all
    .filter((m) => m.memory_type === 'long_term' && m.approved === 1)
    .sort((a, b) => scoreItem(b) - scoreItem(a))
    .slice(0, 6);

  const shortTerm = all
    .filter((m) => m.memory_type === 'short_term')
    .slice(0, 4);

  const lines: string[] = [];
  if (longTerm.length > 0) {
    lines.push('User-Approved Long-Term Memories:');
    for (const m of longTerm) {
      lines.push(`- [${m.category}] ${m.key_label}: ${m.content}`);
    }
  }
  if (shortTerm.length > 0) {
    lines.push('Recent Short-Term Task Context:');
    for (const m of shortTerm) {
      lines.push(`- ${m.key_label}: ${m.content}`);
    }
  }

  return {
    longTerm,
    shortTerm,
    formattedContext: lines.join('\n'),
  };
}
