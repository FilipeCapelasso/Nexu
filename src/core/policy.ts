import type { Operation, OpName, Origin, Risk } from '../shared/contract';

export type Decision = { kind: 'allow'; risk: Risk } | { kind: 'ask'; risk: Risk } | { kind: 'deny'; risk: Risk; reason: string };

const RISK: Record<OpName, Risk> = {
  'guard.start': 'medium', 'web.search': 'low', 'web.open': 'low',
  'apps.list': 'low', 'window.list': 'low', 'claude.open': 'low',
  'window.focus': 'low', 'app.open': 'medium', 'file.open': 'medium', 'document.create': 'medium',
  'folder.organize': 'high', 'folder.undo': 'high',
  'window.state': 'low', media: 'low', 'settings.open': 'low', 'folder.open': 'low',
  'window.close': 'medium', 'folder.create': 'medium', 'file.move': 'medium',
  'file.trash': 'high', power: 'high', terminal: 'high',
  'screen.capture': 'low', 'record.start': 'medium', 'record.stop': 'low', 'effect.start': 'medium', 'effect.stop': 'low', 'input.lock': 'medium', 'input.unlock': 'low',
};
export const riskOf = (op: OpName): Risk => RISK[op];

/**
 * A decisão usa somente a operação já validada, quem a pediu e o estado do app.
 * Nenhum texto (página, documento, resposta do Claude) entra aqui; por isso nenhum texto concede permissão.
 */
export function decide(op: Operation, origin: Origin, ctx: { paused: boolean; free?: boolean; full?: boolean }): Decision {
  const risk = RISK[op.op];
  if (!risk) return { kind: 'deny', risk: 'high', reason: 'Operação desconhecida.' };
  if (ctx.paused) return { kind: 'deny', risk, reason: 'O Nexus está pausado. Retome para executar tarefas.' };
  if (op.op === 'terminal') return ctx.full ? { kind: 'allow', risk } : { kind: 'deny', risk, reason: 'O terminal só funciona com o controle total ligado, em Ferramentas.' };
  // Parar e soltar nunca esperam aprovação.
  if (op.op === 'record.stop' || op.op === 'effect.stop' || op.op === 'input.unlock') return { kind: 'allow', risk };
  // Modo livre: escolha explícita da pessoa em Ajustes. As operações continuam sendo só as da lista fechada.
  if (ctx.free) return { kind: 'allow', risk };
  // Listagens revelam títulos de janelas e programas: se a origem é o Claude, o resultado fica só na fila local.
  if (risk === 'high') return { kind: 'ask', risk };
  if (origin === 'claude') return op.op === 'apps.list' ? { kind: 'allow', risk } : { kind: 'ask', risk };
  return { kind: 'allow', risk };
}
