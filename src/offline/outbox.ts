// Cash sales waiting to reach the server. Each is written to the phone before anything is sent, keeps one id for
// life (the server records it once however many times it arrives), and leaves only when the server has it or a
// person removes it. Signing out does not delete them: they wait for the same person to sign in again.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { gql } from '../api/graphql';

export interface SaleLine { productId: string; description: string; quantity: number; unitPrice: number; taxRate: number }

export interface PendingSale {
  clientId: string;
  soldAt: string;
  lines: SaleLine[];
  total: string;
  status: 'waiting' | 'attention';
  error?: string;
}

export interface SendResult {
  state: 'sent' | 'waiting' | 'attention';
  invoiceNumber?: string;
  error?: string;
}

export interface Owner { tenantId: string; userId: string }

const keyFor = (o: Owner) => `erp_outbox:${o.tenantId}:${o.userId}`;

const MUTATION = `mutation($t:UUID!,$c:UUID!,$at:DateTime!,$l:JSONString!,$total:String!){
  recordPhoneSale(tenantId:$t, clientId:$c, soldAt:$at, lines:$l, total:$total){ ok refused error invoiceNumber } }`;

const listeners = new Set<() => void>();
export function subscribeOutbox(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
const changed = () => listeners.forEach((fn) => fn());

// One change to the stored list at a time, so two quick sales cannot overwrite each other.
let chain: Promise<unknown> = Promise.resolve();
function locked<T>(work: () => Promise<T>): Promise<T> {
  const next = chain.then(work, work);
  chain = next.catch(() => undefined);
  return next;
}

export async function pendingSales(owner: Owner): Promise<PendingSale[]> {
  const raw = await AsyncStorage.getItem(keyFor(owner));
  if (!raw) return [];
  return JSON.parse(raw) as PendingSale[]; // never swallow a damaged list: writing over it would lose sales
}

const edit = (owner: Owner, change: (list: PendingSale[]) => PendingSale[]) => locked(async () => {
  await AsyncStorage.setItem(keyFor(owner), JSON.stringify(change(await pendingSales(owner))));
  changed();
});

export function newId(): string {
  const bytes = new Uint8Array(16);
  const crypto = (globalThis as any).crypto;
  if (crypto?.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const h = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const addSale = (owner: Owner, sale: PendingSale) => edit(owner, (list) => [...list, sale]);
export const removeSale = (owner: Owner, clientId: string) =>
  edit(owner, (list) => list.filter((s) => s.clientId !== clientId));
const patch = (owner: Owner, clientId: string, change: Partial<PendingSale>) =>
  edit(owner, (list) => list.map((s) => (s.clientId === clientId ? { ...s, ...change } : s)));
export const retrySale = (owner: Owner, clientId: string) =>
  patch(owner, clientId, { status: 'waiting', error: undefined });

async function signedInAs(owner: Owner): Promise<boolean> {
  const [user, tenant] = await Promise.all([AsyncStorage.getItem('erp_user'), AsyncStorage.getItem('erp_tenant')]);
  try { return JSON.parse(user || 'null')?.id === owner.userId && JSON.parse(tenant || 'null')?.id === owner.tenantId; }
  catch { return false; }
}

async function sendOne(owner: Owner, sale: PendingSale): Promise<SendResult> {
  if (!(await signedInAs(owner))) return { state: 'waiting' }; // never send under another sign-in
  try {
    const data = await gql<any>(MUTATION, {
      t: owner.tenantId, c: sale.clientId, at: sale.soldAt, l: JSON.stringify(sale.lines), total: sale.total,
    });
    const answer = data?.recordPhoneSale;
    if (answer?.ok) {
      await removeSale(owner, sale.clientId);
      return { state: 'sent', invoiceNumber: answer.invoiceNumber };
    }
    if (answer?.refused) {
      await patch(owner, sale.clientId, { status: 'attention', error: answer.error });
      return { state: 'attention', error: answer.error };
    }
    await patch(owner, sale.clientId, { error: answer?.error });
    return { state: 'waiting', error: answer?.error };
  } catch (e: any) {
    // No connection, signed out, no permission or a server not yet updated: keep it, say why, try later.
    await patch(owner, sale.clientId, { error: e?.offline ? undefined : e?.message });
    return { state: 'waiting', error: e?.message };
  }
}

let running: Promise<Record<string, SendResult>> | null = null;

/** Send everything waiting, oldest first. Calls made while one run is going share it. */
export function sync(owner: Owner): Promise<Record<string, SendResult>> {
  if (running) return running;
  running = (async () => {
    const results: Record<string, SendResult> = {};
    for (const sale of (await pendingSales(owner)).filter((s) => s.status === 'waiting')) {
      results[sale.clientId] = await sendOne(owner, sale);
      if (results[sale.clientId].state === 'waiting') break; // the connection or sign-in is the problem: stop here
    }
    return results;
  })().finally(() => { running = null; });
  return running;
}

/** Send this one now (after any run already going), and say what happened to it. */
export async function sendNow(owner: Owner, clientId: string): Promise<SendResult> {
  if (running) await running.catch(() => undefined);
  const first = (await sync(owner))[clientId];
  if (first) return first;
  const still = (await pendingSales(owner)).find((s) => s.clientId === clientId);
  return still ? { state: still.status, error: still.error } : { state: 'sent' };
}

/** How many of each product are in sales the server has not seen yet, so the till does not offer them twice. */
export function soldNotSent(list: PendingSale[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const sale of list) for (const line of sale.lines) out[line.productId] = (out[line.productId] || 0) + line.quantity;
  return out;
}
