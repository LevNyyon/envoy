// THE TRAIL, CONNECTED ACTIONS AND WORKFLOWS. The same file in AI Rep and in Envoy.
//   the trail        record / amend / trail: everything a call did, with the data, for the panel beside the call
//   emails           email: every email a call causes goes through here, so it is on the trail (and held back in practice)
//   connected action one HTTPS request to a system of the owner's. The owner's own AI assistant writes it (connectPrompt), the
//                    owner pastes the answer (parseSpec), the agent or a workflow runs it (runAction)
//   workflows        fire: something happened on a call, do what the owner set for it
// A connected system's key is kept encrypted with the install key and never leaves the server: not to the page, not to the model,
// not to the trail.
import mailer from '../gateways/mailer.js';
import { all, one, run, now } from './store.js';

// ---- the trail. ctx: { biz, call?, dry? }. A test from the Actions page has no call: it is kept under 'test'.
const cut = (v, n) => (v == null ? null : JSON.stringify(v).slice(0, n));
export async function record(env, ctx, { kind, title, data = null, result = null, ok = true }) {
  try {
    const r = await run(env, 'INSERT INTO effects (business_id, call_id, kind, title, data, result, ok, practice, at) VALUES (?,?,?,?,?,?,?,?,?)',
      ctx.biz.id, ctx.call ? ctx.call.id : 'test', kind, String(title).slice(0, 240), cut(data, 12000), cut(result, 12000), ok ? 1 : 0, ctx.dry ? 1 : 0, now());
    return r.meta.last_row_id;
  } catch (e) { console.error('trail', e && e.message); return 0; }
}
export const amend = (env, id, { title, result, ok }) => (id ? run(env, 'UPDATE effects SET title = ?, result = ?, ok = ? WHERE id = ?', String(title).slice(0, 240), cut(result, 12000), ok ? 1 : 0, id).catch(() => {}) : null);
export const trail = (env, bizId, callId, after = 0) => all(env, 'SELECT id, kind, title, data, result, ok, practice, at FROM effects WHERE business_id = ? AND call_id = ? AND id > ? ORDER BY id LIMIT 200', bizId, callId, after);

// An email a call causes. On the trail always; sent unless this is practice. why: a few words in front of the title ("Workflow. ").
export async function email(env, ctx, mail, why = '') {
  const shown = { ...(mail.as ? { from: mail.as.email } : {}), to: mail.to, ...(mail.copy ? { copy_to: mail.copy } : {}), subject: mail.subject, ...(mail.result ? { result: true } : {}), text: [mail.heading, ...(mail.paras || [])].filter(Boolean).join('\n\n'), ...(mail.calendar ? { attachment: 'invite.ics' } : {}) };
  const title = `${why}Email to ${mail.to}: ${mail.subject}`;
  if (ctx.dry) { await record(env, ctx, { kind: 'email', title, data: shown }); return { ok: true, practice: true }; }
  const r = await mailer.call(env, mail);
  await record(env, ctx, { kind: 'email', title, data: shown, result: r.error ? { error: r.error } : { sent: true }, ok: !r.error });
  return r;
}

// ---- a connected system's key, encrypted at rest
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u) => btoa(String.fromCharCode(...u)), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const keyOf = async (env) => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(`${env.KEY}:actions`)), 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return `${b64(iv)}.${b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(env), enc.encode(text))))}`;
}
export async function unseal(env, sealed) {
  try { const [iv, ct] = String(sealed).split('.'); return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await keyOf(env), unb64(ct))); } catch { return ''; }
}

// ---- the answer of the owner's AI assistant -> actions that are safe to keep
const NAME = /^[a-z][a-z0-9_]{2,39}$/, FIELD = /^[a-z][a-z0-9_]{0,39}$/, PH = /\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g;
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
// only a public https address: no bare IP, no local name
export function safeUrl(u) {
  let x; try { x = new URL(u); } catch { return null; }
  const h = x.hostname.toLowerCase();
  if (x.protocol !== 'https:' || !h.includes('.') || h.includes(':') || /^[\d.]+$/.test(h) || /(^|\.)(localhost|local|internal|lan|home|test)$/.test(h)) return null;
  return x;
}
// the first whole JSON value in a text: inside a code block if there is one, with words around it or not
function findJson(text) {
  const t = String(text || ''); const blocks = [...t.matchAll(/```[a-zA-Z]*\s*([\s\S]*?)```/g)].map((m) => m[1]);
  for (const c of [...blocks, t]) {
    const i = c.search(/[{[]/); if (i < 0) continue;
    let depth = 0, str = false, esc = false;
    for (let j = i; j < c.length; j++) {
      const ch = c[j];
      if (str) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') str = false; continue; }
      if (ch === '"') str = true; else if (ch === '{' || ch === '[') depth++;
      else if (ch === '}' || ch === ']') { depth--; if (!depth) { try { return JSON.parse(c.slice(i, j + 1)); } catch { break; } } }
    }
  }
  return null;
}
const s = (v, n) => String(v ?? '').trim().slice(0, n);
// -> { actions: [{ name, title, system, description, spec }] } or { error } in words the owner can pass back to their assistant
export function parseSpec(text, { taken = [] } = {}) {
  const j = text && typeof text === 'object' ? text : findJson(text); // a program sends the JSON itself, a person pastes a text with it inside
  if (!j) return { error: 'That is not valid JSON. Ask your assistant to give its answer again as one JSON object in a code block, with no comments in it.' };
  const list = Array.isArray(j) ? j : Array.isArray(j.actions) ? j.actions : [j];
  if (!list.length || list.length > 6) return { error: 'The answer should hold between one and six actions.' };
  const out = [], names = new Set(taken);
  for (const a of list) {
    const name = s(a && a.name, 60).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''); const say = (m) => ({ error: `${name || 'An action'}: ${m}` });
    if (!NAME.test(name)) return say('it needs a short name in small letters, like save_lead.');
    if (names.has(name)) return say('there is already an action with that name. Delete the old one first, or ask your assistant for another name.');
    const r = a.request || {}, method = s(r.method || 'POST', 10).toUpperCase(), url = s(r.url, 2000);
    if (!METHODS.includes(method)) return say(`the method ${method} is not one it can send.`);
    if (url !== '{{secret}}' && !safeUrl(url.replace(PH, 'x'))) return say('the address has to be a public https address.');
    const headers = {}; for (const [k, v] of Object.entries(r.headers && typeof r.headers === 'object' ? r.headers : {}).slice(0, 16)) headers[s(k, 80)] = s(v, 1000);
    const fields = {};
    for (const [k, f] of Object.entries(a.fields && typeof a.fields === 'object' ? a.fields : {})) {
      if (!FIELD.test(k) || k === 'secret') return say(`"${k}" is not a field name it can use (small letters, digits and _).`);
      fields[k] = { description: s(f && f.description, 300) || k, required: Boolean(f && f.required), type: ['number', 'boolean'].includes(f && f.type) ? f.type : 'string', example: f && f.example != null ? f.example : '' };
    }
    if (Object.keys(fields).length > 14) return say('that is more than 14 fields. Ask for fewer.');
    const request = { method, url, headers, ...(r.body == null || method === 'GET' ? {} : { body: r.body }) };
    if (JSON.stringify(request).length > 16000) return say('the request is too long.');
    for (const m of JSON.stringify(request).matchAll(PH)) if (m[1] !== 'secret' && !fields[m[1]]) return say(`the request uses {{${m[1]}}}, which is not listed under fields.`);
    const returns = {}; for (const [k, v] of Object.entries(a.returns && typeof a.returns === 'object' ? a.returns : {}).slice(0, 8)) if (FIELD.test(k)) returns[k] = s(v, 200);
    names.add(name);
    out.push({ name, title: s(a.title, 120) || name.replace(/_/g, ' '), system: s(a.system, 60), description: s(a.when ?? a.description, 400),
      spec: { fields, request, returns, say: s(a.say, 300), reads_only: Boolean(a.reads_only), setup: (Array.isArray(a.setup) ? a.setup : a.setup ? [a.setup] : []).slice(0, 10).map((x) => s(x, 400)).filter(Boolean) } });
  }
  return { actions: out };
}

// ---- running one. values go in where the {{placeholders}} are; in a JSON body a placeholder that is the whole value keeps its type.
const fill = (text, v, wrap = (x) => x) => String(text).replace(PH, (m, k) => (v[k] == null ? '' : wrap(String(v[k]))));
const fillBody = (x, v) => {
  if (typeof x === 'string') { const m = /^\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}$/.exec(x); return m && m[1] !== 'secret' ? (v[m[1]] ?? '') : fill(x, v); }
  if (Array.isArray(x)) return x.map((y) => fillBody(y, v));
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, fillBody(y, v)]));
  return x;
};
export function fillRequest(request, v) {
  return { method: request.method, url: request.url === '{{secret}}' ? String(v.secret || '') : fill(request.url, v, encodeURIComponent),
    headers: Object.fromEntries(Object.entries(request.headers || {}).map(([k, x]) => [k, fill(x, v)])), ...(request.body == null ? {} : { body: fillBody(request.body, v) }) };
}
const at = (o, path) => String(path).split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
export const specOf = (action) => (typeof action.spec === 'string' ? JSON.parse(action.spec) : action.spec);

// -> what the agent (or a workflow) gets back: { ok, ...what "returns" picked, say? }. Always on the trail, the key never.
export async function runAction(env, ctx, action, values = {}, why = '') {
  const spec = specOf(action), where = `${why}${action.system || 'Connected system'}: ${action.title || action.name}`;
  const v = {}; for (const [k, f] of Object.entries(spec.fields)) { const x = values[k]; if (x != null && x !== '') v[k] = f.type === 'number' ? +x : f.type === 'boolean' ? (x === true || x === 'true') : (typeof x === 'object' ? JSON.stringify(x) : String(x)); }
  const shown = fillRequest(spec.request, { ...v, secret: '(your key)' });
  const no = async (reason, say, extra = {}) => { await record(env, ctx, { kind: 'request', title: `${where}: ${reason}`, data: shown, result: { reason, ...extra }, ok: false }); return { ok: false, reason, say, ...extra }; };
  const missing = Object.keys(spec.fields).filter((k) => spec.fields[k].required && v[k] == null);
  if (missing.length) return no(`missing ${missing.join(', ')}`, `It needs ${missing.join(', ')} first.`, { missing });
  const secret = action.secret ? await unseal(env, action.secret) : '';
  if (!secret && /\{\{\s*secret\s*\}\}/.test(JSON.stringify(spec.request))) return no('its key is not in place yet', 'That system is not connected yet. Go on without it, and do not say it was saved.');
  if (ctx.dry && !spec.reads_only) { await record(env, ctx, { kind: 'request', title: where, data: shown }); return { ok: true, practice: true, ...(spec.say ? { say: spec.say } : {}) }; }
  const req = fillRequest(spec.request, { ...v, secret });
  if (!safeUrl(req.url)) return no('the address is not a public https address', 'That system could not be reached. Go on without it.');
  let status = 0, text = '';
  try {
    const r = await fetch(req.url, { method: req.method, headers: { ...(req.body == null ? {} : { 'content-type': 'application/json' }), ...req.headers }, body: req.body == null ? undefined : (typeof req.body === 'string' ? req.body : JSON.stringify(req.body)), signal: AbortSignal.timeout(12000) });
    status = r.status; text = (await r.text()).slice(0, 64000);
  } catch (e) { return no(e.name === 'TimeoutError' ? 'it did not answer in time' : 'it could not be reached', 'That system could not be reached. Go on without it, and do not say it was saved.'); }
  let body = null; try { body = JSON.parse(text); } catch { /* not JSON */ }
  const picked = {}; for (const [k, p] of Object.entries(spec.returns || {})) { const x = body == null ? undefined : at(body, p); if (x !== undefined) picked[k] = typeof x === 'object' ? JSON.stringify(x).slice(0, 600) : x; }
  const ok = status >= 200 && status < 300;
  await record(env, ctx, { kind: 'request', title: `${where}: answered ${status}`, data: shown, result: { status, ...(Object.keys(picked).length ? picked : { answer: body == null ? text.slice(0, 1500) : JSON.stringify(body).slice(0, 1500) }) }, ok });
  return ok ? { ok: true, ...picked, ...(spec.say ? { say: spec.say } : {}) } : { ok: false, reason: `the system answered ${status}`, say: 'That did not work. Go on without it, and do not say it was saved.' };
}

export const getActions = (env, bizId) => all(env, 'SELECT * FROM actions WHERE business_id = ? ORDER BY created_at', bizId);
// the connected actions the agent may use during a call, as tools
export const actionTools = (actions = []) => actions.filter((a) => a.description).map((a) => {
  const f = specOf(a).fields;
  return { name: a.name, description: `${a.description} (${a.system || 'a connected system'})`, parameters: { type: 'object', additionalProperties: false, required: Object.keys(f).filter((k) => f[k].required),
    properties: Object.fromEntries(Object.entries(f).map(([k, x]) => [k, { type: x.type, description: x.description }])) } };
});

// ---- workflows. Something happened on a call: do what the owner set for it. payload: flat { field: value }.
// mail: the email this event already produced for the owner, complete: an email workflow sends the same one to its own address.
export async function fire(env, ctx, event, payload, mail) {
  let flows = []; try { flows = await all(env, 'SELECT * FROM workflows WHERE business_id = ? AND event = ?', ctx.biz.id, event); } catch { return; }
  for (const f of flows) {
    try {
      if (f.only_urgent && !payload.urgent) continue;
      if (f.kind === 'email') { if (mail) await email(env, ctx, { ...mail, to: f.target }, 'Workflow. '); continue; }
      const a = await one(env, 'SELECT * FROM actions WHERE id = ? AND business_id = ?', f.target, ctx.biz.id);
      if (a) await runAction(env, ctx, a, { business: ctx.biz.name, time: now(), ...payload }, 'Workflow. ');
    } catch (e) { console.error('workflow', f.id, e && e.message); } // a workflow that fails never costs the caller the call
  }
}

// ---- the prompt the owner gives their own AI assistant (the one that is already connected to their CRM, sheet or other system)
// product: { name, what, agent }. events: { key: { title, fields: { name: words } } }. goal: what the owner wants, in their words.
export function connectPrompt({ product, biz, events, goal }) {
  return `You are helping me connect ${product.name} to a system I already use. You have access to that system. ${product.name} does not.

${product.name} is ${product.what}${biz.name ? ` for "${biz.name}"` : ''}. During or after a phone call it can send one HTTPS request by itself to another system. It runs on its own server, so it cannot use your connection or your tools: it needs the exact request to send. Work that request out and hand it to me in the format below. I will paste your answer into ${product.name}.

WHAT I WANT
${goal}

HOW TO WORK
1. Look at the real thing with the access you have. Find the exact database, table, list, pipeline or object this should write to or read from, its id, and the exact names and types of its fields. Open one existing record to see how its values are shaped. Never guess an id or a field name.
2. If more than one place could be meant, or a field that must be filled has no clear source, ask me one short question at a time. Otherwise decide yourself and tell me what you decided.
3. Find how that system's own public API does this with a key that does not expire (an API key, a personal access token, an internal integration secret). Write the request for that API, with the real ids and field names you found.
4. If the system has no such API, or only logins that expire, use a webhook instead: tell me to create a "catch a webhook" step (in Zapier, Make, n8n, or the system's own incoming webhooks) that does the work, and write the request to that webhook. When the webhook address is the only thing that protects it, write the url as "{{secret}}".
5. Never write a real key, token or password in your answer. Write {{secret}} where it goes. Under "setup" tell me step by step where I create it, what it must be allowed to do, and what else I must do in the system (for example share a database with the integration).

WHAT ${product.name.toUpperCase()} CAN FILL IN
These are filled in by themselves when the thing happens. Use exactly these names for your fields where they fit:
${Object.entries(events).map(([k, e]) => `- ${e.title} (${k}): ${Object.entries(e.fields).map(([f, w]) => `${f} (${w})`).join(', ')}`).join('\n')}
- on every one of them: business (the name of my business), time (ISO 8601)
You may add other fields that the ${product.agent} should ask for on the call. Keep them few.

YOUR ANSWER
One JSON object in a code block, valid JSON with no comments, and after it only the questions you still have. The format:

\`\`\`json
{
  "actions": [
    {
      "name": "save_lead",
      "title": "Save a lead in my CRM",
      "system": "The name of the system",
      "when": "One sentence that tells the ${product.agent} when to use this during a call. Leave it empty if it should only run by itself after something happened.",
      "reads_only": false,
      "fields": {
        "name": { "description": "The person's full name", "required": true, "example": "John Carter" },
        "phone": { "description": "Their phone number", "required": true, "example": "+15185550142" }
      },
      "request": {
        "method": "POST",
        "url": "https://api.example.com/v1/records",
        "headers": { "Authorization": "Bearer {{secret}}" },
        "body": { "name": "{{name}}", "phone": "{{phone}}" }
      },
      "returns": { "record_id": "id" },
      "say": "One sentence for the ${product.agent} about what the result means. Optional.",
      "setup": ["Step by step what I must create or allow, and which value I paste into ${product.name} as the key."]
    }
  ]
}
\`\`\`

THE RULES OF THE FORMAT
- "name": small letters, digits and _. It says what the action does.
- "fields": everything that has to be filled in. "type" may be "string" (the default), "number" or "boolean". If a field of my system only takes fixed options, list the options in that field's description.
- "request": https only. Write {{field}} where a value goes, in the url, a header or the body. In the body, a value that must be a number or true or false is written as the placeholder alone, like "{{amount}}". Every placeholder is either secret or a name under "fields".
- "reads_only": true when the request only looks something up and changes nothing.
- "returns": only for a look up. A name for each value the ${product.agent} should get back, and the path to it in the JSON answer of the system, with dots: "results.0.properties.Name.title.0.plain_text".
- One request per action. At most four actions. If what I want needs a look up and then a write, give both as separate actions.`;
}
