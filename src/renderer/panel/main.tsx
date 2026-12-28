import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/atkinson-hyperlegible-next';
import './panel.css';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { AppState, ChatMessage, MemoryItem, Operation, Settings, TaskStatus, TaskView } from '../../shared/contract';
import { call, onPush } from './api';
import { canSpeak, PushToTalk, speak, stopSpeaking } from './voice';

const SECTIONS = [['conversa', 'Conversa'], ['tarefas', 'Tarefas'], ['ferramentas', 'Ferramentas'], ['historico', 'Histórico'], ['celular', 'Celular'], ['ajustes', 'Ajustes']] as const;
type Section = (typeof SECTIONS)[number][0];
const STATUS: Record<TaskStatus, string> = { queued: 'Na fila', approval: 'Esperando você', running: 'Em andamento', done: 'Concluída', failed: 'Falhou', cancelled: 'Cancelada', denied: 'Não executada' };
const RISK = { low: 'Só consulta ou abre algo', medium: 'Abre ou cria um item', high: 'Muda vários arquivos' } as const;
const time = (ms: number) => (ms < 1000 ? 'menos de 1 s' : ms < 60_000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`);
const when = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const base = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() ?? p;

const Ctx = createContext<{ s: AppState; act: (f: () => Promise<unknown>) => void; go: (x: Section) => void }>(null!);
const useApp = () => useContext(Ctx);

function Header() {
  const { s, act } = useApp();
  return (
    <header className="band" data-state={s.avatar}>
      <svg className="seam" viewBox="0 0 470 150" preserveAspectRatio="none" aria-hidden="true"><path d="M-5 44 66 22 122 50 206 24 226 -6M206 24 318 54 372 34 476 56M372 34 392 -6M66 22 54 -6M318 54 356 156" /></svg>
      <h1 aria-live="polite">{s.avatarDetail}</h1>
      <button className="quiet" onClick={() => act(() => call('app.pause', !s.paused))} disabled={s.pauseReason === 'lock'}>{s.paused ? 'Retomar' : 'Pausar'}</button>
    </header>
  );
}

function Plan({ t }: { t: TaskView }) {
  const [all, setAll] = useState(false); const p = t.plan; if (!p) return null; const steps = all ? p.steps : p.steps.slice(0, 5);
  return (
    <div className="plan">
      <p className="path">{p.target}</p><p>{p.impact}</p>
      {p.steps.length > 0 && <ul>{steps.map((x, i) => <li key={i}>{x.to ? <><span>{x.from}</span><span className="to">vai para {x.to}</span></> : <span>{x.text || '\u00a0'}</span>}</li>)}</ul>}
      {p.steps.length > 5 && <button className="link" onClick={() => setAll(!all)}>{all ? 'Mostrar menos' : `Ver os ${p.steps.length} itens`}</button>}
    </div>
  );
}
function Approval({ t }: { t: TaskView }) {
  const { act } = useApp(); const [ready, setReady] = useState(false);
  // Evita aprovar sem querer com um clique que já estava a caminho.
  useEffect(() => { const x = setTimeout(() => setReady(true), 700); return () => clearTimeout(x); }, []);
  return (
    <section className="approval" aria-label="Aprovação necessária">
      <h2>{t.title}</h2>
      <p>{t.origin === 'claude' ? 'Proposta do Claude.' : 'Pedido seu.'} {RISK[t.risk]}.</p>
      <Plan t={t} />
      <div className="row"><button className="primary" disabled={!ready} onClick={() => act(() => call('approval.answer', { taskId: t.id, approve: true }))}>Aprovar</button><button onClick={() => act(() => call('approval.answer', { taskId: t.id, approve: false }))}>Não aprovar</button></div>
    </section>
  );
}
function Task({ t }: { t: TaskView }) {
  const { act } = useApp(); const [now, setNow] = useState(Date.now());
  useEffect(() => { if (t.status !== 'running') return; const x = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(x); }, [t.status]);
  if (t.status === 'approval') return <Approval t={t} />;
  return (
    <article className="task" data-status={t.status}>
      <div className="line"><h3>{t.title}</h3><span className="status">{STATUS[t.status]}</span></div>
      {t.status === 'running' && <progress max={1} {...(t.progress === null ? {} : { value: t.progress })} aria-label="Progresso" />}
      {t.result && <p className="pre">{t.result}</p>}{t.error && <p className="bad">{t.error}</p>}
      <div className="line small"><span>{t.origin === 'claude' ? 'Proposta do Claude' : 'Pedido seu'}{t.startedAt ? `, ${time((t.finishedAt ?? now) - t.startedAt)}` : ''}</span>
        {!t.finishedAt && <button className="link" onClick={() => act(() => call('task.cancel', t.id))}>Cancelar</button>}
        {t.undoId && <button className="link" onClick={() => act(() => call('task.run', { op: 'folder.undo', journalId: t.undoId! }))}>Desfazer</button>}</div>
    </article>
  );
}

function Chat({ messages, live, reset }: { messages: ChatMessage[]; live: string; reset: () => void }) {
  const { s, act, go } = useApp(); const [text, setText] = useState(''); const [mode, setMode] = useState<'talk' | 'task'>('talk'); const [mic, setMic] = useState<'off' | 'on' | 'busy'>('off');
  const end = useRef<HTMLDivElement>(null); const ptt = useRef(new PushToTalk()); const holding = useRef(false);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages.length, live, s.chatBusy]);
  const send = () => { const t = text.trim(); if (!t || s.chatBusy) return; stopSpeaking(); act(async () => { await call('chat.send', { text: t, mode }); setText(''); }); };
  const down = () => { if (holding.current || mic === 'busy') return; holding.current = true; stopSpeaking(); act(async () => { if (!s.voice.installed) { holding.current = false; go('ajustes'); throw new Error('Para falar, instale antes o módulo de voz em Ajustes.'); } setMic('on'); try { await ptt.current.start(); } catch (e) { setMic('off'); holding.current = false; throw e; } }); };
  const up = () => { if (!holding.current) return; holding.current = false; setMic('busy'); act(async () => { try { const t = await ptt.current.stop(); if (t) setText((v) => (v ? v + ' ' : '') + t); else throw new Error('Não ouvi nada. Segure o botão enquanto fala.'); } finally { setMic('off'); } }); };
  const c = s.claude;
  return (
    <div className="chat">
      <div className="scroll">
        {!c.installed && c.version === null && c.detail !== 'Verificando…' && <div className="empty"><h2>Falta o Claude Code</h2><p>É ele que liga o Nexus à sua conta, com o seu próprio login. Sem ele, a conversa não funciona, mas as ferramentas locais sim.</p><div className="row"><button className="primary" onClick={() => act(() => call('link.open', 'claude-code'))}>Ver como instalar</button><button onClick={() => act(() => call('claude.refresh'))}>Verificar de novo</button></div></div>}
        {c.installed && c.loggedIn === false && <div className="empty"><h2>Entre na sua conta</h2><p>O login acontece no próprio Claude Code. O Nexus não vê a sua senha.</p><button className="primary" onClick={() => act(() => call('claude.login'))}>Entrar no Claude</button></div>}
        {c.installed && c.loggedIn && !messages.length && !s.chatBusy && <div className="empty"><h2>Pergunte ou peça</h2><p>Em Conversar, o Claude só responde. Em Pedir tarefa, ele propõe ações neste computador e você aprova cada uma.</p></div>}
        {messages.map((m) => <div key={m.id} className={`msg ${m.role}`}><p>{m.text}</p>{m.taskIds?.map((id) => { const t = s.tasks.find((x) => x.id === id); return t ? <Task key={id} t={t} /> : null; })}</div>)}
        {live && <div className="msg claude"><p>{live}</p></div>}
        {s.chatBusy && !live && <p className="wait">O Claude está pensando.</p>}
        <div ref={end} />
      </div>
      <form className="compose" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <div className="seg" role="radiogroup" aria-label="Modo">{(['talk', 'task'] as const).map((m) => <label key={m}><input type="radio" name="modo" checked={mode === m} onChange={() => setMode(m)} /><span>{m === 'talk' ? 'Conversar' : 'Pedir tarefa'}</span></label>)}{messages.length > 0 && <button type="button" className="link" onClick={reset}>Nova conversa</button>}</div>
        <textarea aria-label="Mensagem" value={text} rows={3} maxLength={20000} placeholder={mode === 'talk' ? 'Escreva sua pergunta' : 'Ex.: organize meus Downloads por tipo'} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        <div className="row">
          <button type="button" className={`mic ${mic}`} disabled={mic === 'busy'} onPointerDown={(e) => { if (e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); down(); } }} onPointerUp={up} onPointerCancel={up} onBlur={up} onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); down(); } }} onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') up(); }}>{mic === 'on' ? 'Solte para terminar' : mic === 'busy' ? 'Transcrevendo' : 'Segure para falar'}</button>
          {s.chatBusy ? <button type="button" onClick={() => act(() => call('chat.stop'))}>Interromper</button> : <button className="primary" disabled={!text.trim() || !c.installed || s.paused}>Enviar</button>}
        </div>
      </form>
    </div>
  );
}

function Tasks() {
  const { s, go } = useApp();
  if (!s.tasks.length) return <div className="empty"><h2>Nenhuma tarefa agora</h2><p>Peça uma tarefa na conversa ou use uma ferramenta.</p><button className="primary" onClick={() => go('ferramentas')}>Abrir ferramentas</button></div>;
  const wait = s.tasks.filter((t) => t.status === 'approval'), rest = s.tasks.filter((t) => t.status !== 'approval');
  return <>{wait.map((t) => <Approval key={t.id} t={t} />)}{rest.map((t) => <Task key={t.id} t={t} />)}</>;
}

function Tools() {
  const { s, act, go } = useApp(); const run = (op: Operation) => act(async () => { await call('task.run', op); go('tarefas'); });
  const [win, setWin] = useState(''); const [doc, setDoc] = useState({ folder: '', name: '', ext: 'md' as const, content: '' });
  const save = (p: string, mode: 'type' | 'month') => act(() => call('routine.save', { name: `${base(p)} por ${mode === 'type' ? 'tipo' : 'mês'}`, operation: { op: 'folder.organize', path: p, mode } }));
  return (
    <>
      <section><h2>Pastas liberadas</h2><p>O Nexus só mexe em arquivos dentro destas pastas.</p>
        {s.folders.map((f) => <div className="item" key={f}><div><strong>{base(f)}</strong><span className="path">{f}</span></div><div className="row"><button onClick={() => run({ op: 'folder.organize', path: f, mode: 'type' })}>Organizar por tipo</button><button onClick={() => run({ op: 'folder.organize', path: f, mode: 'month' })}>Por mês</button><button className="link" onClick={() => save(f, 'type')}>Salvar como rotina</button><button className="link" onClick={() => act(() => call('folder.remove', f))}>Remover</button></div></div>)}
        <button onClick={() => act(() => call('folder.add'))}>Liberar uma pasta</button></section>
      {s.routines.length > 0 && <section><h2>Rotinas</h2><p>Cada execução mostra o plano e pede aprovação.</p>{s.routines.map((r) => <div className="item line" key={r.id}><strong>{r.name}</strong><div className="row"><button onClick={() => act(async () => { await call('routine.run', r.id); go('tarefas'); })}>Executar</button><button className="link" onClick={() => act(() => call('routine.delete', r.id))}>Excluir</button></div></div>)}</section>}
      <section><h2>Programas liberados</h2>{s.apps.map((a) => <div className="item line" key={a.id}><strong title={a.path}>{a.name}</strong><div className="row"><button onClick={() => run({ op: 'app.open', appId: a.id })}>Abrir</button><button className="link" onClick={() => act(() => call('app.remove', a.id))}>Remover</button></div></div>)}{!s.apps.length && <p>Nenhum ainda.</p>}<button onClick={() => act(() => call('app.add'))}>Liberar um programa</button></section>
      <section><h2>Janelas e arquivos</h2><form className="row" onSubmit={(e) => { e.preventDefault(); run({ op: 'window.focus', title: win.trim() }); }}><input aria-label="Parte do título da janela" placeholder="Parte do título da janela" value={win} onChange={(e) => setWin(e.target.value)} minLength={2} maxLength={120} required /><button>Ir para a janela</button></form><div className="row"><button onClick={() => run({ op: 'window.list' })}>Listar janelas</button><button onClick={() => act(async () => { if (await call('file.pickOpen')) go('tarefas'); })}>Abrir um arquivo</button></div></section>
      <section><h2>Criar documento</h2>{!s.folders.length ? <p>Libere uma pasta para salvar documentos.</p> : <form className="stack" onSubmit={(e) => { e.preventDefault(); run({ op: 'document.create', ...doc, folder: doc.folder || s.folders[0]! }); setDoc({ ...doc, name: '', content: '' }); }}>
        <label>Pasta<select value={doc.folder || s.folders[0]} onChange={(e) => setDoc({ ...doc, folder: e.target.value })}>{s.folders.map((f) => <option key={f}>{f}</option>)}</select></label>
        <label>Nome<input required maxLength={80} value={doc.name} onChange={(e) => setDoc({ ...doc, name: e.target.value })} /></label>
        <label>Formato<select value={doc.ext} onChange={(e) => setDoc({ ...doc, ext: e.target.value as 'md' })}><option value="md">Markdown</option><option value="txt">Texto</option><option value="html">HTML</option><option value="csv">CSV</option></select></label>
        <label>Conteúdo<textarea rows={4} value={doc.content} onChange={(e) => setDoc({ ...doc, content: e.target.value })} /></label><button className="primary">Criar documento</button></form>}</section>
      <section><h2>Claude</h2><div className="row"><button onClick={() => run({ op: 'claude.open', target: 'tab' })}>Ir para a aba do Claude</button><button disabled={!s.claude.desktop} onClick={() => run({ op: 'claude.open', target: 'desktop' })}>Abrir o Claude Desktop</button></div>{!s.claude.desktop && <p>O Claude Desktop não foi encontrado.</p>}<p>Para voltar a uma aba já aberta, instale a extensão. Sem ela, o Claude abre em uma aba nova.</p><button className="link" onClick={() => act(() => call('app.openExtensionFolder'))}>Abrir a pasta da extensão</button></section>
    </>
  );
}

interface Hist { tasks: { id: string; at: number; title: string; status: TaskStatus; detail: string; ms: number; undoId: string | null; undone: number | null }[] }
function History() {
  const { s, act, go } = useApp(); const [h, setH] = useState<Hist | null>(null); const done = s.tasks.filter((t) => t.finishedAt).length;
  const load = useCallback(() => act(async () => setH(await call<Hist>('history.list'))), []); useEffect(load, [done, load]);
  if (!h) return null; if (!h.tasks.length) return <div className="empty"><h2>Nada por aqui ainda</h2><p>As tarefas concluídas, recusadas e com falha ficam registradas neste computador.</p></div>;
  return <>{h.tasks.map((t) => <article className="task" data-status={t.status} key={t.id}><div className="line"><h3>{t.title}</h3><span className="status">{STATUS[t.status]}</span></div>{t.detail && <p className="pre">{t.detail}</p>}<div className="line small"><span>{when(t.at)}, {time(t.ms)}</span>{t.undoId && (t.undone ? <span>Desfeita</span> : <button className="link" onClick={() => act(async () => { await call('task.run', { op: 'folder.undo', journalId: t.undoId! }); go('tarefas'); })}>Desfazer</button>)}</div></article>)}<button onClick={() => act(async () => { await call('history.clear'); load(); })}>Limpar histórico</button></>;
}

function Phone() {
  const { s, act } = useApp(); const r = s.remote; const win = s.platform === 'win32';
  return (
    <>
      <section><h2>{r.running ? 'Remote Control aberto' : 'Usar o Claude pelo celular'}</h2>
        {r.running ? <><p>Pasta acessível: <span className="path">{r.folder}</span></p><p>Na janela do console, aperte a barra de espaço para ver o QR code e aponte a câmera do celular. Para encerrar, feche a janela do console.</p></> : <><p>O acesso é feito pelo Remote Control oficial do Claude Code. O Nexus apenas o abre: não recebe comandos do celular nem abre portas na rede.</p><button className="primary" disabled={!s.claude.installed || !win} onClick={() => act(() => call('remote.start'))}>Escolher a pasta e abrir</button>{!win && <p>Disponível somente no Windows.</p>}{win && !s.claude.installed && <p>Instale o Claude Code primeiro.</p>}</>}
        {r.note && <p className="bad">{r.note}</p>}</section>
      <section><h2>O que é preciso</h2><ul className="plain"><li>Plano Pro, Max, Ultra, Team ou Enterprise. Chave de API não serve.</li><li>O mesmo login no computador e no app Claude do celular.</li><li>Computador ligado, com internet e sem suspender.</li><li>A janela do console aberta durante o uso.</li></ul><Toggle k="keepAwakeRemote" label="Não suspender enquanto o Remote Control estiver aberto" hint="Volta ao normal quando ele fecha. A tela ainda pode apagar." /></section>
      <section><h2>O que não aparece aqui</h2><p>A documentação oficial não oferece os eventos das sessões remotas a outros programas. Por isso o Nexus mostra só se o console está aberto, e as tarefas do celular aparecem no app Claude.</p><button className="link" onClick={() => act(() => call('link.open', 'remote-docs'))}>Ler a documentação oficial</button></section>
    </>
  );
}

function Toggle({ k, label, hint }: { k: { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings]; label: string; hint?: string }) {
  const { s, act } = useApp(); return <label className="toggle"><input type="checkbox" role="switch" checked={s.settings[k]} onChange={(e) => act(() => call('settings.set', { [k]: e.target.checked }))} /><span>{label}{hint && <small>{hint}</small>}</span></label>;
}
function Memory() {
  const { s, act } = useApp(); const [items, setItems] = useState<MemoryItem[]>([]); const [text, setText] = useState(''); const [edit, setEdit] = useState<MemoryItem | null>(null);
  const load = useCallback(() => act(async () => setItems(await call<MemoryItem[]>('memory.list'))), []); useEffect(load, [load]); const on = s.settings.memoryEnabled;
  return <section><h2>Memória</h2><Toggle k="memoryEnabled" label="Lembrar o que eu escrever aqui" hint="Fica neste computador. Quando ligada, vai junto com suas mensagens ao Claude." />
    {items.map((m) => <div className="item" key={m.id}>{edit?.id === m.id ? <form className="stack" onSubmit={(e) => { e.preventDefault(); act(async () => { await call('memory.save', { id: m.id, kind: m.kind, text: edit.text }); setEdit(null); load(); }); }}><textarea aria-label="Editar memória" rows={3} value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} /><div className="row"><button className="primary">Salvar</button><button type="button" onClick={() => setEdit(null)}>Descartar</button></div></form> : <><span>{m.text}</span><div className="row"><button className="link" disabled={!on} onClick={() => setEdit(m)}>Editar</button><button className="link" onClick={() => act(async () => { await call('memory.delete', m.id); load(); })}>Excluir</button></div></>}</div>)}
    {on && <form className="stack" onSubmit={(e) => { e.preventDefault(); act(async () => { await call('memory.save', { kind: 'preferencia', text }); setText(''); load(); }); }}><label>Nova preferência<textarea rows={2} maxLength={2000} required value={text} onChange={(e) => setText(e.target.value)} /></label><button>Salvar preferência</button></form>}
    <div className="row"><button onClick={() => act(() => call('data.export'))}>Exportar meus dados</button>{items.length > 0 && <button onClick={() => act(async () => { await call('memory.clear'); load(); })}>Apagar toda a memória</button>}</div></section>;
}
function Config() {
  const { s, act } = useApp(); const set = (p: Partial<Settings>) => act(() => call('settings.set', p)); const v = s.voice; const [voices, setVoices] = useState(canSpeak());
  useEffect(() => { const f = () => setVoices(canSpeak()); speechSynthesis.addEventListener('voiceschanged', f); return () => speechSynthesis.removeEventListener('voiceschanged', f); }, []);
  return (
    <>
      <section><h2>Avatar</h2><label className="field">Ao clicar no avatar<select value={s.settings.clickAction} onChange={(e) => set({ clickAction: e.target.value as Settings['clickAction'] })}><option value="panel">Abrir este painel</option><option value="tab">Ir para a aba do Claude</option><option value="desktop" disabled={!s.claude.desktop}>Abrir o Claude Desktop</option></select></label>
        <label className="field">Tamanho<input type="range" min={140} max={520} step={20} value={s.settings.avatarSize} onChange={(e) => set({ avatarSize: Number(e.target.value) })} /></label>
        <label className="field">Movimento<select value={s.settings.motion} onChange={(e) => set({ motion: e.target.value as Settings['motion'] })}><option value="system">Seguir o Windows</option><option value="reduced">Reduzido</option><option value="full">Completo</option></select></label>
        <label className="field">Tema do painel<select value={s.settings.theme} onChange={(e) => set({ theme: e.target.value as Settings['theme'] })}><option value="system">Seguir o Windows</option><option value="light">Claro</option><option value="dark">Escuro</option></select></label>
        <Toggle k="alwaysOnTop" label="Manter sempre visível" /><Toggle k="economy" label="Modo econômico" hint="Menos quadros por segundo e sem partículas." /></section>
      <section><h2>Funcionamento</h2><Toggle k="autoStart" label="Iniciar junto com o Windows" hint="Só para o seu usuário, sem administrador." /><Toggle k="notifications" label="Notificar conclusão, falha e aprovação" /><Toggle k="contextEnabled" label="Mostrar qual programa liberado está em uso" hint="Usa apenas o nome do programa. Não lê títulos, telas nem teclas." /></section>
      <section><h2>Voz</h2>{v.installing ? <><p>Instalando o módulo de voz: {Math.round(v.progress * 100)}%</p><progress max={1} value={v.progress} aria-label="Instalação da voz" /><button onClick={() => act(() => call('voice.cancel'))}>Cancelar instalação</button></> : v.installed ? <><p>Módulo instalado. A transcrição acontece neste computador.</p><button onClick={() => act(() => call('voice.remove'))}>Remover módulo de voz</button></> : <><p>Para falar com o Nexus, baixe o reconhecedor Whisper ({v.sizeMb} MB, uma vez só, do GitHub do projeto sherpa-onnx). Seu áudio não sai do computador.</p><button className="primary" onClick={() => act(() => call('voice.install'))}>Baixar módulo de voz</button></>}{v.error && <p className="bad">{v.error}</p>}
        <Toggle k="speakReplies" label="Ler as respostas em voz alta" hint={voices ? 'Usa a voz em português instalada no Windows.' : 'Nenhuma voz em português foi encontrada. Instale uma em Configurações, Hora e idioma, Fala.'} /></section>
      <section><h2>Conta e Claude Code</h2><p>{s.claude.detail}</p><div className="row">{s.claude.installed && s.claude.loggedIn === false && <button className="primary" onClick={() => act(() => call('claude.login'))}>Entrar no Claude</button>}{!s.claude.installed && <button className="primary" onClick={() => act(() => call('link.open', 'claude-code'))}>Ver como instalar</button>}<button onClick={() => act(() => call('claude.refresh'))}>Verificar de novo</button></div><p>As conversas usam o limite do seu plano. O Nexus não usa chave de API nem guarda credenciais.</p></section>
      <Memory />
      <p className="foot">Claude Nexus {s.version}. Projeto pessoal, sem vínculo com a Anthropic.</p>
    </>
  );
}

function App() {
  const [s, setS] = useState<AppState | null>(null); const [sec, setSec] = useState<Section>('conversa'); const [err, setErr] = useState<string | null>(null); const [msgs, setMsgs] = useState<ChatMessage[]>([]); const [live, setLive] = useState('');
  const speakOn = useRef(false); speakOn.current = !!s?.settings.speakReplies; const main = useRef<HTMLElement>(null);
  const act = useCallback((f: () => Promise<unknown>) => { setErr(null); f().catch((e: unknown) => setErr(e instanceof Error ? e.message : String(e))); }, []);
  useEffect(() => {
    void call<AppState>('state.get').then(setS); void call<{ chat: ChatMessage[] }>('history.list').then((h) => setMsgs(h.chat));
    return onPush((m) => {
      if (m.type === 'state') { setS(m.state); if (!m.state.chatBusy) setLive(''); }
      if (m.type === 'chat.delta') setLive((v) => v + m.text);
      if (m.type === 'chat.message') { setMsgs((v) => [...v, m.message]); if (m.message.role !== 'user') setLive(''); if (m.message.role === 'claude' && speakOn.current) speak(m.message.text); }
      if (m.type === 'navigate' && SECTIONS.some(([k]) => k === m.section)) setSec(m.section as Section);
    });
  }, []);
  useEffect(() => { main.current?.scrollTo(0, 0); setErr(null); }, [sec]);
  if (!s) return null; const pend = s.tasks.filter((t) => t.status === 'approval').length;
  return (
    <Ctx.Provider value={{ s, act, go: setSec }}>
      <Header />
      <nav aria-label="Seções">{SECTIONS.map(([k, n]) => <button key={k} aria-current={sec === k ? 'page' : undefined} onClick={() => setSec(k)}>{n}{k === 'tarefas' && pend > 0 && <b aria-label={`${pend} esperando aprovação`}>{pend}</b>}</button>)}</nav>
      {err && <div className="toast" role="alert"><span>{err}</span><button className="link" onClick={() => setErr(null)}>Fechar</button></div>}
      <main ref={main} data-section={sec}>
        {sec === 'conversa' && <Chat messages={msgs} live={live} reset={() => act(async () => { await call('chat.reset'); setMsgs([]); })} />}
        {sec === 'tarefas' && <Tasks />}{sec === 'ferramentas' && <Tools />}{sec === 'historico' && <History />}{sec === 'celular' && <Phone />}{sec === 'ajustes' && <Config />}
      </main>
    </Ctx.Provider>
  );
}
createRoot(document.getElementById('app')!).render(<App />);
