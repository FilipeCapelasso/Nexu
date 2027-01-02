import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { answer, GUIDE, guide, toolsFor, httpsUrl, sessionSettings, StepSchema, TOOLS, type Hands } from '../../src/core/tools';
import { findFiles, listFolder, readText } from '../../src/core/explore';
import { lookProblem, touchProblem } from '../../src/core/sensitive';
import { Bridge } from '../../src/main/bridge';
import { centralCommand } from '../../src/main/console';
import { keyCodes, keyInput, keyList, mouseInput, textList } from '../../src/main/input';

const hands = () => ({ apps: () => [{ id: 'a1', name: 'Bloco de Notas', path: 'x' }], run: vi.fn(async () => 'feito'), status: () => 'tudo certo', find: vi.fn(), list: vi.fn(), guardStart: vi.fn(async () => 'de guarda'), guardStop: vi.fn(() => 'livre'), guardWait: vi.fn(async () => 'quieto'), look: vi.fn(async () => ({ data: 'AAAA', mimeType: 'image/jpeg', note: 'tela' })), controlStart: vi.fn(), controlStep: vi.fn(), controlRun: vi.fn(async () => ({ data: 'AAAA', mimeType: 'image/jpeg', note: 'tela' })), pose: vi.fn(() => 'Pronto.'), controlEnd: () => 'ok', update: vi.fn(async () => 'pronta'), say: () => 'ok' }) as unknown as Hands & Record<string, any>;
const sig = new AbortController().signal; const call = (h: Hands, name: string, args: unknown = {}) => answer({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, h, '1', sig) as Promise<any>;

describe('ferramentas das ordens do celular', () => {
  it('o terminal só é oferecido no controle total', () => {
    expect([...toolsFor(false)].filter((k) => /shell|comando|terminal|exec|apagar|excluir|delet|senha/i.test(k))).toEqual([]); expect(toolsFor(true)).toContain('terminal');
  });
  it('controle total: nada pergunta, e só o terminal do Nexus vale', () => { const { allow, deny } = sessionSettings(true).permissions; for (const n of Object.keys(TOOLS)) expect(allow).toContain(`mcp__nexus__${n}`); expect(deny).toEqual(expect.arrayContaining(['Bash', 'PowerShell'])); expect(sessionSettings().permissions.allow).not.toContain('mcp__nexus__terminal'); expect(guide(true)).toContain('controle total'); expect(guide()).toBe(GUIDE); expect(GUIDE).not.toMatch(/controle total|administrador/); });
  it('controle total: janelas do sistema valem; banco e senhas só com a outra chave', () => { const t = { title: 'x', app: 'powershell.exe' }, b = { title: 'Nubank', app: 'chrome.exe' }; expect(touchProblem(t, [t], { full: true })).toBeNull(); expect(touchProblem(b, [b], { full: true })).toBeTruthy(); expect(touchProblem(b, [b], { full: true, everything: true })).toBeNull(); expect(touchProblem(b, [b], { everything: true })).toBeTruthy(); });
  it('o que é sensível pergunta no celular; o terminal é negado', () => {
    const { allow, deny } = sessionSettings().permissions; for (const n of ['tela_olhar', 'controle_assumir', 'vigiar_parar']) expect(allow).not.toContain(`mcp__nexus__${n}`);
    for (const n of ['programa_abrir', 'vigiar_iniciar', 'controle_usar']) expect(allow).toContain(`mcp__nexus__${n}`); expect(deny).toEqual(expect.arrayContaining(['Bash', 'PowerShell'])); expect(allow.some((a) => /\*$/.test(a) && a.startsWith('mcp'))).toBe(false);
  });
  it('conversa o protocolo e lista esquemas fechados', async () => {
    const h = hands(); expect(((await answer({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, h, '1', sig)) as any).result.protocolVersion).toBe('2025-06-18'); expect(await answer({ jsonrpc: '2.0', method: 'notifications/initialized' }, h, '1', sig)).toBeNull();
    const { tools } = ((await answer({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, h, '1', sig)) as any).result; expect(tools).toHaveLength(Object.keys(TOOLS).length); for (const t of tools) expect(t.inputSchema).toMatchObject({ type: 'object', additionalProperties: false });
  });
  it('abre programa pelo nome, recusa dados a mais e devolve imagem', async () => {
    const h = hands(); expect((await call(h, 'programa_abrir', { nome: 'bloco de notas' })).result.content[0].text).toBe('feito'); expect(h.run).toHaveBeenCalledWith({ op: 'app.open', appId: 'a1' });
    expect((await call(h, 'programa_abrir', { nome: 'xyzw' })).result.isError).toBe(true); expect((await call(h, 'programa_abrir', { nome: 'bloco', cmd: 'x' })).result.isError).toBe(true); expect((await call(h, 'constructor')).error).toBeTruthy(); expect((await call(h, 'tela_olhar')).result.content[0]).toMatchObject({ type: 'image', mimeType: 'image/jpeg' });
  });
  it('endereços: só https comum', () => { expect(httpsUrl('exemplo.com/a')).toBe('https://exemplo.com/a'); expect(httpsUrl('http://exemplo.com')).toBe('https://exemplo.com/'); for (const u of ['file:///c:/x', 'javascript:alert(1)', 'https://a:b@c.com']) expect(() => httpsUrl(u)).toThrow(); });
  it('mudar arquivos, fechar programas e desligar perguntam no celular', () => { const { allow } = sessionSettings().permissions; for (const n of ['arquivo_ler', 'arquivo_mover', 'arquivo_lixeira', 'janela_fechar', 'energia']) { expect(Object.keys(TOOLS)).toContain(n); expect(allow).not.toContain(`mcp__nexus__${n}`); } });
  it('gravar, cobrir a tela e travar perguntam no celular; parar nunca pergunta', () => { const { allow } = sessionSettings().permissions; for (const n of ['tela_capturar', 'gravar_iniciar', 'efeito_iniciar', 'entrada_travar']) expect(allow).not.toContain(`mcp__nexus__${n}`); for (const n of ['gravar_parar', 'efeito_parar', 'entrada_liberar']) expect(allow).toContain(`mcp__nexus__${n}`); });
  it('traduz os pedidos de tela, som e efeito, com padrões seguros', async () => {
    const h = hands(); await call(h, 'gravar_iniciar', { o_que: 'tela' }); expect(h.run).toHaveBeenLastCalledWith({ op: 'record.start', what: 'screen', sound: 'pc', minutes: 30, monitor: 1, face: false });
    await call(h, 'efeito_iniciar', { tipo: 'travar' }); expect(h.run).toHaveBeenLastCalledWith({ op: 'effect.start', kind: 'freeze', seconds: 15, strength: 6, block: true, noise: false }); await call(h, 'efeito_iniciar', { tipo: 'glitch', segundos: 3 }); expect(h.run).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'glitch', seconds: 3, block: false }));
    await call(h, 'tela_capturar', { janela: 'Bloco' }); expect(h.run).toHaveBeenLastCalledWith({ op: 'screen.capture', monitor: 0, face: false, window: 'Bloco' }); await call(h, 'avatar_agir', { lugar: 'centro', expressao: 'raiva' }); expect(h.pose).toHaveBeenCalledWith('rage', 10, 'centro'); expect((await call(h, 'efeito_iniciar', { tipo: 'travar', segundos: 99999 })).result.isError).toBe(true);
  });
  it('várias ações em um pedido só', async () => { const h = hands(), passos = [{ acao: 'clicar', x: 1, y: 2 }, { acao: 'digitar', texto: 'oi' }]; expect((await call(h, 'controle_sequencia', { passos })).result.content[0].type).toBe('image'); expect(h.controlRun).toHaveBeenCalledWith(passos, expect.anything()); expect(StepSchema.safeParse({ acao: 'formatar' }).success).toBe(false); });
  it('o guia cita só ferramentas que existem', () => { for (const n of (GUIDE + guide(true)).match(/\b(vigiar|controle|avatar|tela|gravar|efeito|entrada)_[a-z_]+/g)!) expect(Object.keys(TOOLS)).toContain(n); });
});
describe('ponte local', () => {
  let b: Bridge; const seen: string[] = []; const h = hands(); beforeAll(async () => { b = new Bridge({ token: 'segredo', version: '1', hands: h, seen: (m, t) => seen.push(t ?? m), warn: () => {} }); await b.start(0); }); afterAll(() => b.stop());
  const post = (o: { auth?: string; origin?: string; body?: string; path?: string } = {}) => fetch(b.url.replace('/mcp', o.path ?? '/mcp'), { method: 'POST', headers: { authorization: o.auth ?? 'Bearer segredo', 'content-type': 'application/json', ...(o.origin ? { origin: o.origin } : {}) }, body: o.body ?? JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) });
  it('só atende com a senha e fora do navegador', async () => { expect((await post()).status).toBe(200); expect((await post({ auth: 'Bearer outra' })).status).toBe(401); expect((await post({ auth: '' })).status).toBe(401); expect((await post({ origin: 'https://mau.com' })).status).toBe(403); expect((await post({ path: '/x' })).status).toBe(404); expect((await post({ body: '{' })).status).toBe(400); expect((await fetch(b.url, { headers: { authorization: 'Bearer segredo' } })).status).toBe(405); });
  it('recusa pedido grande', async () => { const r = await post({ body: 'x'.repeat(1_100_000) }).then((x) => x.status, () => 413); expect(r).toBe(413); });
  it('a espera da guarda chega como fluxo', async () => { const r = await post({ body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'vigiar_esperar', arguments: { minutos: 1 } } }) }); expect(r.headers.get('content-type')).toContain('text/event-stream'); expect(await r.text()).toMatch(/event: message\ndata: .*"id":7.*quieto/); });
});
describe('janelas privadas e terminais', () => {
  const w = (title: string, app = 'chrome.exe', min = false) => ({ title, app, min });
  it.each(['Nubank - Internet Banking', 'Itaú | Conta', 'Banco do Brasil - Edge', 'Mercado Pago', 'Checkout - Loja', 'Bitwarden'])('não olha: %s', (t) => { expect(lookProblem([w('Notas'), w(t)])).toBeTruthy(); expect(lookProblem([w(t, 'chrome.exe', true)])).toBeNull(); });
  it.each(['Banco de dados - Supabase', 'Itaúnas - Google', 'Planilha de clientes', 'Pesquisa'])('olha: %s', (t) => expect(lookProblem([w(t)])).toBeNull());
  it('não digita em terminal nem na caixa Executar', () => { for (const x of [w('x', 'powershell.exe'), w('x', 'WindowsTerminal.exe'), w('Executar', 'explorer.exe'), w('x', 'regedit.exe')]) expect(touchProblem(x, [x])).toBeTruthy(); expect(touchProblem(w('Bloco', 'notepad.exe'), [])).toBeNull(); });
});
describe('mouse e teclado', () => {
  it('estruturas do Windows de 40 bytes com a marca do Nexus', () => { const k = keyInput(0, 0xe7, 4), m = mouseInput(0x800, -120); expect([k.length, k.readUInt32LE(0), k.readUInt16LE(10), k.readUInt32LE(12), k.readUInt32LE(24)]).toEqual([40, 1, 0xe7, 4, 0x4e585553]); expect([m.length, m.readUInt32LE(0), m.readInt32LE(16), m.readUInt32LE(20), m.readUInt32LE(32)]).toEqual([40, 0, -120, 0x800, 0x4e585553]); });
  it('atalho aperta em ordem e solta ao contrário; texto vira pares', () => { expect(keyList('ctrl+s').map((b) => [b.readUInt16LE(8), b.readUInt32LE(12)])).toEqual([[17, 0], [83, 0], [83, 2], [17, 2]]); expect(textList('ç\n')).toHaveLength(4); });
  it('entende qualquer combinação e recusa a que não existe', () => { expect(keyCodes('win+r')).toEqual([91, 82]); expect(keyCodes('Ctrl + Shift + Esc')).toEqual([17, 16, 27]); expect(keyCodes('f12')).toEqual([123]); expect(keyCodes('alt+tab')).toEqual([18, 9]); expect(keyCodes('shift+home')).toEqual([16, 36]); for (const k of ['Page Down', 'página abaixo', 'pagedown']) expect(keyCodes(k)).toEqual([34]); for (const k of ['banana', 'ctrl+', '', 'a+b+c+d+e+f']) expect(() => keyCodes(k)).toThrow('Não conheço'); });
});
describe('console e arquivos', () => {
  it('comando fixo e caminhos perigosos recusados', () => { expect(centralCommand('C:\\a b\\claude.exe', 'C:\\d\\p.json')).toBe('/d /s /c "start "Nexus - ordens do celular" /wait "C:\\a b\\claude.exe" remote-control --name Nexus --permission-mode default --settings "C:\\d\\p.json""'); expect(() => centralCommand('C:\\a&b\\claude.exe', 'x')).toThrow(); });
  it('procura e lista só dentro do que foi liberado', async () => {
    const d = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP ?? os.tmpdir(), 'nx-')), a = path.join(d, 'Docs'), fora = path.join(d, 'fora'); fs.mkdirSync(path.join(a, 'sub/node_modules'), { recursive: true }); fs.mkdirSync(fora); fs.writeFileSync(path.join(a, 'sub/Planilha de Clientes.xlsx'), 'x'); fs.writeFileSync(path.join(a, 'sub/node_modules/clientes.js'), 'x'); fs.writeFileSync(path.join(fora, 'clientes.txt'), 'x'); if (process.platform !== 'win32') fs.symlinkSync(fora, path.join(a, 'atalho'));
    const r = await findFiles([a], 'clientes planilha'); expect(r).toContain('Planilha de Clientes.xlsx'); expect(await findFiles([a], 'clientes')).not.toMatch(/node_modules|fora/); await expect(listFolder([a], fora)).rejects.toThrow('não está liberada'); expect(await listFolder([a], a)).toContain('[pasta] sub'); fs.writeFileSync(path.join(a, '.env'), 'x'); fs.writeFileSync(path.join(a, 'foto'), Buffer.from([1, 0, 2])); expect(await readText([a], path.join(a, 'sub/Planilha de Clientes.xlsx'))).toBe('x'); for (const f of [path.join(fora, 'clientes.txt'), path.join(a, '.env'), path.join(a, 'foto'), a]) await expect(readText([a], f)).rejects.toThrow(); fs.rmSync(d, { recursive: true, force: true });
  });
});
