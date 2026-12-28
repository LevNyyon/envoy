// Envoy: the one Worker. Routes only: every page is built in src/pages, the agent lives in src/lib/agent.js.
//   public      /start (the install key)  /signin, /login, /in (a link by email)  /out  /confirm  /health
//               /phone (the guide for a spare Android phone as the line)   /phone/link (what the phone's camera opens from Setup)
//   signed in   /app  /b/<id> (the errands)  /b/<id>/new  /b/<id>/e/<errand>  /b/<id>/actions  /b/<id>/setup  and the forms they post
//   envoy       POST /api/b/<id>/e/<errand>/chat (a typed rehearsal)   /voice/session, /voice/tool, /voice/lines (a spoken one,
//               and with ?line=1 and the install key the real call a spare Android phone dials: phone/bridge.mjs)
//               GET  /api/b/<id>/e/<errand>/live (a phone call as it happens)   POST /answer (the owner answers a question from the call)
//   machines    PUT /api/b/<id> (x-envoy-key = the install key: the text test suite writes its demo offices)
//   the office's phone  x-envoy-line = an office's line code (the Phone Line app on a spare Android phone): POST /api/b/<id>/line/hello,
//               /line/bye, /line/next (the call that waits for it) and the three voice doors of that call, nothing else
//               (the operator makes the code: POST /api/b/<id>/line/code, or the button in Setup; GET /api/b/<id>/line says how the phone is)
import openai from './gateways/openai.js';
import mailer from './gateways/mailer.js';
import { who, keyLogin, sendLink, redeem, cleanEmail, sendNotifyLink, confirmNotify } from './lib/auth.js';
import { one, all, run, now, uid, getBiz, getErrand, getAnswers, logTurn, openCall, callsToday } from './lib/store.js';
import { turn, runTool, closeErrand, voiceSession, toolsFor, VOICES, PRODUCT, EVENTS } from './lib/agent.js';
import { getActions, parseSpec, seal, runAction, trail, specOf } from './lib/connect.js';
import { validTz } from './lib/time.js';
import { landingPage } from './lib/landing.js';
import { setupPage, lineState } from './pages/setup.js';
import { overviewPage, errandPage, newErrandPage, listPage, notePage, startPage, signinPage } from './pages/app.js';
import { actionsPage } from './pages/actions.js';
import { phonePage, linkPage } from './pages/phone.js';
import { go } from './lib/ui.js';

export { CallSession } from './calls/call-session.js';

const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...headers } });
const page = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
// the daily ceilings of one office: model time from the browser, and real calls, so a mistake cannot run up the OpenAI or the phone bill
const CAP = { text: 100, web: 30, turns: 60, phone: 20, errands: 500 };
const t = (f, name, max) => String(f.get(name) || '').trim().slice(0, max);

// a number as somebody typed it -> +15185550142, or '' when it is not a number Envoy may dial
export function dialable(s) {
  const d = String(s || '').replace(/\D/g, ''); const n = d ? `+${d.length === 10 ? `1${d}` : d}` : '';
  if (!/^\+[1-9]\d{7,14}$/.test(n)) return '';        // too short for a real line: this also keeps every emergency and short code out
  if (/^\+1(900|976)/.test(n)) return '';             // pay per call lines
  return n;
}
// the SIP trunk of this install: four values the installer asks for (npm run setup -- --phone)
const trunk = (env) => (env.SIP_TRUNK_URL && env.SIP_USERNAME && env.SIP_PASSWORD && env.SIP_CALLER
  ? { provider_url: env.SIP_TRUNK_URL, auth: { type: 'digest', username: env.SIP_USERNAME, password: env.SIP_PASSWORD }, caller_number: env.SIP_CALLER } : null);
const modelDown = (e) => (/OPENAI_API_KEY/.test(e) ? 'Envoy is not connected to its model yet.' : 'Envoy could not answer just now. Try again.');
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))))].map((x) => x.toString(16).padStart(2, '0')).join('');
// A new line code for an office: the address of its doors, then # and a secret. Only the secret's hash is kept, so the code is shown
// once; a new one stops the old one at once.
async function newLineCode(env, biz) {
  const secret = (uid() + uid()).replace(/-/g, '');
  await run(env, "UPDATE businesses SET line_code = ?, line_device = '', line_seen_at = '' WHERE id = ?", await sha(secret), biz.id);
  return `${env.BASE_URL}/api/b/${biz.id}#${secret}`;
}
const lineOff = (env, biz) => run(env, "UPDATE businesses SET line_code = '', line_device = '', line_seen_at = '' WHERE id = ?", biz.id);
// A call that waits for the office's phone (state waiting, then taken once the phone asked for it) and is not dialing a minute and
// a half after Call was pressed is over: the phone is off, away, or on another call. -> true when it just ended that way
const LINE_WAIT = 90000;
async function lapsed(env, call, errandId) {
  if (!call || !['waiting', 'taken'].includes(call.state) || Date.now() - Date.parse(call.started_at) < LINE_WAIT) return false;
  const why = 'The phone did not take the call. It may be off, without the Phone Line app open, or on another call.';
  const r = await run(env, "UPDATE calls SET state = 'ended', ended_at = ?, outcome = 'failed', summary = ? WHERE id = ? AND state IN ('waiting', 'taken')", now(), why, call.id);
  if (r.meta.changes) await run(env, "UPDATE errands SET status = 'failed', summary = ?, next_step = 'Check the phone, then call again.', updated_at = ? WHERE id = ?", why, now(), errandId);
  return true;
}
// a phone call of this errand that is still on
async function onCall(env, errandId) {
  const call = await one(env, "SELECT * FROM calls WHERE errand_id = ? AND channel = 'phone' AND ended_at IS NULL AND started_at > ? ORDER BY started_at DESC LIMIT 1", errandId, new Date(Date.now() - 130 * 60000).toISOString());
  return (await lapsed(env, call, errandId)) ? null : call;
}

function errandFields(f) {
  return { title: t(f, 'title', 140), org: t(f, 'org', 120), number: dialable(f.get('number')), goal: t(f, 'goal', 1500), details: t(f, 'details', 6000), bring: t(f, 'bring', 1200), menu: t(f, 'menu', 600),
    max_wait: Math.min(120, Math.max(5, +f.get('max_wait') || 120)), typed: t(f, 'number', 40) };
}

async function saveStep(env, user, biz, n, f) {
  const to = (step, q = '') => go(`/b/${biz.id}/setup?step=${step}${q}`);
  const back = async (ctx) => page(setupPage(await getBiz(env, biz.id), n, { user, line: Boolean(trunk(env)), ...ctx }), 400);
  if (n === 1) {
    const name = t(f, 'name', 120); const tz = String(f.get('tz') || '');
    if (!name) return back({ msg: 'Give the office a name: Envoy says it on every call.', bad: true });
    await run(env, 'UPDATE businesses SET name = ?, kind = ?, phone = ?, address = ?, tz = ?, about = ?, rep_name = ?, notes = ?, announce_ai = ?, step = MAX(step, 2) WHERE id = ?',
      name, t(f, 'kind', 60), t(f, 'phone', 40), t(f, 'address', 200), validTz(tz) ? tz : biz.tz, t(f, 'about', 1500), t(f, 'rep_name', 30) || 'Avery', t(f, 'notes', 2000), f.get('announce_ai') ? 1 : 0, biz.id);
    return biz.step > 3 ? to(1, '&msg=Saved.') : to(2);
  }
  const email = cleanEmail(f.get('notify_email'));
  if (!email) return back({ msg: 'That is not an email address.', bad: true });
  const done = biz.step > 3 ? '&msg=Saved.' : '';
  if (user.operator) { // their install, their word: no confirmation link, a test email instead
    const owner = t(f, 'owner_email', 200) ? cleanEmail(f.get('owner_email')) : '';
    if (owner === null) return back({ msg: "The owner's sign in address is not an email address.", bad: true });
    await run(env, "UPDATE businesses SET notify_email = ?, notify_pending = '', owner_email = ?, step = MAX(step, 3) WHERE id = ?", email, owner, biz.id);
    const r = await mailer.call(env, { to: email, subject: `Test: Envoy reports the calls of ${biz.name || 'your office'} here`, label: 'Test', heading: 'This is where the answers arrive', paras: ['When a call is over you get what it brought back at this address: the numbers, the names, the next step.'], button: { label: 'Open Envoy', url: `${env.BASE_URL}/b/${biz.id}` } });
    // on the way in the step stays on the screen: the test email is its check, and the person goes on once it arrived
    return to(2, r.error ? `&bad=1&msg=${encodeURIComponent(`Saved, but the test email did not go out: ${r.error}`)}` : biz.step > 3 ? `&msg=${encodeURIComponent(`Saved. A test email is on its way to ${email}.`)}` : '&sent=1');
  }
  let q = done;
  if (email === user.email || email === biz.notify_email) await run(env, "UPDATE businesses SET notify_email = ?, notify_pending = '', step = MAX(step, 3) WHERE id = ?", email, biz.id);
  else {
    await run(env, 'UPDATE businesses SET notify_pending = ?, step = MAX(step, 3) WHERE id = ?', email, biz.id);
    const r = await sendNotifyLink(env, biz, email);
    if (r.url) q = `&msg=${encodeURIComponent(`Dev: confirm link ${r.url}`)}`;
  }
  return to(biz.step > 3 ? 2 : 3, q);
}

// the Actions page of an office, with what it needs
async function actionsOf(env, user, biz, ctx) {
  return actionsPage({ user, biz, product: PRODUCT, events: EVENTS, actions: await getActions(env, biz.id), workflows: await all(env, 'SELECT * FROM workflows WHERE business_id = ? ORDER BY id', biz.id),
    tests: await all(env, "SELECT * FROM effects WHERE business_id = ? AND call_id = 'test' ORDER BY id DESC LIMIT 4", biz.id), ...ctx });
}

// Place the real call. An office with its own phone connected (the Phone Line app): the call waits for that phone, which takes it
// (POST /line/next), opens the voice session and dials. Otherwise OpenAI dials through the install's SIP trunk and one Durable
// Object follows the call.
async function placeCall(env, user, biz, errand) {
  const home = `/b/${biz.id}/e/${errand.id}`; const say = (msg) => go(`${home}?bad=1&msg=${encodeURIComponent(msg)}`);
  const own = lineState(biz), line = own.connected ? null : trunk(env);
  if (!own.connected && !line) return say(own.code ? 'The phone is not there right now. Open the Phone Line app on it, then call again.' : 'No phone line is connected to this install yet. Setup, "The phone line", says how.');
  if (!dialable(errand.number)) return say('This errand has no number Envoy can dial.');
  if (await onCall(env, errand.id)) return say('Envoy is already on a call for this errand.');
  if (await callsToday(env, biz.id, 'phone') >= CAP.phone) return say('That is the limit of calls for one day.');
  if (own.connected) { await openCall(env, errand, { channel: 'phone', state: 'waiting' }); return go(home); }
  const d = await openai.call(env, { op: 'dial', destination: errand.number, trunk: line, session: voiceSession(env, biz, errand, { channel: 'phone', answers: await getAnswers(env, errand.id), actions: await getActions(env, biz.id) }) });
  if (d.error) { console.error('dial', biz.id, d.error); return say(user.operator ? `The call did not start: ${d.error}` : 'The call did not start. Try again in a minute.'); }
  await openCall(env, errand, { id: d.session_id, channel: 'phone', state: 'dialing' });
  await run(env, "UPDATE errands SET status = 'calling', updated_at = ? WHERE id = ?", now(), errand.id);
  const r = await env.CALL_SESSION.get(env.CALL_SESSION.idFromName(d.session_id)).fetch('https://call/start', { method: 'POST', body: JSON.stringify({ session_id: d.session_id, business_id: biz.id, errand_id: errand.id }) });
  if (!r.ok) { // nobody would follow the call: end it
    await openai.call(env, { op: 'hangup', session_id: d.session_id });
    await run(env, "UPDATE calls SET state = 'ended', ended_at = ?, outcome = 'failed', summary = 'The call could not be followed and was ended.' WHERE id = ?", now(), d.session_id);
    await run(env, "UPDATE errands SET status = 'failed', summary = 'The call could not be followed and was ended.', updated_at = ? WHERE id = ?", now(), errand.id);
    return say('The call could not be followed and was ended. Try again.');
  }
  return go(home);
}

// A call through the Android phone's bridge is over, however it ended. It closes the way a SIP call does in call-session.js:
// Envoy never got to finish -> the errand says so, with whatever was noted on the way.
async function endLine(env, biz, errand, call, why) {
  await run(env, "UPDATE calls SET state = 'ended', ended_at = COALESCE(ended_at, ?) WHERE id = ?", now(), call.id);
  if (call.outcome) return; // finish ran: the errand has its result
  const got = (await one(env, 'SELECT COUNT(*) n FROM notes WHERE call_id = ?', call.id)).n;
  await closeErrand(env, { biz, errand, call, channel: 'phone', dry: false, actions: await getActions(env, biz.id) },
    { outcome: got ? 'partial' : 'failed', summary: why || (call.answered_at ? 'The call ended before Envoy was finished.' : 'Nobody picked up.'), next_step: 'Read the call below, then call again.' });
}

// Envoy's own doors for one errand: rehearsals (typed and spoken), the live view of a phone call, the owner's answers
async function envoyApi(req, env, user, biz, errand, path, url) {
  const m = req.method;
  if (path === '/live' && m === 'GET') {
    const call = await one(env, 'SELECT id, channel, state, outcome, started_at, answered_at, ended_at FROM calls WHERE id = ? AND errand_id = ?', String(url.searchParams.get('call') || ''), errand.id);
    if (!call) return json({ error: 'unknown call' }, 404);
    if (await lapsed(env, call, errand.id)) call.state = 'ended'; // the phone never took it: the page reloads and says so
    return json({ call, turns: await all(env, 'SELECT id, role, text, data, at FROM turns WHERE call_id = ? AND id > ? ORDER BY id LIMIT 200', call.id, +url.searchParams.get('after') || 0),
      ask: await one(env, "SELECT id, question FROM asks WHERE call_id = ? AND answer = '' AND at > ? ORDER BY id DESC LIMIT 1", call.id, new Date(Date.now() - 90000).toISOString()) });
  }
  if (m !== 'POST') return json({ error: 'not found' }, 404);
  if (path === '/chat') {
    const b = await req.json().catch(() => ({})); const text = String(b.text || '').trim().slice(0, 1500);
    if (!text) return json({ error: 'Type what the line says first.' }, 400);
    let call = b.call_id ? await one(env, "SELECT * FROM calls WHERE id = ? AND errand_id = ? AND channel = 'text'", String(b.call_id), errand.id) : null;
    if (!call) {
      if (!user.machine && await callsToday(env, biz.id, 'text') >= CAP.text) return json({ error: 'That is the limit of rehearsals for today.' }, 429);
      call = await openCall(env, errand, { channel: 'text' });
    } else if (call.outcome) return json({ call_id: call.id, reply: '', tools: [], over: true }); // Envoy hung up: nobody hears this line
    else if ((await one(env, "SELECT COUNT(*) n FROM turns WHERE call_id = ? AND role = 'line'", call.id)).n >= CAP.turns) return json({ error: 'This rehearsal is long enough. Start a new one.' }, 429);
    const at = user.machine && b.now ? new Date(b.now) : new Date(); // a fixed clock, for the test suite only
    const r = await turn(env, { biz, errand, call, channel: 'text', now: at, dry: true, actions: await getActions(env, biz.id) }, text);
    if (r.error) { console.error('chat', biz.id, r.error); return json({ error: modelDown(r.error), detail: user.operator ? r.error : undefined }, 502); }
    return json({ call_id: call.id, reply: r.reply, tools: r.tools, over: r.over });
  }
  if (path === '/voice/session') {
    // ?line=1: the real call. A spare Android phone dials the number and carries the sound: phone/bridge.mjs with the install key,
    // or the office's own phone with its line code. This is the same voice session a phone call gets, and its tools count.
    // Without it: a spoken rehearsal in the browser.
    const line = url.searchParams.has('line'); let call = null;
    if (user.line && !line) return json({ error: 'A phone line opens real calls only.' }, 400);
    if (line) {
      if (!user.machine && !user.line) return json({ error: 'A real call starts from the phone line.' }, 403);
      if (!dialable(errand.number)) return json({ error: 'This errand has no number Envoy can dial.' }, 400);
      if (user.line) { // the office's phone opens only the call somebody pressed Call for, and that it took from /line/next
        call = await one(env, "SELECT * FROM calls WHERE errand_id = ? AND channel = 'phone' AND state = 'taken' AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1", errand.id);
        if (!call || await lapsed(env, call, errand.id)) return json({ error: 'No call of this errand waits for the phone.' }, 409);
      } else {
        if (await onCall(env, errand.id)) return json({ error: 'Envoy is already on a call for this errand.' }, 409);
        if (await callsToday(env, biz.id, 'phone') >= CAP.phone) return json({ error: 'That is the limit of calls for one day.' }, 429);
      }
    } else if (await callsToday(env, biz.id, 'web') >= CAP.web) return json({ error: 'That is the limit of spoken rehearsals for today.' }, 429);
    const sdp = await req.text();
    if (!sdp.startsWith('v=')) return json({ error: 'bad offer' }, 400);
    const channel = line ? 'phone' : 'web';
    if (call) await run(env, "UPDATE calls SET state = 'dialing' WHERE id = ?", call.id);
    else call = await openCall(env, errand, { channel, state: line ? 'dialing' : '' });
    const out = await openai.call(env, { op: 'webrtc', sdp, session: voiceSession(env, biz, errand, { channel, answers: await getAnswers(env, errand.id), actions: await getActions(env, biz.id) }) });
    if (out.error) {
      console.error('voice', biz.id, out.error);
      if (line) await run(env, "UPDATE calls SET state = 'ended', ended_at = ?, outcome = 'failed', summary = 'The call did not start.' WHERE id = ?", now(), call.id); // nothing was dialed
      return json({ error: modelDown(out.error), detail: user.operator ? out.error : undefined }, 502);
    }
    if (line) await run(env, "UPDATE errands SET status = 'calling', updated_at = ? WHERE id = ?", now(), errand.id);
    return new Response(out.sdp, { headers: { 'content-type': 'application/sdp', 'x-call-id': call.id, ...(line ? { 'x-number': errand.number, 'x-max-wait': String(errand.max_wait || 120) } : {}) } });
  }
  const b = await req.json().catch(() => ({}));
  if (path === '/answer') {
    const answer = String(b.answer || '').trim().slice(0, 600);
    // by its id (the live view), or the open question of a call (a spoken rehearsal)
    const ask = b.ask_id ? { id: +b.ask_id } : await one(env, "SELECT id FROM asks WHERE call_id = ? AND errand_id = ? AND answer = '' ORDER BY id DESC LIMIT 1", String(b.call_id || ''), errand.id);
    // ok only when a question of this errand really took the answer: an ask_id of another errand, or of none, changes no row
    const took = answer && ask ? (await run(env, 'UPDATE asks SET answer = ?, answered_at = ? WHERE id = ? AND errand_id = ?', answer, now(), ask.id, errand.id)).meta.changes : 0;
    return json({ ok: Boolean(took) });
  }
  const call = await one(env, "SELECT * FROM calls WHERE id = ? AND errand_id = ? AND channel IN ('web', 'phone')", String(b.call_id || ''), errand.id);
  const real = Boolean(call) && call.channel === 'phone'; // a call an Android phone holds: only the install key or the office's line code may drive it, and a line code drives nothing else
  if (!call || (real ? !(user.machine || user.line) : Boolean(user.line))) return json({ error: 'unknown call' }, 404);
  if (path === '/voice/tool') {
    if (real && call.state === 'ended') return json({ ok: false, error: 'call_over', say: 'The call is over.' }); // after finish nothing more is written or sent
    if (real && ['waiting', 'taken'].includes(call.state)) return json({ ok: false, error: 'call_not_open', say: 'The call has not started.' }); // and nothing before the voice session is open
    return json(await runTool(env, { biz, errand, call, channel: call.channel, now: new Date(), dry: !real, actions: await getActions(env, biz.id) }, String(b.name || ''), b.args || {}));
  }
  if (path === '/voice/lines') {
    for (const l of (Array.isArray(b.lines) ? b.lines : []).slice(0, 20)) if (['line', 'envoy'].includes(l.role) && String(l.text || '').trim()) await logTurn(env, call.id, l.role, String(l.text).trim().slice(0, 2000));
    if (!real) await run(env, 'UPDATE calls SET ended_at = ? WHERE id = ?', now(), call.id);
    else if (b.answered) await run(env, "UPDATE calls SET state = 'connected', answered_at = COALESCE(answered_at, ?) WHERE id = ? AND state != 'ended'", now(), call.id);
    else if (b.end && call.state !== 'ended') await endLine(env, biz, errand, call, String(b.why || '').trim().slice(0, 200));
    return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}

// The office's own phone's way in (the Phone Line app on a spare Android phone). The header x-envoy-line carries the secret of the
// code made for one office. It opens that office's hello, bye and next, and the three voice doors of its errands, where only a
// call that somebody pressed Call for and that the phone took can be opened. Nothing else.
async function lineApi(req, env, url, p, m) {
  const at = m === 'POST' && /^\/api\/b\/([a-z0-9-]{3,40})(?:\/line\/(hello|bye|next)|\/e\/([a-z0-9-]{3,60})(\/voice\/(?:session|tool|lines)))$/.exec(p);
  const ok = at && await one(env, "SELECT 1 x FROM businesses WHERE id = ? AND line_code != '' AND line_code = ?", at[1], await sha(req.headers.get('x-envoy-line')));
  const biz = ok ? await getBiz(env, at[1]) : null;
  if (!biz) return json({ error: 'That line code does not open this.' }, 401);
  if (!VOICES.includes(biz.voice)) biz.voice = env.VOICE;
  if (at[3]) {
    const errand = await getErrand(env, biz.id, at[3]);
    return errand ? envoyApi(req, env, { line: true }, biz, errand, at[4], url) : json({ error: 'not found' }, 404);
  }
  if (at[2] === 'bye') { await lineOff(env, biz); return json({ ok: true }); } // the phone disconnects itself: its code stops at once
  if (at[2] === 'next') { // the oldest call that waits for this phone. Taken once: two phones, or two asks, never place it twice
    const c = await one(env, "SELECT id, errand_id FROM calls WHERE business_id = ? AND channel = 'phone' AND state = 'waiting' AND started_at > ? ORDER BY started_at LIMIT 1", biz.id, new Date(Date.now() - LINE_WAIT).toISOString());
    const took = c && (await run(env, "UPDATE calls SET state = 'taken' WHERE id = ? AND state = 'waiting'", c.id)).meta.changes;
    return json(took ? { errand: c.errand_id, call: c.id } : {});
  }
  // hello: the phone says what it is and that it is there
  const b = await req.json().catch(() => ({})), s = (v, n) => String(v || '').replace(/[^\w .+()-]/g, '').slice(0, n);
  await run(env, 'UPDATE businesses SET line_device = ?, line_seen_at = ? WHERE id = ?', JSON.stringify({ device: s(b.device, 60), android: s(b.android, 12) }), now(), biz.id);
  return json({ id: biz.id, name: biz.name, product: 'envoy' });
}

async function handle(req, env) {
  const url = new URL(req.url), p = url.pathname.replace(/\/+$/, '') || '/', m = req.method;
  if (p === '/health') return json({ ok: true, model: Boolean(env.OPENAI_API_KEY), phone: Boolean(trunk(env)) });
  if (p === '/phone' && m === 'GET') return page(phonePage('envoy'));
  if (p === '/phone/link' && m === 'GET') return page(linkPage());
  if (req.headers.get('x-envoy-line')) return lineApi(req, env, url, p, m);

  const user = await who(req, env);
  // a form or a call from another site never rides on somebody's cookie
  if (m !== 'GET' && user && !user.machine) { const o = req.headers.get('origin'); if (o && new URL(o).host !== url.host) return json({ error: 'cross site' }, 403); }

  // LANDING=1 is our own site (envoy.nyyon.com), whose front page is the project's page. An install has no front page: it opens the app.
  if (p === '/' && m === 'GET') return env.LANDING ? page(landingPage({ user })) : go(user ? '/app' : '/signin');
  if (p === '/start') { // the install key, from the address the installer opened (the key sits after the #, so it is never sent in a GET)
    if (m !== 'POST') return page(startPage());
    const cookie = await keyLogin(env, (await req.formData().catch(() => new FormData())).get('key'));
    return cookie ? go('/app', { 'set-cookie': cookie }) : page(startPage('That is not the key of this install.'), 401);
  }
  if (p === '/signin' && m === 'GET') return user ? go('/app') : page(signinPage(url.searchParams.get('msg')));
  if (p === '/login' && m === 'POST') {
    const email = cleanEmail((await req.formData().catch(() => new FormData())).get('email'));
    if (!email) return go('/signin?msg=email');
    const r = await sendLink(env, email);
    if (r.error) console.error('login mail', r.error);
    return page(notePage({ title: 'Check your email', text: `If ${email} belongs to an office here, a sign in link is on its way. It works for 20 minutes.`, link: r.url ? { label: 'Dev: open the link', url: r.url } : null }));
  }
  if (p === '/in') {
    const cookie = await redeem(env, url.searchParams.get('t'));
    return cookie ? go('/app', { 'set-cookie': cookie }) : page(notePage({ title: 'That link is used up', text: 'Sign in links work once and for 20 minutes. Ask for a new one.', link: { label: 'Back', url: '/signin' } }), 400);
  }
  if (p === '/out') { if (user && user.token) await run(env, 'DELETE FROM logins WHERE token = ?', user.token); return go(env.LANDING ? '/' : '/signin', { 'set-cookie': 'envoy=; Path=/; Max-Age=0' }); }
  if (p === '/confirm') {
    const ok = await confirmNotify(env, url.searchParams.get('t'));
    return page(notePage(ok ? { title: 'Confirmed', text: `What the calls bring back now comes to ${ok.email}.` } : { title: 'That link is used up', text: 'Ask for a new one under Settings, Email.' }), ok ? 200 : 400);
  }

  if (!user) return p.startsWith('/api/') ? json({ error: 'sign in first' }, 401) : go('/signin');
  user.trunk = Boolean(trunk(env)); // for the header of every page: is there a line besides an office's own phone

  // One install is one office: /app opens it. Only somebody with several gets a list. The text suite's demo offices (ids demo-...)
  // are fixtures: they are in no list and open by their address.
  if (p === '/app') {
    const list = await all(env, `SELECT b.id, b.name, b.owner_email, b.step, (SELECT COUNT(*) FROM errands e WHERE e.business_id = b.id) errands, (SELECT COUNT(*) FROM errands e WHERE e.business_id = b.id AND e.status = 'needs_you') waiting FROM businesses b WHERE b.id NOT LIKE 'demo-%'${user.operator ? '' : ' AND b.owner_email = ?'} ORDER BY b.created_at DESC`, ...(user.operator ? [] : [user.email]));
    if (!list.length && !user.operator) return page(notePage({ title: 'Nothing here yet', text: 'No office is set up for your address. Ask whoever runs this Envoy to add you as the owner of yours.', user }));
    if (list.length === 1) return go(`/b/${list[0].id}${list[0].step <= 3 ? `/setup?step=${list[0].step}` : ''}`);
    if (list.length) return page(listPage({ user, list }));
  }
  if (p === '/app' || (p === '/app/new' && m === 'POST')) { // the operator adds an office (the first one by itself)
    if (!user.operator || user.machine) return go('/app');
    const id = uid().replace(/-/g, '').slice(0, 12);
    await run(env, 'INSERT INTO businesses (id, owner_email, notify_email, created_at) VALUES (?,?,?,?)', id, user.email, user.email, now());
    return go(`/b/${id}/setup?step=1`);
  }

  // PUT /api/b/<id>: a machine writes a whole demo office with its errands (the text test suite)
  const seed = /^\/api\/b\/([a-z0-9-]{3,40})$/.exec(p);
  if (seed && m === 'PUT') {
    if (!user.machine) return json({ error: 'machines only' }, 403);
    const b = await req.json(); const id = seed[1]; const at = now();
    await env.DB.batch([
      env.DB.prepare('INSERT INTO businesses (id, owner_email, notify_email, created_at) VALUES (?,?,?,?) ON CONFLICT (id) DO NOTHING').bind(id, '', '', at),
      env.DB.prepare('UPDATE businesses SET name = ?, kind = ?, phone = ?, address = ?, tz = ?, about = ?, rep_name = ?, notes = ?, announce_ai = ?, step = 4 WHERE id = ?')
        .bind(b.name || '', b.kind || '', b.phone || '', b.address || '', validTz(b.tz) ? b.tz : 'America/New_York', b.about || '', b.rep_name || 'Avery', b.notes || '', b.announce_ai ? 1 : 0, id),
      ...Object.entries(b.errands || {}).flatMap(([k, e]) => [
        env.DB.prepare('INSERT INTO errands (id, business_id, created_at, updated_at) VALUES (?,?,?,?) ON CONFLICT (id) DO NOTHING').bind(`${id}-${k}`, id, at, at),
        env.DB.prepare('UPDATE errands SET title = ?, org = ?, number = ?, goal = ?, details = ?, bring = ?, menu = ? WHERE id = ? AND business_id = ?').bind(e.title || '', e.org || '', dialable(e.number), e.goal || '', e.details || '', (e.bring || []).join('\n'), e.menu || '', `${id}-${k}`, id),
      ]),
    ]);
    return json({ ok: true, id });
  }

  const at = /^(\/api)?\/b\/([a-z0-9-]{3,40})(\/.*)?$/.exec(p);
  if (!at) return page(notePage({ title: 'Nothing here', text: 'That page does not exist.', link: { label: 'Home', url: '/app' }, user }), 404);
  const biz = await getBiz(env, at[2]); let rest = at[3] || '';
  const gone = (what) => (at[1] ? json({ error: 'not found' }, 404) : page(notePage({ title: 'Nothing here', text: `That ${what} does not exist, or it is not yours.`, link: { label: 'Home', url: '/app' }, user }), 404));
  if (!biz || !(user.operator || (user.email && biz.owner_email === user.email))) return gone('office');
  const home = `/b/${biz.id}`;
  // the office's name in the header leads to the list only for somebody who has other offices
  if (m === 'GET' && !at[1]) user.many = (await one(env, `SELECT COUNT(*) n FROM businesses WHERE id NOT LIKE 'demo-%' AND id != ?${user.operator ? '' : ' AND owner_email = ?'}`, biz.id, ...(user.operator ? [] : [user.email]))).n > 0;
  const ex = /^\/e\/([a-z0-9-]{3,60})(\/.*)?$/.exec(rest); let errand = null;
  if (ex) { errand = await getErrand(env, biz.id, ex[1]); if (!errand) return gone('errand'); rest = ex[2] || ''; }
  if (!VOICES.includes(biz.voice)) biz.voice = env.VOICE; // nothing chosen yet: the install's voice
  if (at[1] && !errand && rest === '/voice' && m === 'POST') { // the voice of this office's Envoy, in rehearsals and on the phone
    const voice = String((await req.json().catch(() => ({}))).voice || '').toLowerCase();
    if (!VOICES.includes(voice)) return json({ error: 'That is not one of the voices.' }, 400);
    await run(env, 'UPDATE businesses SET voice = ? WHERE id = ?', voice, biz.id);
    return json({ ok: true, voice });
  }
  if (at[1] && !errand && rest === '/line' && m === 'GET') return json(lineState(biz)); // how the office's phone is, for the Setup screen that waits for it
  if (at[1] && !errand && rest === '/line/code' && m === 'POST') { // the code the office's phone signs in with. The operator's to make and to turn off
    if (!user.operator) return json({ error: 'Ask whoever runs this Envoy.' }, 403);
    if ((await req.json().catch(() => ({}))).off) { await lineOff(env, biz); return json({ ok: true, off: true }); }
    return json({ ok: true, code: await newLineCode(env, biz) });
  }
  // everything a call did, for the panel beside it
  if (at[1] && !errand && rest === '/trail' && m === 'GET') return json({ items: await trail(env, biz.id, String(url.searchParams.get('call') || ''), +url.searchParams.get('after') || 0) });
  if (at[1]) return errand ? envoyApi(req, env, user, biz, errand, rest, url) : json({ error: 'not found' }, 404);
  const msg = url.searchParams.get('msg'), bad = url.searchParams.get('bad') === '1';

  if (m === 'GET') {
    if (errand) {
      const calls = await all(env, "SELECT * FROM calls WHERE errand_id = ? AND channel = 'phone' ORDER BY started_at DESC LIMIT 20", errand.id); const ids = calls.map((c) => c.id); const qs = ids.map(() => '?').join(',');
      return page(errandPage({ user, biz, errand, calls, msg, bad, line: Boolean(trunk(env)) || lineState(biz).code, live: await onCall(env, errand.id),
        turns: ids.length ? await all(env, `SELECT id, call_id, role, text, data, at FROM turns WHERE call_id IN (${qs}) ORDER BY id`, ...ids) : [],
        trail: ids.length ? await all(env, `SELECT id, call_id, kind, title, data, result, ok, practice, at FROM effects WHERE call_id IN (${qs}) ORDER BY id`, ...ids) : [],
        notes: ids.length ? await all(env, `SELECT call_id, item, value FROM notes WHERE call_id IN (${qs}) ORDER BY id`, ...ids) : [],
        asks: await all(env, "SELECT a.* FROM asks a JOIN calls c ON c.id = a.call_id WHERE a.errand_id = ? AND c.channel = 'phone' ORDER BY a.id DESC LIMIT 30", errand.id) })); // a rehearsal's questions stay in the rehearsal
    }
    if (rest === '') return page(overviewPage({ user, biz, msg, line: Boolean(trunk(env)) || lineState(biz).connected,
      errands: await all(env, 'SELECT * FROM errands WHERE business_id = ? ORDER BY updated_at DESC LIMIT 200', biz.id),
      asks: await all(env, "SELECT a.*, e.title, e.org FROM asks a JOIN errands e ON e.id = a.errand_id JOIN calls c ON c.id = a.call_id WHERE a.business_id = ? AND a.answer = '' AND c.channel = 'phone' ORDER BY a.id DESC LIMIT 20", biz.id) }));
    if (rest === '/new') return page(newErrandPage({ user, biz, template: url.searchParams.get('t') || '', msg, bad }));
    if (rest === '/actions') return page(await actionsOf(env, user, biz, { msg, bad }));
    if (rest === '/setup') {
      // on the way in: the step they reached. Afterwards it is Settings: four screens, the office first
      const step = Math.min(Math.max(1, +url.searchParams.get('step') || (biz.step > 3 ? 1 : biz.step)), Math.min(biz.step, 4));
      const errands = step === 4 ? await all(env, 'SELECT * FROM errands WHERE business_id = ? ORDER BY updated_at DESC LIMIT 50', biz.id) : [];
      return page(setupPage(biz, step, { user, msg, bad, errands, errand: errands.find((e) => e.id === url.searchParams.get('e')) || errands[0], line: Boolean(trunk(env)), template: url.searchParams.get('t') || '', sent: url.searchParams.get('sent') === '1' }));
    }
    return go(home);
  }
  if (m !== 'POST') return json({ error: 'not found' }, 404);

  const f = await req.formData().catch(() => new FormData()); let x;
  if (errand) {
    if (rest === '/call') return placeCall(env, user, biz, errand);
    if (rest === '/answer') {
      const answer = t(f, 'answer', 600);
      if (answer) await run(env, 'UPDATE asks SET answer = ?, answered_at = ? WHERE id = ? AND errand_id = ?', answer, now(), +f.get('ask_id') || 0, errand.id);
      return go(f.get('back') === 'home' ? home : `${home}/e/${errand.id}`);
    }
    if (rest === '/delete') {
      await env.DB.batch(['DELETE FROM turns WHERE call_id IN (SELECT id FROM calls WHERE errand_id = ?)', 'DELETE FROM effects WHERE call_id IN (SELECT id FROM calls WHERE errand_id = ?)', 'DELETE FROM calls WHERE errand_id = ?', 'DELETE FROM notes WHERE errand_id = ?', 'DELETE FROM asks WHERE errand_id = ?', 'DELETE FROM errands WHERE id = ?'].map((q) => env.DB.prepare(q).bind(errand.id)));
      return go(home);
    }
    if (rest !== '') return go(`${home}/e/${errand.id}`);
    const e = errandFields(f);
    if (!e.org || !e.goal) return go(`${home}/e/${errand.id}?bad=1&msg=${encodeURIComponent('An errand needs who to call and what to get done.')}`);
    await run(env, 'UPDATE errands SET title = ?, org = ?, number = ?, goal = ?, details = ?, bring = ?, menu = ?, max_wait = ?, updated_at = ? WHERE id = ?', e.title || `${e.org}`, e.org, e.number, e.goal, e.details, e.bring, e.menu, e.max_wait, now(), errand.id);
    return go(`${home}/e/${errand.id}?${e.typed && !e.number ? 'bad=1&' : ''}msg=${encodeURIComponent(e.typed && !e.number ? 'Saved, but that is not a number Envoy can dial. Write it with the country and area code.' : 'Saved.')}`);
  }
  if ((x = /^\/setup\/([12])$/.exec(rest))) return saveStep(env, user, biz, +x[1], f);
  if (rest === '/line/code' && user.operator) { // connect the office's phone, or disconnect it. The code shows once, on the screen this answers with
    if (f.get('do') === 'off') { await lineOff(env, biz); return go(`${home}/setup?step=3`); }
    return page(setupPage(biz, 3, { user, lineCode: await newLineCode(env, biz) }));
  }
  if (rest === '/actions/connect') { // the answer of the owner's AI assistant: one or more requests to their system
    const actions = await getActions(env, biz.id), spec = String(f.get('spec') || '').slice(0, 60000);
    const r = parseSpec(spec, { taken: [...toolsFor({}).map((t) => t.name), ...actions.map((a) => a.name)] });
    if (!r.error && actions.length + r.actions.length > 12) r.error = 'Twelve connected actions is the most. Disconnect one first.';
    if (r.error) return page(await actionsOf(env, user, biz, { msg: r.error, bad: true, draft: spec }), 400);
    for (const a of r.actions) await run(env, 'INSERT INTO actions (id, business_id, name, title, system, description, spec, created_at) VALUES (?,?,?,?,?,?,?,?)', uid().replace(/-/g, '').slice(0, 12), biz.id, a.name, a.title, a.system, a.description, JSON.stringify(a.spec), now());
    return go(`${home}/actions?msg=${encodeURIComponent(`Connected: ${r.actions.map((a) => a.title).join(', ')}. Now paste the key where it asks for one, then send a test.`)}`);
  }
  if ((x = /^\/actions\/([a-f0-9]{12})\/(secret|test|delete)$/.exec(rest))) {
    const a = await one(env, 'SELECT * FROM actions WHERE id = ? AND business_id = ?', x[1], biz.id);
    if (!a) return go(`${home}/actions`);
    if (x[2] === 'delete') { await env.DB.batch([env.DB.prepare("DELETE FROM workflows WHERE business_id = ? AND kind = 'action' AND target = ?").bind(biz.id, a.id), env.DB.prepare('DELETE FROM actions WHERE id = ?').bind(a.id)]); return go(`${home}/actions?msg=Disconnected.`); }
    if (x[2] === 'secret') { const k = t(f, 'secret', 4000); if (k) await run(env, 'UPDATE actions SET secret = ? WHERE id = ?', await seal(env, k), a.id); return go(`${home}/actions?msg=${encodeURIComponent('The key is in place, encrypted. Send a test.')}`); }
    // a real request with the example values the assistant gave, so the owner sees exactly what arrives in their system
    const sp = specOf(a), sample = Object.fromEntries(Object.entries(sp.fields).map(([k, d]) => [k, d.example !== '' ? d.example : d.type === 'number' ? 1 : d.type === 'boolean' ? false : `Test ${k}`]));
    const r = await runAction(env, { biz, dry: false }, a, { business: biz.name, time: now(), ...sample }, 'Test. ');
    return go(`${home}/actions?${r.ok ? '' : 'bad=1&'}msg=${encodeURIComponent(r.ok ? `The test went through. Look in ${a.system || 'your system'}: the test record should be there. What was sent is under "Your last tests".` : `The test did not go through: ${r.reason}. What was sent and what came back is under "Your last tests".`)}`);
  }
  if (rest === '/workflows') {
    const event = String(f.get('event') || ''), what = String(f.get('do') || ''), to = cleanEmail(f.get('to')); const say = (text) => go(`${home}/actions?bad=1&msg=${encodeURIComponent(text)}`);
    if (!EVENTS[event]) return say('Choose what it waits for.');
    if ((await one(env, 'SELECT COUNT(*) n FROM workflows WHERE business_id = ?', biz.id)).n >= 20) return say('Twenty workflows is the most. Remove one first.');
    if (what === 'email') {
      if (!to) return say('Write the email address it should go to.');
      // an owner can send what a call brought back only to themself; another address is the operator's call
      if (!user.operator && ![user.email, biz.notify_email].includes(to)) return say('Ask whoever runs this Envoy to add an address that is not yours.');
    } else if (!(await one(env, 'SELECT id FROM actions WHERE id = ? AND business_id = ?', what, biz.id))) return say('That action is not connected.');
    await run(env, 'INSERT INTO workflows (business_id, event, kind, target, only_urgent, created_at) VALUES (?,?,?,?,?,?)', biz.id, event, what === 'email' ? 'email' : 'action', what === 'email' ? to : what, 0, now());
    return go(`${home}/actions?msg=Added.`);
  }
  if ((x = /^\/workflows\/(\d+)\/delete$/.exec(rest))) { await run(env, 'DELETE FROM workflows WHERE id = ? AND business_id = ?', +x[1], biz.id); return go(`${home}/actions`); }
  if (rest === '/new') {
    const e = errandFields(f); const first = biz.step <= 3;
    const again = (text) => page((first ? setupPage(biz, 3, { user, msg: text, bad: true, line: Boolean(trunk(env)), draft: e }) : newErrandPage({ user, biz, msg: text, bad: true, draft: e })), 400);
    if (!e.org || !e.goal) return again('Say who to call and what to get done.');
    if (e.typed && !e.number) return again('That is not a number Envoy can dial. Write it with the country and area code, like +1 518 555 0142.');
    if ((await one(env, 'SELECT COUNT(*) n FROM errands WHERE business_id = ?', biz.id)).n >= CAP.errands) return again('This office has a lot of errands. Delete old ones first.');
    const id = uid().replace(/-/g, '').slice(0, 12);
    await run(env, 'INSERT INTO errands (id, business_id, title, org, number, goal, details, bring, menu, max_wait, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', id, biz.id, e.title || e.org, e.org, e.number, e.goal, e.details, e.bring, e.menu, e.max_wait, now(), now());
    if (first) await run(env, 'UPDATE businesses SET step = 4 WHERE id = ?', biz.id);
    return go(`${home}/e/${id}`);
  }
  if (rest === '/delete') {
    await env.DB.batch(['DELETE FROM turns WHERE call_id IN (SELECT id FROM calls WHERE business_id = ?)', 'DELETE FROM calls WHERE business_id = ?', 'DELETE FROM notes WHERE business_id = ?', 'DELETE FROM asks WHERE business_id = ?', 'DELETE FROM errands WHERE business_id = ?', 'DELETE FROM effects WHERE business_id = ?', 'DELETE FROM actions WHERE business_id = ?', 'DELETE FROM workflows WHERE business_id = ?', 'DELETE FROM logins WHERE business_id = ?', 'DELETE FROM businesses WHERE id = ?'].map((q) => env.DB.prepare(q).bind(biz.id)));
    return go('/app');
  }
  return go(home);
}

export default {
  async fetch(req, env) {
    try { return await handle(req, env); } catch (e) {
      console.error('unhandled', new URL(req.url).pathname, e && e.stack);
      return new Response('Something went wrong on our side.', { status: 500 });
    }
  },
};
