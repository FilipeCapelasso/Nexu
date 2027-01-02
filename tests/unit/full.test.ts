import { describe, expect, it } from 'vitest';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createScript, shouldHandOff } from '../../src/main/admin';
import { clip, runCommand, wrap } from '../../src/main/shell';

const live = () => new AbortController().signal;
describe('terminal do controle total', () => {
  it('devolve saída, erro e código', async () => { const r = await runCommand('echo oi; exit 3', os.tmpdir(), 1, live()); expect(r).toEqual({ code: 3, out: 'oi' }); });
  it('para no prazo e na interrupção', async () => {
    const t = Date.now(); await expect(runCommand('echo antes; sleep 30', os.tmpdir(), 0.01, live())).rejects.toThrow(/interrompido[^]*antes/); const a = new AbortController(); setTimeout(() => a.abort(), 100); await expect(runCommand('sleep 30', os.tmpdir(), 1, a.signal)).rejects.toThrow('interrompido'); expect(Date.now() - t).toBeLessThan(5000);
  });
  it('corta o meio da saída e cabe na linha de comando do Windows', () => { const s = clip('a' + 'x'.repeat(50_000) + 'z'); expect(s.length).toBeLessThan(20_100); expect(s[0] + s.at(-1)!).toBe('az'); expect(Buffer.from(wrap('ç'.repeat(8000)), 'utf16le').toString('base64').length).toBeLessThan(30_000); });
});
describe('administrador', () => {
  it('passa a vez só com a marca deste programa, sem privilégio e uma vez só', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-adm-')), no = () => false; expect(shouldHandOff(d, 'C:\\n.exe', [], no)).toBe(false); fs.writeFileSync(path.join(d, 'administrador'), 'C:\\n.exe');
    expect(shouldHandOff(d, 'C:\\n.exe', [], no)).toBe(true); expect(shouldHandOff(d, 'C:\\outro.exe', [], no)).toBe(false); expect(shouldHandOff(d, 'C:\\n.exe', ['--admin'], no)).toBe(false); expect(shouldHandOff(d, 'C:\\n.exe', [], () => true)).toBe(false); fs.rmSync(d, { recursive: true });
  });
  it('aspas no caminho não saem do texto do script', () => { expect(createScript("C:\\D'Ávila\\n.exe")).toContain(`'"C:\\D''Ávila\\n.exe"'`); });
});
