import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/atkinson-hyperlegible-next';
import './panel.css';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { AppState, ChatMessage, MemoryItem, Operation, Settings, TaskStatus, TaskView } from '../../shared/contract';
import { call, onPush } from './api';
import { chime, listenOff, listenOn } from './listen';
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
      <div><h1 aria-live="polite">{s.avatarDetail}</h1>{s.wake.on && <p className="ear" data-hearing={s.wake.hearing || undefined}>{s.wake.hearing ? 'Pode falar' : 'Atento ao chamado “Parceiro”'}</p>}</div>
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

function Setup() {
  const { s, act } = useApp();
  return (
    <section className="setup"><h2>Quer me ligar por completo?</h2><p>Um clique e eu passo a:</p>
      <ul className="plain"><li>atender quando você disser “Parceiro” e responder em voz alta (baixa {s.voice.sizeMb} MB de reconhecimento de fala uma vez)</li><li>avisar quando uma sessão do Claude Code pedir permissão ou terminar</li><li>iniciar com o Windows, passear quando você parar e me atualizar sozinho</li></ul>
      <p className="small">O microfone fica aberto o tempo todo. A fala é reconhecida neste computador e o que vier sem o chamado é descartado. Para os avisos, acrescento uma entrada no settings.json do Claude Code e guardo uma cópia do original. Tudo pode ser desligado em Ajustes.</p>
      <div className="row"><button className="primary" onClick={() => act(() => call('setup.all'))}>Ativar tudo</button><button onClick={() => act(() => call('setup.skip'))}>Agora não</button></div></section>
  );
}
const ALERT = { permission: 'pede permissão', question: 'fez uma pergunta', done: 'terminou' } as const;
function Alerts() {
  const { s, act } = useApp(); if (!s.alerts.length) return null;
  return <section><div className="line wide"><h2>Claude Code</h2><button className="link" onClick={() => act(() => call('alert.clear'))}>Limpar avisos</button></div>{s.alerts.map((a) => <div className="item line" key={a.id} data-kind={a.kind}><div><strong>{a.project} {ALERT[a.kind]}</strong>{a.what && <span className="path">{a.what}</span>}<span className="path">{when(a.at)}</span></div><button onClick={() => act(() => call('alert.open', a.id))}>Ir para a sessão</button></div>)}</section>;
}

function Chat({ messages, live, reset }: { messages: ChatMessage[]; live: string; reset: () => void }) {
  const { s, act, go } = useApp(); const [text, setText] = useState(() => localStorage.getItem('rascunho') ?? '');
  // O rascunho sobrevive a uma atualização feita enquanto você estava longe.
  useEffect(() => { localStorage.setItem('rascunho', text); }, [text]); const [mic, setMic] = useState<'off' | 'on' | 'busy'>('off');
  const end = useRef<HTMLDivElement>(null); const ptt = useRef(new PushToTalk()); const holding = useRef(false);
  useEffect(() => { if (messages.length || live) end.current?.scrollIntoView({ block: 'end' }); }, [messages.length, live, s.chatBusy]);
  const send = () => { const t = text.trim(); if (!t || s.chatBusy) return; stopSpeaking(); act(async () => { await call('chat.send', { text: t, mode: 'auto' }); setText(''); }); };
  const down = () => { if (holding.current || mic === 'busy') return; holding.current = true; stopSpeaking(); act(async () => { if (!s.voice.installed) { holding.current = false; go('ajustes'); throw new Error('Para falar, instale antes o módulo de voz em Ajustes.'); } setMic('on'); try { await ptt.current.start(); } catch (e) { setMic('off'); holding.current = false; throw e; } }); };
  const up = () => { if (!holding.current) return; holding.current = false; setMic('busy'); act(async () => { try { const t = await ptt.current.stop(); if (t) setText((v) => (v ? v + ' ' : '') + t); else throw new Error('Não ouvi nada. Segure o botão enquanto fala.'); } finally { setMic('off'); } }); };
  const c = s.claude;
  return (
    <div className="chat">
      <div className="scroll">
        {!s.setupDone && <Setup />}
        {!c.installed && c.version === null && c.detail !== 'Verificando…' && <div className="empty"><h2>Falta o Claude Code</h2><p>É ele que liga o Nexus à sua conta, com o seu próprio login. Sem ele, a conversa não funciona, mas as ferramentas locais sim.</p><div className="row"><button className="primary" onClick={() => act(() => call('link.open', 'claude-code'))}>Ver como instalar</button><button onClick={() => act(() => call('claude.refresh'))}>Verificar de novo</button></div></div>}
        {c.installed && c.loggedIn === false && <div className="empty"><h2>Entre na sua conta</h2><p>O login acontece no próprio Claude Code. O Nexus não vê a sua senha.</p><button className="primary" onClick={() => act(() => call('claude.login'))}>Entrar no Claude</button></div>}
        {c.installed && c.loggedIn && !messages.length && !s.chatBusy && <div className="empty"><h2>Pergunte ou peça</h2><p>O que você pedir para fazer no computador, eu faço: “abre o Chrome e entra no meu e-mail”, “fecha o Spotify”, “aumenta o volume”, “renomeia a última foto dos Downloads”. Se já falamos do assunto, continuo de onde paramos.</p></div>}
        {messages.map((m) => <div key={m.id} className={`msg ${m.role}`}><p>{m.text}</p>{m.taskIds?.map((id) => { const t = s.tasks.find((x) => x.id === id); return t ? <Task key={id} t={t} /> : null; })}</div>)}
        {live && <div className="msg claude"><p>{live}</p></div>}
        {s.chatBusy && !live && <p className="wait">O Claude está pensando.</p>}
        <div ref={end} />
      </div>
      <form className="compose" onSubmit={(e) => { e.preventDefault(); send(); }}>
        {(s.current || messages.length > 0) && <div className="line small"><span className="where">{s.current ? (s.current.kind === 'code' ? `Continuando “${s.current.title}”` : s.current.title) : ''}</span><button type="button" className="link" onClick={reset}>Nova conversa</button></div>}
        <textarea aria-label="Mensagem" value={text} rows={3} maxLength={20000} placeholder="Pergunte, peça ou puxe um assunto" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        <div className="row">
          <button type="button" className={`mic ${mic}`} disabled={mic === 'busy'} onPointerDown={(e) => { if (e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); down(); } }} onPointerUp={up} onPointerCancel={up} onBlur={up} onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); down(); } }} onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') up(); }}>{mic === 'on' ? 'Solte para terminar' : mic === 'busy' ? 'Transcrevendo' : 'Segure para falar'}</button>
          {s.chatBusy ? <button type="button" onClick={() => act(() => call('chat.stop'))}>Interromper</button> : <button className="primary" disabled={!text.trim() || s.paused}>Enviar</button>}
        </div>
      </form>
    </div>
  );
}

function Tasks() {
  const { s, go } = useApp();
  if (!s.tasks.length) return s.alerts.length ? <Alerts /> : <div className="empty"><h2>Nenhuma tarefa agora</h2><p>Peça uma tarefa na conversa ou use uma ferramenta.</p><button className="primary" onClick={() => go('ferramentas')}>Abrir ferramentas</button></div>;
  const wait = s.tasks.filter((t) => t.status === 'approval'), rest = s.tasks.filter((t) => t.status !== 'approval');
  return <><Alerts />{wait.map((t) => <Approval key={t.id} t={t} />)}{rest.map((t) => <Task key={t.id} t={t} />)}</>;
}

/** Controle total: liga e desliga em um clique; quem confirma o administrador é o próprio Windows. */
function Full() {
  const { s, act } = useApp(), on = s.settings.fullControl, win = s.platform === 'win32'; const [busy, setBusy] = useState(false);
  const set = (v: boolean) => { setBusy(true); act(() => call('full.set', v).finally(() => setBusy(false))); };
  return <section><h2>{on ? 'Controle total ligado' : 'Controle total'}</h2>
    <p>{on ? 'Faço o que você pedir, daqui ou do celular, sem pedir permissão, e uso o terminal quando preciso.' : 'Com ele ligado, faço o que você pedir, daqui ou do celular, sem pedir permissão. Ganho o terminal e rodo como administrador.'}</p>
    {!on && <ul className="plain"><li>O Windows pergunta uma vez se você permite. Responda Sim. Depois eu reabro sozinho, sempre como administrador.</li><li>Quem entrar na sua conta do Claude manda neste computador inteiro. Use senha forte e verificação em duas etapas.</li><li>Posso errar, ou ser enganado por algo escrito em um site. Sem pedido de permissão, ninguém confere antes. Tenha cópia do que é importante.</li></ul>}
    {on && win && !s.admin && <p className="bad">Estou sem administrador agora. Desligue e ligue de novo, e responda Sim ao Windows.</p>}
    {on && <><p className="small">Cada comando fica no Histórico. Ctrl+Alt+Espaço interrompe na hora. Senhas e códigos continuam com você.</p><Toggle k="fullPrivate" label="Agir também com banco e senhas na tela" hint="Desligado, eu paro quando há uma janela de banco, de pagamento ou de senhas à vista. Ligado, a imagem dela pode ir para o Claude." /></>}
    <div className="row">{on ? <button disabled={busy} onClick={() => set(false)}>Desligar controle total</button> : <button className="primary" disabled={busy || !win} onClick={() => set(true)}>{busy ? 'Esperando o Windows' : 'Ligar controle total'}</button>}</div></section>;
}

function Tools() {
  const { s, act, go } = useApp(); const run = (op: Operation) => act(async () => { await call('task.run', op); go('tarefas'); });
  const [win, setWin] = useState(''); const [find, setFind] = useState(''); const free = s.settings.freeMode;
  const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); const hits = s.apps.filter((a) => norm(a.name).includes(norm(find.trim()))); const [doc, setDoc] = useState({ folder: '', name: '', ext: 'md' as const, content: '' });
  const save = (p: string, mode: 'type' | 'month') => act(() => call('routine.save', { name: `${base(p)} por ${mode === 'type' ? 'tipo' : 'mês'}`, operation: { op: 'folder.organize', path: p, mode } }));
  return (
    <>
      <Full />
      <section><Toggle k="freeMode" label="Liberar todos os programas e ações" hint="O que você pedir na conversa acontece na hora, sem aprovação: programas, janelas, pastas pessoais e, quando preciso, a tela, o mouse e o teclado. A imagem da tela vai para o Claude. Ctrl+Alt+Espaço interrompe." /></section>
      <section><h2>Programas liberados</h2>{s.apps.length > 8 && <input aria-label="Procurar programa" placeholder={`Procurar entre ${s.apps.length} programas`} value={find} onChange={(e) => setFind(e.target.value)} />}
        {hits.slice(0, find.trim() ? 30 : 8).map((a) => <div className="item line" key={a.id}><strong title={a.path}>{a.name}</strong><div className="row"><button onClick={() => run({ op: 'app.open', appId: a.id })}>Abrir</button>{!a.path.startsWith('shell:') && <button className="link" onClick={() => act(() => call('app.remove', a.id))}>Remover</button>}</div></div>)}
        {!s.apps.length && <p>Nenhum ainda.</p>}{s.apps.length > 0 && !hits.length && <p>Nenhum programa com esse nome.</p>}<button onClick={() => act(() => call('app.add'))}>{free ? 'Acrescentar um programa fora do menu Iniciar' : 'Liberar um programa'}</button></section>
      <section><h2>Pastas liberadas</h2><p>O Nexus só mexe em arquivos dentro destas pastas.</p>
        {s.folders.map((f) => <div className="item" key={f}><div><strong>{base(f)}</strong><span className="path">{f}</span></div><div className="row"><button onClick={() => run({ op: 'folder.organize', path: f, mode: 'type' })}>Organizar por tipo</button><button onClick={() => run({ op: 'folder.organize', path: f, mode: 'month' })}>Por mês</button><button className="link" onClick={() => save(f, 'type')}>Salvar como rotina</button>{s.ownFolders.includes(f) && <button className="link" onClick={() => act(() => call('folder.remove', f))}>Remover</button>}</div></div>)}
        <button onClick={() => act(() => call('folder.add'))}>Liberar uma pasta</button></section>
      {s.routines.length > 0 && <section><h2>Rotinas</h2><p>{free ? 'Cada execução pode ser desfeita no histórico.' : 'Cada execução mostra o plano e pede aprovação.'}</p>{s.routines.map((r) => <div className="item line" key={r.id}><strong>{r.name}</strong><div className="row"><button onClick={() => act(async () => { await call('routine.run', r.id); go('tarefas'); })}>Executar</button><button className="link" onClick={() => act(() => call('routine.delete', r.id))}>Excluir</button></div></div>)}</section>}
      <section><h2>Janelas e arquivos</h2><form className="row" onSubmit={(e) => { e.preventDefault(); run({ op: 'window.focus', title: win.trim() }); }}><input aria-label="Parte do título da janela" placeholder="Parte do título da janela" value={win} onChange={(e) => setWin(e.target.value)} minLength={2} maxLength={120} required /><button>Ir para a janela</button></form><div className="row"><button onClick={() => run({ op: 'window.list' })}>Listar janelas</button><button onClick={() => act(async () => { if (await call('file.pickOpen')) go('tarefas'); })}>Abrir um arquivo</button></div></section>
      <section><h2>Criar documento</h2>{!s.folders.length ? <p>Libere uma pasta para salvar documentos.</p> : <form className="stack" onSubmit={(e) => { e.preventDefault(); run({ op: 'document.create', ...doc, folder: doc.folder || s.folders[0]! }); setDoc({ ...doc, name: '', content: '' }); }}>
        <label>Pasta<select value={doc.folder || s.folders[0]} onChange={(e) => setDoc({ ...doc, folder: e.target.value })}>{s.folders.map((f) => <option key={f}>{f}</option>)}</select></label>
        <label>Nome<input required maxLength={80} value={doc.name} onChange={(e) => setDoc({ ...doc, name: e.target.value })} /></label>
        <label>Formato<select value={doc.ext} onChange={(e) => setDoc({ ...doc, ext: e.target.value as 'md' })}><option value="md">Markdown</option><option value="txt">Texto</option><option value="html">HTML</option><option value="csv">CSV</option></select></label>
        <label>Conteúdo<textarea rows={4} value={doc.content} onChange={(e) => setDoc({ ...doc, content: e.target.value })} /></label><button className="primary">Criar documento</button></form>}</section>
      <section><h2>Claude</h2><div className="row"><button onClick={() => run({ op: 'claude.open', target: 'chat' })}>Ir para o chat</button><button onClick={() => run({ op: 'claude.open', target: 'code' })}>Ir para o Claude Code</button><button disabled={!s.claude.desktop} onClick={() => run({ op: 'claude.open', target: 'desktop' })}>Abrir o Claude Desktop</button></div>{!s.claude.desktop && <p>O Claude Desktop não foi encontrado.</p>}<p>Se já houver uma aba aberta no Chrome, Edge, Brave, Opera, Vivaldi ou Firefox, volto para ela. Sem aba, abro uma nova.</p></section>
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

const CENTRAL = { off: 'Mande ordens de onde estiver', starting: 'Preparando o canal', waiting: 'Falta responder no console', ready: 'Pronto para receber ordens', error: 'O canal não abriu' } as const;
const ORDERS = ['fica de olho no meu computador e me avisa se alguém mexer', 'pesquisa em vários sites como este (cole o link) e separa ideias para o nosso projeto', 'acha a planilha de clientes e abre no computador', 'pode liberar o computador'];
function Phone() {
  const { s, act, go } = useApp(); const r = s.remote, c = s.central, g = s.guard, win = s.platform === 'win32', on = s.settings.remoteOrders, phone = c.phase === 'ready' && s.online; const ago = c.lastOrder ? when(c.lastOrder) : null;
  return (
    <>
      <section><h2>{CENTRAL[c.phase]}</h2>
        {!on && <><p>Você escreve ou dita no app Claude do celular, eu confirmo e faço aqui no computador, mesmo com você longe.</p><p className="small">Usa o Remote Control oficial do Claude Code, com a sua conta. Nenhuma porta fica aberta para a internet. Ao ativar, crio a pasta {c.folder}, mantenho o computador acordado e passo a iniciar com o Windows.</p><button className="primary" disabled={!s.claude.installed || !win} onClick={() => act(() => call('central.set', true))}>Ativar ordens do celular</button>{!win && <p>Disponível somente no Windows.</p>}{win && !s.claude.installed && <p>Instale o Claude Code primeiro, em Ajustes.</p>}</>}
        {on && c.phase === 'waiting' && c.hidden && <p>Estou ligando o canal em segundo plano, sem janela. Este aviso muda sozinho quando der certo. Se demorar mais de um minuto, mostre a janela: o Claude Code pode estar perguntando algo.</p>}
        {on && c.phase === 'waiting' && !c.hidden && <><p>Abri uma janela preta do Claude Code. Na primeira vez ela faz duas perguntas:</p><ol className="plain"><li>se você confia na pasta Nexus: escolha Yes com a seta para baixo e aperte Enter;</li><li>se quer ligar o Remote Control: digite y e Enter.</li></ol><p>Da próxima vez ela não aparece mais: o canal abre escondido.</p><p>Depois, aperte a barra de espaço nela para ver o QR code e aponte a câmera do celular. Este aviso muda sozinho quando der certo.</p></>}
        {on && c.phase === 'ready' && <><p>No app Claude do celular, abra <strong>Code</strong> e entre na sessão <strong>Nexus</strong>. É nela que você manda as ordens.{ago && ` Última ordem: ${ago}.`}</p><p>Experimente:</p><ul className="plain">{ORDERS.map((o) => <li key={o}>“{o}”</li>)}</ul></>}
        {c.note && <p className={c.phase === 'error' ? 'bad' : ''}>{c.note}</p>}
        {on && <div className="row">{c.phase === 'error' && <button className="primary" onClick={() => act(() => call('central.set', true))}>Tentar de novo</button>}{(c.phase === 'ready' || c.phase === 'waiting') && <button onClick={() => act(() => call('central.show'))}>Mostrar a janela e o QR code</button>}<button onClick={() => act(() => call('central.set', false))}>Desligar ordens do celular</button></div>}</section>
      <section><h2>Guarda</h2><p>Travo o mouse e o teclado até a segunda ordem. Se alguém mexer, corro até o mouse e seguro, e quem digita recebe um aviso na tela.</p>
        <p>Só uma ordem sua pelo celular libera: “pode liberar”. Quem estiver na frente do computador não consegue pausar nem fechar o Nexus, nem falar com ele.</p>
        <div className="row">{g.countdown > 0 ? <button className="primary" onClick={() => act(() => call('guard.cancel'))}>Desistir ({g.countdown})</button> : <button disabled={!phone || g.on} onClick={() => act(() => call('task.run', { op: 'guard.start' }))}>{g.on ? 'De guarda' : 'Ficar de guarda agora'}</button>}</div>
        {!phone && <p>Para usar, ative antes as ordens do celular.</p>}
        <p className="small">Tenha também uma senha no Windows. As teclas apertadas durante a guarda não são gravadas nem enviadas; só a contagem e o horário.</p></section>
      <section><h2>O que o celular pode fazer</h2>{s.settings.fullControl ? <p>Tudo o que você pedir, sem tocar em Permitir: o controle total está ligado. A única barreira é a tela de senha do Windows.{!s.settings.fullPrivate && ' E eu paro quando há uma janela de banco ou de senhas à vista.'}</p> : <><ul className="plain"><li>Na hora: abrir programas, sites e arquivos, procurar arquivos pelo nome, organizar pastas, pesquisar na web, começar a guarda.</li><li>Com o seu toque em Permitir, no celular: ver a tela, usar o mouse e o teclado, liberar a guarda e ler ou mudar arquivos fora da pasta Nexus.</li><li>Nunca: usar o terminal, passar pela tela de senha ou mexer com uma janela de banco ou de senhas à vista.</li></ul><button className="link" onClick={() => go('ferramentas')}>Não quero ser perguntado: ligar o controle total</button></>}
        <Toggle k="remoteHands" label="Deixar o celular pedir a tela, o mouse e o teclado" hint="A imagem da tela vai para o Claude, como qualquer foto que você manda na conversa." /><Toggle k="keepAwakeRemote" label="Não suspender o computador" hint="A tela ainda pode apagar. Se o Windows pedir a senha depois disso, as ordens param até alguém entrar." /></section>
      <section><h2>O que é preciso</h2><ul className="plain"><li>Plano Pro, Max, Ultra, Team ou Enterprise. Chave de API não serve.</li><li>A mesma conta no computador e no app Claude do celular.</li><li>Computador ligado, com internet e sem estar na tela de senha.</li></ul><button className="link" onClick={() => act(() => call('link.open', 'remote-docs'))}>Ler a documentação oficial</button></section>
      <section><h2>{r.running ? 'Pasta de projeto aberta' : 'Programar pelo celular'}</h2>
        {r.running ? <p>Pasta: <span className="path">{r.folder}</span> Para encerrar, feche a janela do console.</p> : <><p>Abre outra sessão, em uma pasta de projeto sua, para mexer no código de longe. Nela valem as permissões normais do Claude Code.</p><button disabled={!s.claude.installed || !win} onClick={() => act(() => call('remote.start'))}>Escolher a pasta e abrir</button></>}{r.note && <p className="bad">{r.note}</p>}</section>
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
function Updates() {
  const { s, act } = useApp(); const u = s.update, busy = u.phase === 'checking' || u.phase === 'downloading';
  return <section><h2>Atualizações</h2><p>{u.detail}</p>{u.phase === 'downloading' && <progress max={1} value={u.progress} aria-label="Download da atualização" />}{u.phase !== 'off' && <div className="row">{u.phase === 'ready' ? <button className="primary" onClick={() => act(() => call('update.install'))}>Atualizar agora</button> : <button disabled={busy} onClick={() => act(() => call('update.check'))}>Procurar agora</button>}</div>}<Toggle k="autoUpdate" label="Atualizar sozinho" hint="Procuro a cada hora no repositório Nexu e instalo quando você se afasta." /></section>;
}
function Past() {
  const { s, act } = useApp(); const k = s.known;
  return <section><h2>Nossas conversas</h2><p>{k.code ? `Encontrei ${k.code} ${k.code === 1 ? 'conversa' : 'conversas'} do Claude Code neste computador.` : 'Ainda não há conversas do Claude Code neste computador.'} {k.chat ? `E ${k.chat} do chat, importadas por você.` : ''}</p>
    <p>O claude.ai não deixa outros programas lerem seus chats. Para eu procurar neles, peça a exportação em claude.ai (Ajustes, Privacidade), extraia o ZIP e importe o conversations.json. O arquivo fica só neste computador.</p>
    <div className="row"><button onClick={() => act(() => call('chats.import'))}>{k.chat ? 'Importar de novo' : 'Importar chats'}</button>{k.chat > 0 && <button className="link" onClick={() => act(() => call('chats.forget'))}>Apagar chats importados</button>}</div></section>;
}
function Config() {
  const { s, act } = useApp(); const set = (p: Partial<Settings>) => act(() => call('settings.set', p)); const v = s.voice; const [voices, setVoices] = useState(canSpeak());
  useEffect(() => { const f = () => setVoices(canSpeak()); speechSynthesis.addEventListener('voiceschanged', f); return () => speechSynthesis.removeEventListener('voiceschanged', f); }, []);
  return (
    <>
      <section><h2>Avatar</h2><label className="field">Ao clicar no avatar<select value={s.settings.clickAction} onChange={(e) => set({ clickAction: e.target.value as Settings['clickAction'] })}><option value="panel">Abrir este painel</option><option value="tab">Ir para a aba do Claude já aberta</option><option value="desktop" disabled={!s.claude.desktop}>Abrir o Claude Desktop</option></select></label>
        <label className="field">Tamanho<input type="range" min={140} max={520} step={20} value={s.settings.avatarSize} onChange={(e) => set({ avatarSize: Number(e.target.value) })} /></label>
        <label className="field">Movimento<select value={s.settings.motion} onChange={(e) => set({ motion: e.target.value as Settings['motion'] })}><option value="system">Seguir o Windows</option><option value="reduced">Reduzido</option><option value="full">Completo</option></select></label>
        <label className="field">Tema do painel<select value={s.settings.theme} onChange={(e) => set({ theme: e.target.value as Settings['theme'] })}><option value="system">Seguir o Windows</option><option value="light">Claro</option><option value="dark">Escuro</option></select></label>
        <Toggle k="livingMode" label="Vida própria" hint="Passeio pela tela, brinco e cochilo quando você para de mexer. Fico quieto em tela cheia." /><Toggle k="alwaysOnTop" label="Manter sempre visível" /><Toggle k="economy" label="Modo econômico" hint="Menos quadros por segundo e sem partículas." /></section>
      <section><h2>Funcionamento</h2><Toggle k="autoStart" label="Iniciar junto com o Windows" hint="Só para o seu usuário, sem administrador." /><Toggle k="notifications" label="Notificar conclusão, falha e aprovação" /><Toggle k="contextEnabled" label="Mostrar qual programa liberado está em uso" hint="Usa apenas o nome do programa. Não lê títulos, telas nem teclas." /></section>
      <Updates />
      <section><h2>Voz</h2><Toggle k="wakeWord" label="Atender quando eu disser “Parceiro”" hint={v.installed ? 'O microfone fica aberto. O que vier sem o chamado é descartado neste computador, sem gravar nem enviar.' : 'Começa a valer quando o módulo de voz abaixo estiver instalado.'} />{s.wake.error && <p className="bad">{s.wake.error}</p>}{v.installing ? <><p>Instalando o módulo de voz: {Math.round(v.progress * 100)}%</p><progress max={1} value={v.progress} aria-label="Instalação da voz" /><button onClick={() => act(() => call('voice.cancel'))}>Cancelar instalação</button></> : v.installed ? <><p>Módulo instalado. A transcrição acontece neste computador.</p><button onClick={() => act(() => call('voice.remove'))}>Remover módulo de voz</button></> : <><p>Para falar com o Nexus, baixe o reconhecedor Whisper ({v.sizeMb} MB, uma vez só, do GitHub do projeto sherpa-onnx). Seu áudio não sai do computador.</p><button className="primary" onClick={() => act(() => call('voice.install'))}>Baixar módulo de voz</button></>}{v.error && <p className="bad">{v.error}</p>}
        <Toggle k="speakReplies" label="Ler as respostas em voz alta" hint={voices ? 'Usa a voz em português instalada no Windows.' : 'Nenhuma voz em português foi encontrada. Instale uma em Configurações, Hora e idioma, Fala.'} /></section>
      <section><h2>Conta e Claude Code</h2><p>{s.claude.detail}</p><div className="row">{s.claude.installed && s.claude.loggedIn === false && <button className="primary" onClick={() => act(() => call('claude.login'))}>Entrar no Claude</button>}{!s.claude.installed && <button className="primary" onClick={() => act(() => call('link.open', 'claude-code'))}>Ver como instalar</button>}<button onClick={() => act(() => call('claude.refresh'))}>Verificar de novo</button></div><p>As conversas usam o limite do seu plano. O Nexus não usa chave de API nem guarda credenciais.</p></section>
      <section><h2>Avisos do Claude Code</h2><Toggle k="claudeNotices" label="Avisar quando uma sessão pedir permissão, perguntar algo ou terminar" hint="Vale para o Claude Code no terminal, no editor e no app deste computador. Acrescenta uma entrada no settings.json, com cópia do original. Só aviso: quem aprova é você." /><p>Sessões na nuvem e chats do claude.ai não enviam eventos a outros programas. Para eles, ligue as notificações do app Claude.</p></section>
      <Past />
      <Memory />
      <p className="foot">Claude Nexus {s.version}. Projeto pessoal, sem vínculo com a Anthropic.</p>
    </>
  );
}

function App() {
  const [s, setS] = useState<AppState | null>(null); const [sec, setSec] = useState<Section>('conversa'); const [err, setErr] = useState<string | null>(null); const [msgs, setMsgs] = useState<ChatMessage[]>([]); const [live, setLive] = useState('');
  const main = useRef<HTMLElement>(null);
  const act = useCallback((f: () => Promise<unknown>) => { setErr(null); f().catch((e: unknown) => setErr(e instanceof Error ? e.message : String(e))); }, []);
  useEffect(() => {
    void call<AppState>('state.get').then(setS); void call<{ chat: ChatMessage[] }>('history.list').then((h) => setMsgs(h.chat));
    return onPush((m) => {
      if (m.type === 'state') { setS(m.state); if (!m.state.chatBusy) setLive(''); }
      if (m.type === 'chat.delta') setLive((v) => v + m.text);
      if (m.type === 'chat.message') { setMsgs((v) => [...v, m.message]); if (m.message.role !== 'user') setLive(''); if (m.speak) speak(m.message.text); }
      if (m.type === 'chat.cleared') setMsgs([]);
      if (m.type === 'speak') speak(m.text);
      if (m.type === 'chime') { stopSpeaking(); chime(); }
      if (m.type === 'navigate' && SECTIONS.some(([k]) => k === m.section)) setSec(m.section as Section);
    });
  }, []);
  useEffect(() => { main.current?.scrollTo(0, 0); setErr(null); }, [sec]);
  const ear = !!s?.wake.on; useEffect(() => { if (ear) void listenOn(); else listenOff(); }, [ear]);
  if (!s) return null; const pend = s.tasks.filter((t) => t.status === 'approval').length + s.alerts.filter((a) => a.kind !== 'done').length;
  return (
    <Ctx.Provider value={{ s, act, go: setSec }}>
      <Header />
      <nav aria-label="Seções">{SECTIONS.map(([k, n]) => <button key={k} aria-current={sec === k ? 'page' : undefined} onClick={() => setSec(k)}>{n}{k === 'tarefas' && pend > 0 && <b aria-label={`${pend} esperando você`}>{pend}</b>}</button>)}</nav>
      {err && <div className="toast" role="alert"><span>{err}</span><button className="link" onClick={() => setErr(null)}>Fechar</button></div>}
      <main ref={main} data-section={sec}>
        {sec === 'conversa' && <Chat messages={msgs} live={live} reset={() => act(async () => { await call('chat.reset'); setMsgs([]); })} />}
        {sec === 'tarefas' && <Tasks />}{sec === 'ferramentas' && <Tools />}{sec === 'historico' && <History />}{sec === 'celular' && <Phone />}{sec === 'ajustes' && <Config />}
      </main>
    </Ctx.Provider>
  );
}
createRoot(document.getElementById('app')!).render(<App />);
