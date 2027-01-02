import { call } from './api';
type V = 'rest' | 'a' | 'e' | 'o' | 'm';
const VIS: Record<string, V> = { a: 'a', á: 'a', à: 'a', â: 'a', ã: 'a', e: 'e', é: 'e', ê: 'e', i: 'e', í: 'e', o: 'o', ó: 'o', ô: 'o', õ: 'o', u: 'o', ú: 'o', m: 'm', b: 'm', p: 'm' };
let mouth = 0;
/** Tira a formatação que não faz sentido em voz alta. */
export const spoken = (t: string) => t.replace(/```[\s\S]*?```/g, ' (mostrei o código na tela) ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/(\S+)/g, 'um endereço na tela').replace(/^[\s>#*-]+/gm, '').replace(/[*_`|]/g, '').replace(/\p{Extended_Pictographic}/gu, '').replace(/\n{2,}/g, '. ').trim();
export const canSpeak = () => speechSynthesis.getVoices().some((v) => v.localService && v.lang.toLowerCase().startsWith('pt'));
/** Usa só vozes instaladas no computador: o texto não sai da máquina. */
export function speak(text: string) {
  stopSpeaking(); const voice = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.toLowerCase().startsWith('pt')).sort((a, b) => Number(b.lang === 'pt-BR') - Number(a.lang === 'pt-BR'))[0];
  if (!voice) { void call('ui.speaking', { on: true, viseme: 'rest' }).then(() => call('ui.speaking', { on: false, viseme: 'rest' })); return; }
  const u = new SpeechSynthesisUtterance(spoken(text).slice(0, 1500)); u.voice = voice; u.lang = voice.lang; u.rate = 1.05;
  const say = (word: string) => { clearInterval(mouth); const seq = [...word.toLowerCase()].flatMap((c) => (VIS[c] ? [VIS[c]] : [])); let i = 0; const next = () => { const v = seq[i++]; void call('ui.speaking', { on: true, viseme: v ?? 'rest' }); if (!v) clearInterval(mouth); }; next(); mouth = window.setInterval(next, 95); };
  u.onstart = () => say('a'); u.onboundary = (e) => { if (e.name === 'word') say(u.text.slice(e.charIndex, e.charIndex + (e.charLength || 6))); }; u.onend = u.onerror = () => { clearInterval(mouth); void call('ui.speaking', { on: false, viseme: 'rest' }); };
  speechSynthesis.speak(u);
}
export function stopSpeaking() { if (speechSynthesis.speaking || speechSynthesis.pending) { speechSynthesis.cancel(); clearInterval(mouth); void call('ui.speaking', { on: false, viseme: 'rest' }); } }
