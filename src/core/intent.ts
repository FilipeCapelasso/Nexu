/** Pedidos simples resolvidos aqui mesmo, sem gastar o plano nem esperar resposta. O que não couber vai para o Claude. */
import type { AppEntry, Operation } from '../shared/contract';
import { distance, fold } from './text';

const SITES: Record<string, string> = { youtube: 'https://www.youtube.com', gmail: 'https://mail.google.com', email: 'https://mail.google.com', whatsapp: 'https://web.whatsapp.com', instagram: 'https://www.instagram.com', facebook: 'https://www.facebook.com', github: 'https://github.com', google: 'https://www.google.com', maps: 'https://maps.google.com', mapa: 'https://maps.google.com', agenda: 'https://calendar.google.com', drive: 'https://drive.google.com', netflix: 'https://www.netflix.com', spotify: 'https://open.spotify.com', tradutor: 'https://translate.google.com' };
const tidy = (s: string) => s.trim().replace(/^(o|a|os|as|um|uma|meu|minha|programa|aplicativo|app|site|do|da)\s+/i, '').replace(/^(programa|aplicativo|app|site|do|da)\s+/i, '').replace(/[\s.,!?]+$/, '').replace(/\s+(por favor|pra mim|para mim|ai|aí|agora)$/i, '').trim();
export function findApp(name: string, apps: AppEntry[]): AppEntry | null {
  const n = fold(name).replace(/[^a-z0-9 ]/g, '').trim(); if (n.length < 2) return null; let best: AppEntry | null = null, top = 0;
  for (const a of apps) { const f = fold(a.name).replace(/[^a-z0-9 ]/g, '').trim(); const s = f === n ? 100 : f.split(' ').includes(n) || ` ${f} `.includes(` ${n} `) ? 80 - f.length / 10 : f.startsWith(n) && n.length > 3 ? 70 - f.length / 10 : n.length > 4 && distance(f, n) <= (n.length > 8 ? 2 : 1) ? 60 : 0; if (s > top) { top = s; best = a; } }
  return best;
}
/** “Fica de olho no computador”, “vigia aí”, “trava o mouse e o teclado”, “ninguém mexe no meu computador”. */
const GUARD = /^(?:(?:fi[cq]\w* de (?:olho|guarda|vigia)|vigi(?:a|e|ar))(?: ai| aqui)?(?: (?:n?o|n?a|meu|minha|pro|pra) ?(?:meu |minha )?(?:computador|pc|maquina|tela|notebook))?|(?:trav|bloquei)(?:a|e|ar) o (?:mouse|teclado)(?: e o (?:mouse|teclado))?|(?:nao deix\w+ )?ningu?em mex\w+(?: (?:no|em) (?:meu )?(?:computador|pc|nada|notebook))?)(?: (?:agora|por favor|ate eu voltar|ate segunda ordem))*$/;
export function quickIntent(text: string, apps: AppEntry[]): Operation | null {
  const t = text.trim().replace(/\s+/g, ' '); if (!t || t.length > 160 || t.includes('\n')) return null; let m: RegExpMatchArray | null;
  if (GUARD.test(fold(t).replace(/[.,!?]+/g, '').replace(/^(pode |por favor )+/, ''))) return { op: 'guard.start' };
  if ((m = t.match(/^(?:pesquis[ae]r?|procur[ae]r?|busc[ae]r?|joga(?:r)?)\s+(?:(?:no google|na internet|na web)\s*(?:por|sobre)?\s*|(?:por|sobre)\s+)?(.+?)(?:\s+(?:no google|na internet|na web))?[.!?]?$/i)) && !/\b(convers|nossas?|pasta|arquivos?)\b/i.test(t)) return { op: 'web.search', query: m[1]!.slice(0, 200) };
  if ((m = t.match(/^(?:abr(?:e|a|ir)|inici[ae]r?|execut[ae]r?|rod[ae]r?|v[aá] para|entra(?:r)? no)\s+(.+)$/i))) {
    const what = tidy(m[1]!), f = fold(what);
    if (/^claude( code)?$/.test(f) || /^(aba|conversa|chat|pagina) (do|no) claude( code)?$/.test(f)) return { op: 'claude.open', target: /code/.test(f) ? 'code' : 'chat' };
    const app = findApp(what, apps); if (app) return { op: 'app.open', appId: app.id };
    if (SITES[f]) return { op: 'web.open', url: SITES[f]! };
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(what)) return { op: 'web.open', url: 'https://' + what };
  }
  return null;
}
/** Parece um pedido para agir no computador? Só decide qual formato de resposta pedir ao Claude. */
export const wantsAction = (t: string) => /^(?:por favor,?\s*|voc[eê] pode\s*|pode\s*|quero que voc[eê]\s*)?(abr|fech|organiz|arrum|cri[ae]r?\b|crie|mov|list|mostr[ae]|traz|traga|foc|v[aá] para|pesquis|busc|procur|execut|inici|rod[ae])/i.test(t.trim());
