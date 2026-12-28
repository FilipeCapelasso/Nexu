/** Foto da tela, tirada só quando a pessoa autoriza no celular. Não é gravada no computador. */
import { desktopCapturer, screen } from 'electron';

export interface Look { data: string; mimeType: string; width: number; height: number; /** Converte um ponto da imagem para o ponto físico da tela. */ point: (x: number, y: number) => { x: number; y: number } }
export async function capture(): Promise<Look> {
  const d = screen.getPrimaryDisplay(), k = Math.min(1, 1440 / d.size.width), size = { width: Math.round(d.size.width * k), height: Math.round(d.size.height * k) };
  const list = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size }), s = list.find((x) => x.display_id === String(d.id)) ?? list[0]; if (!s || s.thumbnail.isEmpty()) throw new Error('Não consegui ver a tela. Ela pode estar bloqueada ou desligada.');
  const { width, height } = s.thumbnail.getSize();
  return { data: s.thumbnail.toJPEG(72).toString('base64'), mimeType: 'image/jpeg', width, height, point: (x, y) => { const p = { x: Math.round(d.bounds.x + (Math.min(x, width - 1) / width) * d.bounds.width), y: Math.round(d.bounds.y + (Math.min(y, height - 1) / height) * d.bounds.height) }; return process.platform === 'win32' ? screen.dipToScreenPoint(p) : p; } };
}
