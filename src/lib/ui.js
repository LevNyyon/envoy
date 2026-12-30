// The look: monochrome ink on paper, a faint 56px grid, hairlines,
// Inter + JetBrains Mono, mono uppercase labels. Color carries state only. Pages never build a document: they call shell().
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const go = (to, headers = {}) => new Response(null, { status: 303, headers: { location: to, ...headers } });
export const pill = (text, cls = '') => `<span class="pill ${cls}">${esc(text)}</span>`;
export const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">';
const MARK = 'M33,0 L64,0 L64,66 L33,50 L33,0 Z M0,4 L31,20 L31,70 L0,70 L0,4 Z';
export const LOGO = `<svg class="nlogo" viewBox="0 0 64 70" aria-hidden="true"><path fill="currentColor" d="${MARK}"/></svg>`;
export const FAVICON = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -5 80 80"><path fill="#0A0A0A" d="${MARK}"/></svg>`)}`;

// the app's own tab icon: a plain ink dot. The Nyyon mark sits beside "Envoy" in the app's header and on the landing page
// Envoy and AI Rep look alike here on purpose.
export const ICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="11" fill="#0A0A0A"/></svg>')}`;

export const CSS = `:root{--paper:#FAFAF9;--ink:#0A0A0A;--line:#E7E5E4;--mute:#78716C;--card:#FFFFFF;--grid:10,10,10;--glass:rgba(250,250,249,.75);
--green:#22A06B;--greentext:#1a7f4b;--greenbg:#eef8f2;--amber:#b45309;--amberbg:#fdf6ec;--red:#b91c1c}
@media (prefers-color-scheme:dark){:root{--paper:#09090B;--ink:#FAFAF9;--line:#27272A;--mute:#A1A1AA;--card:#18181B;--grid:250,250,250;--glass:rgba(9,9,11,.75);
--greentext:#4cc38a;--greenbg:rgba(34,160,107,.12);--amber:#f0a44b;--amberbg:rgba(240,164,75,.1);--red:#f87171}}
*{box-sizing:border-box}html{color-scheme:light dark}html,body{overflow-x:clip}
body{margin:0;font-family:'Inter',system-ui,sans-serif;font-size:15px;line-height:1.55;background-color:var(--paper);color:var(--ink);-webkit-font-smoothing:antialiased;
background-image:linear-gradient(to right,rgba(var(--grid),.04) 1px,transparent 1px),linear-gradient(to bottom,rgba(var(--grid),.04) 1px,transparent 1px);background-size:56px 56px}
[hidden]{display:none!important}a{color:var(--ink)}:focus-visible{outline:1.5px solid var(--ink);outline-offset:2px;border-radius:4px}
.micro,.sech,.pill,.num,.steps{font-family:'JetBrains Mono',ui-monospace,monospace}
.micro{font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:var(--mute)}
.top{border-bottom:1px solid var(--line);background:var(--glass);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);position:sticky;top:0;z-index:5}
.top .in{max-width:960px;min-height:56px;margin:0 auto;padding:0 16px;display:flex;align-items:center;flex-wrap:wrap;gap:6px 16px}
.brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:var(--ink);flex:none}.nlogo{width:18px;height:20px;flex:none}
.wm{font-weight:600;font-size:14px;letter-spacing:.06em;line-height:1.1}.wm span{font-weight:400;color:var(--mute);letter-spacing:0}
.who{font-size:13px;color:var(--mute);flex:none;margin-left:auto}.who a{color:var(--mute)}
.nav{display:flex;flex-wrap:wrap;gap:2px;flex:1;font-size:14px}
.nav a{color:var(--mute);text-decoration:none;white-space:nowrap;padding:7px 10px;border-radius:8px;font-weight:500}.nav a:hover{color:var(--ink)}.nav a.on{color:var(--ink);background:rgba(var(--grid),.07)}
.bizname{font-size:14px;font-weight:600;max-width:22ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink);text-decoration:none}a.bizname:hover{text-decoration:underline}
.ph{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--mute);text-decoration:none;white-space:nowrap;flex:none}.ph svg{width:14px;height:14px}.ph.good{color:var(--greentext)}.ph.warm{color:var(--amber)}
main{max-width:960px;margin:0 auto;padding:36px 16px 80px}main.narrow{max-width:640px}
h1{font-size:28px;line-height:1.2;font-weight:600;letter-spacing:-.02em;margin:0 0 6px;text-wrap:balance}
h2{font-size:17px;font-weight:600;letter-spacing:-.01em;margin:0 0 4px}
.lead{color:var(--mute);margin:0 0 24px;max-width:56ch}
.sech{font-size:10px;text-transform:uppercase;letter-spacing:.14em;color:var(--mute);font-weight:500;margin:32px 0 10px}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:20px;margin:0 0 10px}
.muted{color:var(--mute)}.small{font-size:13px}.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.spread{justify-content:space-between}.t{font-weight:600}
label{display:block;font-size:13px;font-weight:500;margin:16px 0 6px}label .muted{font-weight:400}label.check{display:flex;gap:8px;align-items:center;font-weight:400;font-size:14px}
textarea,input[type=password],input[type=email],input[type=text],input[type=url],input[type=tel],input[type=datetime-local],input[type=time]{width:100%;font:inherit;font-size:15px;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink)}
input[type=time]{width:auto;padding:6px 8px;font-size:14px}
textarea:focus,input:focus,select:focus{outline:none;border-color:var(--ink)}textarea{min-height:90px;resize:vertical;line-height:1.5}
button,.btn{font-family:inherit;font-size:14px;font-weight:500;background:var(--ink);color:var(--paper);border:1px solid var(--ink);border-radius:8px;padding:9px 16px;cursor:pointer;text-decoration:none;display:inline-block}
button:hover,.btn:hover{opacity:.88}button.ghost,.btn.ghost{background:var(--card);color:var(--ink);border-color:var(--line);font-size:13px;padding:6px 12px}button.ghost:hover,.btn.ghost:hover{border-color:var(--ink);opacity:1}
button:disabled{opacity:.4;cursor:default}button.link{background:none;border:0;color:var(--mute);padding:0;font-size:13px;text-decoration:underline}
select{font:inherit;font-size:15px;padding:10px 12px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);width:100%}
.pill{display:inline-flex;align-items:center;gap:5px;font-size:10px;text-transform:uppercase;letter-spacing:.06em;border:1px solid var(--line);border-radius:999px;padding:2px 9px;color:var(--mute);white-space:nowrap;background:var(--card)}
.pill.good{color:var(--greentext);border-color:var(--green);background:var(--greenbg)}.pill.warm{color:var(--amber);border-color:var(--amber);background:var(--amberbg)}.pill.hot{color:var(--red);border-color:var(--red)}
.note{border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin:12px 0;font-size:13px;background:var(--paper)}
.note.ok{color:var(--greentext);border-color:var(--green);background:var(--greenbg)}.note.bad{color:var(--red);border-color:var(--red)}.note.warm{color:var(--amber);border-color:var(--amber);background:var(--amberbg)}
.none{font-size:13px;color:var(--mute);padding:14px 4px}
code{font-family:'JetBrains Mono',ui-monospace,monospace;font-size:.88em;background:var(--card);border:1px solid var(--line);border-radius:5px;padding:1px 5px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:20px 0 8px}
.stat{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px}.stat b{display:block;font:500 24px/1.2 'JetBrains Mono',ui-monospace,monospace;margin-top:2px}
.steps{display:flex;gap:6px;margin:0 0 28px;font-size:10px;text-transform:uppercase;letter-spacing:.1em;flex-wrap:wrap}
.steps a,.steps span{display:flex;align-items:center;gap:7px;padding:6px 11px;border:1px solid var(--line);border-radius:999px;color:var(--mute);text-decoration:none;background:var(--card)}
.steps .on{color:var(--paper);background:var(--ink);border-color:var(--ink)}.steps .done{color:var(--ink)}.steps i{font-style:normal;opacity:.6}
.hours{display:grid;grid-template-columns:auto auto 1fr;gap:8px 14px;align-items:center;font-size:14px}.hours label{margin:0}
details.item{background:var(--card);border:1px solid var(--line);border-radius:10px;margin:0 0 8px}details.item>summary{padding:12px 16px;cursor:pointer;list-style:none;display:flex;gap:10px;align-items:center;justify-content:space-between}
details.item>summary::-webkit-details-marker{display:none}details.item[open]>summary{border-bottom:1px solid var(--line)}details.item .in{padding:14px 16px}
details.how{margin:8px 0;font-size:14px}details.how summary{cursor:pointer;font-weight:500}details.how ol{margin:8px 0 0;padding-left:20px;color:var(--mute)}
.fact{display:grid;grid-template-columns:1fr auto;gap:4px 12px;padding:12px 0;border-top:1px solid var(--line)}.fact:first-child{border-top:0}.fact>.pill{align-self:start}.fact .t{font-size:14px}.fact p{margin:2px 0 0;font-size:14px;color:var(--mute)}
.chat{display:flex;flex-direction:column;gap:8px;min-height:220px;max-height:440px;overflow-y:auto;padding:4px 2px 12px}
.msg{max-width:82%;padding:9px 13px;border-radius:14px;font-size:15px;line-height:1.45;white-space:pre-wrap}
.msg.envoy{align-self:flex-start;background:var(--paper);border:1px solid var(--line);border-bottom-left-radius:4px}
.msg.line{align-self:flex-end;background:var(--ink);color:var(--paper);border-bottom-right-radius:4px}
.did{align-self:flex-start;display:inline-flex;gap:6px;align-items:center;font:500 11px/1 'JetBrains Mono',ui-monospace,monospace;color:var(--greentext);border:1px solid var(--green);background:var(--greenbg);border-radius:999px;padding:5px 10px}
.did.no{color:var(--mute);border-color:var(--line);background:var(--card)}
.say{display:flex;gap:8px;margin-top:8px}.say input{flex:1;min-width:0}
.tries{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0 0}.tries button{font-size:12px;padding:5px 10px}
.kv{display:grid;grid-template-columns:fit-content(45%) minmax(0,1fr);gap:8px 18px;font-size:14px;margin:12px 0 0}.kv dt{color:var(--mute)}.kv dd{margin:0;font-weight:500;white-space:pre-wrap}
.ask{border:1px solid var(--amber);background:var(--amberbg);border-radius:10px;padding:14px 16px;margin:0 0 10px}.ask form{display:flex;gap:8px;margin-top:10px}.ask input{flex:1;min-width:0}
.callbar{display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin:0 0 10px}
.callbtn{display:inline-flex;align-items:center;gap:10px;font-size:16px;font-weight:600;padding:13px 24px;border-radius:999px}.callbtn i{width:10px;height:10px;border-radius:50%;background:var(--green);display:block}
.callbtn.on{background:var(--card);color:var(--red);border-color:var(--red)}.callbtn.on i{background:var(--red);animation:pulse 1.2s ease-in-out infinite}@keyframes pulse{50%{opacity:.3}}
.voice{display:flex;align-items:center;gap:8px;margin:0;font-size:13px;font-weight:500}.voice select{width:auto;padding:8px 10px;font-size:14px;text-transform:capitalize}
.meters{display:flex;gap:18px;align-items:center;font:500 10px 'JetBrains Mono',ui-monospace,monospace;text-transform:uppercase;letter-spacing:.08em;color:var(--mute);min-height:16px}
.meter{display:inline-block;width:80px;height:6px;border-radius:3px;background:var(--line);overflow:hidden;vertical-align:middle;margin-left:6px}.meter b{display:block;height:100%;width:0;background:var(--green);transition:width .08s linear}
.tpl{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 16px}.two{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}
pre.code,details.fx pre{margin:6px 0 0;font:400 12px/1.5 'JetBrains Mono',ui-monospace,monospace;white-space:pre-wrap;word-break:break-word;background:var(--paper);border:1px solid var(--line);border-radius:6px;padding:8px 10px}
.kv dd{word-break:break-word;min-width:0}
.trywrap{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:12px;align-items:start}main.narrow .trywrap{display:block}
.trail{position:sticky;top:72px;max-height:calc(100vh - 96px);overflow-y:auto;padding:16px}main.narrow .trail{position:static;max-height:none}
details.fx{border-top:1px solid var(--line);padding:9px 0}details.fx:first-child{border-top:0}details.fx>summary{cursor:pointer;list-style:none;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:13px}details.fx>summary::-webkit-details-marker{display:none}
.fxt{font-weight:500;flex:1;min-width:130px}.fxw{font:400 11px 'JetBrains Mono',ui-monospace,monospace;color:var(--mute)}details.fx .in{padding:8px 0 2px}details.fx .kv{font-size:13px;margin:4px 0 10px;grid-template-columns:fit-content(45%) minmax(0,1fr)}
.next .nx{display:grid;gap:2px;min-width:0}.next .nb{flex:none;gap:6px}.next .nb button{padding:8px 14px;font-size:14px}.next .ctx{border-left:3px solid var(--line);background:var(--paper);border-radius:0 10px 10px 0;padding:10px 14px;font-size:14px}
.seg{display:inline-flex;margin:0;border:1px solid var(--line);border-radius:8px;background:var(--card);padding:2px}.seg button{background:none;border:0;color:var(--mute);font-size:13px;padding:6px 12px;border-radius:6px}.seg button.on{background:var(--ink);color:var(--paper)}
@media (max-width:640px){details.next>summary{display:grid}}
div.fx{border-top:1px solid var(--line);padding:9px 0;font-size:13px}.sech+div.fx,.sech+details.fx{border-top:0}
.callcols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 32px}.callcols .sech{margin-top:24px}.words{display:grid;gap:12px}.words>div{display:grid;gap:4px;justify-items:start}.words .us{justify-items:end}.words .micro{text-transform:none;letter-spacing:0}
@media (max-width:860px){.callcols{display:block}.trywrap{display:block}.trail{position:static;max-height:none}}
@media (max-width:760px){.top .in{gap:6px 10px}.bizname{max-width:13ch}.nav{order:5;flex:0 0 100%;justify-content:space-between;margin:0 -6px 6px;font-size:13px}.nav a{padding:7px 6px}.who .mail{display:none}}
@media (max-width:420px){.ph span{display:none}}
@media (max-width:560px){h1{font-size:23px}.msg{max-width:92%}.two{grid-template-columns:1fr}}`;

// The office's own phone as the line, as its row has it: is there a code, and what the phone last said about itself.
// Connected means heard from in the last three minutes (the Phone Line app says hello every minute).
export const lineState = (biz) => {
  let d = {}; try { d = JSON.parse(biz.line_device || '{}'); } catch { /* nothing yet */ }
  const seen = biz.line_seen_at || '';
  return { code: Boolean(biz.line_code), connected: Boolean(biz.line_code && seen && Date.now() - Date.parse(seen) < 180000), device: d.device || '', android: d.android || '', seen_at: seen };
};
const HANDSET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>';

// user: { email, operator, trunk: the install has a SIP trunk, many: they have other offices } or null. biz: the office whose pages
// these are (adds its name, its nav and how its phone line is). on: which nav item is lit.
// One install is one office: the logo opens that office, and its name is a way to the others only for somebody who has several.
export function shell({ title, user, biz, on = '', body, script = '', narrow = false }) {
  const home = biz ? `/b/${biz.id}` : '/app';
  const nav = biz ? [['', 'Errands'], ['/actions', 'Actions'], ['/setup', 'Settings']].map(([p, l]) => `<a href="${home}${p}"${on === l ? ' class="on" aria-current="page"' : ''}>${l}</a>`).join('') : '';
  const name = biz ? esc(biz.name || 'New office') : '';
  const office = !biz ? '' : user && user.many ? `<a class="bizname" href="/app" title="All offices">${name}</a>` : `<span class="bizname">${name}</span>`;
  const s = biz ? lineState(biz) : null;
  const ph = !biz ? '' : s.connected ? ['good', 'Phone connected', s.device || 'Android phone'] : user && user.trunk ? ['good', 'Line connected', 'Calls go out through the SIP trunk']
    : s.code ? ['warm', 'Phone offline', 'The phone was not heard from in the last minutes'] : ['', 'No phone line', 'Connect a phone'];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · Envoy</title>
<link rel="icon" href="${ICON}">${FONTS}<style>${CSS}</style></head><body>
<header class="top"><div class="in"><a class="brand" href="${home}">${LOGO}<span class="wm">Envoy</span></a>${office}<nav class="nav">${nav}</nav>
${ph ? `<a class="ph ${ph[0]}" href="${home}/setup?step=3" title="${esc(ph[2])}" aria-label="${ph[1]}">${HANDSET}<span>${ph[1]}</span></a>` : ''}<span class="who">${user ? `<span class="mail">${esc(user.email || 'Owner')} · </span><a href="/out">Sign out</a>` : ''}</span></div></header>
<main${narrow ? ' class="narrow"' : ''}>${body}</main>${script ? `<script>${script}</script>` : ''}</body></html>`;
}
// the Phone Line app: one app for Envoy and AI Rep, its source and its download live in AI Rep's repository (phone/app)
export const APP = 'https://github.com/LevNyyon/airep/releases/latest/download/phoneline.apk', APP_SOURCE = 'https://github.com/LevNyyon/airep/tree/main/phone/app';
