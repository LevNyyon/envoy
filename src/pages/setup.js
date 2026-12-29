// Onboarding, three steps, one screen each: the office Envoy calls for, the email its answers go to, the first errand.
// Afterwards it is called Settings, five screens: the office, the email, the phone line, the voice (pick it and talk to it), the calendar and the
// address its calls may use. Whoever runs the install has one more: OpenAI, its key and what is left of it. Each is one form; index.js saves it and
// comes back here with the next step (or the same one and a message).
// Every screen is drawn the way the phone guide at /phone is. Left, one card: where you are, the title, why, the numbered things
// to do, the checks the page ticks by itself, "You should now see", one main button. Right: a computer or a phone that acts the
// step out (src/lib/stage.js plays the scenes of setup-scenes.js). Nothing is folded away: a setting is a visible part of a step,
// and help is one short visible line.
import { esc, shell, pill, lineState, APP_SOURCE } from '../lib/ui.js';
import { TEMPLATES, errandForm, templateRow } from './app.js';
import { rehearseWidget, rehearseScript } from './try.js';
import { qrSvg } from '../lib/qr.js';
import { stage, stageScript, STAGE_CSS } from '../lib/stage.js';
import { scenes } from './setup-scenes.js';

export { lineState }; // it lives in ui.js, where the header reads it too
const ago = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };

// "Connect a phone" is a screen of its own with nothing else on it: the square, one line, the wait (no distractions while
// connecting). The code is in the square and nowhere else, and shows this once.
function connectPhone(biz, lineCode) {
  const id = esc(biz.id), back = `/b/${id}/setup?step=3`;
  return `<div style="text-align:center"><h1>Connect a phone</h1>
<div id="linewait"><p class="lead" style="margin:0 auto 24px">In the Phone Line app tap <b>Connect Envoy</b> and point the phone at this square.</p>
${qrSvg(`${lineCode.split('/api/b/')[0]}/phone/link#${encodeURIComponent(lineCode)}`, { size: 280 })}
<div class="row" style="justify-content:center;margin-top:18px">${pill('Waiting for the phone', 'warm')}</div>
<p class="small muted" style="margin:28px 0 0"><a class="muted" href="${back}">Not now, back to Settings</a></p></div>
<div id="linedone" hidden><div class="row" style="justify-content:center;margin:8px 0 24px">${pill('Connected', 'good')}<span class="t" id="linedev"></span></div><a class="btn" href="${back}">Done</a></div></div>
<script>const t=setInterval(async()=>{try{const r=await(await fetch('/api/b/${id}/line')).json();if(!r.connected)return;clearInterval(t);document.getElementById('linedev').textContent=r.device||'Android phone';document.getElementById('linewait').hidden=true;document.getElementById('linedone').hidden=false}catch{}},3000)</script>`;
}

export const STEPS = ['Your office', 'Email', 'First errand'];
const SETTINGS = ['Your office', 'Email', 'Phone line', 'Voice', 'Calendar and sending', 'OpenAI']; // what Setup becomes once the three steps are done: Settings
const KINDS = ['Small business', 'Home services', 'Shop or restaurant', 'Property management', 'Law or accounting office', 'Medical or dental practice', 'Therapy or wellness', 'Pharmacy', 'Household', 'Other'];
const ZONES = [['America/New_York', 'Eastern'], ['America/Chicago', 'Central'], ['America/Denver', 'Mountain'], ['America/Phoenix', 'Arizona'], ['America/Los_Angeles', 'Pacific'], ['America/Anchorage', 'Alaska'], ['Pacific/Honolulu', 'Hawaii'], ['America/Toronto', 'Toronto'], ['Europe/London', 'London'], ['Europe/Berlin', 'Central Europe'], ['Asia/Jerusalem', 'Israel'], ['Australia/Sydney', 'Sydney']];
const field = (label, name, value, extra = '') => `<label>${label}</label><input type="text" name="${name}" value="${esc(value)}" ${extra}>`;

// The look of a step. The class names are AI Rep's too (.g, .gdots, .acts, .ticks, .see): keep the two alike.
const GUIDE = `.g{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:32px;align-items:start}.g .card{border-radius:12px;padding:26px 28px 22px}.g h1{font-size:26px;margin:8px 0}.g .lead{margin:0 0 18px}
.gdots{display:flex;gap:6px;margin:0 0 18px;padding:0;list-style:none}.gdots li{width:30px;height:30px;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--mute);font:500 12px 'JetBrains Mono',ui-monospace,monospace;display:grid;place-items:center}
.gdots a{color:inherit;text-decoration:none;width:100%;height:100%;display:grid;place-items:center}.gdots .done{background:var(--greenbg);border-color:transparent;color:var(--greentext)}.gdots .now{background:var(--ink);border-color:var(--ink);color:var(--paper)}
.acts{margin:0 0 18px;padding:0;list-style:none;counter-reset:a;display:grid;gap:14px}.acts>li{counter-increment:a;display:grid;grid-template-columns:26px minmax(0,1fr);gap:10px;align-items:start}
.acts>li::before{content:counter(a);font:500 12px 'JetBrains Mono',ui-monospace,monospace;width:26px;height:26px;border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;color:var(--mute)}.acts label{margin:3px 0 6px}.acts p{margin:3px 0 0}
.ticks{margin:18px 0 14px;padding:0;list-style:none;display:grid;gap:6px;font-size:14px}.ticks li{display:grid;grid-template-columns:20px 1fr;gap:8px;align-items:center;color:var(--mute)}
.ticks li::before{content:'';width:16px;height:16px;border-radius:50%;border:1.5px solid var(--line);font-size:11px;line-height:1;display:grid;place-items:center}.ticks li.yes{color:var(--ink)}.ticks li.yes::before{content:'\\2713';border-color:var(--green);background:var(--green);color:#fff}
.see{border-left:3px solid var(--line);background:var(--paper);border-radius:0 10px 10px 0;padding:12px 16px;margin:0 0 20px}.see.on{border-left-color:var(--green);background:var(--greenbg)}.see div{margin-top:4px}
.hint{font-size:13px;color:var(--mute);margin:16px 0 0}
@media (max-width:860px){.g{grid-template-columns:minmax(0,1fr)}.g .card{padding:20px 18px}}`;
const head = (biz, n, title, why) => `<p class="micro">${biz.step > 3 ? `Settings / ${SETTINGS[n - 1]}` : `Step ${n} of ${STEPS.length} / ${STEPS[n - 1]}`}</p><h1>${title}</h1><p class="lead">${why}</p>`;
const acts = (list) => `<ol class="acts">${list.map((a) => `<li><div>${a}</div></li>`).join('')}</ol>`;
// a check the page ticks by itself from what is typed: [field, rule, label, needed to go on]
const ticks = (list, extra = '') => `<ul class="ticks">${list.map(([name, rule, label, need]) => `<li data-tick="${name}" data-rule="${rule}"${need ? ' data-need="1"' : ''}><span>${label}${need ? '' : ' <span class="muted small">optional</span>'}</span></li>`).join('')}${extra}</ul>`;
// on: it is true already (the server checked). live: it turns true on the screen once the needed checks are ticked
const see = (html, on = false, live = false) => `<div class="see${on ? ' on' : ''}"${live ? ' data-live="1"' : ''}><p class="micro">You should now see</p><div>${html}</div></div>`;

// The operator's part of the phone line screen: see which phone dials, connect one from scratch, disconnect it.
function androidLine(biz) {
  const s = lineState(biz), id = esc(biz.id);
  const act = (what, label, cls = 'ghost') => `<form method="post" action="/b/${id}/line/code" style="display:inline"><input type="hidden" name="do" value="${what}"><button class="${cls}">${label}</button></form>`;
  const phone = `<span class="t">${esc(s.device || 'Android phone')}</span>${s.android ? `<span class="small muted">Android ${esc(s.android)}</span>` : ''}`;
  if (s.connected) return `${see(`<div class="row">${pill('Connected', 'good')}${phone}</div>Press Call on an errand and this phone dials it: ${esc(biz.rep_name)} talks through it. Last heard from it ${ago(s.seen_at)}.`, true)}
<div class="row">${act('new', 'Connect another phone')}${act('off', 'Disconnect')}</div>`;
  if (s.code && s.seen_at) return `<div class="row">${pill('Not there', 'warm')}${phone}</div>
<p style="margin:10px 0 16px">Last heard from it ${ago(s.seen_at)}. Is the phone on, with the Phone Line app open? It comes back by itself when it is.</p>
<div class="row">${act('new', 'Connect it again')}${act('off', 'Disconnect')}</div>`;
  if (s.code) return `<div class="row">${pill('Waiting for the phone', 'warm')}</div>
<p style="margin:10px 0 16px">A square was made and no phone has checked in with it yet. A square shows once: make a new one if it is gone.</p>
<div class="row">${act('new', 'Make a new one', '')}${act('off', 'Cancel')}</div>`;
  return `${acts(['<p>Put a SIM card that can make calls into a spare Android phone, and open the <b>Phone Line</b> app on it. No app yet? On the phone, open <a href="' + APP_SOURCE + '">its page on GitHub</a>: download it there, and the steps are next to it.</p>', '<p>Here, press <b>Connect a phone</b>. A square fills the page.</p>', '<p>In the app tap <b>Connect Envoy</b> and point the phone at the square.</p>'])}
${see('Here and on the phone: <b>Connected</b>, with the name of the phone.')}
<div class="row">${act('new', 'Connect a phone', '')}</div>
<p class="hint">This way is new. Make the first call to your own mobile.</p>`;
}

const STEP = {
  1: (biz, { user }) => { const done = biz.step > 3, id = esc(biz.id); return { scene: 'office', left: `<form method="post" action="/b/${id}/setup/1" class="card" data-guide>
${head(biz, 1, done ? 'Your office' : 'Who does Envoy call for?', 'On every call it says who it calls for, and gives these details when the other side asks for them.')}
${acts([field('Type the name of the office or business', 'name', biz.name, 'required maxlength="120" placeholder="Bright Pipe Plumbing" autofocus'),
    `<label>Choose what kind of office it is</label><select name="kind">${[...new Set([...(biz.kind && !KINDS.includes(biz.kind) ? [biz.kind] : []), ...KINDS])].map((k) => `<option${k === biz.kind ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select>`,
    `<label>Type the number they can call you back on</label><input type="tel" name="phone" value="${esc(biz.phone)}" placeholder="+1 518 555 0142">`,
    `<label>Write the numbers every line asks for, one per line <span class="muted">an account number, a tax ID. It says one only when asked for it</span></label><textarea name="about" maxlength="1500" placeholder="Tax ID: 14-0000000&#10;Account holder: Sam Ortiz&#10;Office manager: Dana Whitfield">${esc(biz.about)}</textarea>`,
    `${field("Check the assistant's name", 'rep_name', biz.rep_name, 'maxlength="30"')}<label class="check" style="margin-top:10px"><input type="checkbox" name="announce_ai"${biz.announce_ai ? ' checked' : ''}> Say that it is an AI assistant when it introduces itself</label>
<p class="small muted" style="margin:4px 0 0">Either way, somebody who asks whether they are talking to a person is told it is an AI assistant. It never says it is a person.</p>`,
    ...(done ? [field('The address of the office <span class="muted">optional</span>', 'address', biz.address, 'maxlength="200"'),
      `<label>The time zone</label><select name="tz">${[...(ZONES.some(([z]) => z === biz.tz) ? [] : [[biz.tz, biz.tz]]), ...ZONES].map(([z, l]) => `<option value="${z}"${z === biz.tz ? ' selected' : ''}>${esc(l)} (${z})</option>`).join('')}</select>`,
      `<label>Always or never <span class="muted">optional. In your own words, for every call</span></label><textarea name="notes" maxlength="2000" placeholder="Never agree to a new plan or a new charge. Always ask for a reference number.">${esc(biz.notes)}</textarea>`] : [])])}
${done ? '' : `<input type="hidden" name="tz" id="tz" value="${esc(biz.tz)}" data-auto="${biz.step <= 1 ? 1 : 0}"><input type="hidden" name="address" value="${esc(biz.address)}"><input type="hidden" name="notes" value="${esc(biz.notes)}">`}
${ticks([['name', 'text', 'A name it can say on the call', 1], ['phone', 'phone', 'A number they can call back'], ['about', 'text', 'Details for when they ask']])}
${see(done ? 'A green "Saved" line at the top of this page.' : 'The next step: where the answers go.')}
<div class="row"><button data-ok>${done ? 'Save' : 'Continue'}</button></div>
${done ? '' : '<p class="hint">All of this can be changed later, under Settings.</p>'}</form>
${done && user.operator ? '<form method="post" action="/app/new" style="margin-top:28px"><button class="link">Add another office</button> <span class="small muted">this Envoy can make the calls of several</span></form>' : ''}
${done ? `<form method="post" action="/b/${id}/delete" style="margin-top:${user.operator ? 10 : 28}px" onsubmit="return confirm('Delete this office with its errands, calls and what they brought back? This cannot be undone.')"><button class="link">Delete this office</button> <span class="small muted">with its errands, its calls and what they brought back</span></form>` : ''}` }; },

  2: (biz, { user, sent }) => {
    const done = biz.step > 3, test = user.operator && !done, arrived = Boolean(test && sent && biz.notify_email), id = esc(biz.id);
    const subject = `Test: Envoy reports the calls of ${esc(biz.name || 'your office')} here`;
    return { scene: 'email', left: `<form method="post" action="/b/${id}/setup/2" class="card" data-guide>
${head(biz, 2, 'Where do the answers go?', 'When a call is over you get what it brought back by email: the numbers, the names, the next step. A question from the middle of a call comes here too.')}
${biz.notify_pending ? `<div class="note warm">Waiting for ${esc(biz.notify_pending)} to confirm with the link we sent there. Until then results go to ${esc(biz.results_to || 'nobody')}.</div>` : ''}
${acts([`<label>Type the email address for the results</label><input type="email" name="notify_email" value="${esc(biz.notify_pending || biz.notify_email || (user.operator ? '' : user.email))}" required placeholder="office@yourcompany.com" autofocus>`,
    ...(user.operator ? [`<label>Type who else may sign in to this office <span class="muted">optional. They get a sign in link by email and see only this office</span></label><input type="email" name="owner_email" value="${esc(biz.owner_email)}" placeholder="owner@yourcompany.com">`] : []),
    ...(test ? ['<p>Press <b>Send a test email</b>. Envoy sends one there right away.</p>', '<p>Open that inbox and find the email from <b>Envoy</b>. Then press <b>It arrived, continue</b>.</p>']
      : user.operator ? ['<p>Press <b>Save</b>. A test email goes there.</p>'] : [`<p>Press <b>${done ? 'Save' : 'Continue'}</b>. Your own sign in address works right away. Another address gets a link to confirm first.</p>`])])}
${ticks([['notify_email', 'email', 'An email address', 1]], test ? `<li${arrived ? ' class="yes"' : ''}><span>${arrived ? `Test email sent to ${esc(biz.notify_email)}` : 'Test email sent'}</span></li>` : '')}
${see(user.operator ? `In that inbox, an email from Envoy called <b>${subject}</b>.` : 'Your next call result in that inbox.', arrived)}
<div class="row">${arrived ? `<a class="btn" href="/b/${id}/setup?step=3">It arrived, continue</a><button class="ghost" data-ok data-wait="Sending it again">Send it again</button>`
    : `<button data-ok${user.operator ? ' data-wait="Sending the test email"' : ''}>${test ? 'Send a test email' : done ? 'Save' : 'Continue'}</button>`}</div>
<p class="hint">${user.operator ? `Not there? Look in spam, then fix the address above and send it again.${test && biz.step >= 3 ? ` Or <a href="/b/${id}/setup?step=3">go on without the test</a>: the address is saved.` : ''}` : 'Not there? Look in spam. Still nothing: ask whoever runs this Envoy.'}</p></form>` };
  },

  3: (biz, { template, draft }) => ({ scene: 'errand', left: `<div class="card">${head(biz, 3, 'The first errand', `One call ${esc(biz.rep_name)} makes for you. Nobody is called until you press Call.`)}
${acts([`<p style="margin-bottom:10px">Pick the kind of call closest to yours. It fills in a start.</p>${templateRow(`/b/${biz.id}/setup?step=3&`, draft ? null : template)}`,
    '<p>Fill in the errand below. Write everything the other side may ask for: Envoy says nothing that is not written here.</p>', '<p>Press <b>Save the errand</b>.</p>'])}
${errandForm(draft || TEMPLATES[template] || {}, { action: `/b/${biz.id}/new`, button: 'Save the errand', guide: true,
    before: ticks([['org', 'text', 'Who to call', 1], ['goal', 'text', 'What done looks like', 1], ['bring', 'text', 'What to bring back'], ['number', 'phone', 'A number it can dial']])
      + see('After the press: the page of your errand, with its <b>Call</b> button. Its calls will show there.') })}
<p class="hint">No number yet? Leave it empty and add it before the call.</p></div>` }),
};

// Setup's third screen once the steps are done: the phone line. The office's own Android phone first, the SIP trunk as the other way.
const phoneLine = (biz, { user, line }) => ({ scene: 'phone', left: `<div class="card">${head(biz, 3, 'The phone line', 'Real calls go out through a phone line. A spare Android phone with a SIM card is the simple one: no SIP trunk, no carrier account, no computer that stays on.')}
${user.operator ? androidLine(biz) : lineState(biz).connected || line ? see(`<div class="row">${pill('Connected', 'good')}</div>Every errand with a number has a Call button.`, true)
    : `<div class="row">${pill('Not connected', 'warm')}</div><p style="margin:10px 0 0">Whoever installed this Envoy connects the phone line. Until then you can talk to ${esc(biz.rep_name)} under Voice.</p>`}</div>
${user.operator ? `<div class="card" style="margin-top:12px"><p class="micro">The other way</p><div class="row" style="margin-top:8px"><span class="t">A SIP trunk</span>${line ? pill('Connected', 'good') : pill('Not connected')}</div>
<p style="margin:8px 0 0">${line ? 'This install dials out through its SIP trunk when no phone is connected above.' : 'A phone line from a carrier such as Telnyx or Twilio. In the install folder run <code>npm run setup -- --phone</code>: it asks for the trunk\'s address, its user name and password, and the number your calls come from. With a phone connected above, the Call button uses that phone.'}</p></div>` : ''}` });

// Settings, Voice: the voice of every call, and a talk with it before it calls anybody. It takes one errand to talk about.
const voicePage = (biz, { errands = [], errand }) => `<div class="card" style="margin-bottom:12px">${head(biz, 4, 'The voice', `Pick the voice ${esc(biz.rep_name)} calls with, and hear it: you play the other side, out loud. Nobody is called and nothing changes on the errand.`)}
${errand ? `<form method="get" action="/b/${esc(biz.id)}/setup" style="margin:0"><input type="hidden" name="step" value="4"><label>The errand you play</label><select name="e" onchange="this.form.submit()">${errands.map((e) => `<option value="${esc(e.id)}"${e.id === errand.id ? ' selected' : ''}>${esc(e.title || e.org)}</option>`).join('')}</select></form>` : `<a class="btn" href="/b/${esc(biz.id)}/new">Write an errand first</a>`}</div>${errand ? rehearseWidget(biz, errand) : ''}`;

// Settings, OpenAI: the key every call runs on. What OpenAI says about it is asked by the page itself (/api/openai), so the page is there
// at once. The money left on the account is not something OpenAI tells a key: the page links to where it shows.
function openaiPage(biz, { ai }) {
  const id = esc(biz.id), k = ai.key, u = ai.used;
  return { scene: 'openai', left: `<div class="card">${head(biz, 6, 'OpenAI', 'Every call listens, thinks and speaks with this key, and OpenAI bills what they use to its account.')}
<dl class="kv" style="margin:0 0 18px"><dt>The key</dt><dd>${k.ends ? `<code>sk-…${esc(k.ends)}</code> <span class="small muted">${k.from === 'app' ? `put in here ${ago(k.since)}` : 'from the installer'}</span>` : 'None yet'}</dd>
<dt>It works</dt><dd id="ai-ok">Asking OpenAI…</dd><dt>Tokens it can use</dt><dd id="ai-left">…</dd>
<dt>Money left</dt><dd><a href="https://platform.openai.com/settings/organization/billing/overview" target="_blank" rel="noopener">See it at OpenAI</a> <span class="small muted">OpenAI shows it only there</span></dd>
<dt>Envoy, last 30 days</dt><dd>${u.calls} call${u.calls === 1 ? '' : 's'}, ${u.rehearsals} rehearsal${u.rehearsals === 1 ? '' : 's'}, ${Math.round(u.minutes)} minutes of voice</dd>
<dt>Models</dt><dd><code>${esc(ai.live)}</code> speaks, <code>${esc(ai.brain)}</code> thinks</dd></dl>
<form method="post" action="/b/${id}/setup/6">
${acts(['<p>Open <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener"><b>API keys</b></a> at OpenAI and press <b>Create new secret key</b>.</p>', `<label>Paste the new key here <span class="muted">kept encrypted, never shown again</span></label><input type="password" name="key" required autocomplete="off" placeholder="sk-...">`, '<p>Press <b>Try it and save</b>. A key that does not work is not saved, and the old one stays.</p>'])}
<div class="row"><button data-wait="Trying it">Try it and save</button></div></form>${k.from === 'app' ? `<form method="post" action="/b/${id}/setup/6" style="margin-top:10px"><input type="hidden" name="do" value="back"><button class="ghost">Use the installer's key again</button></form>` : ''}</div>` };
}
function openaiClient() {
  const ok = document.getElementById('ai-ok'), left = document.getElementById('ai-left'), n = (x) => Number(x).toLocaleString('en-US');
  const pill = (cls, text, more) => { ok.innerHTML = '<span class="pill ' + cls + '"></span> <span class="small muted"></span>'; ok.firstChild.textContent = text; ok.lastChild.textContent = more || ''; };
  fetch('/api/openai').then((r) => r.json()).then((r) => {
    if (r.error) { pill('hot', r.reason === 'key' ? 'OpenAI does not know it' : 'No answer', r.reason === 'key' ? 'Make a new one below.' : r.error); left.textContent = 'Not known'; return; }
    if (!r.credit) pill('hot', 'Out of credit', 'Calls fail until you add some at OpenAI.');
    else if (r.missing.length) pill('warm', 'Works in part', 'It can not use ' + r.missing.join(' and ') + '.');
    else if (!r.ok) pill('warm', 'OpenAI said no', r.reason); else pill('good', 'Yes', '');
    left.textContent = r.tokens_left == null ? 'Not known' : n(r.tokens_left) + ' of ' + n(r.tokens_limit) + ' a minute';
  }).catch(() => { pill('warm', 'No answer', 'Load the page again.'); left.textContent = 'Not known'; });
}

// Settings, Calendar and sending: the two things of the owner's that a call may use. Two forms, each with its own button.
function officePage(biz, { user, proof, asOwn }) {
  const id = esc(biz.id), mine = esc(user.email || biz.results_to || ''), off = (what) => `<form method="post" action="/b/${id}/setup/5" style="display:inline"><input type="hidden" name="what" value="${what}"><input type="hidden" name="do" value="off"><button class="ghost">Turn it off</button></form>`;
  const rep = esc(biz.rep_name), guessed = /^https:\/\/calendar\.google\.com\/calendar\/ical\/[^/]+\/public\/basic\.ics$/.test(biz.cal_feed);
  return { scene: 'calendar', left: `<div class="card">${head(biz, 5, 'Your calendar', `On a call ${rep} sees which times are taken, and adds, moves or cancels what it put there itself. It sees busy or free, never what for.`)}
<form method="post" action="/b/${id}/setup/5" data-guide><input type="hidden" name="what" value="calendar">
${acts([`<label>Write the address of your calendar <span class="muted">for Google, the address you sign in with</span></label><input type="email" name="calendar" value="${esc(biz.cal_email || mine)}" required placeholder="you@yourcompany.com">`,
    `<label>Paste its iCal address <span class="muted">so it sees when you are busy. Leave it empty when a Google calendar shows its busy times to everybody</span></label><input type="text" name="feed" value="${esc(guessed ? '' : biz.cal_feed)}" autocomplete="off" placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"><p class="small muted">Google: Settings, your calendar, Integrate calendar, <b>Secret address in iCal format</b>. Outlook: Settings, Calendar, Shared calendars, Publish, the <b>ICS</b> link.</p>`,
    `<p>Press <b>${biz.cal_email ? 'Save' : 'Connect'}</b>.</p>`])}
${see(biz.cal_email ? `<div class="row">${pill('Connected', 'good')}<span class="t">${esc(biz.cal_email)}</span></div>${proof == null ? `It adds to this calendar. It can not see your busy times yet: paste the iCal address above.` : `It sees ${proof} busy time${proof === 1 ? '' : 's'} in the next seven days.`} What it adds arrives as an invite in your email.` : 'Here: <b>Connected</b>, and how many busy times it sees in the next seven days.', Boolean(biz.cal_email))}
<div class="row"><button data-wait="Reading your calendar">${biz.cal_email ? 'Save' : 'Connect'}</button></div></form>${biz.cal_email ? `<div style="margin-top:10px">${off('calendar')}</div>` : ''}</div>
<div class="card" style="margin-top:12px"><p class="micro">Settings / Sending email</p><h1>Email from your address</h1><p class="lead">When an errand says so, or somebody on the line asks for it in writing, ${rep} sends an email in your name. You get a copy of every one. It does not read your inbox.</p>
<form method="post" action="/b/${id}/setup/5"><input type="hidden" name="what" value="mail">
${acts([`<label>Write the address it sends from</label><input type="email" name="send_as" value="${esc(biz.mail_from || mine)}" required placeholder="you@yourcompany.com">`, `<p>Press <b>${biz.mail_from ? 'Save' : 'Turn it on'}</b>.</p>`])}
${see(biz.mail_from ? `<div class="row">${pill('On', 'good')}<span class="t">${esc(biz.mail_from)}</span></div>${asOwn ? 'Emails go out from this address.' : 'This install can not send as that address (it is on another domain), so emails go out from the address of your Envoy, in your name, and the answers come to you.'}` : 'Here: <b>On</b>, with the address.', Boolean(biz.mail_from))}
<div class="row"><button>${biz.mail_from ? 'Save' : 'Turn it on'}</button></div></form>${biz.mail_from ? `<div style="margin-top:10px">${off('mail')}</div>` : ''}</div>` };
}

function client() {
  // the browser's own time zone, the first time through
  const tz = document.getElementById('tz');
  if (tz && tz.dataset.auto === '1') { try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; if (z) tz.value = z; } catch (e) { /* keep the default */ } }
  // check by check: the page ticks what is filled in and opens the main button only when what is needed is there
  const f = document.querySelector('form[data-guide]'); if (!f) return;
  const RULE = { text: (v) => v.trim().length > 1, phone: (v) => v.replace(/\D/g, '').length >= 8 /* what dialable() in index.js takes */, email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) };
  const ok = f.querySelector('[data-ok]'), box = f.querySelector('.see');
  const check = () => {
    let all = true;
    for (const t of f.querySelectorAll('[data-tick]')) { const good = RULE[t.dataset.rule](f.elements[t.dataset.tick].value); t.classList.toggle('yes', good); if (!good && t.dataset.need) all = false; }
    if (ok) ok.disabled = !all; if (box && box.dataset.live) box.classList.toggle('on', all);
  };
  f.addEventListener('input', check); check();
  // a press that takes a moment says so
  f.addEventListener('submit', (e) => { const b = e.submitter; if (b && b.dataset.wait) { b.textContent = b.dataset.wait; setTimeout(() => { b.disabled = true; }, 0); } });
}

export function setupPage(biz, step, ctx) {
  if (ctx.lineCode) return shell({ title: 'Connect a phone', user: ctx.user, biz: null, narrow: true, body: connectPhone(biz, ctx.lineCode) });
  const done = biz.step > 3, names = done ? SETTINGS.slice(0, ctx.user.operator ? 6 : 5) : STEPS;
  // on the way in: dots (done, now, to come). Afterwards the five screens of settings by name
  const bar = done ? `<div class="steps">${names.map((s, i) => (i + 1 === step ? `<span class="on">${s}</span>` : `<a href="/b/${biz.id}/setup?step=${i + 1}" class="done">${s}</a>`)).join('')}</div>`
    : `<ol class="gdots">${names.map((s, i) => { const n = i + 1; return n === step ? `<li class="now" aria-current="step" title="${s}">${n}</li>` : n <= biz.step ? `<li${n < biz.step ? ' class="done"' : ''} title="${s}"><a href="/b/${biz.id}/setup?step=${n}" aria-label="${s}">${n < biz.step ? '✓' : n}</a></li>` : `<li title="${s}">${n}</li>`; }).join('')}</ol>`;
  const note = ctx.msg ? `<div class="note ${ctx.bad ? 'bad' : 'ok'}">${esc(ctx.msg)}</div>` : '';
  if (step === 4) return shell({ title: 'Settings: Voice', user: ctx.user, biz, on: 'Settings', body: `${bar}${note}${voicePage(biz, ctx)}`, script: ctx.errand ? rehearseScript : '' });
  const { left, scene } = (step === 6 ? openaiPage : step === 5 ? officePage : done && step === 3 ? phoneLine : STEP[step])(biz, ctx);
  return shell({ title: `${done ? 'Settings' : 'Setup'}: ${names[step - 1]}`, user: ctx.user, biz: done ? biz : null, on: 'Settings',
    body: `<style>${GUIDE}${STAGE_CSS}</style>${bar}${note}<div class="g"><div>${left}</div>${stage(scene, 'your Envoy')}</div>`,
    script: `(${client})();${step === 6 ? `(${openaiClient})();` : ''}${stageScript(scenes(biz, { operator: Boolean(ctx.user.operator), done }))}` });
}
