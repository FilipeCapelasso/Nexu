/** Entrega as ferramentas ao Claude Code deste computador. Só atende em 127.0.0.1, com uma senha aleatória, e recusa páginas da web. */
import http from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { answer, isSlow, type Hands } from '../core/tools';

const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
export class Bridge {
  private server: http.Server | null = null; port = 0;
  constructor(private d: { token: string; version: string; hands: Hands; /** O que oferecer agora; sem ele, tudo. */ only?: () => ReadonlySet<string>; seen: (method: string, tool?: string) => void; warn: (s: string) => void }) {}
  get url() { return `http://127.0.0.1:${this.port}/mcp`; }
  /** Tenta a porta de sempre; se outro programa a ocupou, pega uma livre. */
  async start(preferred: number) { for (const p of preferred ? [preferred, 0] : [0]) { try { await this.listen(p); return; } catch (e) { if (p === 0) throw e; } } }
  private listen(port: number) {
    return new Promise<void>((ok, no) => {
      const s = http.createServer((q, r) => void this.serve(q, r).catch((e) => { this.d.warn('Ponte: ' + String(e)); if (!r.headersSent) r.writeHead(500); r.end(); }));
      s.once('error', no); s.listen({ port, host: '127.0.0.1', exclusive: true }, () => { s.off('error', no); s.on('error', (e) => this.d.warn('Ponte: ' + String(e))); this.server = s; this.port = (s.address() as { port: number }).port; ok(); });
    });
  }
  stop() { this.server?.closeAllConnections(); this.server?.close(); this.server = null; }
  private async serve(q: http.IncomingMessage, r: http.ServerResponse) {
    const no = (code: number) => { r.writeHead(code, { connection: 'close' }); r.end(); };
    // Um site aberto no navegador sempre manda Origin; o Claude Code não. E o Host confere que ninguém redirecionou um domínio para cá.
    if (q.headers.origin || q.headers.host !== `127.0.0.1:${this.port}`) return no(403);
    if (!same(q.headers.authorization ?? '', `Bearer ${this.d.token}`)) return no(401);
    if (q.url !== '/mcp') return no(404); if (q.method !== 'POST') return no(405);
    let body = ''; q.setEncoding('utf8'); for await (const c of q) { body += c; if (body.length > 1_000_000) return no(413); }
    let m: any; try { m = JSON.parse(body); } catch { return no(400); }
    this.d.seen(String(m?.method ?? ''), typeof m?.params?.name === 'string' ? m.params.name : undefined);
    const gone = new AbortController(); r.on('close', () => { if (!r.writableEnded) gone.abort(); });
    const only = this.d.only?.();
    if (isSlow(m)) {
      // Resposta que pode demorar minutos: a conexão fica viva com comentários até ela sair.
      r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); r.write(': em andamento\n\n'); const beat = setInterval(() => r.write(': em andamento\n\n'), 10_000);
      try { const a = await answer(m, this.d.hands, this.d.version, gone.signal, only); if (!gone.signal.aborted) r.end(`event: message\ndata: ${JSON.stringify(a)}\n\n`); } finally { clearInterval(beat); } return;
    }
    const a = await answer(m, this.d.hands, this.d.version, gone.signal, only); if (gone.signal.aborted) return;
    if (!a) { r.writeHead(202); r.end(); return; } r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); r.end(JSON.stringify(a));
  }
}
