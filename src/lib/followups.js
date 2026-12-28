// SUGGESTED ERRANDS. Envoy (at the end of a call) or a program (the API) suggests one step. The office chose what happens with it:
// ask (a person says yes or no, on the office's page or from the result's email) or auto (Envoy does it by itself). A yes to a call
// makes an errand of it, with the time it was given: the minute it is due the cron in index.js makes the call.
import { all, one, run, now, uid } from './store.js';
import { sayWhen, parts, toUtc, addDays } from './time.js';

// a number as somebody typed it -> +15185550142, or '' when it is not a number Envoy may dial
export function dialable(s) {
  const d = String(s || '').replace(/\D/g, ''); const n = d ? `+${d.length === 10 ? `1${d}` : d}` : '';
  if (!/^\+[1-9]\d{7,14}$/.test(n)) return '';        // too short for a real line: this also keeps every emergency and short code out
  if (/^\+1(900|976)/.test(n)) return '';             // pay per call lines
  return n;
}

export const OWN = 'Envoy'; // the source of what Envoy itself heard on a call. A program can not use it
const id = () => uid().replace(/-/g, '').slice(0, 12);

export async function keepFollowUp(env, biz, { kind = 'call', title, why = '', org = '', number = '', goal = '', errand = null, call_id = '', at = '', practice = false, source = '' }) {
  const f = id(); // what the first call was allowed to say goes along: the next one is about the same thing
  await run(env, 'INSERT INTO followups (id, business_id, errand_id, call_id, kind, title, why, org, number, goal, details, bring, at, practice, source, created_at, token) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    f, biz.id, errand ? errand.id : '', call_id, kind, title, why, org, number, goal, errand ? errand.details : '', kind === 'call' ? goal : '', at, practice ? 1 : 0, source, now(), uid().replace(/-/g, '') + uid().replace(/-/g, ''));
  return f;
}
const WITH = "SELECT f.*, e.title AS from_title, c.started_at AS call_started, c.summary AS call_summary, (SELECT group_concat(text, ' ') FROM (SELECT text FROM turns WHERE call_id = f.call_id AND role = 'line' AND length(text) > 12 ORDER BY length(text) DESC LIMIT 1)) AS call_said FROM followups f LEFT JOIN errands e ON e.id = f.errand_id LEFT JOIN calls c ON c.id = f.call_id";
// with where each came from: the errand, what the call brought, and the longest thing they said on it
export const openFollowUps = (env, bizId) => all(env, `${WITH} WHERE f.business_id = ? AND f.status = 'open' AND f.practice = 0 ORDER BY f.at = '', f.at, f.created_at LIMIT 30`, bizId);
export const followUp = (env, bizId, f) => one(env, "SELECT * FROM followups WHERE id = ? AND business_id = ? AND status = 'open' AND practice = 0", f, bizId);

// the one an email points at. It answers that suggestion and opens nothing else, for two weeks
export const byToken = (env, token) => one(env, `${WITH} WHERE f.token = ? AND f.token != '' AND f.practice = 0 AND f.created_at > ?`, token, new Date(Date.now() - 14 * 86400000).toISOString());

// yes. ch: what the person changed before they said it: { goal, details, number, at }. -> the new errand's id, or '' for a task
export async function sayYes(env, biz, f, ch) {
  const r = await run(env, 'UPDATE followups SET status = ?, at = ?, answered_at = ? WHERE id = ? AND status = ?', f.kind === 'task' ? 'done' : 'yes', ch.at ?? f.at, now(), f.id, 'open');
  if (!r.meta.changes || f.kind === 'task') return ''; // pressed twice, or nothing to call
  const from = f.errand_id ? await one(env, 'SELECT * FROM errands WHERE id = ?', f.errand_id) : null, last = f.call_id ? await one(env, 'SELECT started_at, summary FROM calls WHERE id = ?', f.call_id) : null;
  const details = [ch.details ?? f.details, last && last.summary ? `This is a follow up. On the last call (${sayWhen(new Date(last.started_at), biz.tz)}): ${last.summary}` : ''].filter(Boolean).join('\n\n').slice(0, 6000), e = id();
  await run(env, 'INSERT INTO errands (id, business_id, title, org, number, goal, details, bring, menu, max_wait, call_at, auto_n, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', e, biz.id, f.title, f.org || (from && ch.number === from.number ? from.org : '') || f.title, ch.number, ch.goal, details, ch.goal === f.goal ? f.bring : ch.goal, from ? from.menu : '', from ? from.max_wait : 120, ch.number ? ch.at || '' : '', ch.auto && from ? from.auto_n + 1 : ch.auto ? 1 : 0, now(), now());
  return e;
}
export const sayNo = (env, f) => run(env, "UPDATE followups SET status = 'no', answered_at = ? WHERE id = ? AND status = 'open'", now(), f.id);

// by itself, for an office that chose that: at the time it was given, or in an hour, and only at an hour people pick up. Two calls in
// a row for one thing, then it asks. What a program suggested always asks: the office chose this for what Envoy hears on its calls.
// -> { errand, at } when it is planned, null when it waits for a person
const FROM = '09:00', TO = '21:00', IN_A_ROW = 2;
export function decentTime(at, tz) {
  const t = new Date(at || Date.now() + 3600000), p = parts(t, tz);
  return (p.time >= FROM && p.time < TO ? t : toUtc(`${p.time < FROM ? p.date : addDays(p.date, 1)}T10:00`, tz)).toISOString();
}
export async function goAlone(env, biz, f, byPerson = false) {
  const number = dialable(f.number), from = f.errand_id ? await one(env, 'SELECT auto_n FROM errands WHERE id = ?', f.errand_id) : null;
  if (f.kind !== 'call' || !number || !f.goal || (!byPerson && (!f.call_id || f.source !== OWN || (from && from.auto_n >= IN_A_ROW)))) return null;
  const at = decentTime(f.at && Date.parse(f.at) > Date.now() ? f.at : '', biz.tz), errand = await sayYes(env, biz, f, { goal: f.goal, number, at, auto: !byPerson });
  return errand ? { errand, at } : null;
}
