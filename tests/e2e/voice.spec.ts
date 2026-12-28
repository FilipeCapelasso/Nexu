/** Voz de ponta a ponta. Baixa 208 MB, por isso só roda com NEXUS_VOZ apontando para um WAV em português. */
import { test, expect } from '@playwright/test';
import { launch, ready, req, state } from './helpers';
test.skip(!process.env.NEXUS_VOZ, 'defina NEXUS_VOZ com um arquivo WAV');
test('voz: baixa e confere o módulo, atende ao chamado, executa o pedido e transcreve no botão', async () => {
  test.setTimeout(150_000);
  const r = await launch({ free: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + process.env.NEXUS_VOZ] });
  try {
    await ready(r.panel); await r.app.evaluate(({ shell }) => { (globalThis as any).urls = []; (shell as any).openExternal = async (u: string) => { (globalThis as any).urls.push(u); }; });
    await req(r.panel, 'voice.install'); await expect.poll(async () => { const v = (await state(r.panel)).voice; return v.error ?? v.installed; }, { timeout: 90_000 }).toBe(true);
    // O áudio de teste repete: "Ei parceiro, pesquisa motos usadas em Campinas", com silêncio entre as repetições.
    await req(r.panel, 'settings.set', { wakeWord: true }); await expect.poll(async () => { const w = (await state(r.panel)).wake; return w.error ?? w.on; }, { timeout: 15_000 }).toBe(true); expect(await r.panel.evaluate(() => document.visibilityState)).toBeTruthy();
    const t = Date.now(); await expect.poll(async () => (await state(r.panel)).wake.hearing, { timeout: 20_000, intervals: [50] }).toBe(true); const w = Date.now() - t;
    await expect.poll(() => r.app.evaluate(() => (globalThis as any).urls), { timeout: 20_000 }).toContainEqual(expect.stringMatching(/google\.com\/search\?q=motos%20usadas/)); console.log(`atendeu em ${w} ms, pedido em ${Date.now() - t} ms`);
    await req(r.panel, 'app.pause', true); expect((await state(r.panel)).wake.on).toBe(false); await req(r.panel, 'app.pause', false); await req(r.panel, 'settings.set', { wakeWord: false }); expect((await state(r.panel)).wake.on).toBe(false);
    const log = (await import('node:fs')).readFileSync(r.data + '/logs/nexus.log', 'utf8'); expect(log).not.toMatch(/campinas/i);
    await r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('panel'))!.show()); await r.panel.getByRole('button', { name: 'Conversa', exact: true }).click();
    const mic = r.panel.getByRole('button', { name: /falar/i }); await mic.hover(); await r.panel.mouse.down(); await expect.poll(async () => (await state(r.panel)).avatar).toBe('listening'); await r.panel.waitForTimeout(6000); await r.panel.mouse.up();
    await expect(r.panel.getByLabel('Mensagem')).toHaveValue(/campinas/i, { timeout: 20_000 }); await req(r.panel, 'voice.remove'); expect((await state(r.panel)).voice.installed).toBe(false);
  } finally { await r.app.close(); }
});
