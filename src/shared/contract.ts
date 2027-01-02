/** Contrato único entre renderizador e controlador. Tudo que cruza o IPC é validado aqui. */
import { z } from 'zod';

export const AVATAR_STATES = ['starting','idle','listening','thinking','working','approval','done','error','offline','paused'] as const;
export type AvatarState = (typeof AVATAR_STATES)[number];

/** O que o avatar está fazendo com as mãos: por conta própria ou executando um pedido. */
export const ACTIVITIES = ['none', 'fly', 'screen', 'tabs', 'search', 'files', 'sleep', 'bored', 'wave', 'dance', 'guard', 'hold', 'rage', 'cheer', 'focus', 'calm'] as const;
export type Activity = (typeof ACTIVITIES)[number];
export interface Life { act: Activity; /** velocidade na tela, de -1 a 1 */ vx: number; vy: number; /** lado em que as telas de luz aparecem */ side: number; text: string }

const absPath = z.string().min(1).max(1024).refine((s) => !s.includes('\0'), 'caminho inválido');
const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export const ORGANIZE_MODES = ['type', 'month'] as const;
export const WINDOW_STATES = ['minimize', 'maximize', 'restore'] as const;
export const MEDIA_KEYS = ['up', 'down', 'mute', 'play', 'next', 'previous'] as const;
export const POWER_ACTIONS = ['lock', 'sleep', 'shutdown', 'restart', 'cancel'] as const;
export const SETTINGS_PAGES = ['inicio', 'wifi', 'bluetooth', 'som', 'tela', 'energia', 'aplicativos', 'papel_de_parede', 'atualizacao', 'impressoras', 'idioma', 'data_hora', 'privacidade', 'armazenamento', 'mouse', 'notificacoes'] as const;
/** Efeitos que cobrem a tela. Nenhum altera o computador: tudo volta quando o efeito termina. */
export const EFFECTS = ['glitch', 'freeze', 'static', 'matrix', 'melt', 'shake', 'black', 'blue'] as const;
export type Effect = (typeof EFFECTS)[number];
export const DOC_EXTENSIONS = ['md', 'txt', 'html', 'csv'] as const;

/** Operações que existem. Comando livre, só o terminal, e só com o controle total. */
export const OperationSchema = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('apps.list') }),
  z.strictObject({ op: z.literal('app.open'), appId: id }),
  z.strictObject({ op: z.literal('window.list') }),
  z.strictObject({ op: z.literal('window.focus'), title: z.string().min(2).max(120) }),
  z.strictObject({ op: z.literal('file.open'), path: absPath }),
  z.strictObject({ op: z.literal('folder.organize'), path: absPath, mode: z.enum(ORGANIZE_MODES) }),
  z.strictObject({ op: z.literal('folder.undo'), journalId: id }),
  z.strictObject({
    op: z.literal('document.create'), folder: absPath,
    name: z.string().min(1).max(80), ext: z.enum(DOC_EXTENSIONS), content: z.string().max(200_000),
  }),
  /** tab: qualquer aba do Claude; chat e code: a aba daquele tipo. Reaproveita a que já estiver aberta. */
  z.strictObject({ op: z.literal('claude.open'), target: z.enum(['tab', 'chat', 'code', 'desktop']) }),
  z.strictObject({ op: z.literal('web.search'), query: z.string().trim().min(1).max(200) }),
  /** Trava o mouse e o teclado até segunda ordem. */
  z.strictObject({ op: z.literal('guard.start') }),
  z.strictObject({ op: z.literal('web.open'), url: z.url({ protocol: /^https$/ }).max(2000) }),
  /** Pede para fechar, como o X da janela: o programa ainda pode perguntar se quer salvar. */
  z.strictObject({ op: z.literal('window.close'), title: z.string().min(2).max(120) }),
  z.strictObject({ op: z.literal('window.state'), title: z.string().min(2).max(120), state: z.enum(WINDOW_STATES) }),
  z.strictObject({ op: z.literal('media'), key: z.enum(MEDIA_KEYS), times: z.number().int().min(1).max(50) }),
  z.strictObject({ op: z.literal('power'), action: z.enum(POWER_ACTIONS) }),
  z.strictObject({ op: z.literal('settings.open'), page: z.enum(SETTINGS_PAGES) }),
  z.strictObject({ op: z.literal('folder.open'), path: absPath }),
  z.strictObject({ op: z.literal('folder.create'), folder: absPath, name: z.string().min(1).max(80) }),
  /** Move, renomeia ou copia um item. Nunca sobrescreve. */
  z.strictObject({ op: z.literal('file.move'), from: absPath, folder: absPath, name: z.string().min(1).max(200), copy: z.boolean() }),
  /** Vai para a Lixeira do Windows, de onde dá para restaurar. */
  z.strictObject({ op: z.literal('file.trash'), path: absPath }),
  /** Salva a tela em PNG, pixel por pixel. monitor 0: todos, um arquivo para cada. */
  z.strictObject({ op: z.literal('screen.capture'), monitor: z.number().int().min(0).max(8), window: z.string().trim().min(2).max(120).optional(), face: z.boolean() }),
  z.strictObject({ op: z.literal('record.start'), what: z.enum(['screen', 'audio']), sound: z.enum(['pc', 'mic', 'both', 'none']), minutes: z.number().min(0.05).max(240), monitor: z.number().int().min(1).max(8), face: z.boolean() }),
  z.strictObject({ op: z.literal('record.stop') }),
  z.strictObject({ op: z.literal('effect.start'), kind: z.enum(EFFECTS), seconds: z.number().min(1).max(3600), strength: z.number().min(1).max(10), block: z.boolean(), noise: z.boolean() }),
  z.strictObject({ op: z.literal('effect.stop') }),
  /** Trava com hora para acabar. Ctrl+Alt+Espaço solta. Diferente da guarda, que só o celular termina. */
  z.strictObject({ op: z.literal('input.lock'), what: z.enum(['keyboard', 'mouse', 'both']), minutes: z.number().min(0.05).max(60) }),
  z.strictObject({ op: z.literal('input.unlock') }),
  /** Só existe com o controle total ligado. */
  z.strictObject({ op: z.literal('terminal'), command: z.string().trim().min(1).max(8000), minutes: z.number().min(0.05).max(30) }),
]);
export type Operation = z.infer<typeof OperationSchema>;
export type OpName = Operation['op'];

export const SettingsSchema = z.strictObject({
  clickAction: z.enum(['panel', 'tab', 'desktop']),
  alwaysOnTop: z.boolean(),
  autoStart: z.boolean(),
  economy: z.boolean(),
  motion: z.enum(['system', 'reduced', 'full']),
  avatarSize: z.number().int().min(140).max(520),
  contextEnabled: z.boolean(),
  speakReplies: z.boolean(),
  notifications: z.boolean(),
  keepAwakeRemote: z.boolean(),
  theme: z.enum(['system', 'light', 'dark']),
  /** Todos os programas e pastas pessoais liberados, sem pedir aprovação. */
  freeMode: z.boolean(),
  livingMode: z.boolean(),
  claudeNotices: z.boolean(),
  autoUpdate: z.boolean(),
  /** Receber ordens do celular pelo Remote Control oficial. */
  remoteOrders: z.boolean(),
  /** Deixar o celular pedir o mouse, o teclado e a imagem da tela. */
  remoteHands: z.boolean(),
  /** Controle total: terminal e nenhum pedido de permissão. Só muda por full.set. */
  fullControl: z.boolean(),
  /** No controle total, agir também com janelas de banco e de senhas à vista. */
  fullPrivate: z.boolean(),
});
export type Settings = z.infer<typeof SettingsSchema>;
export const DEFAULT_SETTINGS: Settings = {
  clickAction: 'panel', alwaysOnTop: true, autoStart: false, economy: false, motion: 'system', avatarSize: 260,
  contextEnabled: false, speakReplies: false, notifications: true, keepAwakeRemote: false, theme: 'system',
  freeMode: true, livingMode: true, claudeNotices: false, autoUpdate: true, remoteOrders: false, remoteHands: true, fullControl: false, fullPrivate: false,
};

export type Risk = 'low' | 'medium' | 'high';
export type Origin = 'user' | 'claude';
export type TaskStatus = 'queued' | 'approval' | 'running' | 'done' | 'failed' | 'cancelled' | 'denied';
export interface PlanStep { from?: string; to?: string; text: string }
export interface Plan { title: string; target: string; impact: string; steps: PlanStep[]; reversible: boolean }
export interface TaskView {
  id: string; op: OpName; origin: Origin; title: string; status: TaskStatus; risk: Risk; progress: number | null;
  plan: Plan | null; result: string | null; error: string | null; createdAt: number; startedAt: number | null; finishedAt: number | null;
  undoId: string | null;
}
export interface AppEntry { id: string; name: string; path: string }
export interface Routine { id: string; name: string; operation: Operation; createdAt: number }
export interface ClaudeStatus {
  installed: boolean; version: string | null; path: string | null;
  loggedIn: boolean | null; desktop: boolean; detail: string;
}
export interface RemoteStatus { running: boolean; folder: string | null; startedAt: number | null; note: string }
/** Canal de ordens do celular. waiting: o console abriu e ainda falta a pessoa responder a algo nele. */
export interface CentralStatus { phase: 'off' | 'starting' | 'waiting' | 'ready' | 'error'; note: string; folder: string; lastOrder: number | null; /** O canal roda sem janela. */ hidden: boolean }
export interface GuardStatus { on: boolean; /** Segundos até começar, quando pedida neste computador. */ countdown: number; since: number | null; by: 'phone' | 'here'; keys: number; mouse: number }
export interface StudioStatus {
  recording: { what: 'screen' | 'audio'; sound: string; since: number; until: number; file: string; note: string } | null;
  effect: { kind: Effect; until: number } | null; lock: { what: 'keyboard' | 'mouse' | 'both'; until: number } | null;
}
export interface UpdateStatus { phase: 'off' | 'idle' | 'checking' | 'downloading' | 'ready' | 'error'; version: string | null; progress: number; detail: string }
/** Aviso vindo de uma sessão do Claude Code deste computador. */
export interface Alert { id: string; kind: 'permission' | 'question' | 'done'; session: string; project: string; what: string; at: number }
export interface AppState {
  version: string; avatar: AvatarState; avatarDetail: string; paused: boolean; pauseReason: 'user' | 'lock' | null; online: boolean;
  settings: Settings; tasks: TaskView[]; apps: AppEntry[]; folders: string[]; routines: Routine[];
  claude: ClaudeStatus; remote: RemoteStatus; central: CentralStatus; guard: GuardStatus; /** Até quando o celular está usando o mouse e o teclado. */ control: number | null; studio: StudioStatus; context: string | null; platform: string;
  activity: Activity; activityText: string; update: UpdateStatus; alerts: Alert[]; /** Mensagens e memórias da antiga Conversa ainda guardadas. */ old: number; setupDone: boolean; ownFolders: string[]; /** Rodando como administrador. */ admin: boolean;
}

/** canal -> esquema da entrada. Canal fora desta tabela não existe. */
export const REQUESTS = {
  'state.get': z.undefined(),
  'task.run': OperationSchema,
  'task.cancel': id,
  'approval.answer': z.strictObject({ taskId: id, approve: z.boolean() }),
  /** O mesmo que Ctrl+Alt+Espaço. */
  'stop.all': z.undefined(),
  'history.list': z.undefined(),
  'history.clear': z.undefined(),
  'settings.set': SettingsSchema.omit({ fullControl: true }).partial(),
  'full.set': z.boolean(),
  'folder.add': z.undefined(),
  'folder.remove': absPath,
  'app.add': z.undefined(),
  'app.remove': id,
  'file.pickOpen': z.undefined(),
  'data.export': z.undefined(),
  'routine.save': z.strictObject({ name: z.string().trim().min(1).max(60), operation: OperationSchema }),
  'routine.delete': id,
  'routine.run': id,
  'claude.refresh': z.undefined(),
  'claude.login': z.undefined(),
  'remote.start': z.undefined(),
  'central.set': z.boolean(),
  'central.show': z.undefined(),
  'guard.cancel': z.undefined(),
  'app.pause': z.boolean(),
  'setup.all': z.undefined(),
  'setup.skip': z.undefined(),
  'update.check': z.undefined(),
  'update.install': z.undefined(),
  'old.clear': z.undefined(),
  'alert.open': id,
  'alert.clear': z.undefined(),
  'link.open': z.enum(['claude-code', 'claude-desktop', 'remote-docs', 'mobile']),
  'ui.speaking': z.strictObject({ on: z.boolean(), viseme: z.enum(['rest', 'a', 'e', 'o', 'm']) }),
} as const;
export type RequestName = keyof typeof REQUESTS;
export type RequestInput<K extends RequestName> = z.infer<(typeof REQUESTS)[K]>;

/** Canais que a janela do avatar pode usar. Ela nunca aprova nem executa nada. */
export const AVATAR_CHANNELS = ['state.get'] as const satisfies readonly RequestName[];

export type Pushed =
  | { type: 'state'; state: AppState }
  | { type: 'speak'; text: string }
  | { type: 'viseme'; on: boolean; viseme: 'rest' | 'a' | 'e' | 'o' | 'm' }
  | { type: 'navigate'; section: string };

export type Reply<T = unknown> = { ok: true; value: T } | { ok: false; error: string };
