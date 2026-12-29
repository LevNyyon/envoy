#!/usr/bin/env node
// npm run setup: puts Envoy on your own Cloudflare account and opens it. Safe to run again: it updates. The OpenAI account and its key are
// step 2 of the setup in the browser, which shows how to make them.
//   npm run setup -- [--domain envoy.example.com] [--name envoy] [--account <id>] [--login] [--openai] [--phone]
//   --login   only opens the app with your install key
//   --openai  asks for the OpenAI key here instead, and puts it in place
//   --phone   asks for your SIP trunk (the phone line Envoy dials through) and puts it in place
// Every question has a flag, so an AI agent can run this for you. The OpenAI key is the one thing it never takes from a flag:
// type it at the prompt (it is not shown), or set OPENAI_API_KEY in the environment of this command.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import dns from 'node:dns/promises';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const { values: o } = parseArgs({ options: { domain: { type: 'string' }, name: { type: 'string' }, account: { type: 'string' }, login: { type: 'boolean' }, openai: { type: 'boolean' }, phone: { type: 'boolean' } } });
const step = (s) => console.log(`\n\x1b[1m${s}\x1b[0m`), die = (s) => { console.error(`\n${s}`); process.exit(1); };
const ask = async (q) => { if (!process.stdin.isTTY) return ''; const r = createInterface({ input: process.stdin, output: process.stdout }); const a = await r.question(q); r.close(); return a.trim(); };
// a question whose answer is not shown while it is typed or pasted
const secret = async (q) => { if (!process.stdin.isTTY) return ''; process.stdout.write(q); const r = createInterface({ input: process.stdin, output: new Writable({ write: (c, e, cb) => cb() }), terminal: true }); const a = await r.question(''); r.close(); process.stdout.write('\n'); return a.trim(); };
const json = (f) => JSON.parse(readFileSync(f, 'utf8')), save = (f, v) => writeFileSync(f, `${JSON.stringify(v, null, 2)}\n`, { mode: 0o600 });
const open = (url) => { const [c, ...a] = process.platform === 'darwin' ? ['open', url] : process.platform === 'win32' ? ['rundll32', 'url.dll,FileProtocolHandler', url] : ['xdg-open', url]; spawn(c, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); };

if (+process.versions.node.split('.')[0] < 22) die('This needs Node 22 or newer: https://nodejs.org');
const bin = 'node_modules/wrangler/bin/wrangler.js';
if (!o.login || !existsSync(bin)) { console.log('Getting what it needs...'); if (spawnSync('npm install --no-audit --no-fund --loglevel=error', { shell: true, stdio: 'inherit' }).status !== 0) die('npm install did not work. The reason is above.'); }
let account = o.account;
const wrangler = (args, { show = false } = {}) => {
  const r = spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', stdio: show ? 'inherit' : ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false', ...(show ? {} : { CI: '1', NO_COLOR: '1' }), ...(account ? { CLOUDFLARE_ACCOUNT_ID: account } : {}) } });
  return { ok: r.status === 0, out: `${r.stdout || ''}${r.stderr || ''}`, text: r.stdout || '' };
};
// what a new Cloudflare account still has to switch on by itself, and where
const dash = (path) => `https://dash.cloudflare.com/${account}/${path}`;
const HELP = [
  [/workers\.dev subdomain|10063/i, () => ['Cloudflare needs you to choose a workers.dev name once. Open Workers & Pages and pick one.', dash('workers/onboarding')]],
  [/Could not find a zone/i, () => ['That domain is not on this Cloudflare account yet. Add it there (Cloudflare then tells you which two name servers to set where you bought it), and wait until it says Active.', dash('add-site')]],
];
async function must(args) {
  for (;;) {
    const r = wrangler(args); if (r.ok) return r;
    const h = HELP.find(([re]) => re.test(r.out))?.[1](); if (!h) die(`Cloudflare said:\n${r.out.trim()}\n\nFix that and run npm run setup again. It goes on where it stopped.`);
    console.log(`\n${h[0]}\n${h[1]}`); if (!process.stdin.isTTY) die('Do that, then run npm run setup again.');
    open(h[1]); await ask('Press Enter when it is done. ');
  }
}

const me = () => { const r = wrangler(['whoami', '--json']); try { return JSON.parse(r.text); } catch { return {}; } };
const enter = (cfg, key) => {
  const at = `${cfg.vars.BASE_URL}/start#${new URLSearchParams({ key })}`;
  open(at); console.log(`\nYour browser opens it. If not, open this yourself. It holds your key, so do not share it:\n${at}\n`);
};
if (o.login) { if (!existsSync('deploy.json') || !existsSync('.key')) die('Nothing is installed from this folder yet. Run: npm run setup'); enter(json('deploy.json'), json('.key').KEY); process.exit(); }

// The OpenAI key, for --openai: tried against OpenAI on the spot, kept in .key and sent to Cloudflare as a secret. Never printed.
async function openaiKey(models) {
  for (let tries = 0; tries < 3; tries++) {
    const key = process.env.OPENAI_API_KEY || await secret('Paste your OpenAI API key (platform.openai.com, API keys). It is not shown as you paste. Enter alone skips it: ');
    if (!key) return null;
    const r = await fetch('https://api.openai.com/v1/models', { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (r && r.ok) {
      const ids = new Set(((await r.json().catch(() => ({}))).data || []).map((m) => m.id)); const missing = models.filter((m) => ids.size && !ids.has(m));
      console.log(missing.length ? `OpenAI took the key, but it does not list ${missing.join(' and ')}. Envoy talks once your OpenAI project can use ${missing.length > 1 ? 'them' : 'it'}, or change the models in deploy.json.` : 'OpenAI took the key.');
      return key;
    }
    console.log(r ? `OpenAI refused that key (${r.status}).` : 'OpenAI did not answer.');
    if (process.env.OPENAI_API_KEY || !process.stdin.isTTY) return null;
  }
  return null;
}

step('1. Cloudflare account');
let user = me();
if (!user.loggedIn) { console.log('Your browser opens to log in to Cloudflare. No account yet? Make one there, it is free.'); wrangler(['login'], { show: true }); user = me(); if (!user.loggedIn) die('Not logged in to Cloudflare. Run npm run setup again.'); }
const old = existsSync('deploy.json') && json('deploy.json');
account ||= old?.account_id;
if (!account && user.accounts.length > 1) {
  user.accounts.forEach((a, i) => console.log(`  ${i + 1}. ${a.name}`));
  account = user.accounts[+await ask('Which account? Write its number: ') - 1]?.id || die(`Choose one of the accounts: --account <id>\n${user.accounts.map((a) => `  ${a.id}  ${a.name}`).join('\n')}`);
}
account ||= user.accounts[0]?.id;
if (old && old.account_id !== account) die('This folder is installed on another Cloudflare account. Use a new copy of the folder for a second install.');
console.log(`Using ${user.accounts.find((a) => a.id === account)?.name || account}.`);

let cfg = old;
if (!cfg) {
  step('2. Your address');
  const name = (o.name || 'envoy').toLowerCase();
  if (!/^[a-z][a-z0-9-]{1,40}$/.test(name)) die('The name can hold small letters, digits and dashes.');
  const has = () => JSON.parse(wrangler(['d1', 'list', '--json']).text || '[]').find((d) => d.name === name);
  // never write over something that is already there
  if (has()) die(`There is already a "${name}" on this account. To update it, run this in the folder it was installed from. For a second one: npm run setup -- --name another-name`);
  const domain = (o.domain ?? await ask('You open Envoy on this address, and its emails come from it. Your domain has to be on this Cloudflare account.\nWrite one like envoy.yourcompany.com: ')).toLowerCase().replace(/^https?:\/\/|\/.*$/g, '');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+){2,}$/.test(domain)) die('Write an address under your domain, like envoy.yourcompany.com: npm run setup -- --domain envoy.yourcompany.com');
  step('3. Email');
  // a domain that already sends keeps doing it. Otherwise only the new address gets email switched on, so the mail of your main domain is not touched
  const sending = () => [...wrangler(['email', 'sending', 'list', domain]).out.matchAll(/│\s*([\w.-]+)\s*│\s*yes\s*│/g)].map((m) => m[1]).filter((d) => domain === d || domain.endsWith(`.${d}`)).sort((a, b) => b.length - a.length)[0];
  const mail = sending() || (await must(['email', 'sending', 'enable', domain]), domain);
  console.log(`What the calls bring back is emailed from envoy@${mail}.`);
  step('4. Database');
  await must(['d1', 'create', name]);
  const base = json('wrangler.json');
  cfg = { ...base, name, account_id: account, d1_databases: [{ ...base.d1_databases[0], database_name: name, database_id: has().uuid }], routes: [{ pattern: domain, custom_domain: true }], vars: { ...base.vars, BASE_URL: `https://${domain}`, MAIL_DOMAIN: mail } };
  save('deploy.json', cfg); // from here on a second run goes on
  console.log('Done.');
}
// new code may bring new settings; what belongs to this install stays
const base = json('wrangler.json');
const { name, account_id, d1_databases, routes, vars } = cfg;
cfg = { ...base, name, account_id, d1_databases, routes, vars: { ...base.vars, ...vars } };
save('deploy.json', cfg);
const keys = existsSync('.key') ? json('.key') : { KEY: randomBytes(32).toString('base64url') };
save('.key', keys);

if (o.openai || (!keys.OPENAI_API_KEY && process.env.OPENAI_API_KEY)) {
  step('Your OpenAI key');
  const k = await openaiKey([cfg.vars.LIVE_MODEL, cfg.vars.BRAIN_MODEL]);
  if (k) { keys.OPENAI_API_KEY = k; save('.key', keys); } else console.log('No key from here. In Envoy: Settings, OpenAI.');
}

// The phone line: a SIP trunk from a carrier (Telnyx, Twilio and others), reached over TLS with a user name and a password.
// OpenAI dials through it. Kept in .key with the other secrets, never printed.
if (o.phone) {
  step('The phone line');
  console.log('Envoy dials through a SIP trunk: a phone line from a carrier such as Telnyx or Twilio. Your carrier shows these four things where you made the trunk.');
  const line = { SIP_TRUNK_URL: await ask('The address of the trunk, like sips:sip.telnyx.com:5061 : '), SIP_USERNAME: await ask('Its user name: '), SIP_PASSWORD: await secret('Its password. It is not shown as you paste: '), SIP_CALLER: (await ask('The number your calls come from, like +15185550142 : ')).replace(/[\s()-]/g, '') };
  if (!/^sips:[a-z0-9.-]+(:\d+)?(;transport=tcp)?$/i.test(line.SIP_TRUNK_URL)) console.log('Nothing changed: the address has to look like sips:sip.yourcarrier.com:5061 (sips means it is encrypted, OpenAI asks for that).');
  else if (!line.SIP_USERNAME || !line.SIP_PASSWORD) console.log('Nothing changed: the user name and the password are both needed.');
  else if (!/^\+[1-9]\d{6,14}$/.test(line.SIP_CALLER)) console.log('Nothing changed: write the number with a plus and the country code, like +15185550142.');
  else { Object.assign(keys, line); save('.key', keys); console.log('Kept. It goes live with the install below.'); }
}

step(old ? 'Updating' : '5. Installing');
await must(['d1', 'migrations', 'apply', 'DB', '--remote', '-c', 'deploy.json']);
await must(['deploy', '-c', 'deploy.json', '--secrets-file', '.key']);
const url = cfg.vars.BASE_URL;
process.stdout.write(`Waiting for ${url} `);
// asked too early, this computer would remember for half an hour that the address does not exist. So the domain's own name server is
// asked first, which remembers nothing. Some networks do not let that through: then a short wait has to do
const host = new URL(url).hostname, pause = (s) => new Promise((r) => setTimeout(r, s * 1000));
const own = await (async () => { for (let z = host.split('.').slice(1); z.length > 1; z = z.slice(1)) { const ns = await dns.resolveNs(z.join('.')).catch(() => []); if (ns.length) { const r = new dns.Resolver({ timeout: 3000, tries: 1 }); r.setServers(await dns.resolve4(ns[0])); return r; } } })().catch(() => null);
if (!own) await pause(30);
for (let i = 0; own && i < 40; i++) { const r = await own.resolve4(host).then(() => 'there', (e) => e.code); if (r === 'there') break; if (r === 'ETIMEOUT' || r === 'ECONNREFUSED') { await pause(30); break; } process.stdout.write('.'); await pause(2); }
let health = null;
for (let i = 0; ; i++) {
  health = await fetch(`${url}/health`, { signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.json() : null), () => null);
  if (health) break;
  if (i > 40) die('It is installed, but this computer does not see the address yet. A new one can take up to half an hour. Then run: npm run setup -- --login');
  process.stdout.write('.'); await pause(3);
}
console.log(`${health.model ? 'ok, and Envoy has its OpenAI key' : 'ok. No OpenAI key yet: Envoy asks for it in the browser, and shows how to make one'}${health.phone ? ', and a phone line' : '. No phone is connected right now: in Envoy, Settings, Phone line'}`);
if (old) console.log(`\nUpdated: ${url}/app\nTo open it with your key: npm run setup -- --login`);
else { step('6. Envoy opens: say who it calls for, connect OpenAI, look at your agent, say where the answers go, write the first errand.'); enter(cfg, keys.KEY); }
