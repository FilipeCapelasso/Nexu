import { fold } from './text';

/** Janelas em que o Nexus não olha nem mexe a distância. É uma proteção a mais pelo título e pelo programa; não substitui a atenção de quem manda. */
const BANK = /\b(internet banking|net ?banking|nubank|itau|bradesco|santander|banco (do|da|inter|original|pan|safra|bmg|btg)|caixa economica|sicoob|sicredi|c6 ?bank|btg pactual|picpay|mercado ?pago|paypal|pagseguro|pagbank|binance|checkout|finalizar compra|fatura do cartao)\b/i;
const SECRET = /\b(1password|bitwarden|keepass(xc)?|lastpass|dashlane|proton pass|gerenciador de senhas|password manager|senhas salvas|authenticator|autenticador)\b/i;
const SECRET_APP = /^(1password|bitwarden|keepass(xc)?|lastpass|dashlane|protonpass)\.exe$/i;
/** Um terminal ou editor do sistema transformaria digitação em comando livre. */
const COMMAND = /^(cmd|powershell|pwsh|powershell_ise|windowsterminal|wt|conhost|openconsole|bash|wsl|mintty|regedit|mmc|taskmgr|gpedit|msconfig|services|wscript|cscript|consent|credentialuibroker)\.exe$/i;
export interface Win { title: string; app: string; min?: boolean }
export const isPrivate = (w: Win) => !w.min && (BANK.test(fold(w.title)) || SECRET.test(fold(w.title)) || SECRET_APP.test(w.app));
export const isCommand = (w: Win) => COMMAND.test(w.app) || /^(executar|run)$/i.test(w.title.trim());
export function lookProblem(all: Win[], r: Reach = {}): string | null { return !(r.full && r.everything) && all.some(isPrivate) ? 'Há uma janela de banco, de pagamento ou de senhas na tela. Não olho nem mexo enquanto ela não for fechada ou minimizada.' : null; }
export interface Reach { /** Controle total: terminais e ferramentas do sistema também valem. */ full?: boolean; /** E janelas de banco e de senhas. */ everything?: boolean }
export function touchProblem(front: Win | null, all: Win[], r: Reach = {}): string | null { return lookProblem(all, r) ?? (!r.full && front && isCommand(front) ? 'A janela da frente é um terminal ou uma ferramenta do sistema. Nela eu não digito nem clico a distância.' : null); }
