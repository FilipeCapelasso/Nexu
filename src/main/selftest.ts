/** Confere no aplicativo instalado as peças que só existem depois de empacotadas. Uso: "Claude Nexus.exe" --autoteste [--com-voz]. Grava autoteste.json na pasta de dados. */
import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { asUser, grant, urlAsUser } from './admin';
import * as native from './native';
import { Tabs } from './tabs';
import { openTabHelper, startApps } from './win';
import { Voice } from './voice';
import { Guard } from './guard';
import { capture } from './eyes';

export const wanted = () => process.argv.includes('--autoteste');
export async function selfTest(res: { vad: string; voiceWorker: string; guardWorker: string }, dir: string) {
  // Instância própria: a do app depende de haver microfone, e aqui só interessam o módulo e o modelo.
  const voice = new Voice(path.join(dir, 'voz'), res.voiceWorker, res.vad, () => {}, () => {});
  const out: Record<string, { ok: boolean; info: string }> = {};
  const check = async (name: string, f: () => unknown) => { try { out[name] = { ok: true, info: String(await f()).slice(0, 200) }; } catch (e) { out[name] = { ok: false, info: String(e instanceof Error ? e.message : e).slice(0, 300) }; } };
  await check('janelas do Windows', () => { if (!native.isSupported()) throw new Error(native.loadFailure() || 'sem suporte'); return `${native.listWindows().length} abertas`; });
  await check('janela da frente', () => { native.foregroundApp(); native.focusApp(/^nenhum$/, /./); return native.processInFront(process.pid); });
  await check('menu Iniciar', async () => { const n = (await startApps()).length; if (n < 3) throw new Error(`só ${n}`); return `${n} programas`; });
  await check('abas do navegador', async () => { const t = new Tabs({ open: openTabHelper, warn: () => {}, patience: 15_000, cold: 30_000 }), r = await t.find('tab'); t.stop(); if (r.tabs === null) throw new Error('o ajudante não respondeu'); return `${r.tabs} abas`; });
  await check('guarda', async () => { const g = new Guard(res.guardWorker, { tried: () => {}, lost: () => {} }); await g.start(); await new Promise((r) => setTimeout(r, 1500)); if (!g.active) throw new Error('parou sozinha'); g.stop(); return 'trava e solta'; });
  await check('foto da tela', async () => { const s = await capture(); return `${s.width} por ${s.height}`; });
  await check('atualizador', () => typeof (require('electron-updater') as typeof import('electron-updater')).autoUpdater.checkForUpdates);
  // Só na máquina de testes: deixa a tarefa criada, para provar a abertura e a atualização como administrador.
  if (process.argv.includes('--com-admin')) await check('administrador', async () => { await grant(dir, process.execPath, native.isAdmin()); return 'tarefa criada'; });
  if (process.argv.includes('--com-admin')) await check('abrir pelo Explorador', async () => {
    const until = async (app: RegExp) => { for (let i = 0; i < 60; i++) { const w = native.listWindows().find((x) => app.test(x.app)); if (w) return w.title; await new Promise((r) => setTimeout(r, 500)); } throw new Error(`não abriu ${app}`); };
    const f = path.join(dir, 'com vírgula, e espaço.txt'); fs.writeFileSync(f, 'oi'); await asUser(f); const a = await until(/^notepad\.exe$/i); await urlAsUser(dir, 'https://example.com/a,b?c=1&d=2'); const b = await until(/^(msedge|chrome|firefox)\.exe$/i); fs.rmSync(f, { force: true }); return `${a}; ${b}`;
  });
  if (process.argv.includes('--com-voz')) await check('voz', async () => {
    if (!voice.status().installed) { voice.install(); while (voice.status().installing) await new Promise((r) => setTimeout(r, 500)); if (!voice.status().installed) throw new Error(voice.status().error ?? 'não instalou'); }
    await voice.transcribe(16_000, new Float32Array(16_000)); voice.listen(true);
    for (let i = 0; i < 120 && !voice.wake.on; i++) { if (voice.wake.error) throw new Error(voice.wake.error); await new Promise((r) => setTimeout(r, 500)); }
    if (!voice.wake.on) throw new Error('a escuta não ligou'); voice.stop(); return 'transcreve e escuta';
  });
  fs.writeFileSync(path.join(dir, 'autoteste.json'), JSON.stringify({ versao: app.getVersion(), ok: Object.values(out).every((x) => x.ok), itens: out }, null, 2)); app.quit();
}
