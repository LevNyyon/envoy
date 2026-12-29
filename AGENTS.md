# Envoy: notes for agents

An assistant that makes an office's phone calls: it gets through the menu, waits on hold, talks to the person, writes down what it is
told and reports back. It runs on the owner's own Cloudflare account (one Worker, D1, one Durable Object per phone call) and their own
OpenAI key. No build step, one dependency (wrangler). Keep it small.

**If the person says "set me up"**
1. Node 22 or newer. `npm run setup` installs the rest.
2. Tell them what it needs before you start: their domain on their Cloudflare account, the Workers Paid plan (5 dollars a month, for the
   emails), and a card for an OpenAI API account (5 dollars of credit is the least; a ChatGPT plan does not count). No account yet is fine:
   step 2 in the browser shows how to make it.
3. Ask them one thing: the address they want, like `envoy.theircompany.com`. Then `npm run setup -- --domain <address>`. With several
   Cloudflare accounts it lists them: ask, then add `--account <id>`. It opens a Cloudflare login in their browser when needed, and says so
   when something is theirs to do (adding the domain): then run it again, it goes on where it stopped.
4. **The OpenAI key and the phone line's password are theirs to type.** Never ask for them in the chat, never print `.key`. The OpenAI
   key goes in at step 2 in the browser. The SIP password: tell them to run `npm run setup -- --phone` in their own terminal.
5. The app opens in their browser: the office, OpenAI, the agent, the email, the first errand, then they talk to it.
6. Then `npm run test:text`: 23 scripted phone lines against two demo offices. Nobody is called. Show them what failed, if anything.

**If the person says "connect my phone" or "call it through my phone"** (the prompts on the `/phone` page say the same)
1. `cd phone`, then `npm install` the first time, then `npm run connect`. It prints one line per check. A cross tells you what the person
   has to do on the phone or the cable: say it in plain words, wait, run it again.
2. To make a call: ask for the address of the errand's page, tell them the number that errand calls and wait for their yes, then
   `node bridge.mjs <that address>` and leave it running until it ends by itself. Show them the lines of the call as they come. A
   question from Envoy is answered on the errand's page.

| Page | What |
|---|---|
| `/start` | Login with the install key (`npm run setup -- --login` opens it with the key after the #). That person is the operator and sees every office |
| `/signin` | An office's owner (named by the operator in Settings, Email) gets a link by email and sees only their office |
| `/app` | Opens the office. An install is one office unless its operator adds more (Settings, Your office): only then is it a list, and the office's name in the header leads to it. The text suite's demo offices (ids `demo-...`) are fixtures and show in no list; they open by their address. The menu: Errands, Actions, Settings (Setup's name once the steps are done: office, email, phone line, the agent, voice, calendar and sending, OpenAI). Talking to it lives under Settings, Voice, never on an errand; the header also says whether a phone is connected. `/b/<id>`: the errands. `/b/<id>/e/<errand>`: one errand with its Call button and its past phone calls: each opens to its result, what was done with it, the transcript and the log of actions side by side |
| `POST /api/b/<id>/e/<errand>/chat` | One typed line of the other side: `{ text, call_id? }` in, `{ call_id, reply, tools, over }` out. Header `x-envoy-key: <install key>` |
| `POST /b/<id>/e/<errand>/call` | Places the real call: through the office's own phone when one is connected (it waits for that phone), otherwise through the SIP trunk (`npm run setup -- --phone`) |
| `POST /api/b/<id>/line/code` | The operator makes an office's line code (the button "Connect a phone" in Settings does the same, as a square to scan). Shown once. The Phone Line app on the phone sends its secret half as `x-envoy-line`: that opens this office's `POST /line/hello`, `/line/bye` (the phone disconnects itself: the code stops), `/line/next` (the call that waits for it, handed out once) and the voice doors of that call, and nothing else |

**Where things are**
- `src/lib/agent.js` is the brain: `buildPrompts` (the instructions, written from the office's row and one errand), `toolsFor`, `RUN` (what
  each tool really does), `turn` (one typed exchange), `voiceSession` (the voice model in front, the backend model with the tools behind it).
- `src/index.js` routes. `src/pages/` the screens (`app.js`, `setup.js`, `try.js`: the talk widget and the live view of a call).
  `src/calls/call-session.js` follows one phone call.
- `src/lib/connect.js` (the same file in AI Rep and in Envoy): the trail of what a call did (`record`), every email a call causes (`email`),
  connected actions (`connectPrompt`, `parseSpec`, `runAction`) and workflows (`fire`). `src/pages/actions.js` is its page.
- `src/lib/office.js` is the office's calendar and email as tools (`OFFICE_RUN`), read and written with no login: the iCal feed for busy
  times, a calendar invite to add, move and cancel (`ics.js`). Invites come from Envoy's own address: a calendar ignores an invite from
  its owner. `npm run check` proves its rules. The doors for a program: `actionsApi` and `/api/b/<id>/office` in `src/index.js`.
- `src/lib/followups.js` is what is next: a call (`suggest_follow_up`) or a program (`/api/b/<id>/next`) suggests, a person says yes in the
  app or from the result's email (`/next/<token>`), never a key; in auto mode (`next_mode`) Envoy's own suggestions go by themselves (`goAlone`). A yes makes an errand with `call_at`; `dueCalls` in `src/index.js` runs every minute (the cron) and makes it.
- `src/lib/keys.js` (the same file in AI Rep and in Envoy) is the OpenAI key: the operator's from Settings, otherwise the installer's. The gateway asks it on every call.
- `src/gateways/` one outside service each, no reasoning: `openai.js` (`dial` places a call), `mailer.js`.
- `wrangler.json` is the template. `deploy.json` is this install, written by `scripts/setup.mjs`, never in git. `.key` holds the install
  key, the OpenAI key and the SIP trunk, never in git.

**Rules that keep it honest**
- **One brain, three ways in.** A typed rehearsal, a spoken one in the browser and the phone call all use `buildPrompts` and `runTool`.
  Never give one channel its own prompt or tool code: the text suite would stop proving the phone.
- **The tools enforce, the prompt asks.** A rule that matters lives in `RUN`: keys are only keys, a call is "done" only when every item
  of the errand's "bring back" list is noted, a question the errand does not answer goes to the owner, a voicemail needs its message.
- **Envoy speaks first, and nobody waits for it.** `openingOf` (`agent.js`) is the instruction for its first sentence, handed out by the voice
  door as the header `x-opening`. `bridge.mjs` has it spoken before it dials, keeps the sound and plays it at pickup; the browser and the SIP
  path give it when the call is on. An errand with a known menu has none: a recording comes first there, and Envoy listens.
- **It knows the calendar before it dials.** `takenOf` (`office.js`) reads the taken times of the next two weeks when the call is opened and puts them in
  both instructions, so "what time works?" is answered at once. A look at the calendar in the middle of a call was 6 to 18 seconds of silence.
- **Whoever it sets a meeting with gets an invite too.** `add_to_calendar` with `meeting` wants `guests` (their emails: from the errand, or read
  back on the call), sends the same event to them in the office's name, and tells them when it moves or is off. The office's own note never
  goes to them. `finish` refuses while a meeting has no invite, and while the other side is still checking something ("let me see").
- **The voice has its own instructions** (`live` in `buildPrompts`), about how it sounds and takes turns, in the shape of OpenAI's guide for
  the model. The procedure and the tools are the backend's (`brain`). Do not paste rules from one into the other: a long rule list makes
  it talk like a form. It takes notes in silence and never says what it is doing. Hear a change before you ship it.
- **A tool is code.** It checks its input, does one job and answers with what happened: never a model call inside `RUN`. The model behind
  the voice only picks the tool and fills in its input (the voice model hands work over, it cannot call code itself).
- **Every tool a call used is in its log**, on the errand's page, by its own name with what went in and what came back (`pastCall` in
  `src/pages/app.js`). A new tool shows there by itself; give it a line of words in `chip` (`try.js`) and `TITLE` (`agent.js`).
- **Only a phone call changes an errand.** A rehearsal keeps its notes and its outcome with that rehearsal.
- **Asked whether it is a person, it says it is an AI assistant, and it says only what the errand says.** Do not weaken either in the
  prompt. Saying so up front is the office's switch (`announce_ai`); answering the question truthfully is not a switch.
- **Text suite before voice.** After any change to `agent.js`: `npm run test:text`. A new behavior gets a scenario in `tests/scenarios.json`.
- Every row carries `business_id`. An owner sees only their office; the operator sees all. There is no sign up.
- Model time and calls are capped per office per day (`CAP` in `src/index.js`). Numbers too short to be a real line, and pay per call
  lines, are refused (`dialable`).
- `phone/` is a spare Android phone as the line, over USB: `guide.html` is the page at `/phone` (`src/pages/phone.js` serves it; AI Rep
  serves the same file), `connect.mjs` checks a phone, `phone.mjs` is the phone over adb, `helper/` the small program that carries call
  sound. Those are the same as AI Rep's: change both. `bridge.mjs` is Envoy's own: `node bridge.mjs <the address of an errand's page>`
  (with `--whatsapp` through the WhatsApp that is signed in on that phone: for a number its SIM may not call; proven on 2026-12-28)
  opens the real call on the voice door (`/voice/session?line=1`, install key only), has the phone dial, carries the sound, plays the
  keys `press_keys` granted as tones inside the call, and hangs up after `finish`. The doors run the same `runTool` with `dry: false`.
  `node bridge.mjs --self-check` checks the tones with no phone. It places a real call: never run it on an errand without the
  person's yes to that number.
- **The office's own phone holds a line code, never the install key.** One code per office, kept as a hash, turned off in Settings
  (`lineApi` in `src/index.js`). A line code alone starts no call: the phone can open only a call that a signed in person pressed
  Call for (`placeCall` keeps it as a row of `calls` in the state `waiting`, `/line/next` makes it `taken`, the voice door then
  takes only that row; 90 seconds without dialing and it ends as failed, `lapsed`). `npm run check:line` proves what a code opens
  and what it does not, with no model, no phone and nobody called. Run it after a change to `lineApi`, `placeCall` or `envoyApi`.
  Built for the Phone Line app (one app for AI Rep and Envoy, kept in AI Rep's `phone/app`, public since 2026-12-29: the addresses are `APP` and `APP_SOURCE` in `src/lib/ui.js`). Its first two real calls through
  these doors, with no computer, were on 2026-12-29. `src/lib/qr.js` draws the square of the connect screen (the same file as AI Rep's:
  change both).
- The SIP path (`dial`, `call-session.js`) is built from OpenAI's documentation and was not yet proven on a live line when this was
  written. Say so if asked. The Android phone's bridge (`phone/bridge.mjs`, over USB) made its first real call on 2026-12-28: four
  minutes with one person who picked up, on one phone (a Galaxy A07). A menu, keypad tones and a wait on hold are not proven on any line.
- **Everything a call does goes on its trail.** An email goes out through `email()`, a row that is written gets a `record()`, a connected
  system is reached only through `runAction()`. Practice shows what would go out and sends nothing. A connected system's key is stored
  encrypted and never reaches the page, the model or the trail.
- **A setup screen looks like the phone guide.** One step on the screen: dots on top, one card on the left (where you are, the title,
  why, the numbered things to do with the exact words of each button in bold, the checks the page ticks by itself, "You should now
  see", one main button), and on the right a computer or a phone that acts the step out. Nothing is folded: no `<details>` in Setup.
  A setting is a visible part of a step, another way to do something gets its own screen behind a plain link, help is one short
  visible line. The page lets the person go on only when what is needed is there, and a press that takes a moment says so. The
  pieces are in `src/pages/setup.js` (`head`, `acts`, `ticks`, `see`), the machine is `src/lib/stage.js` (the same file as AI
  Rep's: change both), and what it acts out is `src/pages/setup-scenes.js`: change a step's words and change its scene too.
  A connect screen holds only the thing, one line and the wait.
- **The setup makes the whole agent.** Its steps are `WAY` in `src/pages/setup.js`, a screen keeps its number (`?step=`) in Setup and in
  Settings. The OpenAI step starts at making the account, and its four checks come from `/api/openai`. The agent step shows the real prompts,
  from `buildPrompts` with `[brackets]` for the errand: never write a second copy of a prompt for a page. The owner's rules (`notes`)
  are saved there and nowhere else; the voice also under Settings, Voice. OpenAI's own button names were read on its help pages on 2026-12-29: check them when a person gets stuck.
- Text shown to people: plain words, no em or en dashes.

**Run it here**: copy `.dev.vars.example` to `.dev.vars` (add your own `OPENAI_API_KEY` there to talk to it), `npm install`,
`npm run dev`, open http://localhost:8835/start#key=local-key. **The checks**: `npm run test:text -- --url http://localhost:8835`, and `npm run check:line -- --url http://localhost:8835` (no model).
Ship with `npm run setup`.
