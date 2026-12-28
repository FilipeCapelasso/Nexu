import { distance, words } from './text';
/** Palavras comuns que soam parecido, mas não são um chamado. */
const NOT = new Set(['parceria', 'parcerias', 'parcela', 'parcelas', 'parcial', 'passeio', 'padeiro', 'pareceu', 'parecer', 'parecido', 'primeiro', 'terceiro', 'janeiro', 'dinheiro', 'passageiro', 'parede', 'pacote']);
const isCall = (w: string) => {
  if (NOT.has(w)) return false;
  if (/^(parca|parsa|parcas|parcerao|parceirao|parceirinho|parceira|nexus)$/.test(w)) return true;
  return /^(p|b)a/.test(w) && Math.abs(w.length - 8) <= 2 && distance(w, 'parceiro') <= 2;
};
/**
 * Procura o chamado no começo da fala. Devolve o que veio depois dele, ou null se não foi um chamado.
 * Só as 4 primeiras palavras contam: "meu parceiro de trabalho saiu" no meio de uma conversa não acorda o Nexus.
 */
export function wakeCall(text: string): string | null {
  const w = words(text); if (!w.length) return null;
  for (let i = 0; i < Math.min(w.length, 4); i++) {
    const hit = isCall(w[i]!) || (i + 1 < w.length && isCall(w[i]! + w[i + 1]!) && w[i]!.startsWith('par') && w[i]!.length <= 4);
    if (!hit) continue;
    if (i > 0 && !w.slice(0, i).every((x) => /^(e|ei|ey|hey|oi|ola|opa|ai|eai|fala|bom|boa|dia|tarde|noite|alo|o|ow|meu)$/.test(x))) return null;
    if (w[i - 1] === 'meu' && w.length > i + 1 && /^(de|do|da|que|me|e|foi|esta|disse|falou)$/.test(w[i + 1]!)) return null;
    // Corta no texto original para manter acentos e nomes do pedido.
    const skip = i + (isCall(w[i]!) ? 1 : 2); let n = 0; const m = [...text.matchAll(/[\p{L}\p{N}]+/gu)];
    for (const x of m) { n++; if (n === skip) return text.slice(x.index! + x[0].length).replace(/^[\s,.!?;:-]+/, '').trim(); }
    return '';
  }
  return null;
}
