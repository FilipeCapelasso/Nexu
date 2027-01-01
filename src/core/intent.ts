/** Pedidos simples resolvidos aqui mesmo, sem gastar o plano nem esperar resposta. O que não couber vai para o Claude. */
import type { AppEntry, Operation } from '../shared/contract';
import { distance, fold } from './text';

const SITES: Record<string, string> = { youtube: 'https://www.youtube.com', gmail: 'https://mail.google.com', email: 'https://mail.google.com', whatsapp: 'https://web.whatsapp.com', instagram: 'https://www.instagram.com', facebook: 'https://www.facebook.com', github: 'https://github.com', google: 'https://www.google.com', maps: 'https://maps.google.com', mapa: 'https://maps.google.com', agenda: 'https://calendar.google.com', drive: 'https://drive.google.com', netflix: 'https://www.netflix.com', spotify: 'https://open.spotify.com', tradutor: 'https://translate.google.com' };
const tidy = (s: string) => s.trim().replace(/^(o|a|os|as|um|uma|meu|minha|meus|minhas|programa|aplicativo|app|site|do|da)\s+/i, '').replace(/^(programa|aplicativo|app|site|do|da)\s+/i, '').replace(/[\s.,!?]+$/, '').replace(/\s+(por favor|pra mim|para mim|ai|aí|agora)$/i, '').trim();
export function findApp(name: string, apps: AppEntry[]): AppEntry | null {
  const n = fold(name).replace(/[^a-z0-9 ]/g, '').trim(); if (n.length < 2) return null; let best: AppEntry | null = null, top = 0;
  for (const a of apps) { const f = fold(a.name).replace(/[^a-z0-9 ]/g, '').trim(); const s = f === n ? 100 : f.split(' ').includes(n) || ` ${f} `.includes(` ${n} `) ? 80 - f.length / 10 : f.startsWith(n) && n.length > 3 ? 70 - f.length / 10 : n.length > 4 && distance(f, n) <= (n.length > 8 ? 2 : 1) ? 60 : 0; if (s > top) { top = s; best = a; } }
  return best;
}
/** “Fica de olho no computador”, “vigia aí”, “trava o mouse e o teclado”, “ninguém mexe no meu computador”. */
const GUARD = /^(?:(?:fi[cq]\w* de (?:olho|guarda|vigia)|vigi(?:a|e|ar))(?: ai| aqui)?(?: (?:n?o|n?a|meu|minha|pro|pra) ?(?:meu |minha )?(?:computador|pc|maquina|tela|notebook))?|(?:trav|bloquei)(?:a|e|ar) o (?:mouse|teclado)(?: e o (?:mouse|teclado))?|(?:nao deix\w+ )?ningu?em mex\w+(?: (?:no|em) (?:meu )?(?:computador|pc|nada|notebook))?)(?: (?:agora|por favor|ate eu voltar|ate segunda ordem))*$/;
const VERB = '(?:abr|fech|inici|execut|rod|pesquis|procur|busc|toc|paus|aument|diminu|abaix|minimiz|maximiz|escrev|digit|clic|coloc|mand|envi|cri|salv|desli|mut|bot|faz|mostr|entr)';
/** “abre o Chrome e pesquisa motos” tem mais de um passo: quem cuida é o Claude. */
const SEVERAL = new RegExp(`(?:,| e| depois| entao)\\s+(?:depois |entao |ja |me )*${VERB}\\w*\\b`);
const FOLDERS: Record<string, RegExp> = { downloads: /^(downloads?|baixados)$/, documentos: /^(documents|documentos)$/, 'area de trabalho': /^(desktop|area de trabalho)$/, imagens: /^(pictures|imagens|fotos)$/, fotos: /^(pictures|imagens|fotos)$/, videos: /^videos$/, musicas: /^(music|musicas?)$/, musica: /^(music|musicas?)$/ };
/** Volume, música, energia e janelas, na forma em que se costuma pedir. */
function house(f: string, apps: AppEntry[]): Operation | null {
  let m: RegExpMatchArray | null; const some = (s: string) => (/\b(pouco|pouquinho)\b/.test(s) ? 2 : /\b(muito|bastante|bem)\b/.test(s) ? 12 : 5);
  if ((m = f.match(/^(aument\w+|sob\w+|diminu\w*|abaix\w+|baix\w+) (?:um pouco |um pouquinho |bem |bastante |muito )?(?:o )?(?:volume|som)(?: (?:um pouco|um pouquinho|muito|bastante|bem))?$/))) return { op: 'media', key: /^(aum|sob)/.test(m[1]!) ? 'up' : 'down', times: some(f) };
  if (/^(?:tira|tirar|tire|corta|corte|desliga|desligue|silencia|silencie|muta|mute)(?: o)?(?: som| volume| audio)?$/.test(f) && !/^(tira|tirar|tire|corta|corte|desliga|desligue)$/.test(f)) return { op: 'media', key: 'mute', times: 1 };
  if (/^(?:paus[ae]r?|toc[ae]r?|toque|continu[ae]r?|despaus[ae]r?|solt[ae]r?) (?:a |o )?(?:musica|som|video)$/.test(f)) return { op: 'media', key: 'play', times: 1 };
  if (/^(?:(?:proxima|passa a|passa de|pula a|pular a|pula essa) ?(?:musica|faixa)?|muda (?:a|de) musica)$/.test(f)) return { op: 'media', key: 'next', times: 1 };
  if (/^(?:volta (?:a|uma) musica|musica anterior)$/.test(f)) return { op: 'media', key: 'previous', times: 1 };
  if (/^(?:bloque(?:ia|ie|ar)|tranca|trancar|tranque) (?:o |meu |a )*(?:computador|pc|notebook|tela|windows)$/.test(f)) return { op: 'power', action: 'lock' };
  if ((m = f.match(/^(deslig|reinici|suspend)\w* (?:o |meu |esse |este )*(?:computador|pc|notebook|windows)$/))) return { op: 'power', action: m[1] === 'deslig' ? 'shutdown' : m[1] === 'reinici' ? 'restart' : 'sleep' };
  if (/^(?:cancela|cancele|cancelar|para|pare) (?:o |a |de )*(?:desligamento|desligar|reinicio|reiniciar|reinicializacao)$/.test(f)) return { op: 'power', action: 'cancel' };
  if ((m = f.match(/^(fech|encerr|minimiz|maximiz)\w* (?:o |a |meu |minha |programa |aplicativo |app |janela |do |da )*(.+)$/)) && !/\b(aba|abas|tudo|todos|todas|guia)\b/.test(m[2]!)) { const a = findApp(m[2]!, apps); if (a) return /^(fech|encerr)/.test(m[1]!) ? { op: 'window.close', title: a.name } : { op: 'window.state', title: a.name, state: m[1] === 'minimiz' ? 'minimize' : 'maximize' }; }
  return null;
}
export function quickIntent(text: string, apps: AppEntry[], folders: string[] = []): Operation | null {
  const t = text.trim().replace(/\s+/g, ' '); if (!t || t.length > 160 || t.includes('\n')) return null; let m: RegExpMatchArray | null;
  if (GUARD.test(fold(t).replace(/[.,!?]+/g, '').replace(/^(pode |por favor )+/, ''))) return { op: 'guard.start' };
  const f0 = fold(t).replace(/[.,!?]+$/g, '').replace(/^(?:(?:por favor|nexus|parceiro|ei|agora|me|pode|voce pode|preciso que voce|quero que voce),? )+/, '').replace(/(?: (?:por favor|pra mim|para mim|ai|agora|rapidinho))+$/, '').trim();
  if (SEVERAL.test(f0)) return null; const h = house(f0, apps); if (h) return h;
  if ((m = t.match(/^(?:pesquis[ae]r?|procur[ae]r?|busc[ae]r?|joga(?:r)?)\s+(?:(?:no google|na internet|na web)\s*(?:por|sobre)?\s*|(?:por|sobre)\s+)?(.+?)(?:\s+(?:no google|na internet|na web))?[.!?]?$/i)) && !/\b(convers|nossas?|pasta|arquivos?)\b/i.test(t)) return { op: 'web.search', query: m[1]!.slice(0, 200) };
  if ((m = t.match(/^(?:abr(?:e|a|ir)|inici[ae]r?|execut[ae]r?|rod[ae]r?|v[aá] para|entra(?:r)? no)\s+(.+)$/i))) {
    const what = tidy(m[1]!), f = fold(what);
    if (/^claude( code)?$/.test(f) || /^(aba|conversa|chat|pagina) (do|no) claude( code)?$/.test(f)) return { op: 'claude.open', target: /code/.test(f) ? 'code' : 'chat' };
    const dir = FOLDERS[f.replace(/^pasta (?:de |do |da )?/, '')], hit = dir && folders.find((d) => dir.test(fold(d.split(/[\\/]/).pop() ?? ''))); if (hit) return { op: 'folder.open', path: hit };
    const app = findApp(what, apps); if (app) return { op: 'app.open', appId: app.id };
    if (SITES[f]) return { op: 'web.open', url: SITES[f]! };
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(what)) return { op: 'web.open', url: 'https://' + what };
  }
  return null;
}
/** Parece um pedido para agir no computador? Só decide se vale procurar o assunto em conversas antigas; em qualquer caso o Claude tem as ferramentas. */
export const wantsAction = (t: string) => /^(?:(?:por favor|voc[eê] (?:pode|consegue)|pode|consegue|quero que(?: voc[eê])?|preciso que(?: voc[eê])?|tem como(?: voc[eê])?|d[aá] (?:pra|para)|agora|ent[aã]o|me|nexus|parceiro),?\s+)*(abr|fech|minimi|maximi|aument|diminu|abaix|baix|tir[ae]\b|toc(a|ar|que)\b|paus|clic|cliq|digit|escrev|preench|envi|mand[ae]|salv|imprim|instal|desinstal|deslig|reinici|suspend|bloque|apag|exclu|delet|renome|copi|col(a|e|ar)\b|coloc|bot[ae]\b|arrast|configur|mud[ae]|troc|lig(a|ue|ar)\b|ativ|desativ|entr[ae]\b|acess|le(r|ia)\b|olh[ae]|v[eê] (?:a|o|na|no) tela|organiz|arrum|cri[ae]r?\b|crie|mov|list|mostr[ae]|traz|traga|foc|v[aá] para|pesquis|busc|procur|execut|inici|rod[ae])/i.test(t.trim());
