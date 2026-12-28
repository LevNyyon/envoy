// The Actions page: what the agent can do on a call, the owner's own systems it is connected to, and what happens by itself after a
// call (workflows). Connecting a system is done by the owner's own AI assistant: this page hands out the prompt for it and takes the
// answer. The same file in AI Rep and in Envoy; what differs comes in as `product` and `events` (from agent.js).
import { esc, shell, pill } from '../lib/ui.js';
import { specOf, connectPrompt } from '../lib/connect.js';

// One line of the trail, with what was sent and what came back under it. Used here (on the server) and by the panel beside a call
// (in the browser), so it carries its own escaping and takes nothing from outside. e.name: the tool's own name instead of "Action".
// e.when: the time in words, when the server draws it (the server's clock is not the owner's).
export function fxHtml(e) {
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const show = (v) => {
    let o = v; if (typeof v === 'string') { try { o = JSON.parse(v); } catch (x) { o = v; } }
    if (o == null || o === '') return '';
    if (typeof o !== 'object') return '<pre>' + esc(o) + '</pre>';
    return '<dl class="kv">' + Object.keys(o).map((k) => '<dt>' + esc(k) + '</dt><dd>' + (o[k] !== null && typeof o[k] === 'object' ? '<pre>' + esc(JSON.stringify(o[k], null, 2)) + '</pre>' : esc(o[k])) + '</dd>').join('') + '</dl>';
  };
  const KIND = { tool: 'Action', record: 'Written', email: 'Email', request: 'Sent out' }, SENT = { tool: 'With', record: 'The row', email: 'The email', request: 'The request' };
  const when = e.when || new Date(e.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  return '<details class="fx"><summary><span class="pill ' + (e.ok ? (e.kind === 'tool' ? '' : 'good') : 'hot') + '">' + (e.name ? esc(e.name) : KIND[e.kind] || esc(e.kind)) + '</span><span class="fxt">' + esc(e.title) + '</span>'
    + (e.practice && e.kind !== 'tool' ? '<span class="pill">Practice: not ' + (e.kind === 'record' ? 'written' : 'sent') + '</span>' : '') + '<span class="fxw">' + when + '</span></summary><div class="in">'
    + (e.data ? '<span class="micro">' + SENT[e.kind] + '</span>' + show(e.data) : '') + (e.result ? '<span class="micro">Came back</span>' + show(e.result) : '') + '</div></details>';
}

const form = (action, inner, attrs = '') => `<form method="post" action="${action}" style="margin:0" ${attrs}>${inner}</form>`;

function client() {
  const $ = (id) => document.getElementById(id), base = $('prompt').dataset.base;
  const draw = () => { $('prompt').value = base.replace('[[GOAL]]', $('goal').value.trim() || $('goal').placeholder); };
  $('goal').addEventListener('input', draw);
  for (const b of document.querySelectorAll('[data-goal]')) b.addEventListener('click', () => { $('goal').value = b.dataset.goal; draw(); });
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('prompt').value); } catch (e) { $('prompt').select(); document.execCommand('copy'); }
    $('copy').textContent = 'Copied. Paste it to your assistant.';
  });
  draw();
}

// product: { name, agent, what, builtins: [[name, title, what it does, { text, href }: what turns it on, when it is off]], goals: [..], always: (biz) => [..] }. events: { key: { title, fields } }.
// actions, workflows: this business's rows. tests: the last lines of the trail that came from the Test buttons.
// api: the address of the door that takes the same JSON from a program (optional).
export function actionsPage({ user, biz, product, events, actions, workflows, tests = [], msg, bad, draft = '', api = '' }) {
  const home = `/b/${biz.id}`, agent = esc(biz.rep_name), byId = new Map(actions.map((a) => [a.id, a]));
  const connected = actions.map((a) => {
    const sp = specOf(a), keyed = /\{\{\s*secret\s*\}\}/.test(JSON.stringify(sp.request)), host = sp.request.url === '{{secret}}' ? 'a webhook' : (() => { try { return new URL(sp.request.url.replace(/\{\{[^}]+\}\}/g, 'x')).host; } catch { return ''; } })();
    return `<details class="item"${keyed && !a.secret ? ' open' : ''}><summary><span><span class="t">${esc(a.title)}</span> <span class="small muted">${esc(a.system || host)}</span></span><span class="row">${keyed ? (a.secret ? pill('Key in place', 'good') : pill('Needs its key', 'warm')) : ''}${a.description ? pill('Used on calls', 'good') : pill('Workflows only')}</span></summary><div class="in">
<dl class="kv" style="margin-top:0"><dt>Name</dt><dd><code>${esc(a.name)}</code></dd>${a.description ? `<dt>${agent} uses it</dt><dd>${esc(a.description)}</dd>` : ''}<dt>Sends</dt><dd>${esc(sp.request.method)} to ${esc(host)}${sp.reads_only ? ' · only reads' : ''}</dd>
<dt>Fills in</dt><dd>${Object.entries(sp.fields).map(([k, f]) => `${esc(k)}${f.required ? '' : ' (optional)'}`).join(', ') || 'nothing'}</dd>${Object.keys(sp.returns || {}).length ? `<dt>Gets back</dt><dd>${Object.keys(sp.returns).map(esc).join(', ')}</dd>` : ''}</dl>
${sp.setup.length ? `<p class="micro" style="margin:14px 0 4px">What your assistant said you must do</p><ol class="small" style="margin:0;padding-left:20px">${sp.setup.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
${keyed ? form(`${home}/actions/${a.id}/secret`, `<label>The key of ${esc(a.system || 'that system')} <span class="muted">${a.secret ? 'one is in place. Paste a new one to replace it' : 'kept encrypted, never shown again'}</span></label><div class="say" style="margin:0"><input type="password" name="secret" autocomplete="off" required placeholder="Paste the key or token here"><button class="ghost">Save the key</button></div>`) : ''}
<details class="how"><summary>The request, as your assistant wrote it</summary><pre class="code">${esc(JSON.stringify(sp.request, null, 2))}</pre></details>
<div class="row" style="margin-top:14px">${form(`${home}/actions/${a.id}/test`, `<button class="ghost">Send a test${sp.reads_only ? '' : ' (it writes a test record)'}</button>`)}${form(`${home}/actions/${a.id}/delete`, '<button class="ghost">Disconnect</button>', `onsubmit="return confirm('Disconnect this action? Workflows that use it go with it.')"`)}</div></div></details>`;
  }).join('');
  const flows = workflows.map((w) => `<div class="card" style="padding:12px 16px"><div class="row spread"><span><span class="t">${esc((events[w.event] || { title: w.event }).title)}</span>${w.only_urgent ? ' <span class="small muted">only when urgent</span>' : ''} <span class="muted">then</span> ${w.kind === 'email' ? `email it to <b>${esc(w.target)}</b>` : `run <b>${esc((byId.get(w.target) || { title: 'a disconnected action' }).title)}</b>`}</span>${form(`${home}/workflows/${w.id}/delete`, '<button class="ghost">Remove</button>')}</div></div>`).join('');
  const body = `<h1>Actions</h1><p class="lead">What ${agent} can do on a call, the systems of yours it can reach, and what happens by itself afterwards. Everything it does on a call shows up beside that call, with the data.</p>
${msg ? `<div class="note ${bad ? 'bad' : 'ok'}">${esc(msg)}</div>` : ''}
<div class="sech">On a call, ${agent} can</div>
<div class="card">${product.builtins.map(([n, title, what, off]) => `<div class="fact"><div><div class="t">${esc(title)} <code>${esc(n)}</code></div><p>${esc(what)}</p></div>${off ? `<a class="small" style="white-space:nowrap" href="${esc(off.href)}">${esc(off.text)}</a>` : pill('Built in')}</div>`).join('')}
${actions.filter((a) => a.description).map((a) => `<div class="fact"><div><div class="t">${esc(a.title)} <code>${esc(a.name)}</code></div><p>${esc(a.description)}</p></div>${pill(a.system || 'Connected', 'good')}</div>`).join('')}</div>

<div class="sech">Connect your CRM, or any other system</div>
<div class="card"><p style="margin:0 0 4px"><b>Your own AI assistant does the connecting.</b> The one that already has access to your CRM, your sheet or your own system (Claude, ChatGPT, any other). You give it the prompt below. It looks at your system, works out exactly what ${esc(product.name)} has to send, and gives you an answer to paste back here.</p>
<label>1. What should happen? <span class="muted">in your own words</span></label><input type="text" id="goal" maxlength="300" placeholder="${esc(product.goals[0])}">
<div class="tries">${product.goals.map((g) => `<button type="button" class="ghost" data-goal="${esc(g)}">${esc(g)}</button>`).join('')}</div>
<label>2. Give this prompt to your assistant</label><textarea id="prompt" readonly rows="9" style="font:400 12px/1.5 'JetBrains Mono',ui-monospace,monospace" data-base="${esc(connectPrompt({ product, biz, events, goal: '[[GOAL]]' }))}"></textarea>
<div class="row" style="margin-top:8px"><button type="button" id="copy">Copy the prompt</button><span class="small muted">It asks your assistant for the request only. It never asks for a key.</span></div>
${form(`${home}/actions/connect`, `<label>3. Paste your assistant's answer here</label><textarea name="spec" required rows="6" placeholder='{ "actions": [ ... ] }' style="font:400 12px/1.5 'JetBrains Mono',ui-monospace,monospace">${esc(draft)}</textarea><div class="row" style="margin-top:10px"><button>Connect</button><span class="small muted">Then you paste the system's key into the action, and send a test.</span></div>`)}</div>
${connected ? `<div class="sech">Connected</div>${connected}` : ''}
${api && user.operator ? `<div class="sech">Or add them from code</div>
<div class="card"><p style="margin:0">The same JSON, sent by a program or an agent. A name that is there already is changed. <code>secret</code> holds the system's key: it is kept encrypted and never comes back. <code>run_on</code> runs the action after a call: ${Object.keys(events).map((k) => `<code>${esc(k)}</code>`).join(', ')}.</p>
<pre class="code">curl -X POST ${esc(api)} \\
  -H "authorization: Bearer $KEY" -H "content-type: application/json" \\
  -d '{ "actions": [ { "name": "save_result", "title": "Save the result", "secret": "...", "run_on": ["call_finished"],
        "fields": { "summary": { "description": "What happened" } },
        "request": { "method": "POST", "url": "https://api.example.com/v1/calls",
                     "headers": { "Authorization": "Bearer {{secret}}" }, "body": { "text": "{{summary}}" } } } ] }'</pre>
<p class="small muted" style="margin:10px 0 0"><code>GET</code> lists them and everything built in. <code>DELETE</code> with the name at the end takes one away. $KEY is the install key, in the file <code>.key</code> of the install folder.</p></div>` : ''}
${tests.length ? `<div class="sech">Your last tests</div><div class="card">${tests.map(fxHtml).join('')}</div>` : ''}

<div class="sech">Workflows: when this happens, do that</div>
${product.always(biz).map((x) => `<div class="card" style="padding:12px 16px"><div class="row spread"><span>${x}</span>${pill('Always on', 'good')}</div></div>`).join('')}
${flows}
<div class="card">${form(`${home}/workflows`, `<div class="t">Add one</div><div class="two"><div><label>When</label><select name="event">${Object.entries(events).map(([k, e]) => `<option value="${k}">${esc(e.title)}</option>`).join('')}</select></div>
<div><label>Then</label><select name="do"><option value="email">Email it to the address below</option>${actions.map((a) => `<option value="${a.id}">Run: ${esc(a.title)}</option>`).join('')}</select></div></div>
<label>Email address <span class="muted">for an email. Leave empty when it runs an action</span></label><input type="email" name="to" placeholder="manager@yourbusiness.com">
${Object.values(events).some((e) => e.fields.urgent) ? '<label class="check" style="margin-top:12px"><input type="checkbox" name="only_urgent"> Only when it is urgent</label>' : ''}
<div class="row" style="margin-top:14px"><button class="ghost">Add the workflow</button><span class="small muted">A connected action is filled in from what happened: name, phone, message and so on.</span></div>`)}</div>`;
  return shell({ title: 'Actions', user, biz, on: 'Actions', body, script: `(${client})()` });
}
