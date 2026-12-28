/** Telas com escala de 125 % a 200 %: o avatar cabe na tela, fica nítido, arrasta e mantém o tamanho. */
import { test, expect } from '@playwright/test';
import { bounds, launch, mouse, ready, state } from './helpers';
for (const s of [1.25, 1.5, 2]) test(`escala ${s * 100} %`, async () => {
  const r = await launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--force-device-scale-factor=${s}`] });
  try {
    await ready(r.panel); await r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('panel'))!.hide()); expect(await r.avatar.evaluate(() => devicePixelRatio)).toBeCloseTo(s, 2);
    const a = await bounds(r.app); const area = await r.app.evaluate(({ screen }) => screen.getPrimaryDisplay().workArea);
    expect(a.x + a.width * 0.75).toBeLessThanOrEqual(area.x + area.width); expect(a.y + a.height).toBeLessThanOrEqual(area.y + area.height);
    // Em escala fracionada o sistema arredonda 1 ou 2 px; o que não pode é acumular a cada arraste.
    for (let n = 1; n <= 3; n++) {
      const p = await bounds(r.app), px = (p.x + p.width / 2) * s, py = (p.y + p.height / 2) * s;
      mouse('mousemove', Math.round(px), Math.round(py), 'sleep', 0.2, 'mousedown', 1); for (let i = 1; i <= 8; i++) mouse('mousemove', Math.round(px - i * 10 * s), Math.round(py - i * 5 * s), 'sleep', 0.03); mouse('sleep', 0.2, 'mouseup', 1);
      await expect.poll(async () => { const b = await bounds(r.app); return Math.hypot(b.x - a.x + 80 * n, b.y - a.y + 40 * n); }).toBeLessThanOrEqual(4 + n);
      const b = await bounds(r.app); expect(Math.abs(b.width - 507)).toBeLessThanOrEqual(2); expect(Math.abs(b.height - 390)).toBeLessThanOrEqual(2);
    }
    expect((await state(r.panel)).avatar).toBe('idle');
  } finally { await r.app.close(); }
});
