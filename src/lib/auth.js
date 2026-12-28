// Who is this. The person who installed it holds the install key: /start#key=<key> makes them the operator, who sees every office.
// An office's owner the operator named signs in with a link by email (20 minutes, one use) and sees only their own office.
// Nobody else gets in: there is no sign up, because every call spends the installer's OpenAI account.
// A machine (the text test suite, scripts, an agent) sends the install key: x-envoy-key: <key>, or authorization: Bearer <key>.
import mailer from '../gateways/mailer.js';
import { one, run, now } from './store.js';

const token = () => (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, '');
const later = (minutes) => new Date(Date.now() + minutes * 60000).toISOString();
const COOKIE = (env, t) => `envoy=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${env.DEV === '1' ? '' : '; Secure'}`;
export const operators = (env) => String(env.OPERATORS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
export const cleanEmail = (s) => { const e = String(s || '').trim().toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length < 200 ? e : null; };
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const isKey = (env, key) => Boolean(key && env.KEY && same(String(key), env.KEY));

// -> { email, operator, machine?, token? } or null. email is '' for the operator who came in with the key.
export async function who(req, env) {
  if (isKey(env, req.headers.get('x-envoy-key') || (/^Bearer (\S+)$/i.exec(req.headers.get('authorization') || '') || [])[1])) return { email: '', operator: true, machine: true };
  const tok = (/(?:^|;\s*)envoy=([a-f0-9]{64})/.exec(req.headers.get('cookie') || '') || [])[1];
  if (!tok) return null;
  const s = await one(env, "SELECT email, kind FROM logins WHERE token = ? AND kind IN ('session', 'owner') AND expires_at > ?", tok, now());
  return s ? { email: s.email, operator: s.kind === 'owner' || operators(env).includes(s.email), token: tok } : null;
}

// the install key -> the Set-Cookie value of an operator session, or null
export async function keyLogin(env, key) {
  if (!isKey(env, key)) return null;
  const s = token();
  await run(env, "INSERT INTO logins (token, email, kind, expires_at, created_at) VALUES (?, '', 'owner', ?, ?)", s, later(30 * 24 * 60), now());
  return COOKIE(env, s);
}

// A sign in link, only to an address the install knows (an office's owner, or an operator named in OPERATORS). Anybody else gets the
// same "check your email" page and no email. -> { ok } and, on a dev machine only (DEV=1), the link itself
export async function sendLink(env, email) {
  const known = operators(env).includes(email) || await one(env, 'SELECT 1 x FROM businesses WHERE owner_email = ? LIMIT 1', email);
  const recent = await one(env, "SELECT COUNT(*) n FROM logins WHERE email = ? AND kind = 'link' AND created_at > ?", email, new Date(Date.now() - 3600000).toISOString());
  if (!known || recent.n >= 5) return { ok: true };
  const t = token(); const url = `${env.BASE_URL}/in?t=${t}`;
  await run(env, "INSERT INTO logins (token, email, kind, expires_at, created_at) VALUES (?,?,'link',?,?)", t, email, later(20), now());
  if (env.DEV === '1') return { ok: true, url };
  const r = await mailer.call(env, { to: email, subject: 'Your sign in link for Envoy', label: 'Sign in', heading: 'Open Envoy', paras: ['This link signs you in. It works once and for 20 minutes.'], button: { label: 'Sign in', url }, fine: 'If you did not ask for this, ignore it. Nothing happens without the link.' });
  return r.error ? { error: r.error } : { ok: true };
}

// a link's token -> the Set-Cookie value of a new session, or null
export async function redeem(env, t) {
  const l = await one(env, "SELECT email FROM logins WHERE token = ? AND kind = 'link' AND expires_at > ?", String(t || ''), now());
  if (!l) return null;
  await run(env, 'DELETE FROM logins WHERE token = ?', t);
  const s = token();
  await run(env, "INSERT INTO logins (token, email, kind, expires_at, created_at) VALUES (?,?,'session',?,?)", s, l.email, later(30 * 24 * 60), now());
  return COOKIE(env, s);
}

// An office's owner who wants reports at another address confirms it by a link sent there, so Envoy never emails what a call brought back
// to a stranger. (The operator's own word needs no link: it is their install.)
export async function sendNotifyLink(env, biz, email) {
  const t = token(); const url = `${env.BASE_URL}/confirm?t=${t}`;
  await run(env, "INSERT INTO logins (token, email, kind, business_id, expires_at, created_at) VALUES (?,?,'notify',?,?,?)", t, email, biz.id, later(7 * 24 * 60), now());
  if (env.DEV === '1') return { ok: true, url };
  const r = await mailer.call(env, { to: email, subject: `Confirm: call results of ${biz.name || 'your Envoy'} come here`, label: 'Confirm this address', heading: `Get ${biz.name || 'the office'}'s call results here?`, paras: ['Somebody asked that the results of the calls of their Envoy are sent to this address.'], button: { label: 'Yes, send them here', url }, fine: 'Not expecting this? Ignore it and nothing is sent.' });
  return r.error ? { error: r.error } : { ok: true };
}
export async function confirmNotify(env, t) {
  const l = await one(env, "SELECT email, business_id FROM logins WHERE token = ? AND kind = 'notify' AND expires_at > ?", String(t || ''), now());
  if (!l) return null;
  await run(env, 'DELETE FROM logins WHERE token = ?', t);
  await run(env, "UPDATE businesses SET notify_email = ?, notify_pending = '' WHERE id = ? AND notify_pending = ?", l.email, l.business_id, l.email);
  return l;
}
