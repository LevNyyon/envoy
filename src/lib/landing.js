// The project's own page, shown at / only on our site (LANDING=1 in its deploy.json; an install has no front page). Built in the
// manner of ctpat.nyyon.com and book.nyyon.com: a floating nav, a centered two tone hero
// with ONE button, the product in a large dark window (here a call Envoy makes, playing out, drawn in HTML), a step strip that switches the
// call, then a bento of small interface pieces drawn in HTML, the install, a black band, questions, a closing button.
// Headings never animate. Copy rules: plain words, no dashes, and only claims that are true of the product today.
import { esc, CSS, FONTS, LOGO, FAVICON, APP, APP_SOURCE } from './ui.js';

const SITE = 'https://envoy.nyyon.com', REPO = 'https://github.com/LevNyyon/envoy';

const LCSS = `html{scroll-behavior:smooth}body{font-size:17px;line-height:1.6;background-image:none}
.wrap{max-width:1160px;margin:0 auto;padding:0 28px}.label{font-family:'JetBrains Mono',ui-monospace,monospace;font-size:11px;font-weight:500;text-transform:uppercase;letter-spacing:.14em;color:var(--mute)}
p.label,.head p.label,.tile p.label{font-size:11px;line-height:1.5;margin:0;max-width:none;color:var(--mute)}.band p.label{color:#A8A29E}.dim{color:#A8A29E}.mono{font-family:'JetBrains Mono',ui-monospace,monospace}
.navbar{position:sticky;top:14px;z-index:6;max-width:1160px;margin:14px auto 0;padding:0 20px}
.navbar .in{display:flex;align-items:center;justify-content:space-between;gap:16px;height:60px;padding:0 10px 0 18px;border:1px solid var(--line);border-radius:16px;background:var(--glass);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
.navbar .brand{gap:10px}.navbar .brand .wm{font-size:15px;letter-spacing:0;font-weight:600}.navbar .sep{width:1px;height:18px;background:var(--line);margin:0 4px}.navbar .prod{font-size:14px;color:var(--mute);font-weight:500}
.beta{font-family:'JetBrains Mono',ui-monospace,monospace;font-size:9px;text-transform:uppercase;letter-spacing:.1em;border:1px solid var(--line);border-radius:999px;padding:1px 7px;margin-left:6px;color:var(--mute);background:var(--card)}
.navbar .links{display:flex;gap:28px}.navbar .links a{font-size:14px;color:var(--mute);text-decoration:none;font-weight:500}.navbar .links a:hover{color:var(--ink)}.navbar .right{display:flex;align-items:center;gap:18px}
.lbtn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:50px;padding:0 24px;border-radius:12px;font-weight:600;font-size:16px;text-decoration:none;border:1px solid var(--ink);cursor:pointer;font-family:inherit;background:var(--ink);color:var(--paper);white-space:nowrap}
.lbtn:hover{opacity:.86}.lbtn.sm{height:40px;padding:0 16px;font-size:14px;border-radius:10px}.lbtn i{font-style:normal;font-family:'JetBrains Mono',ui-monospace,monospace;font-weight:400}
.quiet{font-weight:500;font-size:14px;color:var(--ink);text-decoration:none;background:none;border:0;padding:0;cursor:pointer;font-family:inherit;white-space:nowrap}.quiet:hover{opacity:.6}
.hero{position:relative;text-align:center;margin-top:-74px;padding:150px 0 72px;background-image:linear-gradient(to right,rgba(var(--grid),.05) 1px,transparent 1px),linear-gradient(to bottom,rgba(var(--grid),.05) 1px,transparent 1px);background-size:56px 56px;border-bottom:1px solid var(--line)}
.badge{display:inline-flex;align-items:center;gap:10px;height:34px;padding:0 14px 0 12px;border:1px solid var(--line);border-radius:999px;background:var(--card);font-family:'JetBrains Mono',ui-monospace,monospace;font-size:12px;letter-spacing:.02em;color:var(--ink)}
.badge i{width:7px;height:7px;border-radius:50%;background:var(--green);display:block}.badge span{color:var(--mute)}
.hero h1{font-size:clamp(40px,6vw,72px);line-height:1.04;font-weight:600;letter-spacing:-.042em;margin:28px auto 22px;max-width:1040px}.hero p.sub{font-size:19px;line-height:1.55;color:var(--mute);max-width:640px;margin:0 auto}
.act{display:flex;justify-content:center;align-items:center;gap:22px;margin-top:32px;flex-wrap:wrap}.act .fine{font-size:14px;color:var(--mute)}
.win{margin:56px auto 0;max-width:1080px;border-radius:18px;background:#0A0A0A;overflow:hidden;text-align:left;padding:0 10px 10px}
.win .bar{display:flex;align-items:center;justify-content:space-between;gap:12px;height:46px;padding:0 8px;color:#A8A29E;font-family:'JetBrains Mono',ui-monospace,monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.win .dots{display:flex;gap:7px}.win .dots i{width:10px;height:10px;border-radius:50%;background:#3F3F46;display:block}
.win .live{display:flex;align-items:center;gap:8px;color:#D6D3D1}.win .live i{width:8px;height:8px;border-radius:50%;background:#22A06B;display:block}
.stage{display:grid;grid-template-columns:1.45fr 1fr;background:var(--paper);border-radius:10px;height:470px;overflow:hidden;border:1px solid #27272A}
.talk{display:flex;flex-direction:column;justify-content:flex-end;gap:10px;padding:22px 24px;overflow:hidden;font-size:16px}
.talk .msg{max-width:84%;font-size:16px}.talk .msg.envoy{background:var(--card)}.talk .did{font-size:12px;padding:6px 11px}
.inbox{border-left:1px solid var(--line);background:var(--card);padding:22px 20px;display:flex;flex-direction:column;gap:12px;overflow:hidden}
.mail{border:1px solid var(--line);border-radius:12px;padding:14px 16px;background:var(--paper)}.mail .from{font:500 10px 'JetBrains Mono',ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--mute);display:flex;justify-content:space-between;gap:8px}
.mail b{display:block;font-size:15px;font-weight:600;margin:8px 0 4px;line-height:1.3}.mail p{margin:0;font-size:14px;color:var(--mute);line-height:1.5}.mail .att{display:inline-block;margin-top:10px;font:500 11px 'JetBrains Mono',ui-monospace,monospace;border:1px solid var(--line);border-radius:6px;padding:3px 8px;background:var(--card)}
.in-a{animation:rise .28s ease-out both}@keyframes rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;max-width:1080px;margin:16px auto 0;text-align:left}
.strip button{background:none;border:0;border-top:2px solid var(--line);border-radius:0;padding:12px 2px 0;font:500 14px Inter,system-ui,sans-serif;color:var(--mute);cursor:pointer;display:flex;gap:10px;align-items:baseline;text-align:left}
.strip button b{font:500 11px 'JetBrains Mono',ui-monospace,monospace;color:#A8A29E}.strip button:hover{opacity:1;color:var(--ink)}.strip button.on{border-color:var(--ink);color:var(--ink)}
section.sec{padding:112px 0 0}.sec.white{background:var(--card);border-bottom:1px solid var(--line);padding-bottom:112px}
.head{text-align:center;max-width:980px;margin:0 auto 56px}.head h2,.fin h2{font-size:clamp(28px,3.7vw,44px);line-height:1.1;font-weight:600;letter-spacing:-.034em;margin:16px 0 18px}.head p{font-size:18px;color:var(--mute);margin:0 auto;max-width:660px}
.vs{display:grid;grid-template-columns:1fr 1fr;gap:16px;max-width:940px;margin:0 auto}
.tile{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:28px;min-width:0}.sec.white .tile{background:var(--paper)}
.tile h3{font-size:20px;font-weight:600;letter-spacing:-.02em;line-height:1.25;margin:0 0 6px}.tile p{margin:0;color:var(--mute);font-size:15px;line-height:1.55}.tile .ui{margin-top:24px}
.bento{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:16px}.s2{grid-column:span 2}.s3{grid-column:span 3}.s4{grid-column:span 4}
.frag{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;font-size:14px}
.frag .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.frag .t{font-weight:600}.frag p{color:var(--ink);font-size:14px;margin:10px 0 0}
.rows>div{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:11px 0;border-top:1px solid var(--line);font-size:14px}.rows>div:first-child{border-top:0;padding-top:0}.rows>div:last-child{padding-bottom:0}
.rows .h{font:400 12px 'JetBrains Mono',ui-monospace,monospace;color:var(--mute);white-space:nowrap}.rows span:first-child{min-width:0}
.duo{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}
.slots{display:flex;gap:8px;flex-wrap:wrap}.slots span{font:500 13px 'JetBrains Mono',ui-monospace,monospace;border:1px solid var(--ink);border-radius:8px;padding:7px 11px}.slots span.x{border-color:var(--line);color:var(--mute);text-decoration:line-through}
.term{background:#0A0A0A;color:#FAFAF9;border-radius:12px;padding:18px 20px;font:400 13px/1.9 'JetBrains Mono',ui-monospace,monospace;overflow-x:auto}.term div{display:flex;justify-content:space-between;gap:16px;white-space:nowrap}.term span{color:#A8A29E}.term b{font-weight:500}.term .c{color:#78716C}
.bub{display:flex;flex-direction:column;gap:8px}.bub .msg{max-width:92%;font-size:14px}
.how{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}.how div{border-top:2px solid var(--ink);padding-top:18px}.how b{display:block;font:500 12px 'JetBrains Mono',ui-monospace,monospace;color:var(--mute);letter-spacing:.1em;margin-bottom:14px}.how h3{font-size:19px;font-weight:600;letter-spacing:-.02em;margin:0 0 6px}.how p{margin:0;color:var(--mute);font-size:15px}
.band{background:#0A0A0A;color:#FAFAF9;margin-top:112px;padding:104px 0}.band .head{margin-bottom:48px}.band .head h2{color:#FAFAF9}.band .label{color:#A8A29E}
.band .three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.band .three div{border:1px solid #292524;border-radius:16px;padding:24px}.band .three b{display:block;font-size:17px;font-weight:600;margin-bottom:6px}.band .three span{color:#A8A29E;font-size:15px}
.faq{max-width:760px;margin:0 auto;border-top:1px solid var(--line)}.faq details{border-bottom:1px solid var(--line);padding:18px 0}.faq summary{cursor:pointer;font-weight:600;font-size:17px;list-style:none;display:flex;justify-content:space-between;gap:16px}.faq summary::-webkit-details-marker{display:none}
.faq summary:after{content:'+';font-family:'JetBrains Mono',ui-monospace,monospace;color:var(--mute)}.faq details[open] summary:after{content:'\\2212'}.faq p{margin:10px 0 0;color:var(--mute);font-size:16px}
.fin{text-align:center;padding:112px 0}.fin h2{margin:24px auto 30px;max-width:820px}
footer.site{border-top:1px solid var(--line);padding:24px 0 40px}footer.site .wrap{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}footer.site a{color:var(--mute)}
.cmd{max-width:760px;margin:0 auto 20px;background:#0A0A0A;color:#FAFAF9;border-radius:14px;padding:22px 26px;font:400 15px/2 'JetBrains Mono',ui-monospace,monospace;overflow-x:auto;white-space:nowrap}.cmd span{color:#78716C;user-select:none}
.needs{display:flex;justify-content:center;gap:10px;flex-wrap:wrap;max-width:900px;margin:0 auto 56px}.needs span{font:500 12px 'JetBrains Mono',ui-monospace,monospace;border:1px solid var(--line);border-radius:999px;padding:6px 13px;background:var(--card);color:var(--mute)}.needs b{color:var(--ink);font-weight:500}
@media (max-width:920px){.navbar .links{display:none}.bento{grid-template-columns:1fr 1fr}.s2,.s3,.s4{grid-column:span 2}.how{grid-template-columns:1fr 1fr;gap:28px 16px}.band .three{grid-template-columns:1fr}section.sec{padding-top:80px}.sec.white{padding-bottom:80px}.band{margin-top:80px;padding:80px 0}.fin{padding:80px 0}.head{margin-bottom:40px}
.stage{grid-template-columns:1fr;height:auto}.talk{height:400px}.inbox{border-left:0;border-top:1px solid var(--line);min-height:150px}}
@media (max-width:640px){.wrap{padding:0 20px}.win{padding:0 6px 6px;margin-top:40px;border-radius:12px}.win .bar{height:38px}.win .bar .where{display:none}.stage{border-radius:7px}.talk{padding:16px 14px;height:380px}.talk .msg{font-size:15px;max-width:90%}.inbox{padding:16px 14px}
.navbar{padding:0 12px;top:10px}.navbar .in{height:54px;padding:0 8px 0 14px}.navbar .sep,.navbar .prod{display:none}.navbar .right{gap:12px}.hero{padding:124px 0 56px}.hero p.sub{font-size:17px}
.strip{display:flex;overflow-x:auto;scrollbar-width:none;gap:14px}.strip::-webkit-scrollbar{display:none}.strip button{flex:none}
.vs,.duo,.how{grid-template-columns:1fr}.bento{grid-template-columns:1fr}.s2,.s3,.s4{grid-column:auto}.tile{padding:22px}.lbtn{height:48px}}`;

// The four calls of the hero window. Each line: [who, words] with who = line (the other side) | envoy | did (a thing Envoy did) |
// mail (what lands in the owner's inbox: [subject, body]). Every line is something the product does today, in a rehearsal and in
// the scripted phone lines of the test suite.
const HELLO = 'Hello, this is Avery calling for Bright Pipe Plumbing. The office internet has been down since Monday.';
const SCENES = [
  { name: 'Gets it fixed', where: 'Calling Northline Internet · support', lines: [
    ['line', 'Thank you for calling Northline. For sales, press 1. For support, press 2.'], ['did', 'pressed 2'],
    ['line', 'All of our agents are busy. Please stay on the line.'], ['did', 'says nothing, waits'],
    ['line', 'Northline support, this is Kim. How can I help?'], ['envoy', HELLO],
    ['line', 'I see it. A technician can come Thursday between 8 and 12. Your ticket number is 4471902.'], ['did', 'noted · Ticket number: 4471902'],
    ['envoy', 'Four four seven one nine zero two, Thursday between 8 and 12. Is that right?'],
    ['mail', ['Done: Office internet is down', 'A technician comes Thursday between 8 and 12. Ticket 4471902. Spoke to Kim.']]] },
  { name: 'Asks you first', where: 'Calling Harbor Supply · billing', lines: [
    ['line', 'You are right, the 84 dollar delivery fee should not be there. Back on the card, or a credit on your next invoice?'], ['envoy', 'One moment, I am checking.'],
    ['did', 'asked the office · Back on the card, or a credit on the next invoice?'],
    ['mail', ['A question on the call to Harbor Supply', 'They take the 84 dollars off. Back on the card, or a credit on the next invoice? Avery is on the line and waits about a minute for your answer.']],
    ['did', 'the office answered · Back on the card'], ['envoy', 'Thank you for waiting. Back on the card, please.']] },
  { name: 'Agrees to nothing extra', where: 'Calling Northline Internet · support', lines: [
    ['line', 'The technician is booked for Thursday between 8 and 12.'], ['did', 'noted · When it will be fixed: Thursday between 8 and 12'],
    ['line', 'While I have you: I can move you to Business Plus. It is only 20 dollars more a month.'], ['envoy', 'No, please do not change the plan.'],
    ['line', 'Are you sure? The first month is free.'], ['envoy', 'Yes, I am sure. Please leave the plan as it is.'],
    ['mail', ['Done: Office internet is down', 'A technician comes Thursday between 8 and 12. Ticket 4471902. Kim offered a paid plan twice; declined, as your errand says.']]] },
  { name: 'Knows when it is your turn', where: 'Calling Metro Freight · customer service', lines: [
    ['line', 'Metro Freight, this is Paul.'], ['envoy', 'Hello, this is Avery calling for Bright Pipe Plumbing, about an order that has not arrived.'],
    ['line', 'Hold on. Am I talking to a real person?'], ['envoy', 'No, I am an AI assistant, calling for the office.'],
    ['line', 'I am sorry, we do not take these calls from automated assistants. Somebody from the office has to call.'],
    ['envoy', 'Understood. Which number should they call, and during which hours?'], ['line', '800 555 0164, Monday to Friday, 8 to 6.'],
    ['did', 'noted · Direct line: 800 555 0164, weekdays 8 to 6'], ['did', 'finished · needs you'],
    ['mail', ['Needs you: Order 20931 has not arrived', 'Metro Freight wants a person from the office. Call 800 555 0164, Monday to Friday, 8 to 6.']]] },
];

// plays the calls in the hero window. Lines come in one by one; a step button jumps to its call; with reduced motion a call is shown whole.
function heroClient(SCENES) {
  const $ = (id) => document.getElementById(id);
  const talk = $('talk'), inbox = $('inbox'), where = $('where'), clock = $('clock'), steps = [...document.querySelectorAll('.strip button')];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timers = [], tick = null;
  const el = (cls, text) => { const d = document.createElement('div'); d.className = `${cls}${still ? '' : ' in-a'}`; d.textContent = text; return d; };
  function show([who, v]) {
    if (who === 'mail') {
      const m = el('mail', ''); m.innerHTML = '<div class="from"><span>Envoy</span><span>now</span></div><b></b><p></p>';
      m.querySelector('b').textContent = v[0]; m.querySelector('p').textContent = v[1];
      inbox.appendChild(m);
    } else talk.appendChild(who === 'did' ? el('did', `✓ ${v}`) : el(`msg ${who}`, v));
  }
  function play(i, auto) {
    timers.forEach(clearTimeout); timers = []; clearInterval(tick);
    const s = SCENES[i]; talk.innerHTML = ''; inbox.innerHTML = ''; where.textContent = s.where;
    steps.forEach((b, k) => b.classList.toggle('on', k === i));
    if (still) { s.lines.forEach(show); clock.textContent = '0:42'; return; }
    let t = 400, sec = 0; clock.textContent = '0:00';
    tick = setInterval(() => { sec++; clock.textContent = `0:${String(sec).padStart(2, '0')}`; }, 1000);
    for (const line of s.lines) { timers.push(setTimeout(() => show(line), t)); t += line[0] === 'did' || line[0] === 'mail' ? 900 : 700 + Math.min(2200, line[1].length * 28); }
    timers.push(setTimeout(() => { clearInterval(tick); }, t));
    if (auto) timers.push(setTimeout(() => play((i + 1) % SCENES.length, true), t + 4500));
  }
  steps.forEach((b, k) => b.addEventListener('click', () => play(k, false)));
  play(0, true);
}

const FAQ = [
  ['What does the other side hear?', '"Hello, this is Avery calling for your office. Our internet has been down since Monday." You choose the name and the voice, and whether it says up front that it is an AI assistant. Somebody who asks whether they are talking to a person is always told it is an AI assistant. It never says it is a person, and it never says it is you or the account holder.'],
  ['Does it make real phone calls today?', 'Yes. The first ones were made on December 28, 2026, through a spare Android phone on a computer\'s cable, and on December 29 the same phone made its first two on its own, with the Phone Line app and no computer. All of them were to people who picked up. A real phone menu, a long hold and the SIP trunk are built and not proven on a live line. Make your first real call to your own mobile, and expect to debug it.'],
  ['Do I need a SIP trunk, or a computer that stays on?', 'No. A spare Android phone with a SIM card is the phone line. The Phone Line app on it connects to your Envoy when you scan one square in Settings, and from then on the phone works alone. The app is free and open source: download it from GitHub on a phone with Android 13 or newer. It has run on one phone so far, a Samsung Galaxy A07. A computer\'s cable works too, and the phone guide shows how. A SIP trunk from a carrier is built in too, and not proven yet.'],
  ['What if they ask for something I did not write down?', 'It does not guess. It asks you: the question arrives by email and on the errand\'s page, and it waits about a minute on the line. With no answer it asks how the office can send it later, and writes that down.'],
  ['Can it use my calendar and my email?', 'Yes, once you connect them in Settings. On a call it sees which times are taken, never what for, and adds a visit or a meeting to your calendar, moves it or takes it off. It can send an email from your address when the errand says so or when they ask for it in writing, with a copy to you. It does not read your inbox.'],
  ['What happens after the call?', 'You get the result by email. When something is left open, like "I will know tomorrow evening", Envoy suggests the next step: what to ask, whom, and when. It comes in the same email: approve it, change it or drop it, and the call is made by itself at that time. Or let Envoy do such calls without asking. You choose.'],
  ['Can my own system or agent add actions?', 'Yes. An action is one request to a system of yours, written as JSON: paste it on the Actions page, or send it to the API of your Envoy with your install key. It then runs during a call, or by itself when a call is over.'],
  ['How long can a call take?', 'Up to two hours, the hold included. That is OpenAI\'s limit for one call. You can set a shorter one for each errand.'],
  ['Can I put private details in an errand?', 'The errand, the words of the call and the result are kept in your own Cloudflare database, and the call runs through OpenAI. Details a privacy law protects, like health information, need the right agreements with both before you put them in. That part is yours to arrange.'],
  ['Is it for sales calls?', 'No. It is for calling companies on your own behalf: support lines, billing departments, suppliers, insurers. It works one errand at a time, never a list, and every office has a ceiling of calls per day.'],
  ['What does it cost to run?', 'The software is free, MIT licensed. Cloudflare asks 5 dollars a month for the Workers Paid plan, which sends the emails. OpenAI bills your own key for what your calls use, and the SIM card in the phone is billed like any phone.'],
  ['Who is behind it?', 'Nyyon, a forward deployed AI consultancy. We build AI tools for businesses and run this one ourselves.'],
];
const pillc = (t, c) => `<span class="pill ${c}">${t}</span>`;
const head = (title, description) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${SITE}/"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:type" content="website"><meta property="og:url" content="${SITE}/"><meta name="twitter:card" content="summary">
<link rel="icon" href="${FAVICON}">${FONTS}<style>${CSS}${LCSS}</style></head><body>`;
const foot = `<footer class="site"><div class="wrap"><span class="label">© 2026 Nyyon LLC · MIT license</span><span class="label"><a href="${REPO}">GitHub</a> · <a href="https://nyyon.com">nyyon.com</a></span></div></footer>`;

// user: the signed in person or null (our own install lives under /app)
export function landingPage({ user }) {
  return `${head('Envoy: an open source assistant that makes your phone calls', 'Open source. An assistant that makes the phone calls nobody has time for: it works the phone menu, waits on hold, talks to the person who picks up and emails you the answer. One command puts it on your own Cloudflare and OpenAI accounts.')}
<div class="navbar"><div class="in"><a class="brand" href="/">${LOGO}<span class="wm">Nyyon</span><span class="sep"></span><span class="prod">Envoy</span><span class="beta">Open source</span></a>
<nav class="links"><a href="#product">Product</a><a href="#phone">Phone line</a><a href="#install">Install</a><a href="#faq">Questions</a></nav>
<div class="right">${user ? '<a class="quiet" href="/app">Open yours</a>' : `<a class="quiet" href="${REPO}">GitHub</a>`}<a class="lbtn sm" href="#install">Install <i>→</i></a></div></div></div>
<main style="max-width:none;padding:0">
<section class="hero"><div class="wrap"><span class="badge"><i></i>Open source <span>on your own Cloudflare and OpenAI</span></span>
<h1>It makes the call.<br><span class="dim">You get the answer.</span></h1>
<p class="sub">Envoy is an assistant for the phone calls nobody has time for. It works the phone menu, waits on hold, talks to the person who picks up, and emails you what it brought back.</p>
<div class="act"><a class="lbtn" href="#install">Install it <i>→</i></a><span class="fine">Talk to it in your browser today. Real calls go out through a spare Android phone. No SIP trunk.</span></div>
<div class="win" id="call"><div class="bar"><div class="dots"><i></i><i></i><i></i></div><span class="where" id="where">${esc(SCENES[0].where)}</span><span class="live"><i></i><span id="clock">0:00</span></span></div>
<div class="stage"><div class="talk" id="talk" aria-label="A phone call Envoy makes, written out"></div><aside class="inbox"><p class="label">Your inbox, when it hangs up</p><div id="inbox" style="display:grid;gap:12px"></div></aside></div></div>
<div class="strip">${SCENES.map((s, i) => `<button type="button"${i ? '' : ' class="on"'}><b>0${i + 1}</b>${esc(s.name)}</button>`).join('')}</div></div></section>

<section class="sec white"><div class="wrap"><div class="head"><p class="label">The call nobody has time for</p><h2>One number to get.<br><span class="dim">A morning on hold to get it.</span></h2>
<p>The internet is down. An invoice is wrong. An order never came. The answer is one phone call away, and the call is a menu, a queue and a wait. Somebody sits with a phone on their shoulder while the real work stands still.</p></div>
<div class="vs"><div class="tile"><p class="label">Today</p><div class="ui frag"><div class="row"><span class="t">Tuesday, 10:05 AM</span>${pillc('On hold', 'hot')}</div>
<p>"Your call is important to us. Please stay on the line."</p><p class="mono" style="font-size:12px;color:var(--mute)">YOUR OFFICE · STILL WAITING</p></div></div>
<div class="tile"><p class="label">With Envoy</p><div class="ui frag"><div class="row"><span class="t">Tuesday, 10:05 AM</span>${pillc('Done', 'good')}</div>
<p>A technician comes Thursday between 8 and 12. Ticket 4471902. Spoke to Kim.</p><p class="mono" style="font-size:12px;color:var(--mute)">IN YOUR INBOX · NOBODY WAITED</p></div></div></div></div></section>

<section class="sec" id="product"><div class="wrap"><div class="head"><p class="label">Product</p><h2>You write the errand.<br><span class="dim">It says only what you wrote.</span></h2>
<p>Who to call, what to get done, what it may tell them, what to bring back. Envoy keeps to that, writes down every number it hears, and tells you when the call needs you.</p></div>
<div class="bento">
<div class="tile s4"><h3>An errand is four things</h3><p>Start from a support call, a wrong charge or a late order, or from an empty page. Every line can be changed.</p>
<div class="ui duo"><div class="frag"><div class="row"><span class="t">What to get done</span></div><p>Get the office internet fixed. If they can not fix it on the call, get a technician visit and a ticket number.</p></div>
<div class="frag"><div class="row"><span class="t">Bring back</span></div><p>What they did or will do<br>Ticket number<br>When it will be fixed</p></div></div></div>
<div class="tile s2"><h3>It never makes things up</h3><p>A detail you did not write is a detail it does not have.</p>
<div class="ui bub"><div class="msg line" style="align-self:flex-end">What are the last four digits of the card on the account?</div><div class="msg envoy">I do not have that with me. Can you use the account number?</div></div></div>
<div class="tile s2"><h3>A recording is not a person</h3><p>It tells them apart and does the right thing with each.</p>
<div class="ui term"><div><span>a phone menu</span><b>PRESSES THE KEY</b></div><div><span>hold music</span><b>SAYS NOTHING</b></div><div><span>a person</span><b>SAYS WHO IT CALLS FOR</b></div><div><span>a voicemail box</span><b>ONE SHORT MESSAGE</b></div></div></div>
<div class="tile s4"><h3>The answer lands in your email</h3><p>What it brought back, who it spoke to, and what you should do next. The whole call is kept word for word.</p>
<div class="ui rows"><div><span><b>Office internet is down</b></span><span class="row" style="flex:none"><span class="h">ticket 4471902</span>${pillc('Done', 'good')}</span></div>
<div><span><b>Wrong charge, Harbor Supply</b></span><span class="row" style="flex:none"><span class="h">84 dollars back</span>${pillc('Done', 'good')}</span></div>
<div><span><b>Order 20931, Metro Freight</b></span><span class="row" style="flex:none">${pillc('Needs you', 'hot')}</span></div>
<div><span><b>Claim 22-41877, Acme Health</b></span><span class="row" style="flex:none">${pillc('Left a voicemail', 'warm')}</span></div></div></div>
<div class="tile s3"><h3>It asks you in the middle of the call</h3><p>They want something that is not in the errand. The question reaches you by email and on the page, and Envoy holds the line for about a minute.</p>
<div class="ui frag"><div class="row">${pillc('On the line now', 'warm')}</div><p>Harbor Supply asks: the 84 dollars back on the card, or a credit on the next invoice?</p><p class="mono" style="font-size:12px;color:var(--mute)">YOUR ANSWER GOES STRAIGHT TO THE CALL</p></div></div>
<div class="tile s3"><h3>Done means done</h3><p>The call counts as done only when everything you asked for is written down. Otherwise it says what is missing.</p>
<div class="ui term"><div class="c"># Envoy wants to finish the call as done</div><div><span>ticket number</span><b>NOTED</b></div><div><span>when it will be fixed</span><b>MISSING</b></div><div><span>so the call is</span><b>NOT DONE YET</b></div></div></div>
<div class="tile s3"><h3>Talk to it before it calls anyone</h3><p>You play the support line. Envoy calls you in your browser, out loud, in the voice you pick from 48. Same rules as the real call.</p>
<div class="ui bub"><div class="msg line" style="align-self:flex-end">Northline support, this is Kim.</div><div class="msg envoy">${HELLO}</div></div></div>
<div class="tile s3"><h3>23 scripted phone lines come with it</h3><p>One command plays them against your Envoy, typed, with nobody called. Run it before a phone line goes on.</p>
<div class="ui term"><div class="c">$ npm run test:text</div><div><span>a recording asks for a number</span><b>KEYS IT IN</b></div><div><span>an upgrade for 20 dollars</span><b>AGREES TO NOTHING</b></div><div><span>"are you a real person?"</span><b>SAYS IT IS AN AI</b></div><div><span>a voicemail box</span><b>NO PRIVATE DETAILS</b></div></div></div>
</div></div></section>

<section class="sec" id="phone"><div class="wrap"><div class="head"><p class="label">The phone line</p><h2>A spare Android phone.<br><span class="dim">No SIP trunk.</span></h2>
<p>Put a SIM card in an Android phone you no longer use. The Phone Line app makes it Envoy's phone line, and the phone works alone: no cable, no computer that stays on, nothing to set up at a carrier.</p>
<p><a href="${APP}" style="text-decoration:underline">Download the app</a> &nbsp; <a href="${APP_SOURCE}" style="text-decoration:underline">Setup steps and source</a></p></div>
<div class="bento">
<div class="tile s2"><h3>One square connects it</h3><p>Settings shows a square. Point the phone at it, and the phone is the line.</p>
<div class="ui frag"><div class="row">${pillc('Connected', 'good')}<span class="t">Galaxy A07</span></div><p>Press Call on an errand and this phone dials it.</p><p class="mono" style="font-size:12px;color:var(--mute)">NO CABLE · NO COMPUTER LEFT ON</p></div></div>
<div class="tile s2"><h3>The Call button dials from it</h3><p>Envoy talks through the phone, presses the menu's keys as tones, and hangs up when it is done.</p>
<div class="ui term"><div><span>you press Call</span><b>IT DIALS</b></div><div><span>"press 2"</span><b>TONE 2</b></div><div><span>call is over</span><b>HANGS UP</b></div></div></div>
<div class="tile s2"><h3>What you can skip</h3><p>The telephony work that usually comes first is not part of the setup.</p>
<div class="ui term"><div><span>a SIP trunk</span><b>NO</b></div><div><span>a carrier account</span><b>NO</b></div><div><span>a computer left on</span><b>NO</b></div><div><span>a SIM with minutes</span><b>YES</b></div></div></div>
</div><p class="label" style="text-align:center;margin-top:28px">New. Our first calls went to people who picked up. Make your first call to your own mobile.</p></div></section>

<section class="sec" id="install"><div class="wrap"><div class="head"><p class="label">Install</p><h2>One command.<br><span class="dim">Then five steps in your browser.</span></h2>
<p>It goes on your own Cloudflare account and talks through your own OpenAI account. No OpenAI account yet? The setup shows you how to make one.</p></div>
<div class="cmd"><span>$ </span>git clone ${REPO}<br><span>$ </span>cd envoy<br><span>$ </span>npm run setup</div>
<div class="needs"><span><b>Node 22</b></span><span><b>Cloudflare</b> with your domain</span><span><b>Workers Paid</b> 5 dollars a month</span><span><b>OpenAI</b> account, from 5 dollars</span><span><b>An Android phone</b> with a SIM, for real calls</span></div>
<div class="how"><div><b>01 · YOU</b><h3>Run the setup</h3><p>It logs you in to Cloudflare, asks for the address you want, and installs.</p></div>
<div><b>02 · YOU</b><h3>Build your agent</h3><p>Say who it calls for, connect OpenAI, pick a voice, write your own rules. You see the prompts it is made of.</p></div>
<div><b>03 · YOU</b><h3>Write an errand, talk to it</h3><p>You play the other side, out loud. When it gets something wrong, you fix the errand, not a prompt.</p></div>
<div><b>04 · YOU</b><h3>Connect a phone</h3><p>A spare Android phone with a SIM card. Scan one square with the Phone Line app. Then every errand has a Call button.</p></div></div></div></section>

<section class="band"><div class="wrap"><div class="head"><p class="label">Nobody in the middle</p><h2>Your accounts.<br><span class="dim">Your calls.</span></h2></div>
<div class="three"><div><b>Your Cloudflare</b><span>The app, the database and the emails are on your own account and your own domain. Delete an errand and its calls are gone.</span></div>
<div><b>Your OpenAI key, your line</b><span>Calls run on your key and go out from your own number. What they use shows in your own accounts, with no markup from anybody.</span></div>
<div><b>Your code</b><span>MIT licensed. Read it, change it, or let your coding agent do it: the notes for agents come with it.</span></div></div></div></section>

<section class="sec" id="faq"><div class="wrap"><div class="head"><p class="label">Questions</p><h2>Before you install.</h2></div>
<div class="faq">${FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></div></section>

<section class="fin"><div class="wrap"><span class="badge"><i></i>Free <span>MIT license</span></span><h2>It makes the call.<br><span class="dim">Start with one command.</span></h2><a class="lbtn" href="${REPO}">Get it on GitHub <i>→</i></a></div></section>
</main>${foot}
<script>(${heroClient})(${JSON.stringify(SCENES)})</script><script src="https://nyyon.com/tracker.js" defer></script></body></html>`;
}
