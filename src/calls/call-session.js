// CallSession: one Durable Object per phone call, addressed by OpenAI's session id, so two calls never share state.
// Envoy placed the call (index.js, placeCall). This object attaches to the call's sideband WebSocket (events only, the audio goes
// trunk to OpenAI), keeps every line, runs Envoy's tool calls with the same code the rehearsals use, sends the keys that
// press_keys granted as keypad tones, hangs up after finish, and closes the errand itself when the call ends any other way
// (nobody picked up, the line dropped, the time ran out).
// Built the way OpenAI documents its SIP calls, and not yet proven on a live line (README, "Connect a phone line").
import openai from '../gateways/openai.js';
import { runTool, hungUp, closeErrand, openingOf } from '../lib/agent.js';
import { getBiz, getErrand, one, run, now, logTurn } from '../lib/store.js';
import { getActions } from '../lib/connect.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class CallSession {
  constructor(state, env) { this.state = state; this.env = env; this.handled = new Set(); this.pending = 0; this.lines = {}; }

  async fetch(req) {
    const { session_id, business_id, errand_id } = await req.json();
    const biz = await getBiz(this.env, business_id), errand = biz && await getErrand(this.env, biz.id, errand_id);
    const call = await one(this.env, 'SELECT * FROM calls WHERE id = ?', session_id);
    if (!errand || !call) return json({ error: 'callsession: unknown call' }, 404);
    const a = await openai.call(this.env, { op: 'attach', session_id });
    if (a.error) return json({ error: a.error }, 502);
    this.sid = session_id; this.ws = a.socket; this.minutes = Math.min(120, Math.max(5, errand.max_wait || 120));
    this.ctx = { biz, errand, call, channel: 'phone', dry: false, actions: await getActions(this.env, biz.id), get now() { return new Date(); } };
    this.ws.addEventListener('message', (m) => this.on(m.data).catch((e) => console.error('call', this.sid, e && e.message)));
    this.ws.addEventListener('close', () => this.end());
    this.ws.addEventListener('error', () => this.end());
    await this.state.storage.put({ sid: session_id, business_id, errand_id });
    await this.state.storage.setAlarm(Date.now() + this.minutes * 60000);
    return json({ ok: true });
  }

  send(o) { try { this.ws.send(JSON.stringify(o)); } catch { /* the call is gone */ } }
  mark(state, extra = '') { return run(this.env, `UPDATE calls SET state = ?${extra} WHERE id = ?`, state, this.sid).catch(() => {}); }

  async on(data) {
    let e; try { e = JSON.parse(data); } catch { return; }
    if (e.type === 'transport.ringing') await this.mark('ringing');
    else if (e.type === 'transport.answered') { // it speaks first, right away
      const say = openingOf(this.ctx.biz, this.ctx.errand); if (say) this.send({ type: 'session.instructions.append', delegation_id: null, content: say });
      await this.mark('connected', `, answered_at = '${now()}'`);
    }
    else if (e.type === 'transport.failed') await this.end(`The call did not connect${e.error && e.error.message ? `: ${String(e.error.message).slice(0, 200)}` : '.'}`);
    else if (e.type === 'session.input_transcript.delta') this.heard('line', e.delta);
    else if (e.type === 'session.output_transcript.delta') { this.spoke = Date.now(); this.heard('envoy', e.delta); }
    else if (e.type === 'response.event' && e.event && e.event.type === 'response.output_item.done' && e.event.item && e.event.item.type === 'function_call') await this.tool(e.event.item);
    else if (e.type === 'session.closed') await this.end();
    else if (e.type === 'error') console.error('openai call error', this.sid, JSON.stringify(e.error || e).slice(0, 300));
  }

  // One log line per stretch of speech of one side. The two sides arrive interleaved, so each keeps its own open line
  // until it has been quiet for a moment; the page that follows the call reads the saved lines.
  heard(role, delta) {
    if (!delta) return;
    const l = this.lines[role] || (this.lines[role] = { text: '' });
    l.text += delta; clearTimeout(l.timer); l.timer = setTimeout(() => this.flush(role), 2500);
  }
  flush(role) { // -> settled once the words are saved: a tool reads them
    const saved = [];
    for (const r of role ? [role] : ['line', 'envoy']) {
      const l = this.lines[r]; delete this.lines[r];
      if (l) { clearTimeout(l.timer); if (l.text.trim()) saved.push(logTurn(this.env, this.sid, r, l.text.trim()).catch(() => {})); }
    }
    const all = Promise.all(saved); this.state.waitUntil(all); return all;
  }

  async tool(item) {
    if (!item.call_id || this.handled.has(item.call_id)) return; // the same call can be reported twice
    this.handled.add(item.call_id); this.pending++; await this.flush();
    let args = {}; try { args = JSON.parse(item.arguments || '{}'); } catch { /* none */ }
    const result = await runTool(this.env, this.ctx, item.name, args);
    if (item.name === 'press_keys' && result.pressed) for (const k of result.keys) { this.send({ type: 'transport.dtmf.send', event: k }); await sleep(250); } // one tone per key
    this.send({ type: 'response.item.create', item: { type: 'function_call_output', call_id: item.call_id, output: JSON.stringify(result) } });
    this.pending--;
    if (item.name === 'finish' && result.finished) { // the call is over: the backend is not asked again, the voice says the last words
      this.finished = true;
      if (result.last_words) this.send({ type: 'session.commentary.append', delegation_id: null, content: result.last_words });
      this.state.waitUntil(this.hangup());
      return;
    }
    if (!this.pending && !this.finished) this.send({ type: 'response.create' }); // the backend goes on only when every call of the batch has its result
  }

  // after finish: hang up once the voice has been quiet for three seconds (the last words were said), half a minute at most
  async hangup() {
    const t0 = Date.now(); this.spoke = t0;
    while (!this.done && Date.now() - t0 < 30000 && !(Date.now() - t0 > 4000 && Date.now() - this.spoke > 3000)) await sleep(500);
    if (!this.done) await openai.call(this.env, { op: 'hangup', session_id: this.sid });
  }

  // the call is over, however it ended
  async end(why) {
    if (this.done) return;
    this.done = true; this.flush();
    try { this.ws.close(); } catch { /* closed */ }
    const env = this.env;
    await run(env, "UPDATE calls SET state = 'ended', ended_at = ? WHERE id = ?", now(), this.sid).catch(() => {});
    if (!this.finished) { // Envoy never got to finish: the errand says so, with whatever was noted on the way
      const answered = (await one(env, 'SELECT answered_at FROM calls WHERE id = ?', this.sid).catch(() => null) || {}).answered_at;
      await hungUp(env, this.ctx, { answered, why }).catch((e) => console.error('close', this.sid, e && e.message));
    }
    await this.state.storage.deleteAll().catch(() => {});
  }

  // the longest this call may run
  async alarm() {
    const kept = await this.state.storage.get(['sid', 'business_id', 'errand_id']); const sid = this.sid || kept.get('sid');
    if (sid) await openai.call(this.env, { op: 'hangup', session_id: sid });
    if (this.ctx) return this.end(`The time for this call ran out after ${this.minutes} minutes.`);
    if (!sid) return; // this object lost its memory in the middle of the call (a deploy): close the errand from what was kept
    const biz = await getBiz(this.env, kept.get('business_id')), errand = biz && await getErrand(this.env, biz.id, kept.get('errand_id'));
    const call = await one(this.env, 'SELECT * FROM calls WHERE id = ?', sid);
    if (errand && call && !call.outcome) await closeErrand(this.env, { biz, errand, call, dry: false }, { outcome: 'failed', summary: 'Envoy lost track of this call and ended it.', next_step: 'Call again.' });
    await this.state.storage.deleteAll().catch(() => {});
  }
}
