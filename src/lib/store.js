// The database, in a few words. Every helper takes env first.
export const now = () => new Date().toISOString();
export const uid = () => crypto.randomUUID();
export const one = (env, sql, ...b) => env.DB.prepare(sql).bind(...b).first();
export const all = async (env, sql, ...b) => (await env.DB.prepare(sql).bind(...b).all()).results;
export const run = (env, sql, ...b) => env.DB.prepare(sql).bind(...b).run();

export const getBiz = (env, id) => one(env, 'SELECT * FROM businesses WHERE id = ?', id);
export const getErrand = (env, bizId, id) => one(env, 'SELECT * FROM errands WHERE id = ? AND business_id = ?', id, bizId);
// what the owner answered on earlier real calls of this errand: the next call knows it (an answer given in a rehearsal stays there)
export const getAnswers = (env, errandId) => all(env, "SELECT a.question, a.answer FROM asks a JOIN calls c ON c.id = a.call_id WHERE a.errand_id = ? AND a.answer != '' AND c.channel = 'phone' ORDER BY a.id", errandId);
export const logTurn = (env, callId, role, text, data) => run(env, 'INSERT INTO turns (call_id, role, text, data, at) VALUES (?,?,?,?,?)', callId, role, String(text || '').slice(0, 4000), data ? JSON.stringify(data).slice(0, 8000) : null, now());
export async function openCall(env, errand, { id = uid(), channel, state = '' }) {
  await run(env, 'INSERT INTO calls (id, business_id, errand_id, channel, state, started_at) VALUES (?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING', id, errand.business_id, errand.id, channel, state, now());
  return one(env, 'SELECT * FROM calls WHERE id = ?', id);
}
// how many calls of a channel an office started today: the ceiling on model time and on dialing
export const callsToday = async (env, bizId, channel) => (await one(env, "SELECT COUNT(*) n FROM calls WHERE business_id = ? AND channel = ? AND started_at > ?", bizId, channel, new Date(Date.now() - 86400000).toISOString())).n;
