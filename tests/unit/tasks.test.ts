import { DatabaseSync } from 'node:sqlite';
import { TMP } from '../fixtures/base';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, describe, it, vi } from 'vitest';
import { Store } from '../../src/core/store';
import { TaskQueue } from '../../src/core/queue';
import { createPreparer, type Platform } from '../../src/core/ops';
import type { TaskView } from '../../src/shared/contract';

let dir: string, box: string, outside: string, store: Store, platform: Platform, picked: Set<string>;
let answer: (t: TaskView, s: AbortSignal) => Promise<boolean>, paused: boolean;
let approve: ReturnType<typeof vi.fn>, seen: string[];
const mk = (timeoutMs?: number) => new TaskQueue({ prepare: createPreparer({ store, platform, pickedFiles: picked }), approve: approve as any, isPaused: () => paused, onChange: (t) => seen.push(t.status), timeoutMs });
const put = (n: string, c = n) => fs.writeFile(path.join(box, n), c);
const tree = async (d = box) => (await fs.readdir(d, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => path.relative(d, path.join(e.parentPath, e.name)).replaceAll('\\', '/')).sort();

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(TMP, 'nexus-')); box = path.join(dir, 'caixa'); outside = path.join(dir, 'fora');
  await fs.mkdir(box); await fs.mkdir(outside);
  store = new Store(path.join(dir, 'n.db')); store.addFolder(box);
  platform = { capture: vi.fn(async () => 'ok'), record: vi.fn(async () => 'ok'), recordStop: vi.fn(async () => 'ok'), effect: vi.fn(async () => 'ok'), effectStop: vi.fn(() => 'ok'), lockInput: vi.fn(async () => 'ok'), unlockInput: vi.fn(() => 'ok'), launch: vi.fn(async () => {}), openFile: vi.fn(async () => {}), listWindows: vi.fn(async () => [{ title: 'Bloco', app: 'notepad.exe' }]), focusWindow: vi.fn(async (t) => (t === 'Bloco' ? 'Bloco' : null)), startGuard: vi.fn(async () => 'ok'), openUrl: vi.fn(async () => {}), openClaude: vi.fn(async () => 'ok'), closeWindows: vi.fn(async (t) => (t === 'Bloco' ? ['Bloco'] : [])), showWindow: vi.fn(async (t) => (t === 'Bloco' ? 'Bloco' : null)), media: vi.fn(async () => {}), power: vi.fn(async () => {}), openSettings: vi.fn(async () => {}), terminal: vi.fn(async () => ({ code: 0, out: 'oi' })), trash: vi.fn(async () => {}) };
  picked = new Set(); paused = false; seen = []; answer = async () => true; approve = vi.fn((t, s) => answer(t, s));
});
afterEach(async () => { store.close(); await fs.rm(dir, { recursive: true, force: true }); });
const go = (q: TaskQueue, op: any, origin: 'user' | 'claude' = 'user') => q.wait(q.submit(op, origin, 't').id)!;

describe('organizar pasta', () => {
  it('mostra o plano, move sem sobrescrever e desfaz por completo', async () => {
    await put('a.jpg'); await put('b.pdf'); await put('sem'); await put('x.crdownload'); await put('.oculto');
    await fs.mkdir(path.join(box, 'Imagens')); await fs.writeFile(path.join(box, 'Imagens', 'a.jpg'), 'ANTIGO');
    const before = await tree(); const q = mk();
    const t = await go(q, { op: 'folder.organize', path: box, mode: 'type' });
    expect(t.status).toBe('done'); expect(t.plan!.steps).toHaveLength(3); expect(approve).toHaveBeenCalledOnce();
    expect(await tree()).toEqual(['.oculto', 'Documentos/b.pdf', 'Imagens/a (2).jpg', 'Imagens/a.jpg', 'Outros/sem', 'x.crdownload'].sort());
    expect(await fs.readFile(path.join(box, 'Imagens/a.jpg'), 'utf8')).toBe('ANTIGO');
    const u = await go(q, { op: 'folder.undo', journalId: t.undoId });
    expect(u.status).toBe('done'); expect(await tree()).toEqual(before);
    expect((await fs.readdir(box)).includes('Documentos')).toBe(false);
    expect((await go(q, { op: 'folder.undo', journalId: t.undoId })).error).toMatch(/já foi desfeita/);
  });
  it('recusa: nada muda', async () => { await put('a.jpg'); answer = async () => false; const t = await go(mk(), { op: 'folder.organize', path: box, mode: 'type' }); expect(t.status).toBe('denied'); expect(await tree()).toEqual(['a.jpg']); });
  it('cancelar durante a aprovação: nada muda', async () => {
    await put('a.jpg'); const q = mk();
    answer = (_t, s) => new Promise((r) => s.addEventListener('abort', () => r(true)));
    const v = q.submit({ op: 'folder.organize', path: box, mode: 'type' }, 'user', 't'); const w = q.wait(v.id)!;
    await vi.waitFor(() => expect(q.get(v.id)!.status).toBe('approval')); q.cancel(v.id);
    expect((await w).status).toBe('cancelled'); expect(await tree()).toEqual(['a.jpg']);
  });
  it('cancelar no meio: para, informa a contagem real e permite desfazer', async () => {
    for (let i = 0; i < 60; i++) await put(`f${i}.txt`);
    const q = mk(); let id = '';
    const q2 = new TaskQueue({ prepare: createPreparer({ store, platform, pickedFiles: picked }), approve: async () => true, isPaused: () => false, onChange: (t) => { if ((t.progress ?? 0) > 0.3) q2.cancel(id); } });
    id = q2.submit({ op: 'folder.organize', path: box, mode: 'type' }, 'user', 't').id;
    const t = await q2.wait(id)!; expect(t.status).toBe('cancelled');
    const moved = (await tree()).filter((f) => f.startsWith('Documentos')).length;
    expect(moved).toBeGreaterThan(0); expect(moved).toBeLessThan(60); expect(t.result).toContain(`${moved} de 60`);
    expect((await go(q, { op: 'folder.undo', journalId: t.undoId })).status).toBe('done'); expect((await tree()).every((f) => !f.includes('/'))).toBe(true);
  });
  it('subpasta que é atalho para fora não recebe arquivos', async () => {
    await put('a.jpg'); await fs.symlink(outside, path.join(box, 'Imagens'));
    const t = await go(mk(), { op: 'folder.organize', path: box, mode: 'type' });
    expect(t.status).toBe('failed'); expect(await fs.readdir(outside)).toEqual([]); expect(await tree()).toContain('a.jpg');
  });
});
describe('limites', () => {
  it('pasta não liberada, atalho e ".." são recusados antes da aprovação', async () => {
    await fs.symlink(outside, path.join(box, 'link'));
    for (const p of [outside, path.join(box, 'link'), box + '/../fora', '/etc']) expect((await go(mk(), { op: 'folder.organize', path: p, mode: 'type' }, 'claude')).status, p).toBe('failed');
    expect(approve).not.toHaveBeenCalled();
  });
  it('documento novo não sobrescreve', async () => {
    const op = { op: 'document.create', folder: box, name: 'nota', ext: 'md', content: 'oi' };
    expect((await go(mk(), op)).status).toBe('done'); expect((await go(mk(), { ...op, content: 'outro' })).error).toMatch(/Já existe/);
    expect(await fs.readFile(path.join(box, 'nota.md'), 'utf8')).toBe('oi');
  });
  it('abrir arquivo: só escolhido ou em pasta liberada, nunca executável', async () => {
    const f = path.join(outside, 'a.txt'); await fs.writeFile(f, ''); await put('v.exe');
    expect((await go(mk(), { op: 'file.open', path: f })).status).toBe('failed'); picked.add(f);
    expect((await go(mk(), { op: 'file.open', path: f })).status).toBe('done');
    expect((await go(mk(), { op: 'file.open', path: path.join(box, 'v.exe') })).error).toMatch(/executa código/);
    expect(platform.openFile).toHaveBeenCalledTimes(1);
  });
  it('programa não liberado não abre', async () => { expect((await go(mk(), { op: 'app.open', appId: 'nada' })).status).toBe('failed'); expect(platform.launch).not.toHaveBeenCalled(); });
  it('pausa que chega durante a aprovação impede a execução', async () => { await put('a.jpg'); answer = async () => { paused = true; return true; }; expect((await go(mk(), { op: 'folder.organize', path: box, mode: 'type' })).status).toBe('denied'); expect(await tree()).toEqual(['a.jpg']); });
  it('falha não trava a fila', async () => { const q = mk(); const a = q.submit({ op: 'window.focus', title: 'nada' }, 'user', 'a'), b = q.submit({ op: 'window.focus', title: 'Bloco' }, 'user', 'b'); expect((await q.wait(a.id)!).status).toBe('failed'); expect((await q.wait(b.id)!).status).toBe('done'); });
  it('tempo limite interrompe', async () => { platform.listWindows = () => new Promise((_, r) => setTimeout(() => r(new Error('x')), 80)); const t = await go(mk(20), { op: 'window.list' }); expect(t.status).toBe('failed'); expect(t.error).toMatch(/limite/); });
});
describe('ações novas da conversa', () => {
  const mv = (from: string, folder: string, name: string, copy = false) => ({ op: 'file.move', from, folder, name, copy });
  it('move, renomeia e copia sem sobrescrever', async () => {
    await put('a.txt', 'A'); await put('b.txt', 'B'); const q = mk(); expect((await go(q, { op: 'folder.create', folder: box, name: 'Nova' })).status).toBe('done'); expect((await go(q, { op: 'folder.create', folder: box, name: 'Nova' })).error).toMatch(/Já existe/);
    expect((await go(q, mv(path.join(box, 'a.txt'), box, 'b.txt'))).error).toMatch(/Já existe/); expect(await fs.readFile(path.join(box, 'b.txt'), 'utf8')).toBe('B');
    expect((await go(q, mv(path.join(box, 'a.txt'), path.join(box, 'Nova'), 'c.txt'))).status).toBe('done'); expect((await go(q, mv(path.join(box, 'b.txt'), path.join(box, 'Nova'), 'b.txt', true))).status).toBe('done'); expect(await tree()).toEqual(['Nova/b.txt', 'Nova/c.txt', 'b.txt']);
    expect((await go(q, mv(path.join(box, 'Nova'), path.join(box, 'Nova'), 'x'))).error).toMatch(/dentro dela mesma/);
  });
  it('fora das pastas liberadas, e a própria pasta liberada, ficam intocadas', async () => {
    await fs.writeFile(path.join(outside, 's.txt'), 's'); await put('a.txt'); const q = mk();
    for (const op of [mv(path.join(outside, 's.txt'), box, 's.txt'), mv(path.join(box, 'a.txt'), outside, 'a.txt'), mv(path.join(box, 'a.txt'), box, '../a.txt'), mv(box, box, 'x'), { op: 'file.trash', path: path.join(outside, 's.txt') }, { op: 'file.trash', path: box }, { op: 'folder.open', path: outside }]) expect((await go(q, op)).status, JSON.stringify(op)).toBe('failed');
    expect(platform.trash).not.toHaveBeenCalled(); expect((await go(q, { op: 'file.trash', path: path.join(box, 'a.txt') })).status).toBe('done'); expect(platform.trash).toHaveBeenCalledTimes(1); expect(await fs.readdir(outside)).toEqual(['s.txt']);
  });
  it('janela que não existe vira erro claro', async () => { const q = mk(); expect((await go(q, { op: 'window.close', title: 'Bloco' })).status).toBe('done'); expect((await go(q, { op: 'window.close', title: 'nada' })).error).toMatch(/Nenhuma janela/); });
  it('o clique no avatar não espera a tarefa que já está rodando', async () => {
    let free = () => {}; platform.listWindows = () => new Promise((ok) => { free = () => ok([]); }); const q = mk(); const slow = q.submit({ op: 'window.list' }, 'user', 'lenta'); await vi.waitFor(() => expect(q.get(slow.id)!.status).toBe('running'));
    const fast = q.submit({ op: 'claude.open', target: 'tab' }, 'user', 'clique', true); expect((await q.wait(fast.id)!).status).toBe('done'); expect(q.get(slow.id)!.status).toBe('running'); free(); expect((await q.wait(slow.id)!).status).toBe('done');
  });
});
describe('controle total e estúdio', () => {
  it('com ele, qualquer pasta e qualquer arquivo valem; sem ele, só o liberado', async () => {
    const f = path.join(outside, 'rodar.bat'); await fs.writeFile(f, 'x'); let full = false; const q = new TaskQueue({ prepare: createPreparer({ store, platform, pickedFiles: picked, full: () => full, free: () => ({ apps: [], folders: full ? [dir] : [] }) }), approve: approve as any, isPaused: () => false, isFree: () => true, onChange: () => {} });
    expect((await go(q, { op: 'file.open', path: f })).status).toBe('failed'); full = true; expect((await go(q, { op: 'file.open', path: f })).status).toBe('done'); expect(platform.openFile).toHaveBeenCalledWith(await fs.realpath(f));
  });
  it('gravar espera aprovação quando o Claude pede sem o modo livre; parar não', async () => {
    const q = mk(); await go(q, { op: 'record.start', what: 'screen', sound: 'pc', minutes: 1, monitor: 1, face: false }, 'claude'); expect(approve).toHaveBeenCalledTimes(1); for (const op of ['record.stop', 'effect.stop', 'input.unlock']) expect((await go(q, { op }, 'claude')).status).toBe('done'); expect(approve).toHaveBeenCalledTimes(1);
  });
});
describe('armazenamento', () => {
  it('persiste, remove segredos, exporta e sobrevive a reinício', () => {
    store.setSettings({ economy: true }); store.close(); store = new Store(path.join(dir, 'n.db')); expect(store.settings().economy).toBe(true); expect(store.exportAll().folders).toEqual([box]);
  });
  it('a Conversa antiga continua exportável até a pessoa apagar', () => {
    const db = new DatabaseSync(path.join(dir, 'n.db')); db.exec("INSERT INTO chat VALUES('a','user','oi',1); INSERT INTO memory VALUES('b','preferencia','listas',2); INSERT INTO settings VALUES('wakeWord','true')"); db.close();
    expect(store.oldCount()).toBe(2); expect(store.settings()).not.toHaveProperty('wakeWord'); expect(store.exportAll()).toMatchObject({ chat: [{ text: 'oi' }], memory: [{ text: 'listas' }] }); store.clearOld(); expect(store.oldCount()).toBe(0);
  });
});
