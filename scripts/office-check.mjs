// The calendar and email tools of a call, checked with a real database in memory, a made up calendar feed and nothing sent.
//   npm run check
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { OFFICE_RUN as T, connectCalendar, takenOf } from '../src/lib/office.js';
import { runTool, resultsTo, openingOf, buildPrompts } from '../src/lib/agent.js';
import { openFollowUps, sayYes, goAlone, decentTime, OWN } from '../src/lib/followups.js';
import { openaiKey, setOpenaiKey, keyState } from '../src/lib/keys.js';
import { toUtc, addDays, dowOf, parts } from '../src/lib/time.js';

const dir = new URL('../migrations/', import.meta.url), sql = new DatabaseSync(':memory:');
for (const f of readdirSync(dir).sort()) sql.exec(readFileSync(new URL(f, dir), 'utf8'));
const DB = { prepare: (q) => { const s = sql.prepare(q); let b = []; const o = { bind: (...x) => { b = x; return o; }, first: async () => s.get(...b) ?? null, all: async () => ({ results: s.all(...b) }), run: async () => { const r = s.run(...b); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; } }; return o; } };
const sent = [], env = { DB, BASE_URL: 'https://envoy.example.com', MAIL_DOMAIN: 'example.com', OPERATORS: 'boss@example.com', KEY: 'k', EMAIL: { send: async (m) => { sent.push(m); } } };
const ics = (m) => new TextDecoder().decode(m.attachments[0].content).replace(/\r\n[ \t]/g, '');

const tz = 'Asia/Jerusalem', day = addDays(parts(new Date(), tz).date, 3), weekday = dowOf(day), z = (t) => toUtc(`${day}T${t}`, tz).toISOString().replace(/[-:]|\.\d{3}/g, '');
const feed = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:a', `DTSTART:${z('09:00')}`, `DTEND:${z('10:30')}`, 'SUMMARY:Secret dinner', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
globalThis.fetch = async (u) => (String(u).includes('private') ? new Response('no', { status: 404 }) : new Response(feed));

sql.exec(`INSERT INTO businesses (id, name, rep_name, tz, owner_email, notify_email, created_at) VALUES ('b1','Bright Pipe','Avery','${tz}','','','x'); INSERT INTO errands (id, business_id, title, org, created_at, updated_at) VALUES ('e1','b1','Internet','Northline','x','x'), ('e2','b1','Other','Other','x','x'); INSERT INTO calls (id, business_id, errand_id, channel, started_at) VALUES ('c1','b1','e1','phone','x'), ('c2','b1','e1','text','x')`);
const row = (t, id) => ({ ...sql.prepare(`SELECT * FROM ${t} WHERE id = ?`).get(id) }), ctx = (o = {}) => ({ biz: row('businesses', 'b1'), errand: row('errands', 'e1'), call: row('calls', 'c1'), channel: 'phone', dry: false, quick: true, ...o });

// nothing connected: nothing happens, and a result still reaches whoever runs the install
assert.equal((await T.add_to_calendar(env, ctx(), {})).reason, 'no_calendar'); assert.equal((await T.send_email(env, ctx(), {})).reason, 'no_email');
assert.equal(resultsTo(env, ctx().biz), 'boss@example.com'); assert.equal(sent.length, 0);

assert.deepEqual(await connectCalendar(env, ctx().biz, 'me@example.com', ''), { ok: true, sees_busy_times: true });
const look = await T.check_calendar(env, ctx(), { date: day });
assert.deepEqual(look.taken, ['09:00 to 10:30']); assert.ok(!JSON.stringify(look).includes('dinner')); // busy or free, never what for
{ const t = await takenOf(env, ctx().biz), l = t.split('\n'); assert.equal(l.length, 14); assert.equal(l[3], `- ${weekday} ${day}: taken 09:00 to 10:30`); assert.ok(l[4].endsWith('nothing taken')); assert.ok(!t.includes('dinner')); // known before the call starts
  const { live, brain } = buildPrompts(ctx().biz, ctx().errand, { channel: 'phone', taken: t }); assert.ok(live.includes(l[3]) && brain.includes(l[3])); assert.ok(!buildPrompts(ctx().biz, ctx().errand, { channel: 'phone' }).live.includes('THE CALENDAR, NEXT TWO WEEKS'));
  assert.equal(await takenOf(env, { ...ctx().biz, cal_feed: '' }), ''); assert.equal(await takenOf(env, { ...ctx().biz, cal_feed: 'https://example.com/private.ics' }), ''); }

const visit = { title: 'Technician visit', date: day, weekday, start: '12:00', minutes: 60 };
assert.equal((await T.add_to_calendar(env, ctx(), { ...visit, weekday: dowOf(addDays(day, 1)) })).reason, 'wrong_weekday');
assert.equal((await T.add_to_calendar(env, ctx(), { ...visit, date: '2020-01-01', weekday: 'wed' })).reason, 'in_the_past');
assert.equal((await T.add_to_calendar(env, ctx(), { ...visit, start: '10:00' })).reason, 'taken');
assert.equal((await T.add_to_calendar(env, ctx(), { ...visit, start: '25:00' })).reason, 'bad_time'); assert.equal(sent.length, 0);

const add = await runTool(env, ctx(), 'add_to_calendar', visit); assert.ok(add.added);
assert.equal((await T.add_to_calendar(env, ctx(), visit)).already, true); assert.equal(sent.length, 1); // asked twice, sent once
assert.equal(sent[0].to, 'me@example.com'); assert.equal(sent[0].from.email, 'envoy@example.com'); // an invite from yourself never lands on your calendar
assert.match(ics(sent[0]), /METHOD:REQUEST[\s\S]*SEQUENCE:0/); assert.ok(ics(sent[0]).includes(`DTSTART:${z('12:00')}`));
assert.deepEqual((await T.check_calendar(env, ctx(), { date: day })).taken, ['09:00 to 10:30', '12:00 to 13:00']); // the feed is behind, its own row is not

assert.equal((await T.move_on_calendar(env, ctx({ errand: row('errands', 'e2') }), { event: add.event, date: day, weekday, start: '15:00' })).reason, 'unknown_event'); // another errand's
assert.ok((await T.move_on_calendar(env, ctx(), { event: add.event, date: day, weekday, start: '12:30' })).moved); // over its own old time
assert.match(ics(sent[1]), /SEQUENCE:1/); assert.equal(/UID:(\S+)/.exec(ics(sent[1]))[1], /UID:(\S+)/.exec(ics(sent[0]))[1]);
assert.ok((await T.cancel_on_calendar(env, ctx(), { event: add.event })).canceled); assert.match(ics(sent[2]), /METHOD:CANCEL[\s\S]*SEQUENCE:2[\s\S]*STATUS:CANCELLED/);
assert.equal((await T.cancel_on_calendar(env, ctx(), { event: add.event })).reason, 'unknown_event');

// a rehearsal: the same answers, nothing leaves, and the real call knows nothing of it
const dry = ctx({ dry: true, channel: 'text', call: row('calls', 'c2') }), p = await T.add_to_calendar(env, dry, visit); assert.ok(p.added); assert.equal(sent.length, 3);
assert.equal((await T.cancel_on_calendar(env, ctx(), { event: p.event })).reason, 'unknown_event');

sql.exec("UPDATE businesses SET mail_from = 'me@example.com'"); const mail = { to: 'Kim@Northline.com', subject: 'Our address', text: 'Hello Kim,\n\nThe address is 88 Canal Road.' };
assert.equal((await T.send_email(env, ctx(), { ...mail, to: 'a@b.com, c@d.com' })).reason, 'bad_address');
const put = (role, text) => sql.prepare('INSERT INTO turns (call_id, role, text, at) VALUES (?,?,?,?)').run('c1', role, text, new Date().toISOString());
assert.equal((await runTool(env, ctx(), 'send_email', mail)).reason, 'read_it_back'); assert.equal((await runTool(env, ctx(), 'send_email', mail)).reason, 'read_it_back'); assert.equal(sent.length, 3); // held until they answered
put('line', 'Yes, that is right.');
put('envoy', 'So that is p-a-t dot lee at northline dot com, right?'); assert.equal((await runTool(env, ctx(), 'send_email', { ...mail, to: 'pat.lee@northline.com' })).reason, 'read_it_back');
put('line', 'Yes.'); assert.ok((await T.send_email(env, ctx({ dry: true }), { ...mail, to: 'pat.lee@northline.com' })).sent); // read back in its own words, and they answered
for (let i = 0; i < 3; i++) assert.ok((await runTool(env, ctx(), 'send_email', mail)).sent);
assert.equal((await runTool(env, ctx(), 'send_email', mail)).reason, 'too_many');
assert.deepEqual([sent[3].from.email, sent[3].to, sent[3].bcc, sent.length], ['me@example.com', 'kim@northline.com', 'me@example.com', 6]);
sql.exec("UPDATE businesses SET mail_from = 'me@gmail.com'; DELETE FROM turns; UPDATE errands SET details = 'Send it to Kim@northline.com' WHERE id = 'e1'"); // the errand gives the address: no reading back
 await T.send_email(env, ctx(), mail);
assert.deepEqual([sent[6].from.email, sent[6].replyTo], ['envoy@example.com', 'me@gmail.com']); assert.equal(JSON.parse(sql.prepare("SELECT data FROM effects WHERE kind = 'email' ORDER BY id DESC LIMIT 1").get().data).from, 'envoy@example.com'); // another domain: from Envoy, the answers to them

assert.deepEqual(await connectCalendar(env, ctx().biz, 'private@example.com', ''), { ok: true, sees_busy_times: false });
assert.equal((await T.check_calendar(env, ctx(), { date: day })).reason, 'cannot_see'); assert.ok((await T.add_to_calendar(env, ctx(), { ...visit, start: '17:00' })).not_checked);
// two rules of the call itself: keys only when somebody asked for keys, and no hanging up on an open question
const said = (role, text) => sql.prepare('INSERT INTO turns (call_id, role, text, at) VALUES (?,?,?,?)').run('c1', role, text, new Date().toISOString());
said('line', 'Northline support, this is Kim.'); assert.equal((await runTool(env, ctx(), 'press_keys', { keys: '0' })).reason, 'nobody_asked');
setTimeout(() => said('line', 'For billing, press 3.'), 300); assert.ok((await runTool(env, ctx({ quick: false }), 'press_keys', { keys: '3' })).pressed); // the words arrive a moment after the tool
said('line', 'For support, press 2.'); assert.ok((await runTool(env, ctx(), 'press_keys', { keys: '2' })).pressed);
said('line', '\u05DC\u05E9\u05D9\u05E8\u05D5\u05EA \u05D4\u05E7\u05E9 \u05E9\u05EA\u05D9\u05D9\u05DD'); assert.ok((await runTool(env, ctx(), 'press_keys', { keys: '2' })).pressed); // the same in Hebrew, no digits
const end = { outcome: 'partial', last_words: 'Thank you, goodbye.', summary: 'They will call back about it.', next_step: 'Nothing' };
said('envoy', 'Can you send a technician?'); assert.equal((await runTool(env, ctx(), 'finish', end)).reason, 'question_open');
said('line', 'No, sorry.'); assert.ok((await runTool(env, ctx(), 'finish', end)).finished);
// they are still checking: nobody hangs up on that, a goodbye settles it
said('line', 'Let me check, one second.'); assert.equal((await runTool(env, ctx(), 'finish', end)).reason, 'they_are_checking');
said('line', '\u05E8\u05D2\u05E2, \u05D0\u05E0\u05D9 \u05D1\u05D5\u05D3\u05E7'); assert.equal((await runTool(env, ctx(), 'finish', end)).reason, 'they_are_checking');
said('line', 'One second... okay, that works. Bye!'); assert.ok((await runTool(env, ctx(), 'finish', end)).finished);
// a meeting has somebody else in it: no email, no event. An address heard on the call is read back, then both calendars get it
sql.exec("DELETE FROM turns; DELETE FROM events; UPDATE calls SET outcome = '' WHERE id = 'c1'; UPDATE businesses SET mail_from = 'me@example.com', cal_email = 'me@example.com'; UPDATE errands SET details = 'Pat is at pat@northline.com' WHERE id = 'e1'"); sent.length = 0;
const meet = { title: 'Year wrap up', date: day, weekday, start: '18:00', minutes: 45, meeting: true, note: 'She sounded unsure', place: 'https://meet.example.com/x' };
assert.equal((await runTool(env, ctx(), 'add_to_calendar', { ...meet, no_email: true })).reason, 'need_email'); assert.equal((await runTool(env, ctx(), 'add_to_calendar', { ...meet, guests: ['me@example.com'] })).reason, 'need_email'); // the office is no guest
assert.equal((await runTool(env, ctx(), 'add_to_calendar', { ...meet, guests: ['Kim@Northline.com'] })).reason, 'read_it_back'); assert.equal((await runTool(env, ctx(), 'add_to_calendar', { ...meet, guests: ['kim at northline'] })).reason, 'bad_address'); assert.equal(sent.length, 0);
said('line', 'Yes, that is right.'); const both = await runTool(env, ctx(), 'add_to_calendar', { ...meet, guests: ['kim@northline.com', 'pat@northline.com'] }); assert.deepEqual(both.invited, ['kim@northline.com', 'pat@northline.com']); // Pat's stands in the errand
assert.deepEqual(sent.map((m) => m.to), ['me@example.com', 'kim@northline.com', 'pat@northline.com']);
assert.match(ics(sent[1]), /ORGANIZER;CN="Bright Pipe":mailto:me@example\.com[\s\S]*ATTENDEE;CN="kim@northline\.com"/); assert.ok(ics(sent[1]).includes('LOCATION:https://meet.example.com/x')); assert.ok(!(ics(sent[1]) + sent[1].text).includes('unsure')); assert.ok(ics(sent[0]).includes('unsure')); // the office's own note stays with it
assert.equal(/UID:(\S+)/.exec(ics(sent[0]))[1], /UID:(\S+)/.exec(ics(sent[1]))[1]); assert.match(sent[1].text, /6:00.PM, Jerusalem time/);
assert.equal((await runTool(env, ctx(), 'add_to_calendar', { ...meet, guests: ['kim@northline.com'] })).already, true); assert.equal(sent.length, 3);
assert.deepEqual((await runTool(env, ctx(), 'move_on_calendar', { event: both.event, date: day, weekday, start: '19:00' })).invited.length, 2); assert.match(ics(sent[4]), /METHOD:REQUEST[\s\S]*SEQUENCE:1/);
assert.equal((await runTool(env, ctx(), 'cancel_on_calendar', { event: both.event })).told.length, 2); assert.match(ics(sent[7]), /METHOD:CANCEL[\s\S]*SEQUENCE:2/); assert.equal(sent.length, 9);
const real = await runTool(env, ctx(), 'add_to_calendar', { ...meet, start: '16:00', guests: ['pat@northline.com'] }); // a rehearsal looks at it and leaves it alone
await T.move_on_calendar(env, dry, { event: real.event, date: day, weekday, start: '17:00' }); await T.cancel_on_calendar(env, dry, { event: real.event }); assert.deepEqual([row('events', real.event).status, row('events', real.event).seq], ['on', 0]); assert.equal(sent.length, 11); sent.length = 9;
assert.equal((await T.add_to_calendar(env, ctx({ call: { ...row('calls', 'c1'), outcome: 'done', ended_at: '2020-01-01T00:00:00.000Z' } }), { ...meet, start: '21:00', guests: ['kim@northline.com'] })).reason, 'read_it_back'); // words written into a finished call do not count
said('line', 'I would rather not give it.'); assert.deepEqual((await runTool(env, ctx(), 'add_to_calendar', { ...meet, no_email: true })).invited, []); assert.equal(sent.length, 10); // asked, and they did not want to
sql.exec("UPDATE businesses SET mail_from = 'me@gmail.com'"); await runTool(env, ctx(), 'add_to_calendar', { ...meet, start: '20:00', guests: ['pat@northline.com'] }); // an address this install may not send from: Envoy sends it, the answers go to them
assert.equal(sent[11].from.email, 'envoy@example.com'); assert.match(ics(sent[11]), /ORGANIZER;CN="Bright Pipe";SENT-BY="mailto:envoy@example\.com":mailto:me@gmail\.com/);
// it stood on the calendar already: only the guest hears of it. And a call is not over while a meeting has no invite
await connectCalendar(env, ctx().biz, 'me@example.com', ''); assert.equal((await runTool(env, ctx(), 'add_to_calendar', { ...meet, start: '09:00', title: 'Rehearsal', guests: ['pat@northline.com'] })).reason, 'taken');
sent.length = 0; assert.equal((await runTool(env, ctx(), 'add_to_calendar', { ...meet, start: '09:00', title: 'Rehearsal', guests: ['pat@northline.com'], there_already: true })).added, true); assert.deepEqual(sent.map((m) => m.to), ['pat@northline.com']);
sql.exec("DELETE FROM events; DELETE FROM turns; UPDATE calls SET outcome = '' WHERE id = 'c1'"); said('line', 'Sure, I will be there.'); assert.equal((await runTool(env, ctx(), 'finish', { ...end, meeting_set: true })).reason, 'invite_first');
said('line', 'Great, bye!'); assert.equal((await runTool(env, ctx(), 'add_to_calendar', meet)).nobody_invited, 'they gave no email'); assert.ok((await runTool(env, ctx(), 'finish', { ...end, meeting_set: true })).finished); // they are gone: it goes on the calendar without them
sql.exec("DELETE FROM events; DELETE FROM turns; UPDATE calls SET outcome = '' WHERE id = 'c1'"); said('envoy', 'What email should the invite go to?'); said('line', 'Oh, I have to run. Bye!'); const no = { ...end, meeting_set: false }; assert.equal((await runTool(env, ctx(), 'finish', { ...end, meeting_set: true })).reason, 'invite_first'); assert.match((await runTool(env, ctx(), 'finish', no)).say, /leaving/); assert.ok((await runTool(env, ctx(), 'finish', no)).finished); // asked once more, not forever
// it speaks first at pickup, and listens first when the line has a menu
assert.match(openingOf(ctx().biz, ctx().errand), /call for: Bright Pipe/); assert.equal(openingOf(ctx().biz, { ...ctx().errand, menu: 'Press 2' }), '');
// what is next: checked like the calendar, one a call, only a number that was said, and nothing happens before a yes
sql.exec("DELETE FROM turns; UPDATE errands SET number = '+15185550100', details = 'Account 7740' WHERE id = 'e1'; UPDATE calls SET outcome = '', summary = 'They will know tomorrow.', started_at = '2026-12-28T10:00:00.000Z' WHERE id = 'c1'"); said('line', 'Call me back tomorrow evening, on 518 555 0177.');
assert.equal((await runTool(env, ctx(), 'finish', { ...end, left_open: true })).reason, 'suggest_first'); // an open end is never just hung up on
const idea = { kind: 'call', title: 'Ask Kim if the part arrived', why: 'She will know tomorrow evening.', ask: 'Did the part arrive?', date: day, weekday, start: '19:00' };
assert.equal((await runTool(env, ctx(), 'suggest_follow_up', { ...idea, weekday: dowOf(addDays(day, 1)) })).reason, 'wrong_weekday');
assert.equal((await runTool(env, ctx(), 'suggest_follow_up', { ...idea, number: '+1 518 555 9999' })).reason, 'number_not_heard');
assert.ok((await runTool(env, ctx(), 'suggest_follow_up', { ...idea, number: '+1 518 555 0177' })).suggested); assert.equal((await runTool(env, ctx(), 'suggest_follow_up', idea)).already, true);
const [n] = await openFollowUps(env, 'b1'); assert.equal(n.number, '+1 518 555 0177'); assert.equal(n.at, toUtc(`${day}T19:00`, tz).toISOString()); assert.equal(sql.prepare("SELECT COUNT(*) n FROM errands WHERE call_at != ''").get().n, 0);
await runTool(env, dry, 'suggest_follow_up', idea); assert.equal((await openFollowUps(env, 'b1')).length, 1); // a rehearsal's idea stays there
assert.equal(n.source, OWN); assert.equal(await goAlone(env, ctx().biz, { ...n, source: 'API' }), null); // auto is for what Envoy heard itself
assert.equal(parts(new Date(decentTime(toUtc(`${day}T23:30`, tz).toISOString(), tz)), tz).time, '10:00'); assert.equal(parts(new Date(decentTime(n.at, tz)), tz).time, '19:00');
const made = await sayYes(env, ctx().biz, n, { goal: n.goal, number: '+15185550177', at: n.at }), e = row('errands', made); assert.equal(e.call_at, n.at); assert.match(e.details, /Account 7740[\s\S]*follow up[\s\S]*They will know tomorrow/);
assert.equal(await sayYes(env, ctx().biz, n, { goal: 'x', number: '1', at: '' }), ''); assert.equal((await openFollowUps(env, 'b1')).length, 0); // pressed twice, one errand
// the OpenAI key: the installer's until the operator puts in another, kept encrypted, and the page gets its last four characters
env.OPENAI_API_KEY = 'sk-installer-0000'; await setOpenaiKey(env, ''); assert.equal(await openaiKey(env), 'sk-installer-0000');
await setOpenaiKey(env, 'sk-another-key-9999'); assert.equal(await openaiKey(env), 'sk-another-key-9999'); assert.ok(!JSON.stringify(sql.prepare('SELECT * FROM settings').all()).includes('another'));
assert.deepEqual([(await keyState(env)).from, (await keyState(env)).ends], ['app', '9999']); await setOpenaiKey(env, ''); assert.equal((await keyState(env)).from, 'installer');
console.log('check: the calendar, its guests and the email of a call, keys, hanging up, what is next and the OpenAI key ok');
