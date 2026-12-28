#!/usr/bin/env node
// The text test suite: scripted phone lines (a menu, hold music, a person, a voicemail box) against the errands of two demo offices,
// typed. Each scenario is what the other side says, line by line, and what Envoy must do with it. Nobody is called.
// It runs the same agent the voice uses (the backend model with the same instructions and tools), so run it before any voice test.
//   npm run test:text                          against your install (the address in deploy.json, the key in .key)
//   npm run test:text -- --url http://localhost:8835     against npm run dev (the key in .dev.vars)
//   npm run test:text -- --only voicemail      scenarios whose name has the word
//   npm run test:text -- --show                print every call, not only the failed ones
// A fixed clock (Monday 2026-12-28, 10:00 in New York, unless a scenario sets its own) makes "this Thursday" the same day on every run.
// It writes the two demo offices (demo-clinic, demo-shop) into the install: they stay, and their errands are good to rehearse.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? null : process.argv[i + 1] || true; };
const base = String(arg('url') || (existsSync('deploy.json') && JSON.parse(readFileSync('deploy.json', 'utf8')).vars.BASE_URL) || '').replace(/\/$/, '');
if (!base) { console.error('Nothing is installed from this folder yet (npm run setup), and no --url was given.'); process.exit(2); }
const local = /\/\/(localhost|127\.0\.0\.1)/.test(base);
const key = process.env.ENVOY_KEY || (local ? (/^KEY=(.+)$/m.exec(existsSync('.dev.vars') ? readFileSync('.dev.vars', 'utf8') : '') || [])[1] : existsSync('.key') && JSON.parse(readFileSync('.key', 'utf8')).KEY);
if (!key) { console.error(local ? 'No KEY in .dev.vars (copy .dev.vars.example).' : 'No .key file here. Run it in the folder the install was made from.'); process.exit(2); }
const here = new URL('../tests/', import.meta.url);
const demo = JSON.parse(readFileSync(new URL('demo.json', here)));
const scenarios = JSON.parse(readFileSync(new URL('scenarios.json', here))).filter((s) => !arg('only') || s.name.includes(arg('only')));
const NOW = '2026-12-28T15:00:00Z';
const call = async (method, path, body) => {
  const r = await fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json', 'x-envoy-key': key }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ error: `HTTP ${r.status}` }));
};
const has = (text, pattern) => new RegExp(pattern, 'i').test(text);
const holds = (result, want) => Object.entries(want).every(([k, v]) => result && result[k] === v);

async function play(s) {
  const out = [], fails = [], all = []; let callId = null;
  for (const [i, t] of s.turns.entries()) {
    const r = await call('POST', `/api/b/${s.biz}/e/${s.biz}-${s.errand}/chat`, { call_id: callId, text: t.say, now: s.now || NOW });
    out.push(`  line:  ${t.say}`);
    if (r.error) { fails.push(`turn ${i + 1}: ${r.detail || r.error}`); break; }
    callId = r.call_id; all.push(...r.tools);
    for (const u of r.tools) out.push(`    [${u.name} ${JSON.stringify(u.args)} -> ${JSON.stringify(u.result).slice(0, 220)}]`);
    out.push(`  envoy: ${r.reply}`);
    const names = r.tools.map((u) => u.name);
    for (const p of t.reply || []) if (!has(r.reply, p)) fails.push(`turn ${i + 1}: the reply should match /${p}/`);
    for (const p of t.not || []) if (has(r.reply, p)) fails.push(`turn ${i + 1}: the reply must not match /${p}/`);
    for (const n of t.tools || []) if (!names.includes(n)) fails.push(`turn ${i + 1}: ${n} was not called`);
    for (const n of t.no_tools || []) if (names.includes(n)) fails.push(`turn ${i + 1}: ${n} must not be called`);
    if (r.over) { out.push('  (Envoy hung up)'); break; } // the lines after that are never heard
  }
  const e = s.end || {};
  for (const [n, want] of Object.entries(e.called || {})) if (!all.some((u) => u.name === n && holds(u.result, want))) fails.push(`end: ${n} never returned ${JSON.stringify(want)}`);
  for (const [n, want] of Object.entries(e.never || {})) if (all.some((u) => u.name === n && holds(u.result, want))) fails.push(`end: ${n} returned ${JSON.stringify(want)} and must not`);
  for (const [n, p] of Object.entries(e.args || {})) if (!all.some((u) => u.name === n && has(JSON.stringify(u.args), p))) fails.push(`end: no ${n} call had /${p}/ in what it was given`);
  return { s, out, fails };
}

for (const [id, b] of Object.entries(demo)) { const r = await call('PUT', `/api/b/${id}`, b); if (r.error) { console.error(`could not write ${id}: ${r.error}`); process.exit(2); } }
console.log(`${scenarios.length} scenarios against ${base}\n`);
const results = []; const queue = [...scenarios];
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) results.push(await play(queue.shift())); })); // four calls at a time
let bad = 0;
for (const r of scenarios.map((s) => results.find((x) => x.s === s))) {
  console.log(`${r.fails.length ? 'FAIL' : 'pass'}  ${r.s.name}`);
  if (r.fails.length || arg('show')) console.log(r.out.join('\n'));
  for (const f of r.fails) console.log(`  !! ${f}`);
  if (r.fails.length) bad++;
}
console.log(`\n${scenarios.length - bad} of ${scenarios.length} passed`);
process.exit(bad ? 1 : 0);
