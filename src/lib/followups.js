// WHAT IS NEXT. Envoy (at the end of a call) or a program (the API) suggests one step; a person says yes or no to it on the office's
// page. A yes to a call makes an errand of it, with the time it was given: the minute it is due the cron in index.js makes the call.
import { all, one, run, now, uid } from './store.js';
import { sayWhen } from './time.js';

const id = () => uid().replace(/-/g, '').slice(0, 12);

export async function keepFollowUp(env, biz, { kind = 'call', title, why = '', org = '', number = '', goal = '', errand = null, call_id = '', at = '', practice = false, source = '' }) {
  const f = id(); // what the first call was allowed to say goes along: the next one is about the same thing
  await run(env, 'INSERT INTO followups (id, business_id, errand_id, call_id, kind, title, why, org, number, goal, details, bring, at, practice, source, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    f, biz.id, errand ? errand.id : '', call_id, kind, title, why, org, number, goal, errand ? errand.details : '', kind === 'call' ? goal : '', at, practice ? 1 : 0, source, now());
  return f;
}
export const openFollowUps = (env, bizId) => all(env, "SELECT f.*, e.title AS from_title FROM followups f LEFT JOIN errands e ON e.id = f.errand_id WHERE f.business_id = ? AND f.status = 'open' AND f.practice = 0 ORDER BY f.at = '', f.at, f.created_at LIMIT 30", bizId);
export const followUp = (env, bizId, f) => one(env, "SELECT * FROM followups WHERE id = ? AND business_id = ? AND status = 'open' AND practice = 0", f, bizId);

// yes. ch: what the person changed before they said it: { goal, number, at }. -> the new errand's id, or '' for a task
export async function sayYes(env, biz, f, ch) {
  const r = await run(env, 'UPDATE followups SET status = ?, at = ?, answered_at = ? WHERE id = ? AND status = ?', f.kind === 'task' ? 'done' : 'yes', ch.at ?? f.at, now(), f.id, 'open');
  if (!r.meta.changes || f.kind === 'task') return ''; // pressed twice, or nothing to call
  const from = f.errand_id ? await one(env, 'SELECT * FROM errands WHERE id = ?', f.errand_id) : null, last = f.call_id ? await one(env, 'SELECT started_at, summary FROM calls WHERE id = ?', f.call_id) : null;
  const details = [f.details, last && last.summary ? `This is a follow up. On the last call (${sayWhen(new Date(last.started_at), biz.tz)}): ${last.summary}` : ''].filter(Boolean).join('\n\n').slice(0, 6000), e = id();
  await run(env, 'INSERT INTO errands (id, business_id, title, org, number, goal, details, bring, menu, max_wait, call_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', e, biz.id, f.title, f.org || (from && ch.number === from.number ? from.org : '') || f.title, ch.number, ch.goal, details, ch.goal === f.goal ? f.bring : ch.goal, from ? from.menu : '', from ? from.max_wait : 120, ch.number ? ch.at || '' : '', now(), now());
  return e;
}
export const sayNo = (env, f) => run(env, "UPDATE followups SET status = 'no', answered_at = ? WHERE id = ? AND status = 'open'", now(), f.id);
