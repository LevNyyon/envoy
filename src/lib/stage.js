// The machine on the right of a Setup step: a computer or a phone that acts the step out, the way the phone does in
// the /phone guide. A step names its scene; the scene is a short list of moves (show a screen, point, click, type).
// The same file in AI Rep and in Envoy. Each product keeps its own scenes (src/pages/setup-scenes.js).
//
//   in the page:    <style>${STAGE_CSS}</style> ... ${stage('website')} ... <script>${stageScript(SCENES)}</script>
//   a scene:        [['show', html, 'what the caption says', 'pc' or 'ph'], ['type', key, text, caption], ['click', key, caption],
//                    ['put', key, html], ['add', html, caption], ['drop', selector], ['on', key, className], ['say', caption], ['wait', ms]]
//                    ['url', 'what the address bar says from here on']
//   key is the data-k of an element of the screen that is showing.

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// ---- small pieces to draw a screen with: the same look as the real pages, a few sizes down
export const mini = {
  page: (title, body, lead = '') => `<h5>${title}</h5>${lead ? `<p class="ld">${lead}</p>` : ''}${body}`,
  field: (k, label, value = '', holder = '') => `<p class="l">${label}</p><div class="in" data-k="${k}" data-holder="${esc(holder)}">${esc(value)}</div>`,
  btn: (k, label, ghost = false) => `<span class="b${ghost ? ' g' : ''}" data-k="${k}">${label}</span>`,
  ok: (html, k = '') => `<div class="ok"${k ? ` data-k="${k}"` : ''}><p class="m">&#10003; Checked</p>${html}</div>`,
  fact: (t, p) => `<div class="f"><b>${t}</b>${p}</div>`,
  say: (who, text) => `<div class="bub ${who}">${text}</div>`,
  check: (k, label, on = false) => `<div class="ck${on ? ' on' : ''}" data-k="${k}"><i></i>${label}</div>`,
  ask: (title, text, buttons) => `<div class="dlg"><b>${title}</b>${text ? `<p>${text}</p>` : ''}<div>${buttons.map(([label, k]) => `<span${k ? ` data-k="${k}" class="go"` : ''}>${label}</span>`).join('')}</div></div>`,
  // a square code, as a picture only: it holds nothing
  square: (k = 'sq') => `<svg class="sq" data-k="${k}" viewBox="0 0 21 21" shape-rendering="crispEdges"><rect width="21" height="21" fill="#fff"/><path fill="#0A0A0A" d="M1 1h7v7H1zM13 1h7v7h-7zM1 13h7v7H1z"/><path fill="#fff" d="M2 2h5v5H2zM14 2h5v5h-5zM2 14h5v5H2z"/><path fill="#0A0A0A" d="M3 3h3v3H3zM15 3h3v3h-3zM3 15h3v3H3zM9 1h1v2H9zM10 4h2v1h-2zM9 6h1v3H9zM11 8h2v1h-2zM1 9h2v1H1zM4 10h3v1H4zM9 10h2v2H9zM12 10h1v3h-1zM14 9h3v1h-3zM18 10h2v1h-2zM15 11h2v2h-2zM9 13h2v1H9zM10 15h3v1h-3zM9 17h1v3H9zM11 18h2v2h-2zM14 14h2v2h-2zM17 13h3v1h-3zM18 15h1v3h-1zM14 17h3v1h-3zM16 19h4v1h-4z"/></svg>`,
};

export const STAGE_CSS = `.mach{position:sticky;top:76px;display:grid;justify-items:center;gap:12px}
.mach .cap{margin:0;min-height:40px;text-align:center;font-weight:500;font-size:14px;max-width:320px}
.mach .again{font:500 11px var(--mono,ui-monospace,monospace);text-transform:uppercase;letter-spacing:.08em;color:var(--mute,#78716C);background:none;border:1px solid var(--line,#E7E5E4);border-radius:6px;padding:6px 10px;cursor:pointer;height:auto}
.mach .pc{width:100%;max-width:400px}
.mach .pc .win{border-radius:12px 12px 4px 4px;background:#111214;padding:7px 7px 9px;box-shadow:0 18px 44px rgba(0,0,0,.18)}
.mach .pc .bar{display:flex;align-items:center;gap:5px;height:22px;padding:0 6px}
.mach .pc .bar i{width:8px;height:8px;border-radius:50%;background:#3a3c42}
.mach .pc .bar span{flex:1;margin-left:8px;background:#23262d;color:#9a9ca6;border-radius:6px;font:10px ui-monospace,monospace;padding:3px 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mach .pc .lip{height:9px;margin:0 -5%;border-radius:0 0 12px 12px;background:linear-gradient(#d6d8dd,#b9bbc2)}
.mach .ph{width:236px;border-radius:32px;background:#111214;padding:8px;box-shadow:0 18px 44px rgba(0,0,0,.2)}
.mach .scr{position:relative;overflow:hidden;background:#FAFAF9;color:#0A0A0A;font:12px/1.45 Inter,system-ui,sans-serif}
.mach .pc .scr{height:320px;border-radius:5px}.mach .ph .scr{height:440px;border-radius:25px}
.mach [hidden]{display:none!important}
.mach .v{position:absolute;inset:0;padding:16px;overflow:hidden}.mach .ph .v{padding:30px 14px 14px}
.mach .v.in{animation:mslide .3s ease}@keyframes mslide{from{opacity:0;transform:translateX(10px)}to{opacity:1;transform:none}}
.mach .v h5{font:600 16px/1.2 Inter,system-ui,sans-serif;letter-spacing:-.01em;margin:0 0 4px}
.mach .v .ld{font-size:11px;color:#78716C;margin:0 0 6px}
.mach .v .l{font-size:10px;color:#78716C;margin:9px 0 3px}
.mach .v .in{border:1px solid #E7E5E4;border-radius:7px;background:#fff;padding:6px 9px;min-height:29px;font-size:12px;transition:border-color .15s}
.mach .v .in:empty::before{content:attr(data-holder);color:#A8A29E}
.mach .v .in.now{border-color:#0A0A0A}.mach .v .in.now::after{content:'';display:inline-block;width:1px;height:13px;background:#0A0A0A;vertical-align:-2px;margin-left:1px;animation:mblink 1s steps(2) infinite}
@keyframes mblink{50%{opacity:0}}
.mach .v .b{display:inline-block;background:#0A0A0A;color:#FAFAF9;border-radius:7px;padding:7px 12px;font-size:11.5px;font-weight:500;margin:10px 6px 0 0;transition:opacity .15s,transform .15s}
.mach .v .b.g{background:#fff;color:#0A0A0A;border:1px solid #E7E5E4}
.mach .v .hit{opacity:.6;transform:scale(.97)}
.mach .v .ok{border-left:3px solid #22A06B;background:#eef8f2;border-radius:0 8px 8px 0;padding:7px 10px;margin-top:10px;font-size:11px;animation:mfade .3s}
.mach .v .ok .m{font:500 8px ui-monospace,monospace;text-transform:uppercase;letter-spacing:.1em;color:#1a7f4b;margin:0 0 2px}
@keyframes mfade{from{opacity:0}to{opacity:1}}
.mach .v .f{border-bottom:1px solid #E7E5E4;padding:5px 0;font-size:10.5px;color:#57534E;animation:mfade .3s}.mach .v .f b{display:block;font-size:11px;color:#0A0A0A}
.mach .v .bub{max-width:86%;border-radius:11px;padding:6px 9px;margin:6px 0 0;font-size:11px;background:#fff;border:1px solid #E7E5E4;animation:mfade .3s}
.mach .v .bub.me{margin-left:auto;background:#0A0A0A;color:#FAFAF9;border-color:#0A0A0A}
.mach .v .ck{display:flex;align-items:center;gap:7px;font-size:11.5px;padding:4px 0}
.mach .v .ck i{width:14px;height:14px;border-radius:4px;border:1.5px solid #A8A29E;flex:none;display:grid;place-items:center}
.mach .v .ck.on i{background:#22A06B;border-color:#22A06B}.mach .v .ck.on i::after{content:'';width:7px;height:3px;border:solid #fff;border-width:0 0 1.5px 1.5px;transform:rotate(-45deg) translate(1px,-1px)}
.mach .v .dlg{position:absolute;left:50%;top:26px;transform:translateX(-50%);width:78%;background:#fff;border-radius:10px;padding:11px 12px 8px;box-shadow:0 10px 30px rgba(0,0,0,.28);font-size:11px;z-index:4;animation:mfade .2s}
.mach .v .dlg b{display:block;font-size:12px;margin-bottom:3px}.mach .v .dlg p{margin:0 0 6px;color:#57534E}
.mach .v .dlg div{display:flex;justify-content:flex-end;gap:6px}.mach .v .dlg span{padding:5px 10px;border-radius:7px;font-weight:600;color:#57534E}.mach .v .dlg span.go{background:#2f6fed;color:#fff}
.mach .v .sq{width:112px;height:112px;display:block;margin:10px auto;border:1px solid #E7E5E4;border-radius:6px}
.mach .v .pill{display:inline-flex;align-items:center;gap:5px;border:1px solid #E7E5E4;border-radius:99px;background:#fff;font:500 8px ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;padding:3px 8px}
.mach .v .pill i{width:6px;height:6px;border-radius:50%;background:#d97706}.mach .v .pill.on i{background:#22A06B}
.mach .v .mail{border:1px solid #E7E5E4;border-radius:8px;background:#fff;padding:8px 10px;margin-top:8px;font-size:10.5px;color:#57534E;animation:mfade .3s}.mach .v .mail b{display:block;color:#0A0A0A;font-size:11.5px}
.mach .v .cam{position:absolute;inset:0;background:linear-gradient(160deg,#4a4e5a,#1b1d23);display:grid;place-items:center}
.mach .v .cam .sq{width:120px;height:120px;border:0;box-shadow:0 6px 22px rgba(0,0,0,.45)}
.mach .v .cam::after{content:'';position:absolute;width:150px;height:150px;border:2px solid #fff;border-radius:16px;opacity:.9}
.mach .v .big{font:600 20px/1.15 Inter,system-ui,sans-serif;letter-spacing:-.02em;margin:14px 0 6px}
.mach .v .tick{width:38px;height:38px;border-radius:50%;background:#eef8f2;color:#1a7f4b;display:grid;place-items:center;font-size:19px;font-weight:600;margin-top:60px}
.mach .v .spin{width:30px;height:30px;border-radius:50%;border:2.5px solid #E7E5E4;border-top-color:#0A0A0A;animation:mspin .9s linear infinite;margin-top:64px}@keyframes mspin{to{transform:rotate(360deg)}}
.mach .ptr{position:absolute;left:0;top:0;z-index:9;opacity:0;pointer-events:none;transition:transform .6s cubic-bezier(.3,.7,.2,1),opacity .25s}
.mach .ptr.show{opacity:1}
.mach .ph .ptr{width:30px;height:30px;border-radius:50%;background:rgba(20,20,30,.3);border:2px solid rgba(255,255,255,.95);box-shadow:0 2px 8px rgba(0,0,0,.3)}
.mach .ph .ptr svg{display:none}.mach .ph .ptr.press{background:rgba(47,111,237,.5)}
@media (max-width:860px){.mach{position:static}}
@media (prefers-reduced-motion:reduce){.mach .v.in,.mach .v .ok,.mach .v .f,.mach .v .bub,.mach .v .in.now::after,.mach .v .spin{animation:none}.mach .ptr{transition:none}}`;

const frame = (kind, address) => `<div class="${kind}"${kind === 'pc' ? '' : ' hidden'}>${kind === 'pc' ? `<div class="win"><div class="bar"><i></i><i></i><i></i><span>${esc(address)}</span></div>` : ''}<div class="scr"><div class="v"></div>
<div class="ptr"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M5 3l14 8-6 1.5L10 19z" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg></div></div>${kind === 'pc' ? '</div><div class="lip"></div>' : ''}</div>`;

// What a step puts on its right side. address is what the computer's address bar says.
export const stage = (scene, address = 'your AI Rep') => `<div class="mach" data-scene="${esc(scene)}" aria-hidden="true">${frame('pc', address)}${frame('ph', '')}<p class="cap"></p><button class="again" type="button">Play again</button></div>`;

// The player, as text for the page's <script>. It plays each stage's scene, over and over, and stops a run when "Play again" starts a new one.
export const stageScript = (scenes) => `(${player})(${JSON.stringify(scenes).replace(/</g, '\\u003c')});`; // no "<" in the page's script: a scene can not close it

function player(SCENES) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const box of document.querySelectorAll('.mach[data-scene]')) {
    const scene = SCENES[box.dataset.scene]; if (!scene) continue;
    const cap = box.querySelector('.cap');
    let turn = 0;
    const run = async () => {
      const me = ++turn;
      const wait = (ms) => new Promise((r) => setTimeout(r, still ? 0 : ms)).then(() => { if (me !== turn) throw 0; });
      let kind = 'pc', view, ptr, scr;
      const use = (k) => { kind = k; for (const m of ['pc', 'ph']) box.querySelector('.' + m).hidden = m !== k; const f = box.querySelector('.' + k); view = f.querySelector('.v'); ptr = f.querySelector('.ptr'); scr = f.querySelector('.scr'); };
      const el = (k) => view.querySelector('[data-k="' + k + '"]');
      const point = async (target) => {
        const a = target.getBoundingClientRect(), b = scr.getBoundingClientRect(), off = kind === 'pc' ? 2 : 15;
        ptr.style.transform = 'translate(' + (a.left - b.left + a.width / 2 - off) + 'px,' + (a.top - b.top + a.height / 2 - off) + 'px)';
        ptr.classList.add('show'); await wait(750);
      };
      const say = (text) => { if (text) cap.textContent = text; };
      use('pc');
      for (;;) {
        for (const [what, a, b, c] of scene) {
          if (what === 'show') { use(c || kind); view.innerHTML = a; say(b); ptr.classList.remove('show'); view.classList.remove('in'); void view.offsetWidth; view.classList.add('in'); await wait(900); }
          else if (what === 'say') { say(a); await wait(1200); }
          else if (what === 'wait') await wait(a);
          else if (what === 'url') { const bar = box.querySelector('.pc .bar span'); if (bar) bar.textContent = a; } // the computer goes to another site, or comes back
          else if (what === 'put') { const t = el(a); if (t) t.innerHTML = b; }
          else if (what === 'add') { view.insertAdjacentHTML('beforeend', a); say(b); await wait(700); }
          else if (what === 'drop') { const t = view.querySelector(a); if (t) t.remove(); }
          else if (what === 'on') { const t = el(a); if (t) t.classList.add(b); }
          else if (what === 'click') { const t = el(a); if (!t) continue; say(b); await point(t); ptr.classList.add('press'); t.classList.add('hit'); await wait(300); ptr.classList.remove('press'); t.classList.remove('hit'); await wait(250); }
          else if (what === 'type') { const t = el(a); if (!t) continue; say(c); await point(t); t.classList.add('now'); t.textContent = ''; for (const ch of b) { t.textContent += ch; await wait(55); } await wait(350); t.classList.remove('now'); }
        }
        if (still) return;
        await wait(2200);
      }
    };
    const start = () => run().catch((e) => { if (e) throw e; });
    box.querySelector('.again').addEventListener('click', start);
    start();
  }
}
