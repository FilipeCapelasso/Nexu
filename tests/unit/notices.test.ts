import fs from 'node:fs'; import path from 'node:path';
import { TMP } from '../fixtures/base';
import { afterEach, describe, expect, it } from 'vitest';
import { hasHooks, parseNotice, setHooks, withHooks, withoutHooks } from '../../src/core/hooks';
import { findApp } from '../../src/core/find-app';
const dirs: string[] = []; const tmp = () => { const d = fs.mkdtempSync(path.join(TMP, 'nx-')); dirs.push(d); return d; };
afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

describe('achar programa pelo nome', () => {
  const apps = ['Calculadora', 'Google Chrome', 'WhatsApp', 'Visual Studio Code'].map((name, i) => ({ id: `s${i}`, name, path: 'x' }));
  it.each([['calculadora', 's0'], ['Chrome', 's1'], ['whatsap', 's2'], ['WHATSAPP', 's2'], ['visual studio code', 's3']])('%s', (n, id) => expect(findApp(n, apps)?.id).toBe(id));
  it.each(['x', 'photoshop', '', '???'])('não inventa: “%s”', (n) => expect(findApp(n, apps)).toBeNull());
});
describe('avisos do Claude Code', () => {
  it('acrescenta e retira só o que é do Nexus', () => { const f = path.join(tmp(), '.claude', 'settings.json'); fs.mkdirSync(path.dirname(f)); const orig = { model: 'x', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'meu' }] }] } }; fs.writeFileSync(f, JSON.stringify(orig)); setHooks(f, true); setHooks(f, true); expect(hasHooks(f)).toBe(true); const s = JSON.parse(fs.readFileSync(f, 'utf8')); expect(s.hooks.Stop).toHaveLength(2); expect(s.hooks.PermissionRequest).toHaveLength(1); expect(s.hooks.PermissionRequest[0].hooks[0].async).toBe(true); expect(JSON.parse(fs.readFileSync(f + '.antes-do-nexus', 'utf8'))).toEqual(orig); setHooks(f, false); expect(JSON.parse(fs.readFileSync(f, 'utf8'))).toEqual(orig); });
  it('não toca em arquivo com erro', () => { const f = path.join(tmp(), 'settings.json'); fs.writeFileSync(f, '{ruim'); expect(() => setHooks(f, true)).toThrow(/Nada foi alterado/); expect(fs.readFileSync(f, 'utf8')).toBe('{ruim'); });
  it('cria o arquivo quando não existe', () => { const f = path.join(tmp(), 'a', 'settings.json'); setHooks(f, true); expect(hasHooks(f)).toBe(true); expect(withoutHooks(withHooks({}))).toEqual({}); });
  it('resume sem expor comando nem segredo', () => {
    expect(parseNotice(JSON.stringify({ hook_event_name: 'PermissionRequest', session_id: 's', cwd: 'C:\\proj\\loja', tool_name: 'Bash', tool_input: { command: 'curl -H "Authorization: Bearer abcdefghijkl"' } }))).toEqual({ kind: 'permission', session: 's', project: 'loja', what: 'executar um comando' });
    expect(parseNotice(JSON.stringify({ hook_event_name: 'PermissionRequest', session_id: 's', cwd: '/a/b', tool_name: 'Write', tool_input: { file_path: '/a/b/x.txt', content: 'segredo' } }))!.what).toBe('criar um arquivo: x.txt');
    expect(parseNotice(JSON.stringify({ hook_event_name: 'Stop', session_id: 's', cwd: '/a/b', last_assistant_message: '**Pronto**, token=abc123xyz' }))).toMatchObject({ kind: 'done', what: 'Pronto, token=[removido]' });
    expect(parseNotice('lixo')).toBeNull(); expect(parseNotice('{"hook_event_name":"PreToolUse"}')).toBeNull();
  });
});
