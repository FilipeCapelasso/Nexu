/** Gravador: roda em uma janela escondida e só existe enquanto grava. Vai mandando o arquivo aos poucos, para nada se perder se algo falhar. */
type Order = { type: 'start'; what: 'screen' | 'audio'; sound: 'pc' | 'mic' | 'both' | 'none'; source: string; width: number; height: number } | { type: 'stop' };
declare const nexusStudio: { onOrder(f: (o: Order) => void): void; tell(m: object): void; chunk(b: Uint8Array): void };
const VIDEO = ['video/mp4;codecs=avc1.640034,mp4a.40.2', 'video/mp4;codecs=avc1.640034,opus', 'video/mp4;codecs=avc1.42E034,opus', 'video/webm;codecs=vp9,opus'], AUDIO = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4;codecs=opus', 'audio/webm;codecs=opus'];
let rec: MediaRecorder | null = null, sending: Promise<void> = Promise.resolve(); const live: MediaStreamTrack[] = [];
const text = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e));
/** A captura do sistema vem em pixels reais, e não na escala do Windows. */
const desk = (o: Extract<Order, { type: 'start' }>, sound: boolean) => navigator.mediaDevices.getUserMedia({
  audio: sound ? { mandatory: { chromeMediaSource: 'desktop' } } : false,
  video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: o.source, maxWidth: o.width, maxHeight: o.height, minWidth: o.width, minHeight: o.height, maxFrameRate: 60 } },
} as unknown as MediaStreamConstraints);
async function start(o: Extract<Order, { type: 'start' }>) {
  const notes: string[] = [], pc = o.sound === 'pc' || o.sound === 'both', mic = o.sound === 'mic' || o.sound === 'both'; let screen: MediaStream | null = null, voice: MediaStream | null = null;
  if (o.what === 'screen' || pc) { try { screen = await desk(o, pc); } catch (e) { if (!pc) throw e; if (o.what === 'audio') throw new Error(`O som do computador não abriu (${text(e)}).`); notes.push('sem o som do computador, porque o Windows não deixou capturar'); screen = await desk(o, false); } }
  // Som fiel ao ambiente: os filtros de chamada de vídeo cortariam música e ruído que a pessoa quer ouvir.
  if (mic) { try { voice = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true, channelCount: { ideal: 2 }, sampleRate: { ideal: 48_000 } } }); } catch (e) { if (o.what === 'audio' && !pc) throw new Error(`O microfone não abriu (${text(e)}).`); notes.push('sem o microfone, porque ele não abriu'); } }
  const heard = [screen, voice].filter((s): s is MediaStream => !!s && s.getAudioTracks().length > 0), out = new MediaStream(), video = screen?.getVideoTracks()[0]; for (const s of [screen, voice]) live.push(...(s?.getTracks() ?? []));
  if (o.what === 'audio') { video?.stop(); if (!heard.length) throw new Error('Não há nenhum som para gravar.'); } else if (video) { video.contentHint = 'detail'; out.addTrack(video); }
  const MODE = new URLSearchParams(location.search).get('modo'); if (MODE === 'direto' && heard.length === 1) out.addTrack(heard[0]!.getAudioTracks()[0]!); else if (heard.length) { const ctx = new AudioContext({ sampleRate: 48_000, latencyHint: MODE === 'playback' ? 'playback' : 'interactive' }), mix = ctx.createMediaStreamDestination(); mix.channelCount = 2; for (const s of heard) ctx.createMediaStreamSource(new MediaStream(s.getAudioTracks())).connect(mix); await ctx.resume(); out.addTrack(mix.stream.getAudioTracks()[0]!); }
  const set = video?.getSettings(), w = set?.width ?? o.width, h = set?.height ?? o.height, mimeType = (o.what === 'screen' ? VIDEO : AUDIO).find((t) => MediaRecorder.isTypeSupported(t)); if (!mimeType) throw new Error('Este computador não tem um formato de gravação.');
  const r = (rec = new MediaRecorder(out, { mimeType, audioBitsPerSecond: 256_000, ...(o.what === 'screen' ? { videoBitsPerSecond: Math.round(Math.min(80e6, Math.max(12e6, w * h * 60 * 0.13))) } : {}) }));
  let failed = ''; r.ondataavailable = (e) => { if (e.data.size) sending = sending.then(async () => nexusStudio.chunk(new Uint8Array(await e.data.arrayBuffer()))); };
  r.onerror = (e) => { failed = text((e as ErrorEvent).error ?? e); };
  r.onstop = () => void sending.then(() => { live.splice(0).forEach((t) => t.stop()); nexusStudio.tell({ type: 'stopped', failed }); });
  for (const t of out.getVideoTracks()) t.onended = () => { failed ||= 'a tela deixou de estar disponível'; if (r.state !== 'inactive') r.stop(); };
  r.onstart = () => nexusStudio.tell({ type: 'started', mime: mimeType, width: o.what === 'screen' ? w : 0, height: o.what === 'screen' ? h : 0, note: notes.join('; ') }); r.start(1000);
}
nexusStudio.onOrder((o) => { if (o.type === 'stop') { if (rec && rec.state !== 'inactive') rec.stop(); else nexusStudio.tell({ type: 'stopped', failed: '' }); } else start(o).catch((e: unknown) => { live.splice(0).forEach((t) => t.stop()); nexusStudio.tell({ type: 'failed', error: e instanceof Error ? e.message : String(e) }); }); });
nexusStudio.tell({ type: 'loaded' });
