// Whether the server can be reached. No network library: the truth is whether our own requests get through, which
// also covers "Wi-Fi is on but the internet is not". Screens subscribe to show the offline banner.

export class OfflineError extends Error {
  readonly offline = true;
  constructor(message = "You're offline. This needs an internet connection.") {
    super(message);
    this.name = 'OfflineError';
  }
}

export interface NetState {
  online: boolean;
  /** When the saved data now on screen was fetched, if anything is being shown from the phone. */
  savedFrom: number | null;
}

let state: NetState = { online: true, savedFrom: null };
const listeners = new Set<(s: NetState) => void>();

export const netState = () => state;

export function subscribeNet(fn: (s: NetState) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function update(next: NetState) {
  if (next.online === state.online && next.savedFrom === state.savedFrom) return;
  state = next;
  listeners.forEach((fn) => fn(state));
}

export const reportOnline = () => update({ online: true, savedFrom: null });
export const reportOffline = () => update({ ...state, online: false });
export const reportSavedData = (at: number) =>
  update({ online: false, savedFrom: state.savedFrom === null ? at : Math.min(state.savedFrom, at) });
