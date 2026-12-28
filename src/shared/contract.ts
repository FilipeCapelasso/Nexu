/** Contrato único entre renderizador e controlador. Tudo que cruza o IPC é validado aqui. */
import { z } from 'zod';

export const AVATAR_STATES = ['starting','idle','listening','thinking','working','approval','done','error','offline','paused'] as const;
export type AvatarState = (typeof AVATAR_STATES)[number];

const absPath = z.string().min(1).max(1024).refine((s) => !s.includes('\0'), 'caminho inválido');
const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export const ORGANIZE_MODES = ['type', 'month'] as const;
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
  z.strictObject({ op: z.literal('claude.open'), target: z.enum(['tab', 'desktop']) }),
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
});
export type Settings = z.infer<typeof SettingsSchema>;
export const DEFAULT_SETTINGS: Settings = {
  clickAction: 'panel', alwaysOnTop: true, autoStart: false, economy: false, motion: 'system', avatarSize: 260,
  memoryEnabled: false, contextEnabled: false, speakReplies: false, notifications: true, keepAwakeRemote: false, theme: 'system',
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
export interface VoiceStatus { installed: boolean; installing: boolean; progress: number; error: string | null; sizeMb: number }
export interface AppState {
  version: string; avatar: AvatarState; avatarDetail: string; paused: boolean; pauseReason: 'user' | 'lock' | null; online: boolean;
  settings: Settings; tasks: TaskView[]; apps: AppEntry[]; folders: string[]; routines: Routine[];
  claude: ClaudeStatus; remote: RemoteStatus; voice: VoiceStatus; context: string | null; platform: string; chatBusy: boolean;
}

/** canal -> esquema da entrada. Canal fora desta tabela não existe. */
export const REQUESTS = {
  'state.get': z.undefined(),
  'task.run': OperationSchema,
  'task.cancel': id,
  'approval.answer': z.strictObject({ taskId: id, approve: z.boolean() }),
  'chat.send': z.strictObject({ text: z.string().trim().min(1).max(20_000), mode: z.enum(['talk', 'task']) }),
  'chat.stop': z.undefined(),
  'chat.reset': z.undefined(),
  'history.list': z.undefined(),
  'history.clear': z.undefined(),
  'settings.set': SettingsSchema.partial(),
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
  'voice.install': z.undefined(),
  'voice.cancel': z.undefined(),
  'voice.remove': z.undefined(),
  'voice.transcribe': z.strictObject({ sampleRate: z.number().int().min(8000).max(96000), samples: z.instanceof(Float32Array).refine((a) => a.length > 0 && a.length <= 96000 * 60, 'áudio longo demais') }),
  'app.pause': z.boolean(),
  'app.openExtensionFolder': z.undefined(),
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
  | { type: 'chat.message'; message: ChatMessage }
  | { type: 'viseme'; on: boolean; viseme: 'rest' | 'a' | 'e' | 'o' | 'm' }
  | { type: 'navigate'; section: string };

export type Reply<T = unknown> = { ok: true; value: T } | { ok: false; error: string };
