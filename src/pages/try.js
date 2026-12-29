// Where an owner hears Envoy before it calls (Settings, Voice) and follows a call while it is made (the errand's page).
// The rehearsal: you play the other side (the insurer, the support line), typed (the backend model alone, POST .../chat) or spoken
// (GPT-Live over WebRTC). Both run the same tools on the server as the phone call. The key never reaches the browser: the page
// sends its WebRTC offer to us, and the voice model's tool calls come back through the page to /voice/tool.
// The live view: a phone call as it happens, read from the saved lines every few seconds, with the box that answers a question.
import { esc } from '../lib/ui.js';
import { VOICES } from '../lib/agent.js';
import { fxHtml } from './actions.js';

// what a tool did, as one short line: used by the pages (server) and by the scripts below (browser)
export function chip(name, args, r) {
  args = args || {}; r = r || {};
  if (name === 'press_keys') return r.pressed ? { ok: true, text: 'pressed ' + r.keys } : { ok: false, text: 'no keys pressed' };
  if (name === 'note') return r.saved ? { ok: true, text: 'noted · ' + args.item + ': ' + args.value } : { ok: false, text: 'not noted' };
  if (name === 'ask_owner') return r.answered ? { ok: true, text: 'asked the office · ' + args.question + ' · ' + r.answer } : { ok: false, text: 'asked the office · ' + (args.question || '') + ' · no answer in time' };
  if (name === 'check_calendar') return r.looked ? { ok: true, text: args.date + ' · ' + (r.taken.length ? 'taken ' + r.taken.join(', ') : 'nothing on it') } : { ok: false, text: 'could not see the calendar' };
  if (name === 'add_to_calendar') return r.added ? { ok: true, text: 'on the calendar · ' + args.title + ' · ' + r.when + (r.invited && r.invited.length ? ' · invited ' + r.invited.join(', ') : '') } : { ok: false, text: 'not added · ' + String(r.reason).replace(/_/g, ' ') };
  if (name === 'move_on_calendar') return r.moved ? { ok: true, text: 'moved · ' + r.when } : { ok: false, text: 'not moved · ' + String(r.reason).replace(/_/g, ' ') };
  if (name === 'cancel_on_calendar') return r.canceled ? { ok: true, text: 'taken off the calendar · ' + r.title } : { ok: false, text: 'not taken off · ' + String(r.reason).replace(/_/g, ' ') };
  if (name === 'send_email') return r.sent ? { ok: true, text: 'emailed ' + r.to + ' · ' + args.subject } : { ok: false, text: 'no email sent · ' + String(r.reason).replace(/_/g, ' ') };
  if (name === 'suggest_follow_up') return r.suggested ? { ok: true, text: 'suggested · ' + args.title + (r.when ? ' · ' + r.when : '') } : { ok: false, text: 'nothing suggested · ' + String(r.reason).replace(/_/g, ' ') };
  if (name === 'finish') return r.finished ? { ok: true, text: 'finished · ' + String(r.outcome).replace(/_/g, ' ') } : { ok: false, text: 'not finished yet' + (r.missing ? ' · missing: ' + r.missing.join(', ') : '') };
  return { ok: false, text: name };
}

export function rehearseWidget(biz, errand) {
  const org = errand.org || 'the other side';
  const lines = [['A phone menu', `Thank you for calling ${org}. ${/provider/i.test(errand.menu || '') ? 'For members, press 1. For providers and offices, press 2.' : 'For sales, press 1. For support and billing, press 2.'} For all other calls, press 0.`],
    ['On hold', 'All of our representatives are busy. Your call is important to us. Please stay on the line.'],
    ['A person picks up', `${org}, this is Dana speaking. How can I help you?`]];
  return `<div class="trywrap"><div class="card" id="try" data-biz="${esc(biz.id)}" data-errand="${esc(errand.id)}" data-rep="${esc(biz.rep_name)}">
<div class="callbar"><button type="button" class="callbtn" id="talk"><i></i><span>Talk to ${esc(biz.rep_name)}</span></button>
<label class="voice">Voice <select id="voice" aria-label="Envoy's voice">${VOICES.map((v) => `<option${v === biz.voice ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
<span class="small muted" style="margin-left:auto">A rehearsal: nobody is called</span></div>
<div class="row spread" style="margin:0 0 8px"><span class="small muted" id="status">You are ${esc(org)}. Press the button, allow the microphone and pick up: say hello the way their line would. ${esc(biz.rep_name)} takes it from there.</span>
<span class="meters" id="meters" style="display:none"><span>You<span class="meter"><b id="m-you"></b></span></span><span>${esc(biz.rep_name)}<span class="meter"><b id="m-rep"></b></span></span></span></div>
<div class="chat" id="chat" aria-live="polite"></div>
<div class="tries" id="tries">${lines.map(([l, say]) => `<button type="button" class="ghost" data-say="${esc(say)}">${esc(l)}</button>`).join('')}</div>
<form class="say" id="sayform"><input type="text" id="say" placeholder="Or type what ${esc(org)} says" autocomplete="off"><button id="send" class="ghost">Send</button></form>
<div class="row spread" style="margin-top:8px"><span class="small muted">The voice you pick is the voice of the real calls too.</span><button type="button" class="link" id="again">Start over</button></div>
</div>
<aside class="card trail"><div class="row spread" style="margin-bottom:6px"><span class="micro">What ${esc(biz.rep_name)} did on this call</span><a class="small muted" href="/b/${esc(biz.id)}/actions">Actions</a></div>
<div id="trail"><div class="none">Nothing yet. Every action shows up here as it happens: keys pressed, what was written down, emails, and what was sent to your systems. Open a line to see the data. In a rehearsal nothing leaves.</div></div></aside></div>`;
}

function rehearseClient() {
  const $ = (id) => document.getElementById(id);
  const box = $('try'), api = '/api/b/' + box.dataset.biz + '/e/' + box.dataset.errand, chat = $('chat'), hint = $('say').placeholder, idle = $('status').textContent, label = $('talk').querySelector('span');
  let callId = null, opening = '', busy = false, pc = null, dc = null, stream = null, audio = null, pending = 0, lines = {}, spoke = 0, over = false, since = 0, clock = null, sound = null, seen = 0, shown = null, watch = null;
  const handled = new Set();

  const status = (t) => { $('status').textContent = t || ''; };
  const add = (role, text) => { const d = document.createElement('div'); d.className = 'msg ' + role; d.textContent = text; chat.appendChild(d); chat.scrollTop = chat.scrollHeight; return d; };
  const did = (name, args, result) => { const c = chip(name, args, result); const d = document.createElement('div'); d.className = 'did' + (c.ok ? '' : ' no'); d.textContent = (c.ok ? '✓ ' : '· ') + c.text; chat.appendChild(d); chat.scrollTop = chat.scrollHeight; return d; };
  const post = (path, body, raw) => fetch(api + path, { method: 'POST', headers: { 'content-type': raw ? 'application/sdp' : 'application/json' }, body: raw ? body : JSON.stringify(body) });
  const empty = () => { chat.innerHTML = ''; const d = document.createElement('div'); d.className = 'none'; d.textContent = 'You pick up the phone. Say or type what your line says first: a menu, hold music, or hello.'; chat.appendChild(d); };
  // the panel beside the call: every line of the call's trail, the newest at the bottom
  const trailBox = $('trail'), nothing = trailBox.innerHTML;
  async function seeTrail(id) {
    id = typeof id === 'string' ? id : callId; if (!id) return;
    if (id !== shown) { shown = id; seen = 0; trailBox.innerHTML = ''; }
    try {
      const j = await (await fetch('/api/b/' + box.dataset.biz + '/trail?call=' + id + '&after=' + seen)).json();
      for (const e of j.items || []) { if (id !== shown) return; seen = e.id; trailBox.insertAdjacentHTML('beforeend', fxHtml(e)); trailBox.parentNode.scrollTop = trailBox.parentNode.scrollHeight; }
    } catch (e) { /* the next look gets it */ }
  }
  const reset = () => { shown = null; trailBox.innerHTML = nothing; stopVoice(); callId = null; empty(); $('tries').style.display = ''; status(idle); };

  // ---- typing
  async function send(text) {
    text = String(text || '').trim();
    if (!text || busy || pc) return; // on a spoken rehearsal you speak: a typed line would be answered in writing only, not aloud
    busy = true; $('send').disabled = true;
    if (!callId) chat.innerHTML = '';
    add('line', text); const wait = add('envoy', '…');
    try {
      const j = await (await post('/chat', { call_id: callId, text })).json();
      wait.remove();
      if (j.error) add('envoy', j.error).style.color = 'var(--red)';
      else {
        callId = j.call_id; for (const t of j.tools || []) did(t.name, t.args, t.result); seeTrail(j.call_id);
        if (/^(\(?waiting\)?\.?\s*)+$/i.test(j.reply.trim())) { const d = did('', null, null); d.textContent = '· says nothing, waits'; } else if (j.reply.trim()) add('envoy', j.reply);
        if (j.over) { callId = null; status('Envoy ended the call and hung up. What you type next starts a new rehearsal.'); }
      }
    } catch (e) { wait.remove(); add('envoy', 'That did not go through. Try again.').style.color = 'var(--red)'; }
    busy = false; $('send').disabled = false; $('say').focus();
  }

  // ---- talking
  const log = (role, text) => { if (callId && text.trim()) post('/voice/lines', { call_id: callId, lines: [{ role, text }] }).catch(() => {}); };
  const flush = (role) => { if (lines[role]) log(role, lines[role].el.textContent); delete lines[role]; };
  // One bubble per stretch of speech of one side. What you said is written out a moment late, while Envoy already answers,
  // so each side keeps its own open bubble until it has been quiet for a moment.
  const heard = (role, delta) => {
    if (!delta) return;
    let l = lines[role];
    if (!l || Date.now() - l.at > 2500) { if (!delta.trim()) return; flush(role); l = lines[role] = { el: add(role, '') }; }
    l.el.textContent += (/[.!?]$/.test(l.el.textContent) && !/^\s/.test(delta) ? ' ' : '') + delta; l.at = Date.now(); chat.scrollTop = chat.scrollHeight;
  };
  // a bar that moves with a voice: proof that the microphone hears you and that Envoy is speaking
  function meter(src, bar) {
    try {
      sound = sound || new (window.AudioContext || window.webkitAudioContext)();
      const an = sound.createAnalyser(); an.fftSize = 256; sound.createMediaStreamSource(src).connect(an);
      const buf = new Uint8Array(an.fftSize), mine = pc;
      const tick = () => { if (pc !== mine) { bar.style.width = '0'; return; } an.getByteTimeDomainData(buf); let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v - 128)); bar.style.width = Math.min(100, peak * 2.5) + '%'; requestAnimationFrame(tick); };
      tick();
    } catch (e) { /* no meter, the call goes on */ }
  }
  // Envoy asks the office something in the middle of the call: here the office is you, so the question shows up with a box
  function askBox(question) {
    const d = document.createElement('div'); d.className = 'ask'; d.style.alignSelf = 'stretch';
    const b = document.createElement('b'); b.textContent = 'Envoy asks you, the office: ' + question; d.appendChild(b);
    const f = document.createElement('form'); const i = document.createElement('input'); i.type = 'text'; i.placeholder = 'Your answer. Envoy waits about 40 seconds.'; const s = document.createElement('button'); s.textContent = 'Answer';
    f.appendChild(i); f.appendChild(s); d.appendChild(f); chat.appendChild(d); chat.scrollTop = chat.scrollHeight; i.focus();
    f.addEventListener('submit', (e) => { e.preventDefault(); if (!i.value.trim()) return; post('/answer', { call_id: callId, answer: i.value }).catch(() => {}); d.remove(); });
    return d;
  }
  async function tool(item) {
    if (!item.call_id || handled.has(item.call_id)) return;
    handled.add(item.call_id); pending++;
    let result, args = {}, ask = null;
    try {
      try { args = JSON.parse(item.arguments || '{}'); } catch (e) { /* none */ }
      if (item.name === 'ask_owner') ask = askBox(args.question || '');
      result = await (await post('/voice/tool', { call_id: callId, name: item.name, args })).json();
    } catch (e) { result = { ok: false, error: 'internal_error' }; }
    if (ask) ask.remove();
    did(item.name, args, result); seeTrail();
    pending--;
    if (!dc || dc.readyState !== 'open') return;
    dc.send(JSON.stringify({ type: 'response.item.create', item: { type: 'function_call_output', call_id: item.call_id, output: JSON.stringify(result) } }));
    if (item.name === 'finish' && result.finished) { // the call is over: the backend is not asked again, the voice says the last words, then it hangs up
      over = true; const t0 = spoke = Date.now(), mine = pc;
      if (result.last_words) dc.send(JSON.stringify({ type: 'session.commentary.append', delegation_id: null, content: result.last_words }));
      const t = setInterval(() => { if (pc !== mine) return clearInterval(t); if (Date.now() - t0 > 30000 || (Date.now() - t0 > 4000 && Date.now() - spoke > 3000)) { clearInterval(t); stopVoice('Envoy finished the call and hung up.'); } }, 500);
      return;
    }
    if (!pending && !over) dc.send(JSON.stringify({ type: 'response.create' })); // only when every call of the batch has its result
  }
  function onEvent(m) {
    let e; try { e = JSON.parse(m.data); } catch (err) { return; }
    if (e.type === 'session.started') { status(opening ? 'You picked up. Envoy speaks first, then you answer as they would.' : 'The phone rings and you picked up. Speak first, the way their line would.'); if (opening) dc.send(JSON.stringify({ type: 'session.instructions.append', delegation_id: null, content: opening })); }
    else if (e.type === 'session.input_transcript.delta') heard('line', e.delta);
    else if (e.type === 'session.output_transcript.delta') { spoke = Date.now(); heard('envoy', e.delta); }
    else if (e.type === 'response.event' && e.event && e.event.type === 'response.output_item.done' && e.event.item && e.event.item.type === 'function_call') tool(e.event.item);
    else if (e.type === 'session.closed') stopVoice('The call ended.');
    else if (e.type === 'error') status((e.error && e.error.message) || 'The voice session reported an error.');
  }
  async function startVoice() {
    $('talk').disabled = true; status('Connecting…');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('this browser gives no microphone to this page');
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      pc = new RTCPeerConnection();
      audio = document.createElement('audio'); audio.autoplay = true; audio.playsInline = true; audio.style.display = 'none'; document.body.appendChild(audio);
      pc.ontrack = (ev) => { audio.srcObject = ev.streams[0]; audio.play().catch(() => {}); meter(ev.streams[0], $('m-rep')); };
      pc.addTrack(stream.getTracks()[0], stream);
      dc = pc.createDataChannel('oai-events'); dc.onmessage = onEvent;
      pc.onconnectionstatechange = () => { if (pc && ['failed', 'disconnected', 'closed'].includes(pc.connectionState)) stopVoice('The call dropped.'); };
      const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
      const r = await post('/voice/session', offer.sdp, true);
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.detail || j.error || ('HTTP ' + r.status)); }
      callId = r.headers.get('x-call-id'); opening = decodeURIComponent(r.headers.get('x-opening') || ''); chat.innerHTML = ''; lines = {}; over = false;
      await pc.setRemoteDescription({ type: 'answer', sdp: await r.text() });
      $('talk').classList.add('on'); $('talk').disabled = false; $('voice').disabled = true; $('meters').style.display = ''; $('tries').style.display = 'none';
      since = Date.now(); const show = () => { const n = Math.floor((Date.now() - since) / 1000); label.textContent = 'Hang up · ' + Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); }; show(); clock = setInterval(show, 1000);
      $('say').disabled = $('send').disabled = true; $('say').placeholder = 'On a call: speak. Hang up to type.';
      meter(stream, $('m-you')); watch = setInterval(seeTrail, 3000);
    } catch (e) { stopVoice(e.name === 'NotAllowedError' ? 'The microphone was not allowed. Allow it for this page in the browser, then press the button again.' : e.name === 'NotFoundError' ? 'No microphone was found on this computer.' : 'Could not start the call: ' + e.message); }
  }
  function stopVoice(text) {
    flush('line'); flush('envoy');
    if (callId && (pc || dc)) post('/voice/lines', { call_id: callId, lines: [], end: true }).catch(() => {});
    if (dc) { try { dc.close(); } catch (e) { /* closed */ } }
    if (pc) { try { pc.close(); } catch (e) { /* closed */ } }
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (audio) { audio.srcObject = null; audio.remove(); }
    clearInterval(clock); clearInterval(watch);
    const was = Boolean(pc), last = callId; if (was && last) setTimeout(() => seeTrail(last), 1500); pc = null; dc = null; stream = null; audio = null; pending = 0; handled.clear();
    if (was) callId = null; // the next thing typed is a new rehearsal
    $('talk').classList.remove('on'); $('talk').disabled = false; label.textContent = 'Talk to ' + box.dataset.rep; $('voice').disabled = false; $('meters').style.display = 'none'; $('tries').style.display = '';
    $('say').disabled = $('send').disabled = false; $('say').placeholder = hint;
    if (text !== undefined) status(text);
  }

  $('sayform').addEventListener('submit', (e) => { e.preventDefault(); const v = $('say').value; $('say').value = ''; send(v); });
  $('tries').addEventListener('click', (e) => { if (e.target.dataset.say) send(e.target.dataset.say); });
  $('talk').addEventListener('click', () => (pc ? stopVoice('You hung up. Press the button to call again.') : startVoice()));
  // a voice is set when a call starts: pick, then talk
  $('voice').addEventListener('change', async () => {
    const v = $('voice').value;
    try { const j = await (await fetch('/api/b/' + box.dataset.biz + '/voice', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ voice: v }) })).json(); status(j.ok ? 'Saved. Press the button to hear ' + box.dataset.rep + ' as ' + v[0].toUpperCase() + v.slice(1) + '.' : (j.error || 'That voice was not saved.')); } catch (e) { status('That voice was not saved. Try again.'); }
  });
  $('again').addEventListener('click', reset);
  empty();
}

// a phone call as it happens: the saved lines every three seconds, a question for the office when there is one, a reload when it ends
function liveClient() {
  const box = document.getElementById('live'), chat = document.getElementById('livechat'), api = '/api/b/' + box.dataset.biz + '/e/' + box.dataset.errand;
  const STATE = { waiting: 'Waiting for the phone', taken: 'The phone has it', dialing: 'Dialing', ringing: 'Ringing', connected: 'On the line' }; let after = 0, asked = 0;
  const add = (cls, text) => { const d = document.createElement('div'); d.className = cls; d.textContent = text; chat.appendChild(d); chat.scrollTop = chat.scrollHeight; };
  async function tick() {
    let j; try { j = await (await fetch(api + '/live?call=' + box.dataset.call + '&after=' + after)).json(); } catch (e) { return; }
    if (j.error) return;
    for (const t of j.turns) {
      after = t.id;
      if (t.role !== 'tool') { add('msg ' + t.role, t.text); continue; }
      let d = {}; try { d = JSON.parse(t.data || '{}'); } catch (e) { /* raw */ }
      const c = chip(t.text, d.args, d.result); chat.insertAdjacentHTML('beforeend', fxHtml({ kind: 'tool', name: t.text, title: c.text, ok: c.ok, data: d.args, result: d.result, at: t.at })); chat.scrollTop = chat.scrollHeight;
    }
    const mins = Math.max(0, Math.round((Date.now() - Date.parse(j.call.answered_at || j.call.started_at)) / 60000));
    document.getElementById('livestate').textContent = (STATE[j.call.state] || 'On the phone') + (j.call.state === 'connected' ? ' · ' + mins + ' min' : '');
    const ask = document.getElementById('liveask');
    if (j.ask && j.ask.id !== asked) { asked = j.ask.id; ask.style.display = ''; ask.querySelector('b').textContent = j.ask.question; ask.querySelector('input[name=ask_id]').value = j.ask.id; ask.querySelector('input[name=answer]').focus(); }
    if (!j.ask) ask.style.display = 'none';
    if (j.call.state === 'ended' || j.call.ended_at) location.reload();
  }
  document.getElementById('liveask').querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault(); const f = e.target;
    fetch(api + '/answer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ask_id: +f.ask_id.value, answer: f.answer.value }) }).catch(() => {});
    f.answer.value = ''; document.getElementById('liveask').style.display = 'none';
  });
  tick(); setInterval(tick, 3000);
}

// the errand's page while a phone call is on, and the Voice page of Settings, where you talk to it
export const liveScript = `const chip=${chip};const fxHtml=${fxHtml};(${liveClient})();`;
export const rehearseScript = `const chip=${chip};const fxHtml=${fxHtml};(${rehearseClient})()`;
