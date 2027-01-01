import fs from 'node:fs'; import path from 'node:path';
import { TMP } from '../fixtures/base';
import { afterEach, describe, expect, it } from 'vitest';
import { Ear, type EarEvent } from '../../src/core/ear';
import { hasHooks, parseNotice, setHooks, withHooks, withoutHooks } from '../../src/core/hooks';
import { findApp, quickIntent, wantsAction } from '../../src/core/intent';
import { readExport, Topics } from '../../src/core/topics';
import { wakeCall } from '../../src/core/wake';
const dirs: string[] = []; const tmp = () => { const d = fs.mkdtempSync(path.join(TMP, 'nx-')); dirs.push(d); return d; };
afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

describe('chamado "Parceiro"', () => {
  it.each([['Parceiro, abre a calculadora.', 'abre a calculadora.'], ['E aí, parceiro! Que horas são?', 'Que horas são?'], ['Parcero abre o YouTube', 'abre o YouTube'], ['Fala, parça.', ''], ['Ô parceirinho, pesquisa motos clássicas', 'pesquisa motos clássicas'], ['Par ceiro, tudo bem?', 'tudo bem?'], ['Nexus, me ajuda', 'me ajuda'], ['Meu parceiro, abre o Claude', 'abre o Claude'], ['Parceiro!', '']])('atende "%s"', (a, b) => { expect(wakeCall(a)).toBe(b); });
  it.each(['O primeiro dia foi bom', 'O terceiro lugar', 'Janeiro eu tiro férias', 'Dinheiro na mão', 'A parceria com eles acabou', 'O padeiro chegou', 'Meu parceiro de trabalho saiu', 'Ontem falei com um parceiro nosso', 'Parece que vai chover', 'Pareceu bom', 'Passageiro do voo', '', '...'])('ignora "%s"', (a) => { expect(wakeCall(a)).toBeNull(); });
});

describe('escuta', () => {
  // Cada quadro leva um número no lugar do som; o "texto" vem do mapa.
  const rig = (texts: string[]) => { const ev: EarEvent[] = [], heard: number[] = []; let t = 0; const ear = new Ear({ now: () => t, speech: (f) => f[0] === 1, transcribe: (s) => { heard.push(s.length); return texts.shift() ?? ''; }, emit: (e) => ev.push(e) }); const say = (sec: number, on: boolean) => { for (let i = 0; i < Math.round((sec * 16000) / 512); i++) { ear.feed(new Float32Array(512).fill(on ? 1 : 0)); t += 32; } }; return { ear, ev, heard, say }; };
  it('chamado e pedido na mesma frase', () => { const r = rig(['Parceiro, abre a', 'Parceiro, abre a calculadora']); r.say(1, false); r.say(3, true); r.say(1, false); expect(r.ev).toEqual([{ type: 'wake' }, { type: 'command', text: 'abre a calculadora' }]); });
  it('conversa sem o chamado é descartada e nunca sai', () => { const r = rig(['O primeiro passo é']); r.say(8, true); r.say(1, false); expect(r.ev).toEqual([]); expect(r.heard.length).toBe(1); expect(r.heard[0]).toBeLessThan(16000 * 2.2); });
  it('só o chamado: responde e aceita a próxima frase sem repetir', () => { const r = rig(['Parceiro!', 'que horas são']); r.say(0.7, true); r.say(1, false); expect(r.ev).toEqual([{ type: 'wake' }, { type: 'command', text: '' }]); r.ear.open(9000); r.say(1.5, true); r.say(1, false); expect(r.ev.at(-1)).toEqual({ type: 'command', text: 'que horas são' }); });
  it('janela sem fala fecha sozinha', () => { const r = rig([]); r.ear.open(2000); r.say(3, false); expect(r.ev).toEqual([{ type: 'silence' }]); });
  it('não se escuta enquanto fala', () => { const r = rig(['Parceiro']); r.ear.mute(true); r.say(2, true); r.ear.mute(false); r.say(1, false); expect(r.ev).toEqual([]); expect(r.heard).toEqual([]); });
  it('o chamado no fim do limite não perde o pedido longo', () => { const r = rig(['Parceiro, me', 'Parceiro, ' + 'muita coisa '.repeat(20)]); r.say(20, true); r.say(1, false); expect(r.ev).toHaveLength(2); });
});

describe('pedidos diretos', () => {
  const apps = [{ id: 's1', name: 'Calculadora', path: 'x' }, { id: 's2', name: 'Google Chrome', path: 'x' }, { id: 's3', name: 'WhatsApp', path: 'x' }, { id: 's4', name: 'Visual Studio Code', path: 'x' }];
  it.each([['abre a calculadora', { op: 'app.open', appId: 's1' }], ['Abra o Chrome, por favor', { op: 'app.open', appId: 's2' }], ['abrir whatsapp', { op: 'app.open', appId: 's3' }], ['abre o youtube', { op: 'web.open', url: 'https://www.youtube.com' }], ['abre o Claude', { op: 'claude.open', target: 'chat' }], ['abre o claude code', { op: 'claude.open', target: 'code' }], ['pesquisa motos clássicas no google', { op: 'web.search', query: 'motos clássicas' }], ['Pesquise por receita de pão', { op: 'web.search', query: 'receita de pão' }], ['abre exemplo.com.br', { op: 'web.open', url: 'https://exemplo.com.br' }]])('%s', (t, op) => { expect(quickIntent(t, apps)).toEqual(op); });
  it.each([['fecha o Chrome', { op: 'window.close', title: 'Google Chrome' }], ['Nexus, minimiza o WhatsApp por favor', { op: 'window.state', title: 'WhatsApp', state: 'minimize' }], ['aumenta o volume', { op: 'media', key: 'up', times: 5 }], ['abaixa um pouco o som', { op: 'media', key: 'down', times: 2 }], ['tira o som', { op: 'media', key: 'mute', times: 1 }], ['pausa a música', { op: 'media', key: 'play', times: 1 }], ['próxima música', { op: 'media', key: 'next', times: 1 }], ['bloqueia o computador', { op: 'power', action: 'lock' }], ['Desliga o computador.', { op: 'power', action: 'shutdown' }], ['cancela o desligamento', { op: 'power', action: 'cancel' }], ['abre meus downloads', { op: 'folder.open', path: 'C:\\Users\\Ana\\Downloads' }], ['abre a pasta de documentos', { op: 'folder.open', path: 'C:\\Users\\Ana\\Documents' }]])('%s', (t, op) => { expect(quickIntent(t, apps, ['C:\\Users\\Ana\\Downloads', 'C:\\Users\\Ana\\Documents'])).toEqual(op); });
  it('vários passos, abas e frases parecidas vão para o Claude', () => { for (const t of ['abre o Chrome e pesquisa motos', 'pesquisa motos, depois abre a calculadora', 'fecha a aba do youtube', 'fecha tudo', 'desliga o computador às 22h', 'toca uma música do Legião', 'como aumento o volume?', 'fecha o negócio com o cliente']) expect(quickIntent(t, apps), t).toBeNull(); });
  it.each(['preciso que você feche o Chrome', 'manda uma mensagem pro João no WhatsApp', 'consegue renomear esse arquivo?', 'clica no botão azul', 'instala o VLC'])('reconhece ação: %s', (t) => expect(wantsAction(t)).toBe(true));
  it('deixa para o Claude o que não é direto', () => { for (const t of ['como abrir uma empresa?', 'procura nas nossas conversas sobre o site', 'busca o arquivo de notas na pasta', 'abre a planilha de vendas do mês']) expect(quickIntent(t, apps)).toBeNull(); expect(wantsAction('organize meus Downloads')).toBe(true); expect(wantsAction('o que você acha de motos?')).toBe(false); expect(findApp('x', apps)).toBeNull(); });
});

describe('assuntos', () => {
  const line = (type: string, text: string, i: number, extra = {}) => JSON.stringify({ type, message: { role: type, content: type === 'user' ? text : [{ type: 'text', text }] }, sessionId: 'x', cwd: '/proj', timestamp: new Date(1.7e12 + i * 1000).toISOString(), ...extra });
  const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
  const seed = () => { const root = tmp(), p = path.join(root, '-proj'); fs.mkdirSync(p);
    const w = (n: number, title: string, ...t: string[]) => fs.writeFileSync(path.join(p, id(n) + '.jsonl'), [...t.map((x, i) => line(i % 2 ? 'assistant' : 'user', x, i + n * 100)), JSON.stringify({ type: 'ai-title', aiTitle: title, sessionId: id(n) }), '{quebrado'].join('\n'));
    w(1, 'Site da floricultura', 'quero um site para a floricultura com agendamento', 'Vamos criar a página de agendamento da floricultura'); w(2, 'Viagem para o Chile', 'monta um roteiro de viagem para Santiago no Chile', 'Roteiro de sete dias com vinícolas'); w(3, 'Receita de bolo', 'receita de bolo de cenoura', 'Misture a cenoura'); fs.writeFileSync(path.join(p, 'agent-1.jsonl'), 'lixo'); return root; };
  it('acha a conversa certa e não força quando não existe', async () => {
    const t = new Topics(seed()); await t.refresh(); expect(t.count).toEqual({ code: 3, chat: 0 });
    expect(t.search('e aquele agendamento da floricultura, como ficou?')[0]).toMatchObject({ strong: true, conversation: { id: id(1), kind: 'code', title: 'Site da floricultura', cwd: '/proj' } });
    expect(t.search('viagem ao Chile')[0]).toMatchObject({ strong: true, conversation: { id: id(2) } });
    expect(t.search('como funciona um motor elétrico').filter((x) => x.strong)).toEqual([]); expect(t.search('oi, tudo bem com você?')).toEqual([]);
  });
  it('lê a exportação do claude.ai e recusa outro arquivo', () => { const t = new Topics(tmp()); t.setChats(readExport([{ uuid: id(7), name: 'Troca de óleo da moto', updated_at: '2026-01-01T00:00:00Z', chat_messages: [{ text: 'qual óleo usar na moto?' }, { text: '', content: [{ type: 'text', text: 'Use 10W30' }] }] }, { uuid: '../x', name: 'ruim' }])); expect(t.count.chat).toBe(1); expect(t.search('óleo da moto')[0]!.conversation).toMatchObject({ kind: 'chat', id: id(7) }); expect(() => readExport({})).toThrow(/conversations/); });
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
