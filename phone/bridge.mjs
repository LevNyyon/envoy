// One errand's call, placed through the phone: the phone dials and carries the sound, Envoy's live voice session does the talking.
// It does what the Talk of an errand's page does (src/pages/try.js) with a real call where the microphone was, and for real:
// what Envoy writes down and how it finishes go on the errand, keys are pressed as tones on the line, finish hangs up.
//   node bridge.mjs <the errand's address>     the address of the errand's page, copied from the browser
//   node bridge.mjs <office id> <errand id>    the same
//   node bridge.mjs --self-check               the keypad tones, checked with no phone and nobody called
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import * as phone from './phone.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const HERE = import.meta.dirname;

// ---- keypad tones, as sound on the call: two sine waves per key, the way every phone keypad sounds.
// ponytail: the tones travel inside the call's sound, because nothing of ours on the phone can press its keypad. A line that only
// takes keys the phone itself signals would need an app on the phone that is its dialer. Lines differ: the three numbers below tune it.
const TONE = { ms: +process.env.TONE_MS || 200, gap: +process.env.TONE_GAP_MS || 120, level: +process.env.TONE_LEVEL || 0.3 };
const ROWS = [697, 770, 852, 941], COLS = [1209, 1336, 1477], PAD = '123456789*0#', RATE = 16000;
const count = ms => Math.round(RATE * ms / 1000);
function tones(keys) { // -> PCM16 mono 16 kHz
  const per = count(TONE.ms + TONE.gap), pcm = Buffer.alloc(keys.length * per * 2);
  [...keys].forEach((key, at) => {
    const i = PAD.indexOf(key), low = ROWS[Math.floor(i / 3)], high = COLS[i % 3];
    for (let s = 0; s < count(TONE.ms); s++) {
      const t = 2 * Math.PI * s / RATE;
      pcm.writeInt16LE(Math.round(32767 * TONE.level * (Math.sin(low * t) + Math.sin(high * t))), (at * per + s) * 2);
    }
  });
  return pcm;
}

if (process.argv.includes('--self-check')) { // every key must sound as its own two frequencies and no others
  const power = (pcm, f) => {
    let re = 0, im = 0;
    for (let s = 0; s < pcm.length / 2; s++) { const v = pcm.readInt16LE(s * 2), t = 2 * Math.PI * f * s / RATE; re += v * Math.cos(t); im += v * Math.sin(t); }
    return re * re + im * im;
  };
  for (const key of PAD) {
    const pcm = tones(key).subarray(0, count(TONE.ms) * 2), i = PAD.indexOf(key);
    const loudest = [...ROWS, ...COLS].sort((a, b) => power(pcm, b) - power(pcm, a)).slice(0, 2).sort((a, b) => a - b);
    assert.deepEqual(loudest, [ROWS[Math.floor(i / 3)], COLS[i % 3]], `key ${key}`);
  }
  assert.equal(tones('12#').length, 3 * count(TONE.ms + TONE.gap) * 2);
  console.log('keypad tones ok');
  process.exit(0);
}

// ---- the install this folder sits in: its address from deploy.json, its key from .key (never printed)
const read = file => { try { return JSON.parse(readFileSync(join(HERE, '..', file), 'utf8')); } catch { return {}; } };
const address = read('deploy.json').routes?.[0]?.pattern;
const BASE = process.env.ENVOY_URL || (address ? `https://${address}` : '');
const KEY = process.env.ENVOY_KEY || read('.key').KEY;
if (!BASE || !KEY) { console.error('Envoy is not installed from this folder yet. Run "npm run setup" in the folder above, then come back.'); process.exit(1); }

// the errand: its page's address (/b/<office>/e/<errand>), or the two ids
const where = process.argv.slice(2).filter(a => !a.startsWith('--')).join('/').replace(/[?#].*$/, '').match(/(?:^|\/)(?:b\/)?([\w-]+)\/(?:e\/)?([\w-]+)\/?$/);
if (!where) {
  console.error('Which errand? Open it in Envoy, copy the address of its page, and run:\n  node bridge.mjs <that address>');
  process.exit(1);
}
const [, office, errand] = where;
const post = (path, body, raw) => fetch(`${BASE}/api/b/${office}/e/${errand}${path}`, {
  method: 'POST', headers: { 'x-envoy-key': KEY, 'content-type': raw ? 'application/sdp' : 'application/json' },
  body: raw ? body : JSON.stringify(body), signal: AbortSignal.timeout(90000), // a question to the office waits a minute for its answer
});

// what the call's log keeps: everything that was said, so it stays on this computer (phone/logs is never in git)
const LOGS = join(HERE, 'logs');
mkdirSync(LOGS, { recursive: true });
const file = join(LOGS, new Date().toISOString().replace(/[:.]/g, '-') + '.log');
const log = (what, text) => { const line = `${new Date().toISOString()} ${what}: ${text}`; console.log(line); appendFileSync(file, line + '\n'); };

// ---- before anybody is called: the phone is there, free, and lets us hear and speak in a call
try { await promisify(execFile)(process.execPath, [join(HERE, 'connect.mjs')]); }
catch (e) { console.error((e.stdout || e.message).trim()); process.exit(1); }
if ((await phone.call()).state !== 'idle') { console.error('The phone is on a call. Try again when it is free.'); process.exit(1); }

const { default: wrtc } = await import('@roamhq/wrtc');
const { RTCPeerConnection, nonstandard: { RTCAudioSource, RTCAudioSink } } = wrtc;

let callId = null, helper = null, sink = null, watch = null, clock = null, hang = null, stop = null, wake = () => {};
let pending = 0, finished = false, spokeAt = 0, toneUntil = 0;
const done = new Promise(r => { wake = r; });
// the call is over. what: for the log. why: for the errand, when Envoy did not get to finish
const over = (what, why = '') => { if (stop) return; stop = { what, why }; log('end', what); wake(); };
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => over('stopped at the computer', 'The call was stopped at the computer.'));

// one log line per stretch of speech of one side, saved when that side has been quiet for a moment: the errand's page follows the call
const lines = {};
const flush = role => {
  const l = lines[role]; delete lines[role];
  if (!l) return;
  clearTimeout(l.timer);
  const text = l.text.trim();
  if (!text || !callId) return;
  log(role, text);
  return post('/voice/lines', { call_id: callId, lines: [{ role, text }] }).catch(() => {});
};
const heard = (role, delta) => {
  if (!delta) return;
  const l = lines[role] || (lines[role] = { text: '' });
  l.text += delta; clearTimeout(l.timer); l.timer = setTimeout(() => flush(role), 2500);
};

const pc = new RTCPeerConnection();
try {
  // 1. Envoy's side first, before the phone rings anybody: if the model or the errand says no, nobody is called
  const source = new RTCAudioSource();
  pc.addTrack(source.createTrack());
  pc.ontrack = ({ track }) => { // Envoy to the line, brought down to 16 kHz mono
    sink = new RTCAudioSink(track);
    sink.ondata = ({ samples, sampleRate, channelCount = 1 }) => {
      if (!helper || !helper.stdin.writable || Date.now() < toneUntil) return; // nobody on the line yet, or keys are being pressed
      const step = sampleRate / RATE * channelCount, out = Buffer.alloc(Math.floor(samples.length / step) * 2);
      for (let i = 0; i < out.length / 2; i++) {
        let sum = 0;
        for (let j = 0; j < step; j++) sum += samples[i * step + j];
        out.writeInt16LE(Math.round(sum / step), i * 2);
      }
      helper.stdin.write(out);
    };
  };
  const dc = pc.createDataChannel('oai-events');
  const send = o => dc.readyState === 'open' && dc.send(JSON.stringify(o));
  const handled = new Set();
  const tool = async item => {
    if (!item.call_id || handled.has(item.call_id) || finished) return; // the same call can be reported twice
    handled.add(item.call_id); pending++;
    await Promise.all([flush('line'), flush('envoy')]);
    let result, args = {};
    try {
      try { args = JSON.parse(item.arguments || '{}'); } catch { /* none */ }
      result = await (await post('/voice/tool', { call_id: callId, name: item.name, args })).json();
    } catch { result = { ok: false, error: 'internal_error', say: 'Something went wrong on my side. Go on with the call without it.' }; }
    log('tool', `${item.name} ${JSON.stringify(args)} -> ${JSON.stringify(result)}`);
    if (item.name === 'press_keys' && result.pressed && helper) { // the keys go out as tones, and Envoy's own sound waits for them
      const pcm = tones(result.keys), ms = pcm.length / 2 / RATE * 1000;
      toneUntil = Date.now() + ms;
      helper.stdin.write(pcm);
      await sleep(ms);
    }
    send({ type: 'response.item.create', item: { type: 'function_call_output', call_id: item.call_id, output: JSON.stringify(result) } });
    pending--;
    if (item.name === 'finish' && result.finished) { // the call is over: the backend is not asked again, the voice says the last words, then it hangs up
      finished = true;
      if (result.last_words) send({ type: 'session.commentary.append', delegation_id: null, content: result.last_words });
      const t0 = Date.now(); spokeAt = t0;
      hang = setInterval(() => { if (Date.now() - t0 > 30000 || (Date.now() - t0 > 4000 && Date.now() - spokeAt > 3000)) over('Envoy finished and hung up'); }, 500);
      return;
    }
    if (!pending && !finished) send({ type: 'response.create' }); // the backend goes on only when every call of the batch has its result
  };
  dc.onmessage = m => {
    let e; try { e = JSON.parse(m.data); } catch { return; }
    if (e.type === 'session.input_transcript.delta') heard('line', e.delta);
    else if (e.type === 'session.output_transcript.delta') { spokeAt = Date.now(); heard('envoy', e.delta); }
    else if (e.type === 'response.event' && e.event?.type === 'response.output_item.done' && e.event.item?.type === 'function_call') tool(e.event.item);
    else if (e.type === 'session.closed') over('the voice session closed', 'Envoy lost the line and the call was ended.');
    else if (e.type === 'error') log('error', e.error?.message || 'voice session error');
  };
  pc.onconnectionstatechange = () => ['failed', 'disconnected', 'closed'].includes(pc.connectionState) && over('the voice link dropped', 'Envoy lost the line and the call was ended.');

  await pc.setLocalDescription(await pc.createOffer());
  const r = await post('/voice/session?line=1', pc.localDescription.sdp, true);
  if (!r.ok) {
    const no = await r.json().catch(() => ({}));
    throw new Error(`Envoy did not start the call: ${no.error || r.status}${no.detail ? ` (${no.detail})` : ''}`);
  }
  callId = r.headers.get('x-call-id');
  const number = r.headers.get('x-number'), minutes = Math.min(120, Math.max(5, +r.headers.get('x-max-wait') || 120));
  await pc.setRemoteDescription({ type: 'answer', sdp: await r.text() });
  log('call', `${callId}, errand ${errand} of ${office}`);

  // 2. the phone dials, and rings until somebody (or something) picks up
  await phone.dial(number.replace(/[^\d+]/g, ''));
  log('dialing', number);
  for (let t0 = Date.now(), out = false; !stop; await sleep(400)) {
    const { state } = await phone.call();
    if (state === 'active') break;
    if (state !== 'idle') out = true;
    else if (out || Date.now() - t0 > 8000) over('the call did not connect', out ? 'The call did not connect: the line was busy or nobody picked up.' : 'The phone did not place the call.');
    if (Date.now() - t0 > (+process.env.RING_S || 60) * 1000) over('nobody picked up');
  }

  if (!stop) {
    // 3. picked up: the call's sound, both ways
    post('/voice/lines', { call_id: callId, lines: [], answered: true }).catch(() => {});
    helper = await phone.sound();
    helper.stdin.on('error', () => {});
    const ready = new Promise((resolve, reject) => {
      helper.stderr.on('data', d => { log('phone', String(d).trim()); if (String(d).includes('ready')) resolve(); });
      helper.on('exit', async code => { // it also stops by itself when the call is gone: only a helper that stops in the middle of a call is a fault
        reject(new Error('the sound helper stopped: ' + code));
        await sleep(1500);
        const gone = (await phone.call().catch(() => ({}))).state === 'idle';
        over(gone ? 'the other side hung up' : 'the sound helper stopped', gone ? '' : 'The phone stopped carrying the sound and the call was ended.');
      });
    });
    await Promise.race([ready, sleep(10000).then(() => { throw new Error('the sound helper did not start'); })]);
    log('picked up', 'the line is open');
    let rest = Buffer.alloc(0);
    helper.stdout.on('data', d => { // the line to Envoy: 10 ms frames of 16 kHz
      rest = Buffer.concat([rest, d]);
      for (; rest.length >= 320; rest = rest.subarray(320)) {
        const samples = new Int16Array(160);
        for (let i = 0; i < 160; i++) samples[i] = rest.readInt16LE(i * 2);
        source.onData({ samples, sampleRate: RATE, bitsPerSample: 16, channelCount: 1, numberOfFrames: 160 });
      }
    });
    watch = setInterval(async () => {
      try { if ((await phone.call()).state === 'idle') over('the other side hung up'); }
      catch (e) { over(e.message, 'The phone went away and the call was ended.'); }
    }, 1000);
    clock = setTimeout(() => over('the time ran out', `The time for this call ran out after ${minutes} minutes.`), minutes * 60000);
    await done;
  }
} catch (e) {
  over('problem: ' + e.message, callId ? 'The call did not work on Envoy\'s side and was ended.' : '');
  if (!callId) console.error(e.message);
} finally {
  clearInterval(watch); clearInterval(hang); clearTimeout(clock);
  await Promise.all([flush('line'), flush('envoy')]);
  if (callId) await post('/voice/lines', { call_id: callId, lines: [], end: true, why: stop?.why || '' }).catch(() => {});
  sink?.stop(); pc.close();
  helper?.stdin.end();
  if ((await phone.call().catch(() => ({}))).state !== 'idle') await phone.hangup().catch(() => {});
}
if (callId) console.log(`\nWhat the call brought back is on the errand's page: ${BASE}/b/${office}/e/${errand}`);
process.exit(callId ? 0 : 1);
