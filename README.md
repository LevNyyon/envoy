# Envoy

**An assistant that makes your phone calls.** You write an errand: who to call, what to get done, what it may tell them, what to bring
back. Envoy works the phone menu, waits on hold, talks to the person who picks up, writes down every number it hears and emails you the
answer. It runs on your own Cloudflare account with your own OpenAI key. Site: [envoy.nyyon.com](https://envoy.nyyon.com/)

Made for the calls nobody has time for: the internet provider's support line, a wrong charge on an invoice, an order that never came, a prior authorization with an insurer.

**Where it stands.** Writing errands, talking to Envoy in your browser (you play the other side, out loud, in the voice you pick) and the
scripted phone lines of the test suite all work today. Real calls go out through a spare Android phone: the first ones were made on
December 28, 2026, over USB, and the first two with the Phone Line app and no computer on December 29, all to people who picked up. The
[Phone Line app](https://github.com/LevNyyon/airep/tree/main/phone/app) is public and has run on one phone. A real phone menu, a long hold and the SIP trunk are built and **not proven on a live line yet**. Expect to debug your first real call.

## What you get

- **You write the errand, it keeps to it.** It says only what you wrote down. A detail that is not in the errand is a detail it does not
  have, and it says so.
- **It knows a recording from a person.** A phone menu gets the right key. Hold music gets silence. A person gets "this is Avery calling
  for your office, about...". A voicemail box gets one short message with no private details.
- **It never says it is a person.** Somebody who asks whether they are talking to a person is told it is an AI assistant, always. Whether
  it also says so when it introduces itself is a switch (Settings, Your office; off at first). It never says it is the doctor, the patient or
  the account holder.
- **It asks you in the middle of the call.** They want something the errand does not say: the question reaches you by email and on the
  errand's page, and Envoy holds the line for about a minute. With no answer it asks how the office can send it later.
- **Done means done.** A call counts as done only when everything you asked it to bring back is written down. Otherwise the result says
  what is missing and what you should do next.
- **It agrees to nothing extra.** No upgrade, no charge, no change to an account or a treatment, unless the errand allows exactly that.
- **You talk to it first.** A real conversation in the browser, in any of OpenAI's 48 live voices. Every call and every rehearsal is
  kept word for word.
- **Tested before it dials.** `npm run test:text` plays 23 scripted phone lines against it.
- **One install, many offices.** Run it for your own office, or for your clients: each owner signs in to their own.

It is for calling organizations on your own behalf. It is not a dialer: it works one errand at a time, never a list, and every office
has a ceiling of calls per day.

## Install

You need:

1. [Node 22 or newer](https://nodejs.org) on your computer.
2. A [Cloudflare](https://dash.cloudflare.com/sign-up) account with **your domain on it**. Envoy's emails go out from your domain. If you
   bought it somewhere else you can keep it there: add it to Cloudflare (free) and set the two name servers it gives you.
3. The **Workers Paid** plan on that account, 5 dollars a month for everything on it. Without it Cloudflare does not send the emails.
4. A bank card for an **OpenAI API account**. No account yet is fine: step 2 of the setup shows how to make it. OpenAI bills it for what
   your calls use, separately from a ChatGPT plan, and the least credit it sells is 5 dollars.

```bash
git clone https://github.com/LevNyyon/envoy
cd envoy
npm run setup
```

It logs you in to Cloudflare and asks for one thing: the address you want, like `envoy.yourcompany.com`. It installs everything and opens
Envoy. There, one screen a step, each one acted out next to it:

1. **Your office**: the name it says on every call, a call back number, and the numbers every line asks for (an account number, a tax ID).
2. **OpenAI**: make the account, buy credit, make the key and paste it. The page tries it and ticks four things: OpenAI knows the key, the
   account has credit, and it can use both models.
3. **The agent**: pick its voice, write your own rules, and read the prompts it is made of (see [The voice agent](#the-voice-agent)).
4. **Email**: where the results go. A test email goes out.
5. **First errand**: start from a support call, a wrong charge or a late order. Its page has the Call button. To hear Envoy first, talk to it under Settings, Voice.

**Or let your AI agent do it.** Open the folder in Claude Code, Codex, Cursor or any capable coding agent on your computer and say
"set me up". `AGENTS.md` tells it how. It never asks you for the OpenAI key in the chat: you paste that one yourself, in
step 2 in your browser.

## The voice agent

There is nothing to build at OpenAI. Envoy hands it the whole agent at the start of every call:

| Part | What it is | Where |
|---|---|---|
| The voice | `LIVE_MODEL` (`gpt-live-1.2`): talks and listens. Its prompt is about how it sounds, when it waits, and what it may say | `live` in `buildPrompts` |
| The brain | `BRAIN_MODEL` (`gpt-6-luna`): decides and uses the tools. Its prompt is the procedure of a call: menus, hold, what to bring back, what is never said | `brain` in `buildPrompts` |
| The first sentence | said the moment they pick up | `openingOf` |
| The tools | press keys, write down, ask you, the calendar, email, hang up, and your own actions. Each one is code that checks what it is given | `toolsFor` and `RUN` |

All of it is in [`src/lib/agent.js`](src/lib/agent.js), written from your office, your rules and the errand. **Settings, The agent** shows the
prompts as your own calls get them, with a button to copy each, and is where you pick the voice and write your rules ("Never agree to a
new charge"). To change how it works beyond that, the same screen has a prompt for your own AI assistant. The models are named in
`wrangler.json`.

## Talk to it

Under **Settings, Voice**, choose one of your errands and a voice, press **Talk**, allow the microphone, and pick up the phone the way the other side would:
"Provider services, this is Dana." Envoy introduces itself and goes after what the errand asks for. Play a phone menu, put it on hold,
ask it for something it does not have, refuse to talk to an AI. What it writes down shows up as you speak. You can also type the other
side's lines. A rehearsal changes nothing on the errand and nobody is called.

## Test it

```bash
npm run test:text
```

23 scripted phone lines, typed, against the errands of two demo offices (a medical practice, a plumber): a menu, hold music, a person, a
voicemail box, an agent who offers an upgrade, one who asks for a social security number, one who will not talk to an AI. Nobody is
called. It runs the same agent the voice uses, so run it after you change anything in `src/lib/agent.js`, and before you connect a phone
line. `-- --show` prints every call. The two demo offices stay in your install: they are in no list and open by their address (`/b/demo-shop`, `/b/demo-clinic`).

`npm run check` checks the calendar, the email and the rules of the keypad and of hanging up, with no model and nothing sent.

## Connect a phone line

**A spare Android phone.** A stock Android phone with a SIM card, plugged by USB into a computer, can be the line with no carrier
account. Open `https://<your address>/phone`, or `phone/guide.html`: it gets the phone ready step by step. Then, in `phone/`:

```
npm install                                  once
npm run connect                              checks the phone
node bridge.mjs <the address of an errand>   the phone dials that errand's number and Envoy makes the call
node bridge.mjs --whatsapp <the address>     the same through WhatsApp on that phone, for a number the SIM may not call
```

The call is real: what Envoy writes down and how it finishes land on the errand, keys are pressed as tones inside the call, and it
hangs up by itself. Follow it word for word on the errand's page.
This path is new: make the first call to your own mobile. The same phone can also work alone, with the [Phone Line app](https://github.com/LevNyyon/airep/tree/main/phone/app) on it ([download](https://github.com/LevNyyon/airep/releases/latest/download/phoneline.apk), Android 13 or newer) and no computer: in Settings press Connect a phone and scan the square with the app, and the Call button of an errand then dials through that phone. `npm run check:line` checks what such a phone is let into.

Envoy dials through a **SIP trunk**: a phone line from a carrier such as Telnyx or Twilio. OpenAI places the call through it. You need
from your carrier:

- the trunk's address with TLS, like `sips:sip.yourcarrier.com:5061`
- a user name and a password for it (digest authentication)
- a number of yours that the calls come from, like `+15185550142`

```bash
npm run setup -- --phone
```

It asks for those four, keeps them in `.key` with your other secrets and installs. After that every errand with a number has a **Call**
button. One call can last up to two hours, the hold included: that is OpenAI's limit, and each errand can set a shorter one. While a call
is on, the errand's page shows it line by line, and a question from the call can be answered right there.

This is the part that has not been proven on a live line yet. Start with a call to your own mobile phone.

## Private details and health information

The errand, the words of every call and the results are kept in your own Cloudflare database, and the calls run through OpenAI with
your key. If you put health information in an errand you need the right agreements with both first (a business associate agreement).
That part is yours to arrange. A voicemail message never carries a date of birth, a member number or an account number.

## Actions, and your own systems

Every past call on an errand's page opens to its result, what was done with it, the transcript and, beside it, the log: each tool Envoy
used, by name, with what went in and what came back. While you talk to it under Settings, Voice, a panel shows the same as it happens:
each action it took, each row it wrote, each email, each request to a system of yours. In practice nothing leaves, and the panel shows
what would have.

The **Actions** page lists what it can do on a call and what happens by itself afterwards (workflows: "when a call is over, email it to
this address", "when this happens, run that action").

**Connect your CRM, or anything else.** You do not write the connection: your own AI assistant does, the one that already has access to
your system (Claude, ChatGPT or another, connected to Notion, HubSpot, a sheet, your own database). The Actions page gives you a prompt.
You say in one sentence what should happen, copy the prompt to your assistant, and it looks at your system and answers with the exact
request Envoy has to send. You paste the answer back, paste the system's key into the action (kept encrypted, never shown again), and send
a test. From then on the action runs from a workflow, or Envoy uses it during a call. It works with anything that takes an HTTPS request
with a key, and with a webhook (Zapier, Make, n8n) for everything else.

### Your calendar and your email

Connect them in **Settings, Calendar and sending**. Then every call has these tools too:

| Tool | What it does |
|---|---|
| `check_calendar` | which times of a day are taken. Busy or free, never what for |
| `add_to_calendar` | a visit, a meeting, a block of time. A time that is taken, over, or on another weekday than was agreed is refused. Whoever takes part gets the invite too: Envoy asks for their email, reads it back, and can not end the call while a meeting has no invite. When it moves or is off, they hear that too |
| `move_on_calendar`, `cancel_on_calendar` | only what it added itself, for the same errand |
| `send_email` | one email from your address, with a copy to you. At most three on a call |

There is no login and no key: busy times are read from the calendar's iCal address, and an event is added, moved or taken off with a
calendar invite to you (Google, Outlook and Apple all understand it). Your address is the sender when it is on the domain your install
sends for; otherwise the email comes from your Envoy's address and the answers go to you. It never reads your inbox.

### Suggested errands

When a call leaves something open ("I will know tomorrow evening"), Envoy suggests one next step: another call, or something for you to
do. You choose what happens with it, on the Errands page:

- **Ask me first**: it waits as a closed card you can approve as it is, or open to see where it comes from and change what to ask, the
  context, the number and the time. The email with the result carries it too, with a button to answer it. Nobody is called without a yes.
- **Do them by itself**: Envoy plans the call and says so in the result's email. Only between 9:00 and 21:00, two in a row at the most for
  one thing, then it asks. What a program suggested always asks.

An approved call is made by itself at its time. Any errand can be set for a later time the same way. If the phone is away it tries for half an hour, then emails you that the call was not made.

A program can suggest too, and only a person can say yes:

```bash
curl -X POST https://<your envoy>/api/b/<office>/next \
  -H "authorization: Bearer <install key>" -H "content-type: application/json" \
  -d '{ "title": "Ask Kim if the part arrived", "why": "She will know tomorrow evening", "ask": "Did the part arrive?", "number": "+1 518 555 0177", "at": "2027-01-05T23:00:00Z" }'
```

### The OpenAI key

It goes in at step 2 of the setup. Later, **Settings, OpenAI** (whoever installed it) shows whether the key works, whether the account has credit, the tokens it can use a minute
and what Envoy used in 30 days, and takes a new key. A new key is tried before it is kept. The money left on the account shows only at
OpenAI.

### Add actions from code

```bash
curl -X POST https://<your envoy>/api/b/<office>/actions \
  -H "authorization: Bearer <install key>" -H "content-type: application/json" \
  -d '{ "actions": [ { "name": "save_result", "title": "Save the result", "secret": "<the key of that system>", "run_on": ["call_finished"],
        "fields": { "summary": { "description": "What happened" } },
        "request": { "method": "POST", "url": "https://api.example.com/v1/calls",
                     "headers": { "Authorization": "Bearer {{secret}}" }, "body": { "text": "{{summary}}" } } } ] }'
```

`when` (one sentence) lets Envoy use it during a call, `run_on` runs it by itself: `call_finished`, `note_taken`, `question_asked`. The
name is the id: the same name again changes the action. The secret is stored encrypted and never comes back, and it stays with the
address it was given for: another host drops it. `GET` lists the actions and everything built in, `DELETE .../actions/<name>` removes
one. `GET` and `POST /api/b/<office>/office` read and set `{ calendar, feed, send_as }`.

## Pages

| Page | What |
|---|---|
| `/start` | Login with the install key (`npm run setup -- --login` opens it with the key after the #). That person is the operator and sees every office |
| `/signin` | An office's owner (named by the operator in Settings, Email) gets a link by email and sees only their office |
| `/app` | Your office. With several offices, the list of them. `/b/<id>`: its errands and what waits for you |
| `/b/<id>/e/<errand>` | One errand: the Call button, its past calls (result, transcript, log of actions), the errand itself |
| `/b/<id>/setup` | Setup, and afterwards Settings: the office, the email, the phone line, the agent and its prompts, the voice, the calendar and the address it sends from, the OpenAI key |

## Run it on your computer

Copy `.dev.vars.example` to `.dev.vars` (add your own `OPENAI_API_KEY` there to talk to it), then:

```bash
npm install
npm run dev
```

Open http://localhost:8835/start#key=local-key. The test suite against it: `npm run test:text -- --url http://localhost:8835`.

## License

MIT. Made by [Nyyon](https://nyyon.com).
