import type { Pushed, Reply, RequestInput, RequestName } from '../../shared/contract';
interface Bridge { request(n: string, i?: unknown): Promise<Reply>; onPush(f: (m: Pushed) => void): () => void }
declare const nexus: Bridge;
/** Erros vêm como texto pronto para a pessoa. */
export async function call<T = unknown, K extends RequestName = RequestName>(name: K, ...input: undefined extends RequestInput<K> ? [] : [RequestInput<K>]): Promise<T> {
  const r = await nexus.request(name, input[0]); if (!r.ok) throw new Error(r.error); return r.value as T;
}
export const onPush = (f: (m: Pushed) => void) => nexus.onPush(f);
