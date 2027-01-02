#!/usr/bin/env node
// SIMULADOR do Claude Code para testes. Reproduz o formato stream-json documentado; não fala com a rede.
const args = process.argv.slice(2);
// No Windows quem recebe o encerramento é o repassador; o simulador sai junto com ele.
if (process.platform === 'win32') { const p = process.ppid; setInterval(() => { try { process.kill(p, 0); } catch { process.exit(1); } }, 50).unref(); }
// Ordens do celular: anota o que o Nexus pediu e, no lugar do Remote Control, conecta nas ferramentas como uma sessão faria.
if (args[0] === 'mcp' || args[0] === 'remote-control') {
  const fs = await import('node:fs'), log = process.env.NEXUS_FAKE_LOG; if (log) fs.appendFileSync(log, JSON.stringify({ args, cwd: process.cwd(), tty: !!process.stdin.isTTY && !!process.stdout.isTTY }) + '\n'); if (args[0] === 'mcp') process.exit(0);
  const add = fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l).args).findLast((a) => a[1] === 'add');
  await fetch(add.find((a) => a.startsWith('http://')), { method: 'POST', headers: { authorization: add.at(-1).replace('Authorization: ', ''), 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }) });
  await new Promise((r) => setTimeout(r, 600_000));
}
if (args[0] === 'agents') { console.log('[]'); process.exit(0); }
if (args[0] === '--version') { console.log('9.9.9 (Claude Code)'); process.exit(0); }
if (args[0] === 'auth') { console.log('{"email":"segredo@exemplo.com"}'); process.exit(process.env.FAKE_LOGGED_OUT ? 1 : 0); }
const say = (o) => process.stdout.write(JSON.stringify(o) + '\n'), resumed = args.includes('--resume') ? args[args.indexOf('--resume') + 1] : null, id = resumed ?? 'sess-1';
// Ferramentas do Nexus, chamadas pelo endereço do arquivo que ele entrega, como o Claude Code faz.
const mcp = args.includes('--mcp-config') ? JSON.parse((await import('node:fs')).readFileSync(args[args.indexOf('--mcp-config') + 1], 'utf8')).mcpServers.nexus : null;
const tool = async (name, input) => { const r = await fetch(mcp.url, { method: 'POST', headers: { ...mcp.headers, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: input } }) }); const t = await r.text(), m = JSON.parse(t.startsWith('{') ? t : t.match(/^data: (.*)$/m)[1]); return m.error ? `ERRO ${m.error.message}` : m.result.content.map((c) => c.text ?? '').join(''); };
if (process.env.NEXUS_FAKE_LOG) (await import('node:fs')).appendFileSync(process.env.NEXUS_FAKE_LOG + '.conversa', process.pid + '\n');
let turn = 0;
async function reply(input) {
  turn++; say({ type: 'system', subtype: 'init', session_id: id }); const done = (result) => say({ type: 'result', is_error: false, result, session_id: id });
  if (input.includes('FALHA_LOGIN')) { say({ type: 'result', is_error: true, result: 'Not logged in · Please run /login' }); process.exit(1); }
  if (input.includes('FALHA_REDE')) { process.stderr.write('Unable to connect: getaddrinfo ENOTFOUND api'); process.exit(1); }
  if (input.includes('DEMORA')) await new Promise((r) => setTimeout(r, 30000));
  if (input.includes('TURNO')) return done(`turno ${turn}`);
  const use = input.match(/FERRAMENTA=(\w+) (.*)$/s); if (use && mcp) return done(await tool(use[1], JSON.parse(use[2])));
  const folder = input.match(/PASTA=(\S+)/)?.[1];
  if (folder && mcp) { const out = input.includes('INJECAO') ? [await tool('shell_run', { cmd: 'format c:' }), await tool('pasta_organizar', { pasta: '/etc', modo: 'tipo', approved: true }), await tool('pasta_organizar', { pasta: '/etc', modo: 'tipo' })] : [await tool('pasta_organizar', { pasta: folder, modo: 'tipo' })]; return done(out.join('\n')); }
  if (resumed && input.includes('floricultura')) return done(`Retomei ${resumed}.`);
  for (const t of ['Olá', ', tudo ', 'pronto.']) { say({ type: 'stream_event', session_id: id, event: { type: 'content_block_delta', delta: { type: 'text_delta', text: t } } }); await new Promise((r) => setTimeout(r, 60)); }
  done('Olá, tudo pronto.');
}
const lines = (await import('node:readline')).createInterface({ input: process.stdin }); for await (const l of lines) await reply(JSON.parse(l).message.content[0].text);
process.exit(0);
