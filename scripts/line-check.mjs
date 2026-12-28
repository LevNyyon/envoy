#!/usr/bin/env node
// Checks the office's own phone's way in (the header x-envoy-line), with no model, no phone and nobody called: what a line code
// opens, what it does not, and how a call waits for the phone.
//   npm run check:line                                  against your install (deploy.json, .key)
//   npm run check:line -- --url http://localhost:8835   against npm run dev
// It uses the two demo offices of the text suite (run npm run test:text once first). It leaves demo-shop without a line code and
// its errand "internet" with one failed call that never dialed.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const i = process.argv.indexOf('--url');
const base = String((i > 0 && process.argv[i + 1]) || (existsSync('deploy.json') && JSON.parse(readFileSync('deploy.json', 'utf8')).vars.BASE_URL) || '').replace(/\/$/, '');
const local = /\/\/(localhost|127\.0\.0\.1)/.test(base);
const key = process.env.ENVOY_KEY || (local ? (/^KEY=(.+)$/m.exec(readFileSync('.dev.vars', 'utf8')) || [])[1] : JSON.parse(readFileSync('.key', 'utf8')).KEY);
const req = async (method, path, headers, body) => {
  const r = await fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json', ...headers }, body, redirect: 'manual' });
  return { status: r.status, to: r.headers.get('location') || '', body: await r.json().catch(() => ({})) };
};
const op = { 'x-envoy-key': key }, A = '/api/b/demo-shop', B = '/api/b/demo-clinic', E = `${A}/e/demo-shop-internet`;

const made = await req('POST', `${A}/line/code`, op, '{}');
assert.equal(made.status, 200, 'the operator makes a code (is demo-shop there? run npm run test:text once)');
const [doors, secret] = made.body.code.split('#');
assert.ok(doors.endsWith(A) && secret.length >= 32, 'the code is the address of the doors, then # and a secret');
const line = { 'x-envoy-line': secret };

const hello = await req('POST', `${A}/line/hello`, line, JSON.stringify({ device: 'Check Phone <1>', android: '16' }));
assert.deepEqual([hello.status, hello.body.id, hello.body.product], [200, 'demo-shop', 'envoy'], 'hello says which office and which product');
const state = await req('GET', `${A}/line`, op);
assert.deepEqual([state.body.connected, state.body.device], [true, 'Check Phone 1'], 'Setup sees the phone, with its name cleaned');

// a call waits for the phone only after somebody pressed Call, and is handed out once
for (let n; (n = (await req('POST', `${A}/line/next`, line, '{}')).body).call;) await req('POST', `${A}/e/${n.errand}/voice/lines`, line, JSON.stringify({ call_id: n.call, end: true, why: 'Check: left over from a run that stopped half way.' }));
assert.deepEqual((await req('POST', `${A}/line/next`, line, '{}')).body, {}, 'nothing waits yet');
assert.equal((await req('POST', `${E}/voice/session?line=1`, line, 'not an offer')).status, 409, 'the phone opens no call nobody pressed Call for');
const pressed = await req('POST', '/b/demo-shop/e/demo-shop-internet/call', op);
assert.ok(pressed.to && !pressed.to.includes('bad=1'), `Call is taken for the phone (${decodeURIComponent(pressed.to)})`);
assert.equal((await req('POST', `${E}/voice/session?line=1`, line, 'not an offer')).status, 409, 'and none it has not taken yet');
const next = await req('POST', `${A}/line/next`, line, '{}');
assert.ok(next.body.errand === 'demo-shop-internet' && next.body.call, 'the phone gets the errand and its call');
assert.deepEqual((await req('POST', `${A}/line/next`, line, '{}')).body, {}, 'a call is handed out once');
assert.equal((await req('POST', `${E}/voice/session`, line, 'not an offer')).status, 400, 'a line code opens no rehearsal');
assert.equal((await req('POST', `${E}/voice/session?line=1`, line, 'not an offer')).status, 400, 'the voice door is open to it (and refuses what is not an offer, before any model)');
const early = await req('POST', `${E}/voice/tool`, line, JSON.stringify({ call_id: next.body.call, name: 'note', args: { item: 'x', value: 'y' } }));
assert.equal(early.body.error, 'call_not_open', 'no tool runs before the voice session is open');
assert.equal((await req('POST', `${E}/voice/tool`, line, '{"call_id":"none"}')).status, 404, 'a call it does not hold is not its call');

for (const [what, r] of [
  ['a wrong code', await req('POST', `${A}/line/hello`, { 'x-envoy-line': 'f'.repeat(64) }, '{}')],
  ['another office', await req('POST', `${B}/line/hello`, line, '{}')],
  ['the calls of another office', await req('POST', `${B}/line/next`, line, '{}')],
  ['a typed rehearsal', await req('POST', `${E}/chat`, line, '{"text":"hello"}')],
  ['an answer to a question', await req('POST', `${E}/answer`, line, '{"answer":"yes","ask_id":1}')],
  ['the live view', await req('GET', `${E}/live?call=${next.body.call}`, line)],
  ['the trail', await req('GET', `${A}/trail?call=test`, line)],
  ['making a code', await req('POST', `${A}/line/code`, line, '{}')],
  ['choosing the voice', await req('POST', `${A}/voice`, line, '{"voice":"marin"}')],
  ['writing an office', await req('PUT', A, line, '{}')],
  ['pressing Call', await req('POST', '/b/demo-shop/e/demo-shop-internet/call', line)],
]) assert.equal(r.status, 401, `a line code does not open ${what}`);
assert.equal((await req('POST', `${A}/e/demo-clinic-preauth/voice/session?line=1`, line, 'not an offer')).status, 404, "another office's errand is not there for it");

// the phone gives the call back (it could not dial): the call is over, and the errand says why
assert.equal((await req('POST', `${E}/voice/lines`, line, JSON.stringify({ call_id: next.body.call, end: true, why: 'Check: the phone did not dial.' }))).body.ok, true);
const over = (await req('GET', `${E}/live?call=${next.body.call}`, op)).body.call;
assert.deepEqual([over.state, over.outcome], ['ended', 'failed'], 'a call the phone gave back is ended and failed');
assert.equal((await req('POST', `${E}/voice/session?line=1`, line, 'not an offer')).status, 409, 'and cannot be opened afterwards');

assert.equal((await req('POST', `${B}/line/bye`, line, '{}')).status, 401, 'a line code does not disconnect another office');
assert.equal((await req('POST', `${A}/line/bye`, line, '{}')).body.ok, true, 'the phone disconnects itself');
assert.equal((await req('POST', `${A}/line/hello`, line, '{}')).status, 401, 'and its code opens nothing after that');
const again = (await req('POST', `${A}/line/code`, op, '{}')).body.code.split('#')[1]; // and the operator's way: a code is turned off
assert.equal((await req('POST', `${A}/line/hello`, { 'x-envoy-line': again }, '{}')).status, 200);
assert.equal((await req('POST', `${A}/line/code`, op, '{"off":true}')).body.off, true);
assert.equal((await req('POST', `${A}/line/hello`, { 'x-envoy-line': again }, '{}')).status, 401, 'a code that was turned off opens nothing');
assert.equal((await req('GET', `${A}/line`, op)).body.code, false);
console.log('check: the phone line code ok');
