// The owner's pages: the errands of an office, one errand (the call button, its past calls with their words and what Envoy did, the
// brief), the form for a new errand, and the list of offices for somebody who has several (operators see all).
import { esc, shell, pill } from '../lib/ui.js';
import { WAITING } from '../lib/agent.js';
import { parts } from '../lib/time.js';
import { liveScript, chip } from './try.js';
import { fxHtml } from './actions.js';

const short = (iso, tz) => new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
export const STATUS = { ready: ['Ready', ''], calling: ['On the phone', 'warm'], done: ['Complete', 'good'], partial: ['Partly complete', 'warm'], needs_you: ['Needs you', 'hot'], voicemail: ['Left a voicemail', 'warm'], failed: ['Did not work', 'hot'] };
const status = (s) => pill(...(STATUS[s] || STATUS.ready));
const post = (action, label, cls = 'ghost') => `<form method="post" action="${action}" style="margin:0"><button class="${cls}">${label}</button></form>`;
const kv = (notes) => (notes.length ? `<dl class="kv">${notes.map((n) => `<dt>${esc(n.item)}</dt><dd>${esc(n.value)}</dd>`).join('')}</dl>` : '');

// the kinds of call people make most: a start for the form, every line can be changed
export const TEMPLATES = {
  support: { label: 'Support line', title: 'Support call', goal: 'Get this fixed: [what is wrong]. If they can not fix it on the call, get a ticket number and a date.',
    details: 'Account holder: \nAccount number: \nService address: \nWhat is wrong, and since when: \nWhat was tried already: \nTimes that work for a visit: ', bring: 'What they did or will do\nTicket number\nWhen it will be fixed', menu: '' },
  bill: { label: 'A wrong charge', title: 'A wrong charge', goal: 'Get this charge taken off or refunded: [which charge, and why it is wrong]. If they can not do it on the call, get a reference number and a date.',
    details: 'Account holder: \nAccount number: \nInvoice or bill number: \nThe charge, its amount and its date: \nWhy it is wrong: \nWhat you may agree to: ', bring: 'What they did or will do\nAmount refunded or credited\nReference number\nWhen it arrives', menu: '' },
  order: { label: 'A late order', title: 'A late order', goal: 'Find out where this order is and when it arrives. If it is lost, find out how it gets sent again or refunded.',
    details: 'Name on the order: \nOrder number: \nOrdered on: \nWhat was ordered: \nDelivery address: \nPromised for: ', bring: 'Where the order is\nNew delivery date\nTracking or reference number', menu: '' },
  preauth: { label: 'Prior authorization', title: 'Prior authorization', goal: 'Get a prior authorization approved for the medication below, or find out exactly what is missing.',
    details: 'Patient: \nDate of birth: \nMember ID: \nMedication and dose: \nDiagnosis (ICD-10): \nPrescriber: \nPrescriber NPI: \nTried before: ',
    bring: 'Authorization number\nApproved or denied\nValid from and until\nIf denied: the reason and how to appeal', menu: 'Choose the option for providers, then prior authorization or pharmacy.' },
  claim: { label: 'Insurance claim', title: 'Claim status', goal: 'Find out where this claim stands and when it will be paid. If it was denied, find out why and what they need.',
    details: 'Patient: \nDate of birth: \nMember ID: \nClaim number: \nDate of service: \nBilled amount: ', bring: 'Claim status\nAmount paid and payment date\nIf denied: the reason and what to send', menu: 'Choose the option for providers, then claims.' },
};

// before: what a setup step shows right above the button (its checks). guide: the form is a step of Setup, which ticks it as it is typed
export function errandForm(e, { action, button, cancel = '', before = '', guide = false }) {
  return `<form method="post" action="${action}"${guide ? ' data-guide' : ''}>
<div class="two"><div><label>Who to call</label><input type="text" name="org" value="${esc(e.org)}" required maxlength="120" placeholder="Northline Internet, support"></div>
<div><label>Their number</label><input type="tel" name="number" value="${esc(e.number || e.typed || '')}" maxlength="40" placeholder="+1 800 555 0199"></div></div>
<label>What to get done <span class="muted">what "done" looks like</span></label><textarea name="goal" required maxlength="1500" placeholder="Get the office internet fixed. If they can not fix it on the call, get a technician visit and a ticket number.">${esc(e.goal)}</textarea>
<label>What Envoy may say <span class="muted">everything they may ask for. It says nothing that is not written here</span></label><textarea name="details" maxlength="6000" style="min-height:170px" placeholder="Account holder: Sam Ortiz&#10;Account number: 7740 2231&#10;What is wrong: no connection since Monday morning">${esc(e.details)}</textarea>
<label>Bring back <span class="muted">one per line. The call is done when it has every one</span></label><textarea name="bring" maxlength="1200" placeholder="Ticket number&#10;When it will be fixed">${esc(e.bring)}</textarea>
${guide ? `<input type="hidden" name="title" value="${esc(e.title)}"><input type="hidden" name="menu" value="${esc(e.menu)}">` : `<details class="how"${e.menu || (e.title && e.title !== e.org) ? ' open' : ''}><summary>More: a name for it, the phone menu, the longest wait</summary>
<label>A name for this errand</label><input type="text" name="title" value="${esc(e.title)}" maxlength="140" placeholder="Office internet is down">
<label>What you know about their phone menu <span class="muted">optional</span></label><input type="text" name="menu" value="${esc(e.menu)}" maxlength="600" placeholder="Press 2 for support, then say internet.">
<label>The longest one call may take, hold included</label><select name="max_wait">${[15, 30, 60, 90, 120].map((n) => `<option value="${n}"${n === (e.max_wait || 120) ? ' selected' : ''}>${n < 60 ? `${n} minutes` : n === 60 ? '1 hour' : n === 90 ? '1 hour 30 minutes' : '2 hours'}</option>`).join('')}</select></details>`}
${before}<div class="row" style="margin-top:20px"><button${guide ? ' data-ok' : ''}>${button}</button>${cancel}</div></form>`;
}
export const templateRow = (base, on) => `<div class="tpl">${Object.entries(TEMPLATES).map(([k, t]) => `<a class="btn ghost" href="${base}t=${k}"${k === on ? ' style="border-color:var(--ink)"' : ''}>${t.label}</a>`).join('')}<a class="btn ghost" href="${base}t="${on ? '' : ' style="border-color:var(--ink)"'}>Something else</a></div>`;

// One past call, closed: when, how long, how it ended. Open: what came of it and what was done with it, then the words of the call
// beside the log of what Envoy did (the call itself and every tool it used, by its own name, with what went in and what came back).
// The trail has the moment a tool started, the turn has its name: they are the same call when the input is the same.
function pastCall(c, { biz, errand, turns, trail, notes, open }) {
  const clock = (iso) => new Date(iso).toLocaleTimeString('en-US', { timeZone: biz.tz, hour: 'numeric', minute: '2-digit', second: '2-digit' });
  const ev = (iso, text, no = '') => [iso, `<div class="fx"><div class="row"><span class="pill">call</span><span class="fxt">${esc(text)}${no}</span><span class="fxw">${clock(iso)}</span></div></div>`];
  const started = trail.filter((e) => e.kind === 'tool'), words = turns.filter((t) => t.role !== 'tool' && /[\p{L}\p{N}]/u.test(t.text) && !WAITING.test(t.text.trim()));
  const tools = turns.filter((t) => t.role === 'tool').map((t) => {
    let d = {}; try { d = JSON.parse(t.data || '{}'); } catch { /* raw */ }
    const i = started.findIndex((e) => e.data === JSON.stringify(d.args)), at = i < 0 ? t.at : started.splice(i, 1)[0].at, w = chip(t.text, d.args, d.result);
    return [at, fxHtml({ kind: 'tool', name: t.text, title: w.text, ok: w.ok, data: d.args, result: d.result, when: clock(at) })];
  });
  const log = [ev(c.started_at, `Called ${errand.number || errand.org}`), ...(c.answered_at ? [ev(c.answered_at, 'Picked up')] : []), ...tools, ...(c.ended_at ? [ev(c.ended_at, c.answered_at ? 'Call ended' : 'Ended without an answer')] : [])]
    .sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).map((r) => r[1]).join('');
  const after = trail.filter((e) => e.kind !== 'tool'), mailed = after.some((e) => e.kind === 'email' && e.ok && /"result":true/.test(e.data || ''));
  const s = c.answered_at && c.ended_at ? Math.max(0, Math.round((Date.parse(c.ended_at) - Date.parse(c.answered_at)) / 1000)) : 0;
  return `<details class="item"${open ? ' open' : ''}><summary><span class="row"><span class="t">${esc(short(c.started_at, biz.tz))}</span>${s ? `<span class="small muted">${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min</span>` : ''}<span class="small muted">${tools.length} action${tools.length === 1 ? '' : 's'}</span></span>${c.outcome ? status(c.outcome) : pill('No result')}</summary><div class="in">
${c.summary ? `<p dir="auto" style="margin:0;white-space:pre-wrap">${esc(c.summary)}</p>` : ''}${kv(notes)}${c.next_step && !/^nothing\.?$/i.test(c.next_step) ? `<p style="margin:14px 0 0"><span class="micro">Next</span><br><span dir="auto">${esc(c.next_step)}</span></p>` : ''}
${c.outcome ? `<div class="sech" style="margin-top:22px">What was done with it</div>${after.map((e) => fxHtml({ ...e, when: clock(e.at) })).join('')}${mailed ? '' : `<div class="fx"><div class="row"><span class="pill warm">Not emailed</span><span class="fxt">${biz.results_to ? '' : `There was no address to send the result to. <a href="/b/${biz.id}/setup?step=2">Add one</a>`}</span>${biz.results_to ? `<form method="post" action="/b/${biz.id}/e/${errand.id}/after" style="margin:0"><input type="hidden" name="call" value="${esc(c.id)}"><button class="ghost" name="do" value="email">Email it to ${esc(biz.results_to)}</button></form>` : ''}</div></div>`}` : ''}
<div class="callcols"><div><div class="sech">Transcript</div>${words.length ? `<div class="words">${words.map((t) => `<div class="${t.role === 'line' ? 'them' : 'us'}"><span class="micro">${esc(t.role === 'line' ? errand.org : biz.rep_name)} · ${clock(t.at)}</span><div class="msg ${t.role === 'line' ? 'envoy' : 'line'}" dir="auto">${esc(t.text)}</div></div>`).join('')}</div>` : '<div class="none">Nothing was said on this call.</div>'}</div>
<div><div class="sech">Log and actions</div>${log}</div></div></div></details>`;
}

// a moment as a date and time field wants it, on the office's clock
const local = (iso, tz) => { if (!iso) return ''; const p = parts(new Date(iso), tz); return `${p.date}T${p.time}`; };
// One suggested errand. Closed: its title, when, why, and Approve. Open: where it comes from, and everything about it to change first.
// act: where its answer goes (the office's page, or the address of the email).
export function suggestion(n, biz, { act = `/b/${biz.id}/next/${n.id}`, open = false } = {}) {
  const f = `n-${esc(n.id)}`, task = n.kind === 'task', when = n.at ? short(n.at, biz.tz) : task ? '' : 'When you press Call', quote = (n.call_said || '').slice(0, 260);
  return `<details class="item next"${open ? ' open' : ''}><summary><span class="nx"><span class="t" dir="auto">${esc(n.title)}</span><span class="small muted" dir="auto">${esc([task ? 'For you to do' : n.org ? `Call ${n.org}` : 'A call', when].filter(Boolean).join(' · '))}${n.why ? ` · ${esc(n.why)}` : ''}</span></span>
<span class="row nb"><button form="${f}">${task ? 'Done' : 'Approve'}</button><button form="${f}" class="ghost" formaction="${act}/no" formnovalidate>Dismiss</button></span></summary><div class="in">
${n.from_title || n.call_summary || quote ? `<div class="ctx"><p class="micro" style="margin:0 0 6px">Where it comes from</p>${n.from_title ? `<p style="margin:0"><a href="/b/${biz.id}/e/${esc(n.errand_id)}">${esc(n.from_title)}</a>${n.call_started ? `, the call of ${esc(short(n.call_started, biz.tz))}` : ''}</p>` : ''}${n.call_summary ? `<p style="margin:6px 0 0" dir="auto">${esc(n.call_summary)}</p>` : ''}${quote ? `<p class="muted" style="margin:6px 0 0" dir="auto">"${esc(quote)}${n.call_said.length > 260 ? '…' : ''}"</p>` : ''}</div>` : ''}
<form method="post" action="${act}/yes" id="${f}" style="margin:0">${task ? '' : `<label>What to ask</label><textarea name="goal" rows="2" required maxlength="1500" dir="auto" style="min-height:0">${esc(n.goal)}</textarea>
<label>Context <span class="muted">what Envoy knows and may say on this call. What came of the last call goes along by itself</span></label><textarea name="details" rows="5" maxlength="6000" dir="auto" style="min-height:0">${esc(n.details)}</textarea>
<div class="two"><div><label>Their number</label><input type="tel" name="number" value="${esc(n.number)}" maxlength="40" placeholder="+1 800 555 0199"></div><div><label>When <span class="muted">empty: when you press Call</span></label><input type="datetime-local" name="at" value="${local(n.at, biz.tz)}"></div></div>
<div class="row" style="margin-top:14px"><button>Approve with these</button></div>`}</form></div></details>`;
}
// the section on the office's page: the switch, and what waits
const MODES = [['ask', 'Ask me first'], ['auto', 'Do them by itself']];
const suggested = (biz, next) => `<div class="row spread" id="suggested" style="margin:32px 0 10px;scroll-margin-top:76px"><span class="sech" style="margin:0">Suggested errands</span><form method="post" action="/b/${biz.id}/next/mode" class="seg" aria-label="What happens with a suggested errand">${MODES.map(([k, l]) => `<button name="mode" value="${k}"${(biz.next_mode || 'ask') === k ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'}${k === 'auto' && biz.next_mode !== 'auto' && next.some((n) => n.kind === 'call') ? ` onclick="return confirm('Envoy makes suggested calls by itself from now on. That is also a yes to the ${next.filter((n) => n.kind === 'call').length} waiting here.')"` : ''}>${l}</button>`).join('')}</form></div>
<p class="small muted" style="margin:0 0 10px">${biz.next_mode === 'auto' ? `When a call leaves something open, ${esc(biz.rep_name)} plans the next one by itself and tells you in the result's email. Between 9:00 and 21:00, two in a row at the most, then it asks.` : `When a call leaves something open, ${esc(biz.rep_name)} suggests the next step here and in the result's email. Nobody is called without your yes.`}</p>
${next.length ? next.map((n) => suggestion(n, biz)).join('') : '<div class="none">Nothing waits.</div>'}`;

export function overviewPage({ user, biz, errands, asks, msg, bad, line, next = [] }) {
  const wait = errands.filter((e) => e.status === 'needs_you');
  const body = `<div class="row spread"><div><h1>${esc(biz.name || 'Your office')}</h1><div class="row" style="margin-top:8px">${pill(`Reports to ${biz.results_to || 'nobody yet'}`, biz.results_to ? 'good' : 'warm')}${line ? pill('Phone line connected', 'good') : pill('No phone line yet: rehearsals only', 'warm')}</div></div>
<a class="btn" href="/b/${biz.id}/new">New errand</a></div>
${msg ? `<div class="note ${bad ? 'bad' : 'ok'}">${esc(msg)}</div>` : ''}
${biz.step <= 3 ? `<div class="note warm">Setup is not finished. <a href="/b/${biz.id}/setup?step=${biz.step}">Continue where you stopped</a></div>` : ''}
<div class="stats"><div class="stat"><span class="micro">Errands</span><b>${errands.length}</b></div><div class="stat"><span class="micro">Waiting for you</span><b>${wait.length + asks.length + next.length}</b></div><div class="stat"><span class="micro">Complete</span><b>${errands.filter((e) => e.status === 'done').length}</b></div></div>
${biz.step > 3 ? suggested(biz, next) : ''}
${asks.length || wait.length ? `<div class="sech">Waiting for you</div>
${asks.map((a) => `<div class="ask"><span class="micro">${esc(a.title || a.org)} · they asked for something that is not in the errand</span><b style="display:block;margin-top:4px">${esc(a.question)}</b><form method="post" action="/b/${biz.id}/e/${a.errand_id}/answer"><input type="hidden" name="ask_id" value="${a.id}"><input type="hidden" name="back" value="home"><input type="text" name="answer" required maxlength="600" placeholder="Your answer. Envoy has it on the next call."><button>Answer</button></form></div>`).join('')}
${wait.map((e) => `<a class="card" style="display:block;text-decoration:none" href="/b/${biz.id}/e/${e.id}"><div class="row spread"><span class="t">${esc(e.title || e.org)}</span>${status(e.status)}</div><p style="margin:8px 0 0">${esc(e.next_step || e.summary)}</p></a>`).join('')}` : ''}
<div class="sech">Errands</div>
${errands.length ? errands.map((e) => `<a class="card" style="display:block;text-decoration:none" href="/b/${biz.id}/e/${e.id}"><div class="row spread"><span><span class="t">${esc(e.title || e.org)}</span> <span class="small muted">${esc(e.org)}${e.number ? ` · ${esc(e.number)}` : ''}</span></span><span class="row"><span class="small muted">${esc(short(e.updated_at, biz.tz))}</span>${e.call_at ? pill(`Calls ${short(e.call_at, biz.tz)}`, 'good') : status(e.status)}</span></div>${e.summary ? `<p class="small muted" style="margin:8px 0 0">${esc(e.summary.slice(0, 200))}${e.summary.length > 200 ? '…' : ''}</p>` : ''}</a>`).join('') : `<div class="none">No errands yet. <a href="/b/${biz.id}/new">Write the first one</a>: who to call, what to get done, what to bring back.</div>`}`;
  return shell({ title: biz.name || 'Errands', user, biz, on: 'Errands', body });
}

export function newErrandPage({ user, biz, template = '', msg, bad, draft }) {
  const e = draft || TEMPLATES[template] || {};
  const body = `<h1>A new errand</h1><p class="lead">One call ${esc(biz.rep_name)} makes for you. Say who to call, what to get done and what it may tell them. Start from a common one or from an empty page.</p>
${templateRow(`/b/${biz.id}/new?`, draft ? null : template)}
${msg ? `<div class="note ${bad ? 'bad' : 'ok'}">${esc(msg)}</div>` : ''}
<div class="card">${errandForm(e, { action: `/b/${biz.id}/new`, button: 'Save the errand' })}</div>`;
  return shell({ title: 'New errand', user, biz, on: 'Errands', body, narrow: true });
}

// One errand: its status, the Call button, what waits for an answer, its past calls (the newest is open), and the errand itself.
export function errandPage({ user, biz, errand, next = [], calls, turns, trail, notes, asks, msg, bad, line, live }) {
  const by = Map.groupBy(turns, (t) => t.call_id), fx = Map.groupBy(trail, (e) => e.call_id), nby = Map.groupBy(notes, (n) => n.call_id), home = `/b/${biz.id}/e/${errand.id}`;
  const shown = live ? 'calling' : errand.status === 'calling' ? 'ready' : errand.status;
  const past = calls.filter((c) => !live || c.id !== live.id), open = asks.filter((a) => !a.answer);
  const org = esc(errand.org);
  const call = !line ? `<button disabled>Call ${org}</button><span class="small muted">No phone is connected. <a href="/b/${biz.id}/setup?step=3">Connect one in Settings</a>, then this button calls.</span>`
    : !errand.number ? `<button disabled>Call ${org}</button><span class="small muted">Add their number to the errand first.</span>`
      : `<form method="post" action="${home}/call" style="margin:0" onsubmit="return confirm('Call ${org.replace(/'/g, '')} at ${esc(errand.number)} now?')"><button>${past.length ? 'Call again' : `Call ${org} now`}</button></form><span class="small muted">One call, up to ${errand.max_wait} minutes with the hold.</span>`;
  const later = !errand.number || live ? '' : errand.call_at ? `<div class="note ok" style="margin:14px 0 0"><div class="row spread"><span>Envoy calls ${org} by itself: <b>${esc(short(errand.call_at, biz.tz))}</b></span><form method="post" action="${home}/later" style="margin:0"><input type="hidden" name="do" value="off"><button class="ghost">Do not call</button></form></div></div>`
    : `<form method="post" action="${home}/later" class="row" style="margin:12px 0 0"><span class="small muted">Or later, by itself:</span><input type="datetime-local" name="at" required aria-label="When to call" style="width:auto"><button class="ghost">Set the time</button></form>`;
  const body = `<div class="row spread"><div><h1>${esc(errand.title || errand.org)}</h1><div class="row" style="margin-top:8px">${status(shown)}<span>${org}</span>${errand.number ? `<span class="small muted">${esc(errand.number)}</span>` : pill('No number yet', 'warm')}</div></div></div>
${msg ? `<div class="note ${bad ? 'bad' : 'ok'}">${esc(msg)}</div>` : ''}
${live ? `<div class="sech">The call, as it happens</div><div class="card" id="live" data-biz="${esc(biz.id)}" data-errand="${esc(errand.id)}" data-call="${esc(live.id)}"><div class="row spread"><span class="micro">${esc(biz.rep_name)} is on the phone with ${org}</span><span class="pill warm" id="livestate">Dialing</span></div><div class="chat" id="livechat" aria-live="polite"></div>
<div class="ask" id="liveask" style="display:none"><span class="micro">They asked for something that is not in the errand</span><b style="display:block;margin-top:4px"></b><form><input type="hidden" name="ask_id"><input type="text" name="answer" required maxlength="600" placeholder="Your answer. Envoy waits about a minute."><button>Answer</button></form></div></div>` : `<div class="row" style="margin:18px 0 0">${call}</div>${later}`}
${!live && open.length ? `<div class="sech">They asked, the errand did not say</div>${open.map((a) => `<div class="ask"><b>${esc(a.question)}</b><form method="post" action="${home}/answer"><input type="hidden" name="ask_id" value="${a.id}"><input type="text" name="answer" required maxlength="600" placeholder="Your answer. Envoy has it on the next call."><button>Answer</button></form></div>`).join('')}` : ''}
${next.length ? `<div class="sech">Suggested errands</div>${next.map((n) => suggestion(n, biz)).join('')}` : ''}
<div class="sech">Past calls</div>
${past.length ? past.map((c, i) => pastCall(c, { biz, errand, turns: by.get(c.id) || [], trail: fx.get(c.id) || [], notes: nby.get(c.id) || [], open: !live && i === 0 })).join('') : `<div class="none">${live ? 'This is the first one.' : 'Not called yet.'}</div>`}
<div class="sech">The errand</div>
<details class="item"${bad ? ' open' : ''}><summary><span><span class="t">${esc((errand.goal || errand.title || '').slice(0, 110))}${(errand.goal || '').length > 110 ? '…' : ''}</span></span><span class="micro">Change</span></summary><div class="in">${errandForm(errand, { action: home, button: 'Save' })}</div></details>
<details class="how" style="margin-top:28px"><summary class="muted small">Delete this errand</summary><form method="post" action="${home}/delete" onsubmit="return confirm('Delete this errand with its calls and what they brought back? This cannot be undone.')"><p class="small muted">Removes the errand, its calls, their words and what they brought back.</p><button class="ghost">Delete it</button></form></details>`;
  return shell({ title: errand.title || errand.org, user, biz, on: 'Errands', body, script: live ? liveScript : '' });
}

export function listPage({ user, list }) {
  const body = `<div class="row spread"><h1>Offices</h1>${user.operator ? post('/app/new', 'Add an office', '') : ''}</div>
${list.map((b) => `<a class="card" style="display:block;text-decoration:none" href="/b/${b.id}${b.step <= 3 ? `/setup?step=${b.step}` : ''}"><div class="row spread"><span><span class="t">${esc(b.name || 'New office')}</span> <span class="small muted">${esc(b.owner_email || '')}</span></span><span class="row">${b.step <= 3 ? pill(`Setup ${b.step} of 3`, 'warm') : pill(`${b.errands} errands`)}${b.waiting ? pill(`${b.waiting} need you`, 'hot') : ''}</span></div></a>`).join('')}`;
  return shell({ title: 'Offices', user, body });
}

// /next/<token>: the button of a result's email. One suggestion, open, with its yes and no
export const answerPage = (biz, n, { msg } = {}) => shell({ title: n.title, user: null, narrow: true, body: `<h1>Suggested errand</h1><p class="lead">${esc(biz.rep_name)} suggests this after a call for ${esc(biz.name)}. ${n.kind === 'task' ? 'It is for you to do.' : 'Nobody is called without your yes.'}</p>${msg ? `<div class="note bad">${esc(msg)}</div>` : ''}${suggestion(n, biz, { act: `/next/${n.token}`, open: true })}` });

// a small page with one message: check your email, link expired, address confirmed
export const notePage = ({ title, text, link, user = null }) => shell({ title, user, narrow: true, body: `<h1>${esc(title)}</h1><p class="lead">${esc(text)}</p>${link ? `<a class="btn" href="${esc(link.url)}">${esc(link.label)}</a>` : ''}` });

// /start: the install key. The installer opens /start#key=<key>: the page takes the key from behind the #, posts it and wipes the address.
export const startPage = (error) => shell({ title: 'Open your Envoy', user: null, narrow: true, body: `<h1>Open your Envoy</h1><p class="lead">This door is for whoever installed it. The key is in the file <code>.key</code> of the install folder; <code>npm run setup -- --login</code> opens this page with it.</p>
${error ? `<div class="note bad">${esc(error)}</div>` : ''}<form method="post" action="/start" class="card" id="keyform"><label>Install key</label><input type="password" name="key" id="key" required autocomplete="off" style="width:100%;font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink)"><div style="margin-top:14px"><button>Open</button></div></form>
<p class="small muted">The owner of an office signs in <a href="/signin">with a link by email</a>.</p>`,
  script: "var k=new URLSearchParams(location.hash.slice(1)).get('key');if(k){history.replaceState(null,'',location.pathname);document.getElementById('key').value=k;document.getElementById('keyform').submit()}" });

// /signin: an office's owner asks for a link by email
export const signinPage = (msg) => shell({ title: 'Sign in', user: null, narrow: true, body: `<h1>Sign in</h1><p class="lead">We email you a link. No password.</p>
${msg ? '<div class="note bad">That is not an email address.</div>' : ''}<form method="post" action="/login" class="card"><label>Your email</label><input type="email" name="email" required autocomplete="email" autofocus><div style="margin-top:14px"><button>Email me the link</button></div></form>
<p class="small muted">You installed this Envoy? <a href="/start">Open it with your install key</a>.</p>` });
