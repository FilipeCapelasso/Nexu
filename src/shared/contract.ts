/** Contrato único entre renderizador e controlador. Tudo que cruza o IPC é validado aqui. */
import { z } from 'zod';

export const AVATAR_STATES = ['starting','idle','listening','thinking','working','approval','done','error','offline','paused'] as const;
export type AvatarState = (typeof AVATAR_STATES)[number];

/** O que o avatar está fazendo com as mãos: por conta própria ou executando um pedido. */
export const ACTIVITIES = ['none', 'fly', 'screen', 'tabs', 'search', 'files', 'sleep', 'bored', 'wave', 'dance', 'guard', 'hold'] as const;
export type Activity = (typeof ACTIVITIES)[number];
export interface Life { act: Activity; /** velocidade na tela, de -1 a 1 */ vx: number; vy: number; /** lado em que as telas de luz aparecem */ side: number; text: string }

const absPath = z.string().min(1).max(1024).refine((s) => !s.includes('\0'), 'caminho inválido');
const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export const ORGANIZE_MODES = ['type', 'month'] as const;
export const WINDOW_STATES = ['minimize', 'maximize', 'restore'] as const;
export const MEDIA_KEYS = ['up', 'down', 'mute', 'play', 'next', 'previous'] as const;
export const POWER_ACTIONS = ['lock', 'sleep', 'shutdown', 'restart', 'cancel'] as const;
export const SETTINGS_PAGES = ['inicio', 'wifi', 'bluetooth', 'som', 'tela', 'energia', 'aplicativos', 'papel_de_parede', 'atualizacao', 'impressoras', 'idioma', 'data_hora', 'privacidade', 'armazenamento', 'mouse', 'notificacoes'] as const;
export const DOC_EXTENSIONS = ['md', 'txt', 'html', 'csv'] as const;

/** Operações que existem. Não há shell, script nem comando livre. */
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
  memoryEnabled: z.boolean(),
  contextEnabled: z.boolean(),
  speakReplies: z.boolean(),
  notifications: z.boolean(),
  keepAwakeRemote: z.boolean(),
  theme: z.enum(['system', 'light', 'dark']),
  /** Todos os programas e pastas pessoais liberados, sem pedir aprovação. */
  freeMode: z.boolean(),
  livingMode: z.boolean(),
  wakeWord: z.boolean(),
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
  memoryEnabled: false, contextEnabled: false, speakReplies: false, notifications: true, keepAwakeRemote: false, theme: 'system',
  freeMode: true, livingMode: true, wakeWord: false, claudeNotices: false, autoUpdate: true, remoteOrders: false, remoteHands: true, fullControl: false, fullPrivate: false,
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
export interface MemoryItem { id: string; kind: 'preferencia' | 'resumo'; text: string; createdAt: number }
export interface Routine { id: string; name: string; operation: Operation; createdAt: number }
export interface ChatMessage { id: string; role: 'user' | 'claude' | 'system'; text: string; at: number; taskIds?: string[] }
export interface ClaudeStatus {
  installed: boolean; version: string | null; path: string | null;
  loggedIn: boolean | null; desktop: boolean; detail: string;
}
export interface RemoteStatus { running: boolean; folder: string | null; startedAt: number | null; note: string }
/** Canal de ordens do celular. waiting: o console abriu e ainda falta a pessoa responder a algo nele. */
export interface CentralStatus { phase: 'off' | 'starting' | 'waiting' | 'ready' | 'error'; note: string; folder: string; lastOrder: number | null; /** O canal roda sem janela. */ hidden: boolean }
export interface GuardStatus { on: boolean; /** Segundos até começar, quando pedida neste computador. */ countdown: number; since: number | null; by: 'phone' | 'here'; keys: number; mouse: number }
export interface VoiceStatus { installed: boolean; installing: boolean; progress: number; error: string | null; sizeMb: number }
export interface WakeStatus { on: boolean; hearing: boolean; error: string | null }
export interface UpdateStatus { phase: 'off' | 'idle' | 'checking' | 'downloading' | 'ready' | 'error'; version: string | null; progress: number; detail: string }
/** Aviso vindo de uma sessão do Claude Code deste computador. */
export interface Alert { id: string; kind: 'permission' | 'question' | 'done'; session: string; project: string; what: string; at: number }
export interface Current { kind: 'code' | 'new'; title: string }
export interface AppState {
  version: string; avatar: AvatarState; avatarDetail: string; paused: boolean; pauseReason: 'user' | 'lock' | null; online: boolean;
  settings: Settings; tasks: TaskView[]; apps: AppEntry[]; folders: string[]; routines: Routine[];
  claude: ClaudeStatus; remote: RemoteStatus; central: CentralStatus; guard: GuardStatus; /** Até quando o celular está usando o mouse e o teclado. */ control: number | null; voice: VoiceStatus; context: string | null; platform: string; chatBusy: boolean;
  activity: Activity; activityText: string; wake: WakeStatus; update: UpdateStatus; alerts: Alert[]; current: Current | null; known: { code: number; chat: number }; setupDone: boolean; ownFolders: string[]; /** Rodando como administrador. */ admin: boolean;
}

/** canal -> esquema da entrada. Canal fora desta tabela não existe. */
export const REQUESTS = {
  'state.get': z.undefined(),
  'task.run': OperationSchema,
  'task.cancel': id,
  'approval.answer': z.strictObject({ taskId: id, approve: z.boolean() }),
  'chat.send': z.strictObject({ text: z.string().trim().min(1).max(20_000), mode: z.enum(['auto', 'talk']) }),
  'chat.stop': z.undefined(),
  'chat.reset': z.undefined(),
  'history.list': z.undefined(),
  'history.clear': z.undefined(),
  'settings.set': SettingsSchema.omit({ fullControl: true }).partial(),
  'full.set': z.boolean(),
  'folder.add': z.undefined(),
  'folder.remove': absPath,
  'app.add': z.undefined(),
  'app.remove': id,
  'file.pickOpen': z.undefined(),
  'memory.list': z.undefined(),
  'memory.save': z.strictObject({ id: id.optional(), kind: z.enum(['preferencia', 'resumo']), text: z.string().trim().min(1).max(2000) }),
  'memory.delete': id,
  'memory.clear': z.undefined(),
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
  'voice.install': z.undefined(),
  'voice.cancel': z.undefined(),
  'voice.remove': z.undefined(),
  'voice.transcribe': z.strictObject({ sampleRate: z.number().int().min(8000).max(96000), samples: z.instanceof(Float32Array).refine((a) => a.length > 0 && a.length <= 96000 * 60, 'áudio longo demais') }),
  'app.pause': z.boolean(),
  'setup.all': z.undefined(),
  'setup.skip': z.undefined(),
  'voice.stream': z.custom<Float32Array>((a) => a instanceof Float32Array && a.length > 0 && a.length <= 16000, 'trecho inválido'),
  'voice.failed': z.string().max(300),
  'update.check': z.undefined(),
  'update.install': z.undefined(),
  'chats.import': z.undefined(),
  'chats.forget': z.undefined(),
  'alert.open': id,
  'alert.clear': z.undefined(),
  'link.open': z.enum(['claude-code', 'claude-desktop', 'remote-docs', 'mobile']),
  'ui.listening': z.boolean(),
  'ui.speaking': z.strictObject({ on: z.boolean(), viseme: z.enum(['rest', 'a', 'e', 'o', 'm']) }),
} as const;
export type RequestName = keyof typeof REQUESTS;
export type RequestInput<K extends RequestName> = z.infer<(typeof REQUESTS)[K]>;

/** Canais que a janela do avatar pode usar. Ela nunca aprova nem executa nada. */
export const AVATAR_CHANNELS = ['state.get'] as const satisfies readonly RequestName[];

export type Pushed =
  | { type: 'state'; state: AppState }
  | { type: 'chat.delta'; id: string; text: string }
  | { type: 'chat.message'; message: ChatMessage; speak: boolean }
  | { type: 'chat.cleared' }
  | { type: 'speak'; text: string }
  | { type: 'chime'; on: boolean }
  | { type: 'viseme'; on: boolean; viseme: 'rest' | 'a' | 'e' | 'o' | 'm' }
  | { type: 'navigate'; section: string };

export type Reply<T = unknown> = { ok: true; value: T } | { ok: false; error: string };
