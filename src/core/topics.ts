/**
 * Acha a conversa antiga que trata do assunto. Lê só as conversas do Claude Code deste usuário e as que ele importou do claude.ai.
 * O índice vive na memória do aplicativo: não vai para disco nem para a rede.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { words } from './text';

export interface Conversation { id: string; kind: 'code' | 'chat'; title: string; at: number; cwd: string | null; terms: Map<string, number>; size: number; titleTerms: Set<string> }
export interface Match { conversation: Conversation; score: number; strong: boolean; shared: string[] }
const STOP = new Set(('a o as os um uma uns umas de do da dos das em no na nos nas por para pra pro com sem sob sobre entre e ou mas que se ja nao sim eu tu voce voces ele ela eles elas nos me te lhe meu minha seu sua seus suas meus minhas isso isto esse essa este esta aquele aquela aquilo ai aqui la ali como quando onde quem qual quais porque pois entao tambem tb tbm so mais menos muito muita muitos pouco bem mal foi era ser sao estar estou esta estao estava tem tinha ter tenho vai vou ir vamos fazer faz fiz feito fala falar falamos conversa conversamos assunto lembra lembrar continua continuar quero queria pode poderia preciso favor obrigado oi ola bom boa dia tarde noite parceiro nexus claude agora hoje ontem amanha coisa coisas tudo nada algo alguem outro outra ainda depois antes ate the of to and is in it for on with this that you your are be can not ver veja olha sabe acho cara tipo deu dar').split(' '));
/** Corta plurais e finais verbais mais comuns, para "motos" casar com "moto". */
const stem = (w: string) => (w.length > 5 ? w.replace(/(coes|cao)$/, 'c').replace(/(amento|imento|mente|ando|endo|indo|aram|eram|iram|ados|adas|idos|idas|ado|ada|ido|ida|ar|er|ir)$/, '') : w).replace(/(es|s)$/, '').replace(/[aeo]$/, '');
export const terms = (s: string) => words(s).filter((w) => w.length > 2 && !STOP.has(w) && !/^\d{1,2}$/.test(w)).map(stem).filter((w) => w.length > 2);

const LIMIT = 60_000;
function build(id: string, kind: 'code' | 'chat', title: string, at: number, cwd: string | null, text: string): Conversation {
  const t = new Map<string, number>(); let size = 0; for (const w of terms(title + ' ' + title + ' ' + text)) { t.set(w, (t.get(w) ?? 0) + 1); size++; }
  return { id, kind, title: title.replace(/\s+/g, ' ').trim().slice(0, 80) || 'Conversa sem título', at, cwd, terms: t, size, titleTerms: new Set(terms(title)) };
}
const textOf = (c: unknown): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((p) => (p && typeof p === 'object' && (p as any).type === 'text' ? String((p as any).text) : '')).join(' ') : '');
/** Tira blocos que o próprio Claude Code injeta e que não são conversa. */
const clean = (s: string) => s.replace(/<(system-reminder|command-[a-z]+|local-command-[a-z]+)>[\s\S]*?<\/\1>/g, ' ').replace(/^Caveat:.*$/m, ' ');

export async function readTranscript(file: string): Promise<Conversation | null> {
  const id = path.basename(file, '.jsonl'); if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  let title = '', first = '', text = '', cwd: string | null = null, at = 0, people = 0;
  const input = fs.createReadStream(file, { encoding: 'utf8' }); const rl = readline.createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of rl) {
      if (line.length > 400_000 || !/"type":"(user|assistant|summary|custom-title|ai-title|agent-name)"/.test(line)) continue;
      let m: any; try { m = JSON.parse(line); } catch { continue; }
      // O formato não é uma interface estável: campo ausente ou diferente é ignorado, nunca um erro.
      if (m.type === 'custom-title' || m.type === 'ai-title') { title = String(m.customTitle ?? m.aiTitle ?? m.title ?? title); continue; }
      if (m.type === 'summary') { title ||= String(m.summary ?? ''); continue; }
      if (m.isSidechain || m.isMeta || !m.message) continue;
      cwd ??= typeof m.cwd === 'string' ? m.cwd : null; const ts = Date.parse(m.timestamp ?? ''); if (ts > at) at = ts;
      const s = clean(textOf(m.message.content)).trim(); if (!s) continue;
      if (m.type === 'user') { people++; first ||= s; }
      if (text.length < LIMIT) text += ' ' + s.slice(0, 4000);
    }
  } finally { rl.close(); input.destroy(); }
  return people ? build(id, 'code', title || first, at, cwd, text) : null;
}

/** Lê o conversations.json da exportação oficial do claude.ai (Ajustes, Privacidade, Exportar dados). */
export function readExport(raw: unknown): Conversation[] {
  if (!Array.isArray(raw)) throw new Error('Este não é o conversations.json da exportação do claude.ai.');
  const out: Conversation[] = [];
  for (const c of raw) { if (!c || typeof c.uuid !== 'string' || !/^[0-9a-f-]{36}$/i.test(c.uuid)) continue;
    const text = Array.isArray(c.chat_messages) ? c.chat_messages.map((m: any) => (typeof m?.text === 'string' && m.text ? m.text : textOf(m?.content))).join(' ').slice(0, LIMIT) : '';
    if (c.name || text) out.push(build(c.uuid, 'chat', String(c.name || text.slice(0, 80)), Date.parse(c.updated_at ?? c.created_at ?? '') || 0, null, text)); }
  return out;
}

export class Topics {
  private code = new Map<string, { stamp: string; c: Conversation | null }>(); private chats: Conversation[] = [];
  constructor(private root: string) {}
  setChats(c: Conversation[]) { this.chats = c; }
  get count() { return { code: [...this.code.values()].filter((x) => x.c).length, chat: this.chats.length }; }
  /** Atualiza só os arquivos que mudaram; os mais recentes primeiro. */
  async refresh(maxFiles = 400, maxBytes = 40_000_000) {
    const files: { f: string; m: number; s: number }[] = [];
    for (const d of await fs.promises.readdir(this.root, { withFileTypes: true }).catch(() => [])) { if (!d.isDirectory()) continue; const dir = path.join(this.root, d.name);
      for (const n of await fs.promises.readdir(dir).catch(() => [])) if (n.endsWith('.jsonl')) { const st = await fs.promises.stat(path.join(dir, n)).catch(() => null); if (st?.isFile() && st.size <= maxBytes) files.push({ f: path.join(dir, n), m: st.mtimeMs, s: st.size }); } }
    files.sort((a, b) => b.m - a.m); const keep = files.slice(0, maxFiles), live = new Set(keep.map((x) => x.f)); for (const k of this.code.keys()) if (!live.has(k)) this.code.delete(k);
    for (const { f, m, s } of keep) { const stamp = `${m}:${s}`; if (this.code.get(f)?.stamp === stamp) continue; this.code.set(f, { stamp, c: await readTranscript(f).catch(() => null) }); }
  }
  get(id: string) { return [...this.chats, ...[...this.code.values()].flatMap((x) => (x.c ? [x.c] : []))].find((c) => c.id === id) ?? null; }
  /** BM25 com reforço para o título. "strong" pede mais de uma palavra rara em comum, para não emendar assuntos por acaso. */
  search(text: string, n = 5): Match[] {
    const q = [...new Set(terms(text))]; const all = [...this.chats, ...[...this.code.values()].flatMap((x) => (x.c ? [x.c] : []))]; if (!q.length || !all.length) return [];
    const avg = all.reduce((s, c) => s + c.size, 0) / all.length || 1; const df = new Map(q.map((w) => [w, all.reduce((s, c) => s + (c.terms.has(w) ? 1 : 0), 0)]));
    return all.flatMap((c) => {
      let score = 0, weight = 0, total = 0; const shared: string[] = [];
      for (const w of q) { const d = df.get(w)!, idf = Math.log(1 + (all.length - d + 0.5) / (d + 0.5)), rare = Math.log(1 + (all.length + 1) / (d + 0.5)); total += d ? rare : 1; const tf = c.terms.get(w); if (!tf) continue; shared.push(w); weight += rare; score += (idf + 0.15) * ((tf * 2.2) / (tf + 1.2 * (0.35 + 0.65 * (c.size / avg)))) * (c.titleTerms.has(w) ? 2.2 : 1); }
      if (!shared.length) return []; const cover = weight / total, inTitle = shared.filter((w) => c.titleTerms.has(w)).length; score *= 0.4 + cover;
      const strong = (shared.length >= 2 && cover >= 0.5) || (inTitle >= 1 && cover >= 0.6);
      return [{ conversation: c, score, strong, shared }];
    }).sort((a, b) => Number(b.strong) - Number(a.strong) || b.score - a.score || b.conversation.at - a.conversation.at).slice(0, n);
  }
}
