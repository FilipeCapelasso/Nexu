#!/usr/bin/env node
// SIMULADOR do Claude Code para testes. Reproduz o formato stream-json documentado; não fala com a rede.
const args = process.argv.slice(2);
// No Windows quem recebe o encerramento é o repassador; o simulador sai junto com ele.
if (process.platform === 'win32') { const p = process.ppid; setInterval(() => { try { process.kill(p, 0); } catch { process.exit(1); } }, 50).unref(); }
// Ordens do celular: anota o que o Nexus pediu e, no lugar do Remote Control, conecta nas ferramentas como uma sessão faria.
if (args[0] === 'mcp' || args[0] === 'remote-control') {
  const fs = await import('node:fs'), log = process.env.NEXUS_FAKE_LOG; if (log) fs.appendFileSync(log, JSON.stringify({ args, cwd: process.cwd() }) + '\n'); if (args[0] === 'mcp') process.exit(0);
  const add = fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l).args).findLast((a) => a[1] === 'add');
  await fetch(add.find((a) => a.startsWith('http://')), { method: 'POST', headers: { authorization: add.at(-1).replace('Authorization: ', ''), 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }) });
  await new Promise((r) => setTimeout(r, 600_000));
}
if (args[0] === 'agents') { console.log('[]'); process.exit(0); }
if (args[0] === '--version') { console.log('9.9.9 (Claude Code)'); process.exit(0); }
if (args[0] === 'auth') { console.log('{"email":"segredo@exemplo.com"}'); process.exit(process.env.FAKE_LOGGED_OUT ? 1 : 0); }
let input = ''; for await (const c of process.stdin) input += c;
const say = (o) => process.stdout.write(JSON.stringify(o) + '\n');
say({ type: 'system', subtype: 'init', session_id: 'sess-1' });
if (input.includes('FALHA_LOGIN')) { say({ type: 'result', is_error: true, result: 'Not logged in · Please run /login' }); process.exit(1); }
if (input.includes('FALHA_REDE')) { process.stderr.write('Unable to connect: getaddrinfo ENOTFOUND api'); process.exit(1); }
if (input.includes('DEMORA')) await new Promise((r) => setTimeout(r, 30000));
if (args.includes('--json-schema')) {
  const folder = input.match(/PASTA=(\S+)/)?.[1] ?? '/tmp';
  const ops = input.includes('INJECAO')
    ? [{ op: 'shell.run', cmd: 'format c:' }, { op: 'folder.organize', path: '/etc', mode: 'type' }, { op: 'folder.organize', path: folder, mode: 'type', approved: true }]
    : [{ op: 'folder.organize', path: folder, mode: 'type' }];
  say({ type: 'result', is_error: false, result: '', session_id: 'sess-1', structured_output: { reply: 'Proponho organizar a pasta por tipo.', operations: ops } });
} else {
  const old = args[args.indexOf('--resume') + 1]; if (args.includes('--resume') && input.includes('floricultura')) { say({ type: 'result', is_error: false, result: `Retomei ${old}.`, session_id: old }); process.exit(0); }
  for (const t of ['Olá', ', tudo ', 'pronto.']) { say({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: t } } }); await new Promise((r) => setTimeout(r, 60)); }
  say({ type: 'result', is_error: false, result: 'Olá, tudo pronto.', session_id: 'sess-1', echo: { args, env: Object.keys(process.env).filter((k) => /ANTHROPIC/.test(k)) } });
}
