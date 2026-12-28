/** Aviso no canto da tela quando alguém digita durante a guarda. */
import { FlatFace } from '../avatar/flat';

declare const nexusNotice: { onShow(f: (m: { text: string; since: string }) => void): void };
const card = document.querySelector<HTMLElement>('#card')!, face = new FlatFace(document.querySelector<HTMLElement>('#face')!); face.set('working', 'hold'); let timer = 0;
nexusNotice.onShow(({ text, since }) => {
  card.querySelector('strong')!.textContent = text; card.querySelector('.words span')!.textContent = `De guarda desde ${since}. Para liberar aqui: Ctrl+Alt+Del, Bloquear, e a senha do Windows.`;
  if (card.classList.contains('on')) { card.classList.remove('nudge'); void card.offsetWidth; card.classList.add('nudge'); }
  card.classList.add('on'); clearTimeout(timer); timer = window.setTimeout(() => card.classList.remove('on', 'nudge'), 4500);
});
