import { describe, expect, it } from 'vitest';
import { decide } from '../../src/core/policy';
import { OperationSchema, REQUESTS, type Operation } from '../../src/shared/contract';
import { blockedAppReason, blockedFolderReason, isExecutableFile, isUnsafeForm, safeFileName } from '../../src/core/paths';
import { redact } from '../../src/core/redact';

const all: Operation[] = [
  { op: 'apps.list' }, { op: 'app.open', appId: 'a' }, { op: 'window.list' }, { op: 'window.focus', title: 'xx' }, { op: 'file.open', path: '/a' },
  { op: 'folder.organize', path: '/a', mode: 'type' }, { op: 'folder.undo', journalId: 'j' }, { op: 'document.create', folder: '/a', name: 'n', ext: 'md', content: '' }, { op: 'claude.open', target: 'tab' },
  { op: 'window.close', title: 'xx' }, { op: 'window.state', title: 'xx', state: 'minimize' }, { op: 'media', key: 'up', times: 1 }, { op: 'power', action: 'shutdown' }, { op: 'settings.open', page: 'som' }, { op: 'file.move', from: '/a', folder: '/b', name: 'c', copy: false }, { op: 'file.trash', path: '/a' },
];
describe('política de permissões', () => {
  it('nada pedido pelo Claude executa sem aprovação, salvo listar programas liberados', () => {
    for (const op of all) expect(decide(op, 'claude', { paused: false }).kind, op.op).toBe(op.op === 'apps.list' ? 'allow' : 'ask');
  });
  it('mudança em lote pede aprovação até quando a pessoa inicia', () => {
    for (const op of all.filter((o) => o.op.startsWith('folder.') || o.op === 'power' || o.op === 'file.trash')) expect(decide(op, 'user', { paused: false }).kind).toBe('ask');
  });
  it('pausado nega tudo', () => { for (const op of all) for (const o of ['user', 'claude'] as const) expect(decide(op, o, { paused: true }).kind).toBe('deny'); });
  it('operações fora do contrato ou com campos extras são recusadas', () => {
    expect(OperationSchema.safeParse({ op: 'shell.run', cmd: 'x' }).success).toBe(false);
    expect(OperationSchema.safeParse({ op: 'folder.organize', path: '/a', mode: 'type', approved: true }).success).toBe(false);
    expect(OperationSchema.safeParse({ op: 'document.create', folder: '/a', name: 'n', ext: 'exe', content: '' }).success).toBe(false);
  });
  it('terminal: negado sempre, menos no controle total', () => { const op = { op: 'terminal', command: 'dir', minutes: 1 } as const; for (const o of ['user', 'claude'] as const) { expect(decide(op, o, { paused: false, free: true }).kind).toBe('deny'); expect(decide(op, o, { paused: false, full: true }).kind).toBe('allow'); expect(decide(op, o, { paused: true, full: true }).kind).toBe('deny'); } expect(REQUESTS['settings.set'].safeParse({ fullControl: true }).success).toBe(false); });
  it('não existe canal de shell no IPC', () => { expect(Object.keys(REQUESTS).filter((k) => /shell|exec|eval|command|spawn/i.test(k))).toEqual([]); });
});
describe('caminhos do Windows', () => {
  const env = { SystemRoot: 'C:\\Windows', ProgramFiles: 'C:\\Program Files', ProgramData: 'C:\\ProgramData' } as NodeJS.ProcessEnv;
  const why = (p: string) => blockedFolderReason(p, env, 'win32', 'C:\\Users\\Ana');
  it.each(['C:\\', 'D:\\', 'C:\\Windows\\System32', 'c:\\windows', 'C:\\Program Files\\X', 'C:\\Users\\Ana', 'C:\\Users', 'C:\\Users\\Ana\\AppData\\Local', 'C:\\Users\\Ana\\.ssh', '\\\\servidor\\x', '\\\\?\\C:\\x', 'C:\\a\\..\\Windows', 'relativo', 'C:\\x:fluxo'])('bloqueia %s', (p) => expect(why(p)).toBeTruthy());
  it.each(['C:\\Users\\Ana\\Downloads', 'D:\\Fotos', 'C:\\Users\\Ana\\Documents\\Notas'])('libera %s', (p) => expect(why(p)).toBeNull());
  it('interpretadores não podem ser liberados', () => {
    for (const n of ['cmd.exe', 'PowerShell.exe', 'wt.exe', 'mshta.exe', 'rundll32.exe']) expect(blockedAppReason(`C:\\Windows\\System32\\${n}`, 'win32')).toBeTruthy();
    expect(blockedAppReason('C:\\Windows\\System32\\notepad.exe', 'win32')).toBeNull();
    expect(blockedAppReason('C:\\x\\a.bat', 'win32')).toBeTruthy();
  });
  it('formas inseguras', () => { expect(isUnsafeForm('C:/ok/a', 'win32')).toBe(false); expect(isUnsafeForm('//srv/a', 'win32')).toBe(true); });
  it('arquivos executáveis, inclusive com ponto ou espaço no fim', () => { for (const f of ['a.EXE', 'a.lnk', 'a.exe.', 'a.bat ', 'x.docm']) expect(isExecutableFile(f)).toBe(true); expect(isExecutableFile('a.pdf')).toBe(false); });
  it('nomes de arquivo', () => { for (const n of ['a/b', 'CON', 'nul.txt', '..', 'a:b', ' ']) expect(safeFileName(n)).toBeNull(); expect(safeFileName('Relatório 1')).toBe('Relatório 1'); });
});
describe('logs sem segredos', () => {
  it('remove chaves, tokens, e-mails e o nome do usuário', () => {
    const t = redact('sk-ant-api03-ABCDEFGH Bearer abcdefghijkl senha: hunter2 "token":"zzz" eu@x.com C:\\Users\\Ana\\a.txt ghp_ABCDEFGHIJKLMNOP eyJhbGciOiJI.eyJzdWIiOiIx.abc');
    for (const s of ['ABCDEFGH', 'abcdefghijkl', 'hunter2', 'zzz', 'eu@x.com', 'Ana', 'eyJ']) expect(t).not.toContain(s);
  });
});
