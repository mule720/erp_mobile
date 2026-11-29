// What was last seen, kept on the phone so screens still open without internet. Separate for each business and
// person, cleared at sign-out, and never used for the sensitive things listed below (phone storage is not encrypted).
import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'erp_cache:';
const MAX_CHARS = 600_000;
const MAX_ENTRIES = 150;

// Pay, staff records, sign-in material and keys stay on the server.
const PRIVATE = /payroll|payslip|salar|employee|loan|token|password|otp\b|apikey|api_key|secret|integration|mailbox|bankaccount/i;

export const isMutation = (query: string) => /^\s*mutation\b/.test(query);
// pictures are large and would crowd out the saved screens (and the phone limits this store's size)
const TOO_BIG = /productPhoto/;
export const mayCache = (query: string) => !isMutation(query) && !PRIVATE.test(query) && !TOO_BIG.test(query);

async function owner(): Promise<string | null> {
  const [user, tenant] = await Promise.all([AsyncStorage.getItem('erp_user'), AsyncStorage.getItem('erp_tenant')]);
  try {
    const u = JSON.parse(user || 'null');
    const t = JSON.parse(tenant || 'null');
    return u?.id && t?.id ? `${t.id}:${u.id}` : null;
  } catch { return null; }
}

function hash(text: string): string {
  let a = 5381, b = 52711;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = ((a << 5) + a + c) | 0;
    b = ((b << 5) + b + c * 31) | 0;
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${text.length}`;
}

export async function cacheKey(query: string, variables?: Record<string, any>): Promise<string | null> {
  const who = await owner();
  return who ? `${PREFIX}${who}:${hash(query + JSON.stringify(variables || {}))}` : null;
}

export async function save(key: string, data: unknown): Promise<void> {
  const text = JSON.stringify({ at: Date.now(), data });
  if (text.length > MAX_CHARS) return;
  try {
    await AsyncStorage.setItem(key, text);
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
    if (keys.length > MAX_ENTRIES) {
      const dated = (await AsyncStorage.multiGet(keys)).map(([k, v]) => {
        try { return [k, JSON.parse(v || '').at as number] as const; } catch { return [k, 0] as const; }
      }).sort((x, y) => x[1] - y[1]);
      await AsyncStorage.multiRemove(dated.slice(0, keys.length - MAX_ENTRIES).map(([k]) => k));
    }
  } catch { /* a full phone must not break the screen that just loaded */ }
}

export async function load(key: string): Promise<{ at: number; data: any } | null> {
  try { return JSON.parse((await AsyncStorage.getItem(key)) || 'null'); } catch { return null; }
}

export async function clearCache(): Promise<void> {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
  if (keys.length) await AsyncStorage.multiRemove(keys);
}
