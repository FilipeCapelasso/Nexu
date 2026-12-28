import { test, expect } from '@playwright/test'; import fs from 'node:fs'; import path from 'node:path';
import { launch, ready, req, state } from './helpers';
test('longa', async () => {
  test.setTimeout(150_000); const r = await launch({ free: true, env: { NEXUS_TEST_STRICT: '1' } }); await ready(r.panel); const u = (require('koffi') as typeof import('koffi')).load('user32.dll'); const k = u.func('void __stdcall keybd_event(uint8_t vk, uint8_t scan, uint32_t flags, uintptr_t extra)'), m = u.func('void __stdcall mouse_event(uint32_t flags, int32_t dx, int32_t dy, int32_t data, uintptr_t extra)'); const z = (n: number) => new Promise((ok) => setTimeout(ok, n));
  await req(r.panel, 'central.set', true); await expect.poll(async () => (await state(r.panel)).central.phase, { timeout: 30_000 }).toBe('ready'); await req(r.panel, 'task.run', { op: 'guard.start' }); await expect.poll(async () => (await state(r.panel)).guard.on, { timeout: 20_000 }).toBe(true); let n = 0;
  for (let i = 0; i < 18; i++) { await z(4000); k(65, 0, 0, 0); k(65, 0, 2, 0); m(1, 5, 5, 0, 0); n++; await z(300); const g = (await state(r.panel)).guard; console.log('LONGA', n, JSON.stringify(g)); }
  const g = (await state(r.panel)).guard; console.log(fs.readFileSync(path.join(r.data, 'logs/nexus.log'), 'utf8')); expect(g).toMatchObject({ on: true, keys: n, mouse: n }); await r.app.close();
});
