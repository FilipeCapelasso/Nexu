import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { AppEntry, Operation, Plan } from '../../shared/contract';
import type { Preparer, Prepared } from '../queue';
import type { Store } from '../store';
import { blockedAppReason, blockedFolderReason, isExecutableFile, isInside, realInside, safeFileName } from '../paths';
import { executeMoves, planOrganize, removeEmptyDirs, reverseMoves } from './organize';

export interface WindowInfo { title: string; app: string }
/** Tudo que toca o sistema fica atrás desta interface, para poder ser testado sem Windows. */
export interface Platform {
  launch: (target: string) => Promise<void>;
  openFile: (p: string) => Promise<void>;
  listWindows: () => Promise<WindowInfo[]>;
  focusWindow: (title: string) => Promise<string | null>;
  openClaude: (target: 'tab' | 'chat' | 'code' | 'desktop') => Promise<string>;
  openUrl: (url: string) => Promise<void>;
  startGuard: () => Promise<string>;
  closeWindows: (title: string) => Promise<string[]>;
  showWindow: (title: string, state: 'minimize' | 'maximize' | 'restore') => Promise<string | null>;
  media: (key: Extract<Operation, { op: 'media' }>['key'], times: number) => Promise<void>;
  power: (action: Extract<Operation, { op: 'power' }>['action']) => Promise<void>;
  openSettings: (page: Extract<Operation, { op: 'settings.open' }>['page']) => Promise<void>;
  trash: (p: string) => Promise<void>;
  terminal: (command: string, minutes: number, signal: AbortSignal) => Promise<{ code: number | null; out: string }>;
  capture: (op: Extract<Operation, { op: 'screen.capture' }>) => Promise<string>;
  record: (op: Extract<Operation, { op: 'record.start' }>) => Promise<string>; recordStop: () => Promise<string>;
  effect: (op: Extract<Operation, { op: 'effect.start' }>) => Promise<string>; effectStop: () => string;
  lockInput: (op: Extract<Operation, { op: 'input.lock' }>) => Promise<string>; unlockInput: () => string;
}
export const START_APP = 'shell:AppsFolder\\';
export const searchUrl = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
export interface OpsDeps { store: Store; platform: Platform; /** Programas e pastas do modo livre; vazios quando ele está desligado. */ free?: () => { apps: AppEntry[]; folders: string[] }; /** Controle total: qualquer pasta, programa e tipo de arquivo. */ full?: () => boolean; /** Arquivos que a pessoa escolheu na janela do sistema. */ pickedFiles: Set<string> }

const plan = (title: string, target: string, impact: string, steps: Plan['steps'] = [], reversible = true): Plan => ({ title, target, impact, steps, reversible });

export function createPreparer({ store, platform, pickedFiles, free = () => ({ apps: [], folders: [] }), full = () => false }: OpsDeps): Preparer {
  const appsNow = () => [...store.apps(), ...free().apps], foldersNow = () => [...store.folders(), ...free().folders];
  const allowedFolder = async (p: string) => {
    const real = await realInside(foldersNow(), p);
    if (!real) throw new Error('Essa pasta não está liberada. Libere-a em Ferramentas antes de usar.');
    const why = full() ? null : blockedFolderReason(real);
    if (why) throw new Error(why);
    if (!(await fs.stat(real)).isDirectory()) throw new Error('O caminho não é uma pasta.');
    return real;
  };
  /** Um item dentro das pastas liberadas; a própria pasta liberada não pode ser movida nem apagada. */
  const allowedItem = async (p: string) => {
    const real = await realInside(foldersNow(), p); if (!real) throw new Error('Não achei esse item nas pastas liberadas.');
    const roots = await Promise.all(foldersNow().map((f) => fs.realpath(f).catch(() => ''))); if (roots.some((r) => r && isInside(real, r))) throw new Error('Essa é uma pasta principal e fica onde está.');
    const why = full() ? null : blockedFolderReason(path.dirname(real)); if (why) throw new Error(why); return real;
  };
  return async (op: Operation, signal): Promise<Prepared> => {
    switch (op.op) {
      case 'apps.list': {
        const apps = appsNow();
        return { plan: plan('Listar programas liberados', 'Lista do Nexus', 'Só leitura.'), run: async () => ({ text: apps.length ? apps.map((a) => a.name).join(', ') : 'Nenhum programa liberado ainda.' }) };
      }
      case 'app.open': {
        const a: AppEntry | undefined = appsNow().find((x) => x.id === op.appId);
        if (!a) throw new Error('Esse programa não está liberado. Libere-o em Ferramentas.');
        // Itens do menu Iniciar vêm da lista do próprio Windows e abrem pelo Explorador, sem argumentos.
        if (a.path.startsWith(START_APP)) return { plan: plan(`Abrir ${a.name}`, 'Menu Iniciar', 'Abre o programa com as suas permissões normais.'), run: async () => { await platform.launch(a.path); return { text: `${a.name} foi aberto.` }; } };
        const why = full() ? null : blockedAppReason(a.path);
        if (why) throw new Error(why);
        await fs.access(a.path).catch(() => { throw new Error(`${a.name} não foi encontrado no local salvo. Remova e adicione de novo.`); });
        return { plan: plan(`Abrir ${a.name}`, a.path, 'Abre o programa com as suas permissões normais.'), run: async () => { await platform.launch(a.path); return { text: `${a.name} foi aberto.` }; } };
      }
      case 'window.list': return { plan: plan('Listar janelas abertas', 'Títulos das janelas visíveis', 'Só leitura. Os títulos ficam neste computador.'), run: async () => { const w = await platform.listWindows(); return { text: w.length ? w.map((x) => `${x.title} (${x.app})`).join('\n') : 'Nenhuma janela visível.' }; } };
      case 'window.focus': return { plan: plan(`Trazer a janela "${op.title}" para a frente`, op.title, 'Muda a janela ativa.'), run: async () => { const t = await platform.focusWindow(op.title); if (!t) throw new Error(`Nenhuma janela aberta tem "${op.title}" no título.`); return { text: `Janela "${t}" trazida para a frente.` }; } };
      case 'file.open': {
        const real = pickedFiles.has(op.path) ? await fs.realpath(op.path).catch(() => null) : await realInside(foldersNow(), op.path);
        if (!real) throw new Error('Só abro arquivos que você escolheu ou que estão em pastas liberadas.');
        if (!full() && isExecutableFile(real)) throw new Error('Esse tipo de arquivo executa código e não é aberto pelo Nexus.');
        if (!(await fs.stat(real)).isFile()) throw new Error('O caminho não é um arquivo.');
        return { plan: plan(`Abrir ${path.basename(real)}`, real, 'Abre no programa padrão do Windows.'), run: async () => { await platform.openFile(real); return { text: `${path.basename(real)} foi aberto.` }; } };
      }
      case 'document.create': {
        const dir = await allowedFolder(op.folder);
        const name = safeFileName(op.name);
        if (!name) throw new Error('Nome de arquivo inválido. Evite \\ / : * ? " < > |.');
        const file = path.join(dir, `${name}.${op.ext}`);
        return {
          plan: plan(`Criar ${name}.${op.ext}`, file, 'Cria um arquivo novo. Se o nome já existir, nada é sobrescrito.', op.content.split('\n').slice(0, 12).map((text) => ({ text }))),
          run: async () => {
            try { await fs.writeFile(file, op.content, { flag: 'wx' }); }
            catch (e) { if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new Error(`Já existe ${name}.${op.ext} nessa pasta. Escolha outro nome.`); throw e; }
            return { text: `Documento criado em ${file}` };
          },
        };
      }
      case 'folder.organize': {
        const dir = await allowedFolder(op.path);
        const moves = await planOrganize(dir, op.mode, signal);
        if (!moves.length) throw new Error('Não há arquivos soltos para organizar nessa pasta.');
        const groups = new Set(moves.map((m) => path.dirname(m.to)));
        return {
          plan: plan(`Organizar ${path.basename(dir)} por ${op.mode === 'type' ? 'tipo' : 'mês'}`, dir,
            `Move ${moves.length} ${moves.length === 1 ? 'arquivo' : 'arquivos'} para ${groups.size} ${groups.size === 1 ? 'subpasta' : 'subpastas'}. Nada é apagado nem sobrescrito, e dá para desfazer.`,
            moves.map((m) => ({ from: path.basename(m.from), to: path.relative(dir, m.to), text: path.basename(m.from) }))),
          run: async ({ signal, progress }) => {
            const undoId = randomUUID();
            const r = await executeMoves(dir, moves, { signal, onProgress: progress, onMoved: (d) => { if (d.length) store.saveJournal(undoId, dir, d); } });
            const bad = r.failed.length ? ` ${r.failed.length} não movidos: ${r.failed.slice(0, 3).map((f) => f.error).join(' ')}` : '';
            if (!r.done.length && r.failed.length) throw new Error(`Nenhum arquivo foi movido.${bad}`);
            return { text: `${r.done.length} de ${moves.length} arquivos movidos.${bad}`, ...(r.done.length ? { undoId } : {}) };
          },
        };
      }
      case 'folder.undo': {
        const j = store.journal(op.journalId);
        if (!j) throw new Error('Não encontrei o registro dessa organização.');
        if (j.undone) throw new Error('Essa organização já foi desfeita.');
        const dir = await allowedFolder(j.folder);
        const moves = reverseMoves(j.moves);
        return {
          plan: plan(`Desfazer organização de ${path.basename(dir)}`, dir, `Devolve ${moves.length} arquivos ao lugar de origem. Nada é sobrescrito.`, moves.map((m) => ({ from: path.relative(dir, m.from), to: path.basename(m.to), text: path.basename(m.to) }))),
          run: async ({ signal, progress }) => {
            const r = await executeMoves(dir, moves, { signal, onProgress: progress });
            await removeEmptyDirs(r.done.map((m) => path.dirname(m.from)));
            if (r.failed.length || r.cancelled) {
              const back = new Set(r.done.map((m) => m.from));
              store.saveJournal(op.journalId, dir, j.moves.filter((m) => !back.has(m.to)));
              if (!r.done.length) throw new Error(`Nada foi devolvido. ${r.failed[0]?.error ?? ''}`);
            } else store.markUndone(op.journalId);
            return { text: `${r.done.length} de ${moves.length} arquivos devolvidos.${r.failed.length ? ` ${r.failed.length} não voltaram: ${r.failed[0]!.error}` : ''}` };
          },
        };
      }
      case 'web.search': return { plan: plan(`Pesquisar “${op.query}”`, 'Google, no seu navegador', 'Envia só o texto da pesquisa.'), run: async () => { await platform.openUrl(searchUrl(op.query)); return { text: `Pesquisa por “${op.query}” aberta no navegador.` }; } };
      case 'web.open': { const host = new URL(op.url).host; return { plan: plan(`Abrir ${host}`, op.url, 'Abre a página no seu navegador.'), run: async () => { await platform.openUrl(op.url); return { text: `${host} aberto no navegador.` }; } }; }
      case 'window.close': return { plan: plan(describe(op, []), op.title, 'Pede para o programa fechar. Se houver algo sem salvar, ele pergunta.'), run: async () => { const t = await platform.closeWindows(op.title); if (!t.length) throw new Error(`Nenhuma janela aberta combina com “${op.title}”.`); return { text: `Pedi para fechar: ${t.join(', ')}.` }; } };
      case 'window.state': return { plan: plan(describe(op, []), op.title, 'Muda o tamanho da janela.'), run: async () => { const t = await platform.showWindow(op.title, op.state); if (!t) throw new Error(`Nenhuma janela aberta combina com “${op.title}”.`); return { text: `Feito em “${t}”.` }; } };
      case 'media': return { plan: plan(describe(op, []), 'Som do computador', 'O mesmo que a tecla do teclado.'), run: async () => { await platform.media(op.key, op.times); return { text: `${describe(op, [])}: feito.` }; } };
      case 'power': return { plan: plan(describe(op, []), 'Este computador', op.action === 'shutdown' || op.action === 'restart' ? 'Começa em 30 segundos. Dá para cancelar até lá.' : 'Os programas continuam abertos.', [], op.action !== 'shutdown' && op.action !== 'restart'), run: async () => { await platform.power(op.action); return { text: op.action === 'shutdown' || op.action === 'restart' ? `O computador vai ${op.action === 'shutdown' ? 'desligar' : 'reiniciar'} em 30 segundos. Para desistir, peça para cancelar.` : 'Feito.' }; } };
      case 'settings.open': return { plan: plan(describe(op, []), 'Configurações do Windows', 'Só abre a página.'), run: async () => { await platform.openSettings(op.page); return { text: 'Configurações do Windows abertas.' }; } };
      case 'folder.open': { const dir = await allowedFolder(op.path); return { plan: plan(`Abrir a pasta ${path.basename(dir)}`, dir, 'Abre no Explorador de Arquivos.'), run: async () => { await platform.openFile(dir); return { text: `Pasta ${path.basename(dir)} aberta.` }; } }; }
      case 'folder.create': {
        const dir = await allowedFolder(op.folder), name = safeFileName(op.name); if (!name) throw new Error('Nome de pasta inválido. Evite \\ / : * ? " < > |.'); const to = path.join(dir, name);
        return { plan: plan(`Criar a pasta ${name}`, to, 'Cria uma pasta vazia.'), run: async () => { try { await fs.mkdir(to); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new Error(`Já existe “${name}” nessa pasta.`); throw e; } return { text: `Pasta criada em ${to}` }; } };
      }
      case 'file.move': {
        const from = await allowedItem(op.from), dir = await allowedFolder(op.folder), name = safeFileName(op.name, 200); if (!name) throw new Error('Nome inválido. Evite \\ / : * ? " < > |.'); const to = path.join(dir, name);
        if (isInside(from, dir)) throw new Error('Uma pasta não cabe dentro dela mesma.');
        const taken = async () => { if (await fs.lstat(to).then(() => true, () => false)) throw new Error(`Já existe “${name}” nessa pasta. Nada foi sobrescrito.`); };
        // No Windows, trocar só maiúsculas aponta para o mesmo item e não sobrescreve nada.
        const same = !op.copy && path.dirname(from) === dir && path.basename(from) !== name && path.basename(from).toLowerCase() === name.toLowerCase(); if (!same) await taken();
        return { plan: plan(`${op.copy ? 'Copiar' : path.dirname(from) === dir ? 'Renomear' : 'Mover'} ${path.basename(from)}`, to, 'Nada é sobrescrito.', [{ from: path.basename(from), to, text: path.basename(from) }]), run: async () => {
          if (!same) await taken(); if (op.copy) await fs.cp(from, to, { recursive: true, errorOnExist: true, force: false });
          else try { await fs.rename(from, to); } catch (e) { const c = (e as NodeJS.ErrnoException).code; if (c === 'EBUSY' || c === 'EPERM' || c === 'EACCES') throw new Error(`“${path.basename(from)}” está em uso.`); if (c === 'EXDEV') throw new Error('O destino fica em outro disco. Copie para lá e depois mande o original para a Lixeira.'); throw e; }
          return { text: `${op.copy ? 'Copiado' : 'Agora está'} em ${to}` }; } };
      }
      case 'file.trash': { const real = await allowedItem(op.path); return { plan: plan(`Mandar ${path.basename(real)} para a Lixeira`, real, 'Dá para restaurar pela Lixeira do Windows.'), run: async () => { await platform.trash(real); return { text: `${path.basename(real)} foi para a Lixeira.` }; } }; }
      case 'terminal': return { plan: plan(describe(op, []), op.command, 'Roda no PowerShell deste computador, sem janela.', [], false), run: async (ctx) => { const r = await platform.terminal(op.command, op.minutes, ctx.signal); return { text: `${r.code === 0 ? 'Terminou.' : `Terminou com o código ${r.code}.`}${r.out ? `\n${r.out}` : ' Sem saída.'}` }; } };
      case 'screen.capture': return { plan: plan(describe(op, []), 'Imagens\\Nexus', 'Salva uma foto da tela neste computador.'), run: async () => ({ text: await platform.capture(op) }) };
      case 'record.start': return { plan: plan(describe(op, []), op.what === 'screen' ? 'Vídeos\\Nexus' : 'Músicas\\Nexus', 'Grava neste computador até você mandar parar ou o prazo acabar.'), run: async () => ({ text: await platform.record(op) }) };
      case 'record.stop': return { plan: plan(describe(op, []), 'Gravação atual', 'Para e salva.'), run: async () => ({ text: await platform.recordStop() }) };
      case 'effect.start': return { plan: plan(describe(op, []), 'Tela deste computador', op.block ? 'Cobre a tela e trava o mouse e o teclado. Ctrl+Alt+Espaço tira.' : 'Só imagem. Ctrl+Alt+Espaço tira.'), run: async () => ({ text: await platform.effect(op) }) };
      case 'effect.stop': return { plan: plan(describe(op, []), 'Tela deste computador', 'A tela volta ao normal.'), run: async () => ({ text: platform.effectStop() }) };
      case 'input.lock': return { plan: plan(describe(op, []), 'Este computador', 'Solta sozinho no fim do prazo. Ctrl+Alt+Espaço solta antes.'), run: async () => ({ text: await platform.lockInput(op) }) };
      case 'input.unlock': return { plan: plan(describe(op, []), 'Este computador', 'Libera o mouse e o teclado.'), run: async () => ({ text: platform.unlockInput() }) };
      case 'guard.start': return { plan: plan('Ficar de guarda', 'Mouse e teclado deste computador', 'Trava o mouse e o teclado até segunda ordem.'), run: async () => ({ text: await platform.startGuard() }) };
      case 'claude.open': return { plan: plan(CLAUDE[op.target], op.target === 'desktop' ? 'Claude Desktop' : 'https://claude.ai', 'Abre um programa seu. Nada é enviado.'), run: async () => ({ text: await platform.openClaude(op.target) }) };
    }
  };
}

const CLAUDE = { tab: 'Ir para o Claude no navegador', chat: 'Ir para o chat do Claude', code: 'Ir para o Claude Code no navegador', desktop: 'Abrir o Claude Desktop' } as const;
const EFFECT = { glitch: 'glitch', freeze: 'tela travada', static: 'estática', matrix: 'chuva de código', melt: 'tela derretendo', shake: 'tremor', black: 'tela preta', blue: 'tela azul' } as const;
export function describe(op: Operation, apps: AppEntry[]): string {
  switch (op.op) {
    case 'apps.list': return 'Listar programas liberados';
    case 'app.open': return `Abrir ${apps.find((a) => a.id === op.appId)?.name ?? 'programa'}`;
    case 'window.list': return 'Listar janelas abertas';
    case 'window.focus': return `Ir para a janela "${op.title}"`;
    case 'file.open': return `Abrir ${path.basename(op.path)}`;
    case 'folder.organize': return `Organizar ${path.basename(op.path)} por ${op.mode === 'type' ? 'tipo' : 'mês'}`;
    case 'folder.undo': return 'Desfazer organização';
    case 'document.create': return `Criar ${op.name}.${op.ext}`;
    case 'claude.open': return CLAUDE[op.target];
    case 'guard.start': return 'Ficar de guarda';
    case 'web.search': return `Pesquisar “${op.query}”`;
    case 'web.open': return `Abrir ${new URL(op.url).host}`;
    case 'window.close': return `Fechar ${op.title}`;
    case 'window.state': return `${{ minimize: 'Minimizar', maximize: 'Maximizar', restore: 'Restaurar' }[op.state]} ${op.title}`;
    case 'media': return { up: 'Aumentar o volume', down: 'Diminuir o volume', mute: 'Alternar o mudo', play: 'Tocar ou pausar', next: 'Próxima faixa', previous: 'Faixa anterior' }[op.key];
    case 'power': return { lock: 'Bloquear o computador', sleep: 'Suspender o computador', shutdown: 'Desligar o computador', restart: 'Reiniciar o computador', cancel: 'Cancelar o desligamento' }[op.action];
    case 'settings.open': return 'Abrir as configurações do Windows';
    case 'folder.open': return `Abrir a pasta ${path.basename(op.path)}`;
    case 'folder.create': return `Criar a pasta ${op.name}`;
    case 'file.move': return `${op.copy ? 'Copiar' : 'Mover'} ${path.basename(op.from)}`;
    case 'terminal': { const c = op.command.replace(/\s+/g, ' '); return `Terminal: ${c.length > 160 ? c.slice(0, 159) + '…' : c}`; }
    case 'screen.capture': return op.window ? `Capturar a janela ${op.window}` : 'Capturar a tela';
    case 'record.start': return op.what === 'screen' ? 'Gravar a tela' : 'Gravar o som';
    case 'record.stop': return 'Parar a gravação';
    case 'effect.start': return `Efeito: ${EFFECT[op.kind]}`;
    case 'effect.stop': return 'Tirar o efeito da tela';
    case 'input.lock': return `Travar ${{ keyboard: 'o teclado', mouse: 'o mouse', both: 'o mouse e o teclado' }[op.what]}`;
    case 'input.unlock': return 'Liberar o mouse e o teclado';
    case 'file.trash': return `Mandar ${path.basename(op.path)} para a Lixeira`;
  }
}
