/** Voz de ponta a ponta. Baixa 208 MB, por isso só roda com NEXUS_VOZ apontando para um WAV em português. */
import { test, expect } from '@playwright/test';
import { launch, ready, req, state } from './helpers';
test.skip(!process.env.NEXUS_VOZ, 'defina NEXUS_VOZ com um arquivo WAV');
test('voz: baixa e confere o módulo, ouve o microfone e transcreve no computador', async () => {
  test.setTimeout(110_000);
  const r = await launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + process.env.NEXUS_VOZ] });
  try {
    await ready(r.panel); await r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('panel'))!.show());
    await req(r.panel, 'voice.install');
    await expect.poll(async () => { const v = (await state(r.panel)).voice; return v.error ?? v.installed; }, { timeout: 80_000 }).toBe(true);
    const mic = r.panel.getByRole('button', { name: /falar/i }); await mic.hover(); await r.panel.mouse.down();
    await expect.poll(async () => (await state(r.panel)).avatar).toBe('listening'); await r.panel.waitForTimeout(5000); await r.panel.mouse.up();
    await expect(r.panel.getByRole('textbox').first()).toHaveValue(/downloads por tipo de arquivo/i, { timeout: 20_000 });
    console.log('ouvido:', await r.panel.getByRole('textbox').first().inputValue());
    await req(r.panel, 'voice.remove'); expect((await state(r.panel)).voice.installed).toBe(false);
  } finally { await r.app.close(); }
});
