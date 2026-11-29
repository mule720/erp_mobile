// "Sign in with Lekisa": the same server address the website uses. The ERP checks the password with Lekisa and, the
// first time, opens an ERP account for that shop and brings its products across.
import { API_URL } from './graphql';

const LOGIN_URL = API_URL.replace(/graphql\/?$/, 'api/auth/markethub-login/');

export async function lekisaSignIn(email: string, password: string) {
  const stop = new AbortController();
  // a first sign-in sets the shop up, which takes longer than an ordinary one
  const timer = setTimeout(() => stop.abort(), 60_000);
  let data: any;
  try {
    const res = await fetch(LOGIN_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, client: 'phone' }), signal: stop.signal });
    data = await res.json();
  } catch {
    throw new Error('Could not reach the server. Check your internet and try again.');
  } finally {
    clearTimeout(timer);
  }
  if (!data?.ok) throw new Error(data?.error || 'Lekisa sign-in failed');
  const { token, refreshToken, user, tenant } = data.auth;
  if (!tenant) throw new Error('No business is linked to this Lekisa account yet.');
  return {
    token, refreshToken, tenant,
    user: { ...user, fullName: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email },
  };
}
