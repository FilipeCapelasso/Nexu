/** Liga os avisos oficiais do Claude Code (hooks) ao Nexus. Só avisa: nunca aprova nem recusa nada em nome da pessoa. */
import fs from 'node:fs';
import path from 'node:path';
import { redact } from './redact';

const MARK = 'ClaudeNexusAviso';
export const HOOK_EVENTS = { PermissionRequest: '', Notification: 'permission_prompt|elicitation_dialog|elicitation_url_dialog|agent_needs_input', Stop: '' } as const;
/** Grava o aviso em uma pasta do Nexus. Se a pasta não existe (Nexus removido), sai sem fazer nada. Não abre portas. */
export function hookCommand(platform: NodeJS.Platform = process.platform) {
  if (platform === 'win32') return { type: 'command', command: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-Command', `<# ${MARK} #> $d = Join-Path $env:LOCALAPPDATA 'ClaudeNexus\\avisos'; if (Test-Path -LiteralPath $d) { $n = [guid]::NewGuid().ToString('N'); $t = Join-Path $d ($n + '.tmp'); $f = [IO.File]::Create($t); [Console]::OpenStandardInput().CopyTo($f); $f.Dispose(); Rename-Item -LiteralPath $t -NewName ($n + '.json') }`], async: true, timeout: 20 };
  return { type: 'command', command: 'sh', args: ['-c', `: ${MARK}; d="$NEXUS_AVISOS"; [ -d "$d" ] && cat > "$d/$$.tmp" && mv "$d/$$.tmp" "$d/$$.json"; exit 0`], async: true, timeout: 20 };
}
type Json = Record<string, any>;
const ours = (h: unknown) => JSON.stringify(h ?? '').includes(MARK);
/** Tira as entradas do Nexus e preserva todas as outras, na mesma ordem. */
export function withoutHooks(s: Json): Json {
  const out: Json = { ...s }; if (!s.hooks || typeof s.hooks !== 'object') return out; const hooks: Json = {};
  for (const [ev, list] of Object.entries(s.hooks)) { if (!Array.isArray(list)) { hooks[ev] = list; continue; } const kept = list.filter((g) => !ours(g)); if (kept.length) hooks[ev] = kept; }
  if (Object.keys(hooks).length) out.hooks = hooks; else delete out.hooks; return out;
}
export function withHooks(s: Json, platform?: NodeJS.Platform): Json {
  const out = withoutHooks(s), hooks: Json = { ...(out.hooks ?? {}) };
  for (const [ev, matcher] of Object.entries(HOOK_EVENTS)) hooks[ev] = [...(Array.isArray(hooks[ev]) ? hooks[ev] : []), { ...(matcher ? { matcher } : {}), hooks: [hookCommand(platform)] }];
  return { ...out, hooks };
}
export function hasHooks(file: string) { try { return ours(JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, '')).hooks); } catch { return false; } }
/** Troca o arquivo de uma vez e guarda uma cópia do original. Um arquivo que não dá para entender não é tocado. */
export function setHooks(file: string, on: boolean) {
  let cur: Json = {}; const exists = fs.existsSync(file);
  if (exists) { const raw = fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''); try { cur = raw.trim() ? JSON.parse(raw) : {}; } catch { throw new Error('O settings.json do Claude Code tem um erro de formato. Nada foi alterado.'); } if (!cur || typeof cur !== 'object' || Array.isArray(cur)) throw new Error('O settings.json do Claude Code não tem o formato esperado. Nada foi alterado.'); }
  const next = on ? withHooks(cur) : withoutHooks(cur); if (JSON.stringify(next) === JSON.stringify(cur)) return;
  fs.mkdirSync(path.dirname(file), { recursive: true }); if (exists && !fs.existsSync(file + '.antes-do-nexus')) fs.copyFileSync(file, file + '.antes-do-nexus');
  const tmp = `${file}.nexus-${process.pid}`; fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n'); fs.renameSync(tmp, file);
}

export interface Notice { kind: 'permission' | 'question' | 'done'; session: string; project: string; what: string }
const TOOL: Record<string, string> = { Bash: 'executar um comando', PowerShell: 'executar um comando', Edit: 'editar um arquivo', MultiEdit: 'editar um arquivo', Write: 'criar um arquivo', NotebookEdit: 'editar um notebook', WebFetch: 'abrir uma página', WebSearch: 'pesquisar na web', ExitPlanMode: 'aprovar um plano', AskUserQuestion: 'responder a uma pergunta' };
/** Resume o evento em uma frase. Comandos e conteúdos não aparecem: podem ter segredos. */
export function parseNotice(raw: string): Notice | null {
  let e: Json; try { e = JSON.parse(raw.replace(/^\ufeff/, '')); } catch { return null; }
  if (!e || typeof e !== 'object' || e.agent_id && e.hook_event_name === 'Stop') return null;
  const session = String(e.session_id ?? '').slice(0, 64), project = String(e.cwd ?? '').split(/[\\/]/).filter(Boolean).pop()?.slice(0, 60) ?? 'Claude Code';
  if (e.hook_event_name === 'PermissionRequest') { const n = String(e.tool_name ?? ''); const mcp = n.match(/^mcp__(.+?)__(.+)$/); const file = typeof e.tool_input?.file_path === 'string' ? e.tool_input.file_path.split(/[\\/]/).pop() : ''; const desc = typeof e.tool_input?.description === 'string' ? e.tool_input.description : ''; const base = TOOL[n] ?? (mcp ? `usar ${mcp[2]!.replace(/[_-]+/g, ' ')} (${mcp[1]!.replace(/_/g, ' ')})` : `usar ${n || 'uma ferramenta'}`); return { kind: n === 'AskUserQuestion' ? 'question' : 'permission', session, project, what: redact(`${base}${file ? `: ${file}` : desc ? `: ${desc}` : ''}`).slice(0, 160) }; }
  if (e.hook_event_name === 'Notification') return { kind: e.notification_type === 'permission_prompt' ? 'permission' : 'question', session, project, what: redact(String(e.message ?? '')).slice(0, 160) || 'espera sua resposta' };
  if (e.hook_event_name === 'Stop' && !e.stop_hook_active) return { kind: 'done', session, project, what: redact(String(e.last_assistant_message ?? '').replace(/[#*`>_]/g, '').replace(/\s+/g, ' ').trim()).slice(0, 180) };
  return null;
}
