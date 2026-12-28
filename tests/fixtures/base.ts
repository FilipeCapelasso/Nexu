import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
/** No Windows a pasta temporária fica dentro de AppData, que o Nexus bloqueia de propósito. */
export const TMP = process.env.RUNNER_TEMP ?? os.tmpdir();
/** Simulador do Claude Code. O Windows só executa .exe, então um repassador mínimo é compilado com o csc do sistema. */
export function fakeClaude(): string {
  const js = path.resolve('tests/fixtures/fake-claude.mjs'); if (process.platform !== 'win32') return js;
  const dir = path.join(TMP, 'nexus-simulador'), exe = path.join(dir, 'claude.exe'), cs = path.join(dir, 'claude.cs'); if (fs.existsSync(exe)) return exe; fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(cs, `using System; using System.Diagnostics;
class P { static int Main() { var c = Environment.CommandLine; int i = c[0] == '"' ? c.IndexOf('"', 1) + 1 : c.IndexOf(' '); var rest = i > 0 && i < c.Length ? c.Substring(i) : "";
  var p = Process.Start(new ProcessStartInfo(@"${process.execPath}", "\\"" + @"${js}" + "\\" " + rest) { UseShellExecute = false }); p.WaitForExit(); return p.ExitCode; } }`);
  execFileSync(`${process.env.SystemRoot}\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe`, ['/nologo', `/out:${exe}`, cs], { stdio: 'inherit' }); return exe;
}
