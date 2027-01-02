/** Confere no aplicativo instalado as peças que só existem depois de empacotadas. Uso: "Claude Nexus.exe" --autoteste [--com-admin]. Grava autoteste.json na pasta de dados. */
import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { asUser, grant, urlAsUser } from './admin';
import * as native from './native';
import { Tabs } from './tabs';
import { openTabHelper, startApps } from './win';
import { Studio } from './studio';
import { Guard } from './guard';
import { capture } from './eyes';

export const wanted = () => process.argv.includes('--autoteste');
export async function selfTest(res: { guardWorker: string }, dir: string, studio: Studio) {
  const out: Record<string, { ok: boolean; info: string }> = {};
  const check = async (name: string, f: () => unknown) => { try { out[name] = { ok: true, info: String(await f()).slice(0, 200) }; } catch (e) { out[name] = { ok: false, info: String(e instanceof Error ? e.message : e).slice(0, 300) }; } };
  await check('janelas do Windows', () => { if (!native.isSupported()) throw new Error(native.loadFailure() || 'sem suporte'); return `${native.listWindows().length} abertas`; });
  await check('janela da frente', () => { native.foregroundApp(); native.focusApp(/^nenhum$/, /./); return native.processInFront(process.pid); });
  await check('menu Iniciar', async () => { const n = (await startApps()).length; if (n < 3) throw new Error(`só ${n}`); return `${n} programas`; });
  await check('abas do navegador', async () => { const t = new Tabs({ open: openTabHelper, warn: () => {}, patience: 15_000, cold: 30_000 }), r = await t.find('tab'); t.stop(); if (r.tabs === null) throw new Error('o ajudante não respondeu'); return `${r.tabs} abas`; });
  await check('guarda', async () => { const g = new Guard(res.guardWorker, { tried: () => {}, lost: () => {} }); await g.start(); await new Promise((r) => setTimeout(r, 1500)); if (!g.active) throw new Error('parou sozinha'); g.stop(); return 'trava e solta'; });
  await check('foto da tela', async () => { const s = await capture(); return `${s.width} por ${s.height}`; });
  const made = (t: string) => { const f = t.match(/[A-Z]:\\.+?\.(png|mp4|m4a|webm)/i)?.[0]; if (!f || fs.statSync(f).size < 3000) throw new Error(t); fs.rmSync(f); return t; };
  await check('captura', async () => made(await studio.capture({ op: 'screen.capture', monitor: 1, face: false })));
  await check('gravação', async () => { await studio.record({ op: 'record.start', what: 'screen', sound: 'pc', minutes: 1, monitor: 1, face: false }); await new Promise((r) => setTimeout(r, 3000)); return made(await studio.recordStop()); });
  await check('efeito', async () => { const t = await studio.effect({ op: 'effect.start', kind: 'glitch', seconds: 20, strength: 6, block: true, noise: false }); await new Promise((r) => setTimeout(r, 1000)); studio.effectStop(); return t; });
  await check('atualizador', () => typeof (require('electron-updater') as typeof import('electron-updater')).autoUpdater.checkForUpdates);
  // Só na máquina de testes: deixa a tarefa criada, para provar a abertura e a atualização como administrador.
  if (process.argv.includes('--com-admin')) await check('administrador', async () => { await grant(dir, process.execPath, native.isAdmin()); return 'tarefa criada'; });
  if (process.argv.includes('--com-admin')) await check('abrir pelo Explorador', async () => {
    const until = async (app: RegExp) => { for (let i = 0; i < 60; i++) { const w = native.listWindows().find((x) => app.test(x.app)); if (w) return w.title; await new Promise((r) => setTimeout(r, 500)); } throw new Error(`não abriu ${app}`); };
    const f = path.join(dir, 'com vírgula, e espaço.txt'); fs.writeFileSync(f, 'oi'); await asUser(f); const a = await until(/^notepad\.exe$/i); await urlAsUser(dir, 'https://example.com/a,b?c=1&d=2'); const b = await until(/^(msedge|chrome|firefox)\.exe$/i); fs.rmSync(f, { force: true }); return `${a}; ${b}`;
  });
  fs.writeFileSync(path.join(dir, 'autoteste.json'), JSON.stringify({ versao: app.getVersion(), ok: Object.values(out).every((x) => x.ok), itens: out }, null, 2)); app.quit();
}
