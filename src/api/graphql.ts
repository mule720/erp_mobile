import * as SecureStore from './secureStorage';
import { cacheKey, isMutation, load, mayCache, save } from '../offline/cache';
import { OfflineError, reportOffline, reportOnline, reportSavedData } from '../offline/net';

// EXPO_PUBLIC_API_URL lets a local dev run (`expo start --web` against a
// local Django backend) point somewhere other than production without
// touching this file - unset, it falls back to the real production API.
export const API_URL = (process.env as Record<string, string | undefined>).EXPO_PUBLIC_API_URL
  || 'https://api.netonerppro.com/graphql/';

const TIMEOUT_MS = 25_000;

// As the website: the refresh token buys a new access token and stays the same.
const REFRESH_MUTATION = `
  mutation RefreshToken($refreshToken: String!) {
    authRefresh(refreshToken: $refreshToken) {
      ok
      token
    }
  }
`;

function isTokenExpired(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    // Treat as expired 30s before actual expiry to avoid edge cases
    return payload.exp < Math.floor(Date.now() / 1000) + 30;
  } catch {
    return true;
  }
}

/** fetch that gives up, and says "offline" for anything that means the server was not reached or could not answer. */
async function post(body: object, headers: Record<string, string> = {}): Promise<any> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: stop.signal,
    });
    if ([502, 503, 504].includes(res.status)) throw new OfflineError('The server is not available just now.');
    return await res.json();
  } catch (e) {
    if (e instanceof OfflineError) throw e;
    throw new OfflineError();
  } finally {
    clearTimeout(timer);
  }
}

// A lost connection throws (the sign-in is kept); only the server saying no returns null.
async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = await SecureStore.getItemAsync('erp_refresh_token');
  if (!refreshToken) return null;
  const json = await post({ query: REFRESH_MUTATION, variables: { refreshToken } });
  const data = json?.data?.authRefresh;
  if (data?.ok && data.token) {
    await SecureStore.setItemAsync('erp_token', data.token);
    return data.token;
  }
  return null;
}

export async function gql<T = any>(
  query: string,
  variables?: Record<string, any>,
): Promise<T> {
  const key = mayCache(query) ? await cacheKey(query, variables) : null;
  try {
    let token = await SecureStore.getItemAsync('erp_token');

    // Auto-refresh if token is expired or close to expiry
    if (token && isTokenExpired(token)) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        token = refreshed;
      } else {
        // The server refused the refresh — clear token so app redirects to login
        await SecureStore.deleteItemAsync('erp_token');
        token = null;
      }
    }

    const json = await post({ query, variables }, token ? { Authorization: `Bearer ${token}` } : {});
    reportOnline();
    // Throw only when there is no data at all (hard failure), not on partial field errors
    // For a change, any error counts: the server answers a refused one with an empty result beside the error.
    if (json.errors?.length && (!json.data || isMutation(query))) throw new Error(json.errors[0].message);
    if (key && !json.errors?.length && json.data) save(key, json.data);
    return json.data as T;
  } catch (e) {
    if (!(e instanceof OfflineError)) throw e;
    // No connection: show what this person last saw, if this is something that is kept on the phone.
    const saved = key ? await load(key) : null;
    if (saved) {
      reportSavedData(saved.at);
      return saved.data as T;
    }
    reportOffline();
    if (isMutation(query)) throw new OfflineError("You're offline. Nothing was changed; this needs an internet connection.");
    throw e;
  }
}

/** Make one change. Many actions answer { ok: false, error } instead of failing, so that is turned into an error too. */
export async function act<T = any>(query: string, variables?: Record<string, any>): Promise<T> {
  const data = await gql<any>(query, variables);
  const result = data ? (Object.values(data)[0] as any) : null;
  if (!result) throw new Error('The server did not accept the change.');
  if (result.ok === false) throw new Error(result.error || result.message || 'The server did not accept the change.');
  return result as T;
}
