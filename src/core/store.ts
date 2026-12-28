import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { DEFAULT_SETTINGS, OperationSchema, SettingsSchema, type AppEntry, type ChatMessage, type MemoryItem, type Routine, type Settings, type TaskView } from '../shared/contract';
import { redact } from './redact';

export interface Move { from: string; to: string }
const MIGRATIONS = [
  `CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
   CREATE TABLE apps(id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL UNIQUE);
   CREATE TABLE folders(path TEXT PRIMARY KEY);
   CREATE TABLE history(id TEXT PRIMARY KEY, at INTEGER NOT NULL, op TEXT NOT NULL, origin TEXT NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL, detail TEXT NOT NULL, ms INTEGER NOT NULL, undo_id TEXT);
   CREATE TABLE memory(id TEXT PRIMARY KEY, kind TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL);
   CREATE TABLE routines(id TEXT PRIMARY KEY, name TEXT NOT NULL, operation TEXT NOT NULL, at INTEGER NOT NULL);
   CREATE TABLE journals(id TEXT PRIMARY KEY, at INTEGER NOT NULL, folder TEXT NOT NULL, moves TEXT NOT NULL, undone INTEGER NOT NULL DEFAULT 0);
   CREATE TABLE chat(id TEXT PRIMARY KEY, role TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL);`,
];

export class Store {
  private db: DatabaseSync;
  constructor(file: string) {
    this.db = new DatabaseSync(file);
    // O Windows não deixa renomear um arquivo aberto: sem fechar aqui, o banco danificado não poderia ser posto de lado.
    try { this.migrate(); } catch (e) { this.db.close(); throw e; }
  }
  private migrate() {
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
    const v = (this.db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
    for (let i = v; i < MIGRATIONS.length; i++) {
      this.db.exec('BEGIN');
      try { this.db.exec(MIGRATIONS[i]!); this.db.exec(`PRAGMA user_version=${i + 1}`); this.db.exec('COMMIT'); }
      catch (e) { this.db.exec('ROLLBACK'); throw e; }
    }
  }
  close() { this.db.close(); }
  private all<T>(sql: string, ...a: (string | number | null)[]) { return this.db.prepare(sql).all(...a) as T[]; }
  private run(sql: string, ...a: (string | number | null)[]) { return this.db.prepare(sql).run(...a); }

  settings(): Settings {
    const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    for (const r of this.all<{ key: string; value: string }>('SELECT key,value FROM settings')) {
      try {
        const v: unknown = JSON.parse(r.value);
        if (SettingsSchema.partial().safeParse({ [r.key]: v }).success) out[r.key] = v;
      } catch { /* valor corrompido volta ao padrão */ }
    }
    return SettingsSchema.parse(out);
  }
  setSettings(p: Partial<Settings>) {
    for (const [k, v] of Object.entries(p)) if (v !== undefined) this.run('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, JSON.stringify(v));
  }
  meta(key: string): string | null { return (this.db.prepare('SELECT value FROM settings WHERE key=?').get('_' + key) as { value: string } | undefined)?.value ?? null; }
  setMeta(key: string, v: string) { this.run('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', '_' + key, v); }

  apps() { return this.all<AppEntry>('SELECT id,name,path FROM apps ORDER BY name COLLATE NOCASE'); }
  addApp(name: string, p: string): AppEntry {
    const e = { id: randomUUID(), name, path: p };
    this.run('INSERT INTO apps VALUES(?,?,?) ON CONFLICT(path) DO UPDATE SET name=excluded.name', e.id, name, p);
    return e;
  }
  removeApp(id: string) { this.run('DELETE FROM apps WHERE id=?', id); }

  folders() { return this.all<{ path: string }>('SELECT path FROM folders ORDER BY path').map((r) => r.path); }
  addFolder(p: string) { this.run('INSERT OR IGNORE INTO folders VALUES(?)', p); }
  removeFolder(p: string) { this.run('DELETE FROM folders WHERE path=?', p); }

  addHistory(t: TaskView) {
    const end = t.finishedAt ?? Date.now();
    this.run('INSERT OR REPLACE INTO history VALUES(?,?,?,?,?,?,?,?,?)', t.id, end, t.op, t.origin, redact(t.title), t.status, redact(t.error ?? t.result ?? '').slice(0, 2000), end - (t.startedAt ?? end), t.undoId);
    this.run('DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY at DESC LIMIT 500)');
  }
  history() {
    return this.all<{ id: string; at: number; op: string; origin: string; title: string; status: string; detail: string; ms: number; undoId: string | null; undone: number | null }>(
      'SELECT h.id,h.at,h.op,h.origin,h.title,h.status,h.detail,h.ms,h.undo_id AS undoId,j.undone FROM history h LEFT JOIN journals j ON j.id=h.undo_id ORDER BY h.at DESC LIMIT 200');
  }
  clearHistory() { this.run('DELETE FROM history'); }

  memory() { return this.all<MemoryItem>('SELECT id,kind,text,at AS createdAt FROM memory ORDER BY at DESC'); }
  saveMemory(m: { id?: string; kind: MemoryItem['kind']; text: string }) {
    this.run('INSERT INTO memory VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,text=excluded.text', m.id ?? randomUUID(), m.kind, redact(m.text), Date.now());
  }
  deleteMemory(id: string) { this.run('DELETE FROM memory WHERE id=?', id); }
  clearMemory() { this.run('DELETE FROM memory'); }

  routines(): Routine[] {
    return this.all<{ id: string; name: string; operation: string; at: number }>('SELECT * FROM routines ORDER BY name').flatMap((r) => {
      const op = OperationSchema.safeParse(JSON.parse(r.operation));
      return op.success ? [{ id: r.id, name: r.name, operation: op.data, createdAt: r.at }] : [];
    });
  }
  saveRoutine(name: string, operation: unknown) { this.run('INSERT INTO routines VALUES(?,?,?,?)', randomUUID(), name, JSON.stringify(operation), Date.now()); }
  deleteRoutine(id: string) { this.run('DELETE FROM routines WHERE id=?', id); }

  saveJournal(id: string, folder: string, moves: Move[]) {
    this.run('INSERT INTO journals(id,at,folder,moves) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET moves=excluded.moves', id, Date.now(), folder, JSON.stringify(moves));
  }
  journal(id: string) {
    const r = this.db.prepare('SELECT folder,moves,undone FROM journals WHERE id=?').get(id) as { folder: string; moves: string; undone: number } | undefined;
    return r ? { folder: r.folder, moves: JSON.parse(r.moves) as Move[], undone: !!r.undone } : null;
  }
  markUndone(id: string) { this.run('UPDATE journals SET undone=1 WHERE id=?', id); }

  chat() { return this.all<ChatMessage>('SELECT id,role,text,at FROM (SELECT * FROM chat ORDER BY at DESC LIMIT 100) ORDER BY at'); }
  addChat(m: ChatMessage) { this.run('INSERT OR REPLACE INTO chat VALUES(?,?,?,?)', m.id, m.role, redact(m.text), m.at); }
  clearChat() { this.run('DELETE FROM chat'); }

  exportAll() {
    return { exportedAt: new Date().toISOString(), settings: this.settings(), apps: this.apps(), folders: this.folders(), routines: this.routines(), memory: this.memory(), history: this.history(), chat: this.chat() };
  }
}
