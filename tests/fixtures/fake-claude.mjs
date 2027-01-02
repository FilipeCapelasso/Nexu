#!/usr/bin/env node
// SIMULADOR do Claude Code para testes. Responde à versão, ao login e ao Remote Control; não fala com a rede.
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
console.error('O simulador não conhece: ' + args.join(' ')); process.exit(2);
