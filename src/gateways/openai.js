// GATEWAY: boundary to OpenAI. No reasoning. Ops:
//   respond { model, instructions, input, tools?, previous_response_id?, timeout_ms? }
//                                             one call of the Responses API (a typed rehearsal): output items, the text, the usage.
//                                             The caller runs the tool loop (function_call items out, function_call_output items in).
//   webrtc  { sdp, session }                  a spoken rehearsal in the browser: the page's offer in, the answer SDP and the session id out
//   dial    { session, destination, trunk }   place a phone call through a SIP trunk: -> { session_id }. Sending it twice calls twice.
//   hangup  { session_id }                    end a phone call
//   attach  { session_id }                    open the sideband WebSocket of a call: events in, commands out
//   check   { model, models, key? }           does this key work: which of the models it may use, whether the account has credit, and the
//                                             tokens a minute it has left. One tiny answer is asked for. key: one that is not in use yet
// attach returns the live socket itself ({ socket }); every other op is JSON in and out.
// The API key never leaves the server. OPENAI_API_HOST selects the region (api.openai.com or eu.api.openai.com).
import { openaiKey } from '../lib/keys.js';
const host = (env) => env.OPENAI_API_HOST || 'api.openai.com';

async function post(env, path, body, extraHeaders = {}) {
  const r = await fetch(`https://${host(env)}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json', ...extraHeaders },
    body: JSON.stringify(body ?? {}),
  });
  const text = await r.text();
  if (!r.ok) return { error: `openai: HTTP ${r.status} ${text.slice(0, 400)}` };
  return { ok: true, text };
}

const OPS = {
  async respond(env, { model, instructions, input, tools, previous_response_id, reasoning_effort, timeout_ms = 25000 }) {
    if (!model || !input) return { error: 'openai: model and input are required' };
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), Math.max(1000, timeout_ms));
    try {
      const r = await fetch(`https://${host(env)}/v1/responses`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
        signal: ctl.signal,
        body: JSON.stringify({
          model, instructions, input, ...(tools && tools.length ? { tools } : {}), ...(previous_response_id ? { previous_response_id } : {}),
          ...(reasoning_effort ? { reasoning: { effort: reasoning_effort } } : {}),
        }),
      });
      const text = await r.text();
      if (!r.ok) return { error: `openai: HTTP ${r.status} ${text.slice(0, 400)}` };
      const j = JSON.parse(text);
      const output = j.output || [];
      const said = output.filter((o) => o.type === 'message').flatMap((o) => o.content || []).filter((c) => c.type === 'output_text').map((c) => c.text).join('');
      return { id: j.id, output, text: said, usage: j.usage || null, status: j.status || null };
    } catch (e) {
      return { error: e.name === 'AbortError' ? 'openai: timeout' : `openai: ${e.message}` };
    } finally {
      clearTimeout(timer);
    }
  },
  async check(env, { model, models = [] }) {
    const h = { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' }, signal = AbortSignal.timeout(15000);
    const list = await fetch(`https://${host(env)}/v1/models`, { headers: h, signal });
    if (list.status === 401) return { error: 'OpenAI does not know this key.', reason: 'key' };
    const ids = new Set(((await list.json().catch(() => ({}))).data || []).map((m) => m.id));
    const r = await fetch(`https://${host(env)}/v1/responses`, { method: 'POST', headers: h, signal, body: JSON.stringify({ model, input: 'hi', max_output_tokens: 16 }) });
    const n = (k) => { const v = r.headers.get(`x-ratelimit-${k}`); return v == null ? null : +v; }, body = r.ok ? null : await r.json().catch(() => ({})), code = (body && body.error && body.error.code) || '';
    return { ok: r.ok, credit: code !== 'insufficient_quota', missing: ids.size ? models.filter((m) => !ids.has(m)) : [], tokens_left: n('remaining-tokens'), tokens_limit: n('limit-tokens'), ...(r.ok ? {} : { reason: code || `HTTP ${r.status}` }) };
  },
  async webrtc(env, { sdp, session }) {
    if (!sdp) return { error: 'openai: sdp is required' };
    const r = await post(env, '/v1/live/sessions', { session, transport: { type: 'webrtc', sdp } });
    if (r.error) return r;
    const j = JSON.parse(r.text);
    return { sdp: j.transport.sdp, session_id: j.session && j.session.id };
  },
  // trunk: { provider_url: 'sips:host:5061', auth: { type: 'digest', username, password }, caller_number: '+1...' }
  async dial(env, { session, destination, trunk }) {
    if (!/^\+[1-9][0-9]{1,14}$/.test(destination || '')) return { error: 'openai: destination must be a number like +14155550123' };
    const r = await post(env, '/v1/live/sessions', { session, transport: { type: 'sip', destination, trunk } });
    if (r.error) return r;
    const j = JSON.parse(r.text);
    return j.session && j.session.id ? { session_id: j.session.id } : { error: 'openai: the call was not started' };
  },
  async hangup(env, { session_id }) {
    return post(env, `/v1/live/sessions/${encodeURIComponent(session_id)}/hangup`, {});
  },
  async attach(env, { session_id }) {
    const r = await fetch(`https://${host(env)}/v1/live/sessions/${encodeURIComponent(session_id)}/attach`, {
      headers: { Upgrade: 'websocket', Authorization: `Bearer ${env.OPENAI_API_KEY}` },
    });
    if (!r.webSocket) return { error: `openai: attach failed, HTTP ${r.status}` };
    r.webSocket.accept();
    return { socket: r.webSocket };
  },
};

export default {
  slug: 'openai',
  service: 'OpenAI (voice sessions, phone calls, Responses API)',

  async call(env, { op = 'webrtc', ...input } = {}) {
    env = Object.create(env, { OPENAI_API_KEY: { value: input.key || await openaiKey(env) } }); // the operator's own from Settings, or the installer's
    if (!env.OPENAI_API_KEY) return { error: 'openai: OPENAI_API_KEY is not set', reason: 'none' };
    if (!OPS[op]) return { error: `openai: unknown op ${op}` };
    try {
      return await OPS[op](env, input);
    } catch (e) {
      return { error: `openai: ${e.message}` };
    }
  },
};
