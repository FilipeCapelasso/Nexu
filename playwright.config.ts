import { defineConfig } from '@playwright/test';
// Um app por vez: há trava de instância única e o mouse real é compartilhado.
export default defineConfig({ testDir: 'tests/e2e', workers: 1, timeout: process.env.CI ? 90_000 : 45_000, expect: { timeout: process.env.CI ? 20_000 : 5_000 }, reporter: 'list', use: { trace: 'off' } });
