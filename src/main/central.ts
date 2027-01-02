/** Canal de ordens do celular: abre o Remote Control oficial em uma pasta própria e entrega a ele as ferramentas do Nexus. */
import { spawnSync, type ChildProcess } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { CentralStatus, ClaudeStatus } from '../shared/contract';
import { run } from '../core/claude';
import type { Logger } from '../core/log';
import { guide, SERVER, sessionSettings, toolsFor, type Hands } from '../core/tools';
import { Bridge } from './bridge';
import { centralCommand, centralHidden, launch } from './console';

/** Primeira versão do Claude Code que aceita o arquivo de permissões no Remote Control. */
const NEEDS = [2, 1, 321];
export const oldVersion = (v: string | null) => { const n = (v ?? '0.0.0').split('.').map(Number); for (let i = 0; i < 3; i++) { if (n[i]! > NEEDS[i]!) return false; if (n[i]! < NEEDS[i]!) return true; } return false; };
interface Deps { folder: string; dataDir: string; version: string; hands: Hands; log: Logger; claude: () => ClaudeStatus; /** Lê de novo a versão e o login. */ refresh: () => Promise<unknown>; /** Controle total ligado. */ full: () => boolean; online: () => boolean; get: (k: string) => string | null; set: (k: string, v: string) => void; changed: () => void; onOrder: (tool: string) => void }
export class Central {
  status: CentralStatus; private bridge: Bridge | null = null; private proc: ChildProcess | null = null; private wanted = false; private retry?: NodeJS.Timeout; private fails = 0; private run_ = 0;
  constructor(private d: Deps) { this.status = { phase: 'off', note: '', folder: d.folder, lastOrder: null, hidden: false }; }
  private put(phase: CentralStatus['phase'], note = '') { this.status = { ...this.status, phase, note }; this.d.changed(); }
  private prepare(): string {
    const f = this.d.folder; fs.mkdirSync(path.join(f, 'pesquisas'), { recursive: true }); const file = path.join(f, 'CLAUDE.md'), cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null, text = guide(this.d.full());
    if (cur === null || (cur.startsWith(text.split('\n')[0]!) && cur !== text)) fs.writeFileSync(file, text);
    // Fora da pasta de trabalho, para uma sessão não conseguir mudar as próprias permissões.
    const s = path.join(this.d.dataDir, 'permissoes-celular.json'); fs.writeFileSync(s, JSON.stringify(sessionSettings(this.d.full()), null, 2)); return s;
  }
  private async register(claude: string) {
    const url = this.bridge!.url, token = this.d.get('centralSenha')!, mark = createHash('sha256').update([url, token, this.d.folder, claude].join('|')).digest('hex'); if (this.d.get('centralRegistro') === mark) return;
    await run(claude, ['mcp', 'remove', SERVER, '--scope', 'local'], 30_000, this.d.folder);
    const r = await run(claude, ['mcp', 'add', '--transport', 'http', '--scope', 'local', SERVER, url, '--header', `Authorization: Bearer ${token}`], 30_000, this.d.folder);
    if (r.code !== 0) throw new Error('O Claude Code não aceitou as ferramentas do Nexus. Abra o Claude Code uma vez e tente de novo.'); this.d.set('centralRegistro', mark);
  }
  async start() {
    this.wanted = true; clearTimeout(this.retry); if (this.proc || this.status.phase === 'starting') return; const turn = ++this.run_; this.put('starting');
    try {
      let c = this.d.claude(); if (!c.path || !c.installed) throw new Error('Instale o Claude Code primeiro.'); if (c.loggedIn === false) throw new Error('Entre na sua conta do Claude Code primeiro, em Ajustes.');
      if (oldVersion(c.version)) { this.put('starting', 'Atualizando o Claude Code. Leva alguns minutos.'); this.d.log.info(`Atualizando o Claude Code ${c.version}`); await run(c.path, ['update'], 300_000, this.d.folder); await this.d.refresh(); if (!this.wanted || turn !== this.run_) return; c = this.d.claude(); }
      if (!c.path || oldVersion(c.version)) throw new Error(`Seu Claude Code é o ${c.version} e eu não consegui atualizar. Abra o Terminal e rode: & "$env:USERPROFILE\\.local\\bin\\claude.exe" update`);
      const settings = this.prepare(); if (!this.d.get('centralSenha')) this.d.set('centralSenha', randomBytes(32).toString('hex'));
      if (!this.bridge) { const b = new Bridge({ token: this.d.get('centralSenha')!, version: this.d.version, hands: this.d.hands, only: () => toolsFor('phone', this.d.full()), seen: (m, t) => this.seen(m, t), warn: (s) => this.d.log.warn(s) }); await b.start(Number(this.d.get('centralPorta') ?? 0)); this.d.set('centralPorta', String(b.port)); this.bridge = b; }
      await this.register(c.path); if (!this.wanted || turn !== this.run_) return;
      // Já conectou uma vez: não há mais o que perguntar, e a janela não precisa aparecer.
      const hidden = this.d.get('centralProvada') === '1', t0 = Date.now(), p = (this.proc = hidden ? centralHidden(c.path, settings, this.d.folder) : launch(centralCommand(c.path, settings), this.d.folder)); this.status = { ...this.status, hidden }; this.put('waiting'); this.d.log.info(`Central do celular aberta${hidden ? ' sem janela' : ''}`);
      const end = () => { if (this.proc !== p) return; this.proc = null; this.d.log.info('Central do celular fechou'); if (!this.wanted) return;
        // Fechou logo: falta algo que só a pessoa resolve. Com a janela à vista ela consegue ler o motivo.
        if (Date.now() - t0 < 20_000) { this.fails++; this.d.set('centralProvada', ''); if (this.fails >= 2 || !this.d.get('centralJaFoi')) { this.put('error', 'O console fechou logo depois de abrir. Tente de novo e leia o que ele pergunta: na primeira vez é preciso confiar na pasta e ligar o Remote Control.'); return; } } else this.fails = 0;
        this.put('starting', 'A conexão caiu. Abrindo de novo.'); this.again(); };
      p.once('error', end); p.once('exit', end);
    } catch (e) { if (turn !== this.run_) return; this.d.log.warn('Central: ' + (e instanceof Error ? e.message : String(e))); this.put('error', e instanceof Error ? e.message : String(e)); }
  }
  private again() { clearTimeout(this.retry); this.retry = setTimeout(() => { if (!this.wanted) return; if (!this.d.online()) return this.again(); this.status.phase = 'off'; void this.start(); }, Math.min(300_000, 15_000 * 2 ** this.fails)); }
  private seen(method: string, tool?: string) {
    if (method === 'initialize') { this.d.set('centralProvada', '1'); this.d.set('centralJaFoi', '1'); this.fails = 0; if (this.status.phase !== 'ready') { this.d.log.info('Celular pronto para mandar ordens'); this.put('ready'); } }
    if (tool) { this.status = { ...this.status, lastOrder: Date.now() }; this.d.log.info(`Ordem do celular: ${tool.slice(0, 40)}`); this.d.onOrder(tool); this.d.changed(); }
  }
  /** Reabre com a janela visível, para ver o QR code ou responder a uma pergunta. */
  show() { this.d.set('centralProvada', ''); this.close(); this.fails = 0; this.status.phase = 'off'; void this.start(); }
  /** As permissões são lidas ao abrir: quando elas mudam, o canal reabre. */
  restart() { if (!this.wanted) return; this.close(); this.run_++; this.status.phase = 'off'; void this.start(); }
  private close() {
    const p = this.proc; this.proc = null; if (!p?.pid) return;
    // Só o console que o Nexus abriu, com o Claude Code que está dentro dele. Espera terminar: se o Nexus fechasse no meio, o console ficaria aberto sem dono.
    const args = ['/pid', String(p.pid), '/T', '/F']; if (process.platform !== 'win32') { p.kill(); return; }
    const exe = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe'); spawnSync(exe, args, { windowsHide: true, stdio: 'ignore', timeout: 5000 });
  }
  stop() { this.wanted = false; this.run_++; clearTimeout(this.retry); this.close(); this.bridge?.stop(); this.bridge = null; this.put('off'); }
}
