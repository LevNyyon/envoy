// THE OFFICE'S CALENDAR AND EMAIL, as tools of a call. All of it is code: a tool checks what it was given, does one thing and answers
// with what happened. No keys and no logins: busy times are read from the calendar's own feed (busy or free, never what for), and an
// event is added, moved or taken off with a calendar invite, which every calendar understands. So Envoy can change only what it put
// there itself.
import { busyFromIcs, invite } from './ics.js';
import { toUtc, parts, addDays, dowOf, DOWS, sayWhen } from './time.js';
import { email, safeUrl } from './connect.js';
import { all, one, run, now } from './store.js';
import { from, maySendAs } from '../gateways/mailer.js';

const str = (description) => ({ type: 'string', description });
const DATE = str('The day, YYYY-MM-DD, on the office clock.'), START = str('When it starts, HH:MM, 24 hour clock, on the office clock.');
const WEEKDAY = { type: 'string', enum: DOWS, description: 'The weekday of that date, as it was agreed. It is checked against the date.' };
const obj = (required, properties) => ({ type: 'object', additionalProperties: false, required, properties });

export const calTools = (biz) => (!biz.cal_email ? [] : [
  { name: 'check_calendar', description: 'Which times of one day are taken on the calendar of the office. Call it before you agree to a time or offer one.',
    parameters: obj(['date'], { date: DATE }) },
  { name: 'add_to_calendar', description: 'Put something on the calendar of the office: a visit, a meeting, a delivery, a block of time. Call it once, when the time is agreed. Whoever takes part gets an invite too.',
    parameters: obj(['title', 'date', 'weekday', 'start', 'minutes', 'meeting'], { title: str('What it is, the way it should read on the calendar: "Technician visit, Northline". Guests read it too.'), date: DATE, weekday: WEEKDAY, start: START,
      minutes: { type: 'integer', description: 'How long it takes, in minutes. A window from 8 to 12 is 240. When nobody said how long, 30.' }, note: str('What helps the office on the day: a ticket number, who comes, what they said. Guests do not see it.'),
      place: str('Where it is, or its link, when somebody said so. It stands on the invite.'),
      meeting: { type: 'boolean', description: 'True when the person on the line, or anybody else from outside the office, takes part: a call, a meeting, a dinner, a rehearsal. Then guests is needed. False for a technician, a delivery, a block of time, and when they only said maybe.' },
      guests: { type: 'array', items: { type: 'string' }, description: 'The email of everybody who takes part and is not the office: as the errand gives it, or as they spelled it and you read it back.' },
      no_email: { type: 'boolean', description: 'True only after you asked for their email and they did not want to give one.' },
      there_already: { type: 'boolean', description: 'True only when the time was reported as taken and it is this very thing that stands there (the errand gives its day and time). Then the calendar stays as it is and only the guests get the invite.' },
      overlap_ok: { type: 'boolean', description: 'True only when the time was reported as taken and the errand or the office itself wants it there anyway.' } }) },
  { name: 'move_on_calendar', description: 'Move something you put on the calendar to another time. Its guests get the new time by themselves.',
    parameters: obj(['event', 'date', 'weekday', 'start'], { event: str('The id add_to_calendar gave.'), date: DATE, weekday: WEEKDAY, start: START, minutes: { type: 'integer', description: 'Only when the length changes too.' } }) },
  { name: 'cancel_on_calendar', description: 'Take something you put on the calendar off it again. Its guests are told by themselves.', parameters: obj(['event'], { event: str('The id add_to_calendar gave.') }) },
]);
export const mailTools = (biz) => (!biz.mail_from ? [] : [
  { name: 'send_email', description: `Send one email for the office, from ${biz.mail_from}. Only when the errand says so or the person on the line asks for something in writing. Read the address back to them first.`,
    parameters: obj(['to', 'subject', 'text'], { to: str('One email address, exactly as it was spelled.'), subject: str('A few plain words.'), text: str('The whole email, short, in the language of the call, signed with the name of the office. Only what the errand lets you say.') }) },
]);
export const BYE = /\b(good ?bye|bye|take care|have a (good|nice|great))\b|\u05D1\u05D9\u05D9|\u05DC\u05D4\u05EA\u05E8\u05D0\u05D5\u05EA/i; // they are leaving: nothing more can be asked
export const OFFICE_NAMES = [...calTools({ cal_email: 'x' }), ...mailTools({ mail_from: 'x' })].map((t) => t.name);

// what Envoy put on the calendar for this errand and is still ahead: the next call can move it or take it off
export const eventsOf = (env, errandId, callId = '', at = new Date()) => all(env, "SELECT * FROM events WHERE errand_id = ? AND status = 'on' AND end_at > ? AND (practice = 0 OR call_id = ?) ORDER BY start_at LIMIT 10", errandId, at.toISOString(), callId);
// the part of the instructions about them
export const officeWords = (biz, events = [], taken = '') => (biz.cal_email ? `
THE CALENDAR OF THE OFFICE
You can see which times are taken${biz.cal_feed ? '' : ' only for what you added yourself'}, and you can add, move and cancel. Before you agree to a time, ${taken ? 'look at the list below, or check the day when it is later than the list goes' : 'check that day'}. When a time is agreed, add it at once, and tell the other side only what they need. The thing this errand is about may have a day and a time of its own (a visit, a meeting, a rehearsal): put that on the calendar too, once, also when they only said maybe, and write in the note what they said. When exactly that time is taken it is probably there already: add it with there_already, so that only the guests get an invite. Never say what else is on the calendar: only whether a time works. It is on the calendar only when the tool said so.
Whoever takes part in a meeting gets an invite too, so you need their email. Look for it in WHAT YOU MAY SAY. When it is not there, ask, once the day and the time are settled: "What's the best email for the invite?" Read it back letter by letter, wait for their yes, then call add_to_calendar with meeting and guests: that one call does both calendars. Say that the invite is on its way only when the tool lists them under invited.
A day and a time are agreed only when they said yes to that day and that time. "Let me check" is not a yes, and a yes to two questions at once is a yes to neither: ask again, one at a time.${taken ? `\nTaken in the next two weeks, on the office clock. Every other time is free:\n${taken}` : ''}${events.length ? `\nYou added these for this errand:\n${events.map((e) => `- ${e.id}: ${e.title}, ${sayWhen(new Date(e.start_at), biz.tz)}${e.guests ? `, invited: ${e.guests.replace(/,/g, ', ')}` : ''}`).join('\n')}` : ''}
` : '') + (biz.mail_from ? `
EMAIL
You can send an email from ${biz.mail_from}. Only when the errand says so or they ask for something in writing. Ask for the address, read it back letter by letter, then send. It holds only what you may say on the call. Say that it was sent only after send_email returned sent true.
` : '');

// ---- the calendar's feed
const feeds = new Map(); // ponytail: kept per isolate for 60 s, so a change on the calendar is seen within a minute. Move to KV if feeds get slow or huge.
export async function readFeed(url) {
  const u = safeUrl(String(url || '').trim().replace(/^webcal:/i, 'https:'));
  if (!u) return { error: 'That does not look like a calendar address.' };
  let r; try { r = await fetch(u.href, { headers: { 'user-agent': 'Envoy/1.0' }, signal: AbortSignal.timeout(10000) }); } catch { return { error: 'The calendar did not answer.' }; }
  if (!r.ok) return { error: `The calendar answered ${r.status}. Copy the address again.` };
  const text = (await r.text()).slice(0, 4000000);
  return text.includes('BEGIN:VCALENDAR') ? { text } : { error: 'That address is not a calendar feed. It should end in .ics.' };
}
// -> { busy: [{ start, end }], seen: the feed was read }. What was added in the last hour counts too: a feed is a little behind.
async function busyOf(env, ctx, a, b) {
  const { biz } = ctx, iso = (ms) => new Date(ms).toISOString();
  const own = (await all(env, "SELECT id, start_at, end_at FROM events WHERE business_id = ? AND status = 'on' AND end_at > ? AND start_at < ? AND updated_at > ? AND (practice = 0 OR call_id = ?)", biz.id, iso(a), iso(b), biz.cal_feed ? iso(Date.now() - 3600000) : '', ctx.call ? ctx.call.id : ''))
    .map((e) => ({ id: e.id, start: Date.parse(e.start_at), end: Date.parse(e.end_at) }));
  if (!biz.cal_feed) return { busy: own, seen: false };
  let hit = feeds.get(biz.cal_feed);
  if (!hit || Date.now() - hit.at > 60000) {
    const r = await readFeed(biz.cal_feed); if (r.error) return { busy: own, seen: false };
    hit = { at: Date.now(), text: r.text }; feeds.set(biz.cal_feed, hit);
  }
  return { busy: [...own, ...busyFromIcs(hit.text, a, b, biz.tz)], seen: true };
}
// The taken times of the next two weeks, a line a day, read before the call starts: whoever is on the line hears at once whether a time
// works, instead of waiting for a look at the calendar (that took 6 to 18 seconds in the middle of a call). '' when it can not be read
// within 3 seconds: then check_calendar looks, as before. add_to_calendar still checks the time itself.
export async function takenOf(env, biz, at = new Date()) {
  if (!biz.cal_email || !biz.cal_feed) return '';
  const first = parts(at, biz.tz).date, day = (d) => toUtc(`${d}T00:00`, biz.tz).getTime(), days = Array.from({ length: 14 }, (_, i) => addDays(first, i));
  const r = await Promise.race([busyOf(env, { biz }, day(first), day(addDays(first, 14))).catch(() => null), new Promise((ok) => setTimeout(ok, 3000, null))]);
  if (!r || !r.seen) return '';
  return days.map((d) => { const t = spans(r.busy, day(d), day(addDays(d, 1)), biz.tz); return `- ${dowOf(d)} ${d}: ${t.length ? `taken ${t.join(', ')}` : 'nothing taken'}`; }).join('\n');
}
// busy stretches as the office's clock shows them, joined where they touch
function spans(busy, a, b, tz) {
  const out = [];
  for (const x of busy.map((y) => ({ start: Math.max(y.start, a), end: Math.min(y.end, b) })).filter((y) => y.end > y.start).sort((p, q) => p.start - q.start)) {
    const last = out[out.length - 1]; if (last && x.start <= last.end) last.end = Math.max(last.end, x.end); else out.push({ ...x });
  }
  return out.map((x) => `${parts(new Date(x.start), tz).time} to ${x.end === b ? '24:00' : parts(new Date(x.end), tz).time}`);
}

// ---- connecting one. feed: given by hand, or found by itself when a Google calendar shows its busy times to everybody
export async function connectCalendar(env, biz, address, feed) {
  let url = String(feed || '').trim().replace(/^webcal:/i, 'https:'), r = {};
  if (url) { r = await readFeed(url); if (r.error) return r; }
  else { const g = `https://calendar.google.com/calendar/ical/${encodeURIComponent(address)}/public/basic.ics`; r = await readFeed(g); url = r.error ? '' : g; }
  await run(env, 'UPDATE businesses SET cal_email = ?, cal_feed = ? WHERE id = ?', address, url, biz.id);
  return { ok: true, sees_busy_times: Boolean(url) };
}
// the proof on the Settings page: what it sees in the next seven days
export async function calendarProof(env, biz) {
  if (!biz.cal_email || !biz.cal_feed) return null;
  const a = Date.now(), r = await busyOf(env, { biz }, a, a + 7 * 86400000); return r.seen ? r.busy.length : null;
}

// ---- the tools
const OFF = { reason: 'no_calendar', say: 'No calendar is connected. Note the time instead.' };
const MISSING = { reason: 'unknown_event', say: 'There is no such thing on the calendar that you added. You can change only what you added yourself.' };
const MAX_EVENTS = 12, MAX_GUESTS = 5, MAX_MAILS = 3, MAX_MAILS_DAY = 30;
const ADDRESS = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[a-z]{2,}$/, BAD_ADDRESS = { reason: 'bad_address', say: 'That is not one email address. Ask them to spell it.' };
const clean = (s, max) => String(s || '').replace(/\s*[\u2013\u2014]\s*/g, ', ').trim().slice(0, max);

// a day, its weekday and a clock time -> { start, end } or what is wrong with them
export function when({ biz, now: at }, { date, weekday, start, minutes }) {
  const t0 = (at || new Date()).getTime();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || Number.isNaN(Date.parse(date)) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(start || '')) return { reason: 'bad_time', say: 'Give the day as YYYY-MM-DD and the start as HH:MM.' };
  if (dowOf(date) !== weekday) return { reason: 'wrong_weekday', say: `${date} is a ${sayWhen(new Date(`${date}T12:00:00Z`), 'UTC').split(',')[0]}. Work out the date again, and ask them when you are not sure.` };
  const len = Math.round(+minutes) || 30; if (len < 5 || len > 1440) return { reason: 'bad_length', say: 'It takes between 5 minutes and a day.' };
  const a = toUtc(`${date}T${start}`, biz.tz).getTime(), b = a + len * 60000;
  if (b < t0) return { reason: 'in_the_past', say: 'That time is already over. Ask for another one.' };
  if (a > t0 + 400 * 86400000) return { reason: 'too_far', say: 'That is more than a year away. Note it instead.' };
  return { a, b, len };
}
// An address heard on a call is read back first: the first try is held, and goes once they answered. One the errand gives is known.
async function readBack(env, { call, errand }, to) {
  if (`${errand.goal} ${errand.details}`.toLowerCase().includes(to)) return true;
  const bare = (s) => String(s).toLowerCase().replace(/\b(dot|at|dash|hyphen|underscore)\b/g, '').replace(/[^a-z0-9]/g, ''), said = (await all(env, "SELECT id, text FROM turns WHERE call_id = ? AND role = 'envoy' AND at <= ? ORDER BY id", call.id, heardUntil(call))).find((t) => bare(t.text).includes(bare(to)));
  return answered(env, call, said || await held(env, call, 'read_it_back', `%"to":"${to}"%`));
}
// what a tool asked to have settled first, and whether they said anything after it
const held = (env, call, reason, like = '%') => one(env, "SELECT id FROM turns WHERE call_id = ? AND role = 'tool' AND text IN ('send_email', 'add_to_calendar') AND data LIKE ? AND data LIKE ? ORDER BY id LIMIT 1", call.id, `%"${reason}"%`, like);
const answered = async (env, call, turn) => Boolean(turn && await one(env, "SELECT id FROM turns WHERE call_id = ? AND role = 'line' AND id > ? AND at <= ?", call.id, turn.id, heardUntil(call)));
// a finished call is not added to: words that a program writes into it afterwards were never said
const heardUntil = (call) => (call.outcome && call.ended_at ? call.ended_at : '9999');
const READ_BACK = { reason: 'read_it_back', say: 'Not sent yet. Read the address back letter by letter and wait for their yes. Then do this again.' };

// the invite that puts an event on the calendar as it stands now, or takes it off
function send(env, ctx, e, word, cancel = false) {
  const { biz, errand } = ctx, at = sayWhen(new Date(e.start_at), biz.tz); if (e.there) return { ok: true }; // the office keeps its own
  return email(env, ctx, { to: biz.cal_email, subject: `${word}: ${e.title}, ${at}`, label: word, heading: e.title, paras: [at, ...(e.place ? [e.place] : []), ...(e.note ? [e.note] : []), ...(e.guests ? [`Invited too: ${e.guests.replace(/,/g, ', ')}`] : []), `From the errand "${errand.title || errand.org}".`],
    button: { label: 'Open the errand', url: `${env.BASE_URL}/b/${biz.id}/e/${errand.id}` },
    calendar: invite({ uid: `${e.id}@${new URL(env.BASE_URL).hostname}`, seq: e.seq, cancel, start: Date.parse(e.start_at), end: Date.parse(e.end_at), title: e.title, place: e.place, about: `${e.note ? `${e.note}\n` : ''}${e.guests ? `Invited too: ${e.guests.replace(/,/g, ', ')}\n` : ''}Added by ${biz.rep_name}, the Envoy of ${biz.name}.`, organizer: { name: 'Envoy', email: from(env) }, to: biz.cal_email }) });
}
// The same event for everybody else who takes part, in the name of the office: their yes or no goes to the office. -> who got it
async function sendGuests(env, ctx, e, word, cancel = false, only = null) {
  const { biz } = ctx, guests = String(e.guests || '').split(',').filter(Boolean), office = biz.mail_from || biz.cal_email, by = maySendAs(env, office) ? office : from(env), got = [];
  const at = `${sayWhen(new Date(e.start_at), biz.tz)}, ${biz.tz.split('/').pop().replace(/_/g, ' ')} time`;
  for (const to of only || guests) {
    const m = await email(env, ctx, { as: { email: by, name: biz.name }, replyTo: office, to, subject: `${word}: ${e.title}, ${at}`, heading: '', letter: true,
      paras: [[e.title, at, e.place].filter(Boolean).join('\n'), cancel ? 'This is off. Your calendar takes it away.' : 'The invite is attached. Your calendar shows it in your own time.', biz.name],
      calendar: invite({ uid: `${e.id}@${new URL(env.BASE_URL).hostname}`, seq: e.seq, cancel, start: Date.parse(e.start_at), end: Date.parse(e.end_at), title: e.title, place: e.place, about: `From ${biz.name}.`, organizer: { name: biz.name, email: office, by }, to: guests }) });
    if (!m.error) got.push(to);
  }
  return got;
}
const told = (want, got) => (want.length ? { invited: got, ...(got.length < want.length ? { not_invited: want.filter((g) => !got.includes(g)), say: 'An invite did not go out. Note the address and say the office will send it.' } : {}) } : {});
const taken = (r, a, b, but) => r.busy.filter((x) => !(but && x.id === but) && x.start < b && x.end > a);
// a rehearsal never changes what a real call put on the calendar
const change = (env, ctx, e, sql, ...b) => (ctx.dry && !e.practice ? null : run(env, sql, ...b));
const mine = (env, ctx, id) => one(env, "SELECT * FROM events WHERE id = ? AND errand_id = ? AND status = 'on' AND (practice = 0 OR call_id = ?)", String(id || ''), ctx.errand.id, ctx.call.id);

export const OFFICE_RUN = {
  async check_calendar(env, ctx, { date }) {
    const { biz } = ctx; if (!biz.cal_email) return { looked: false, ...OFF };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || Number.isNaN(Date.parse(date))) return { looked: false, reason: 'bad_time', say: 'Give the day as YYYY-MM-DD.' };
    const a = toUtc(`${date}T00:00`, biz.tz).getTime(), b = toUtc(`${addDays(date, 1)}T00:00`, biz.tz).getTime(), r = await busyOf(env, ctx, a, b);
    if (!r.seen) return { looked: false, reason: 'cannot_see', say: 'The calendar can not be read now, so go by what the errand says. A time it allows is fine: agree to it and add it.' };
    return { looked: true, date, weekday: dowOf(date), taken: spans(r.busy, a, b, biz.tz), say: 'Every other time of that day is free. Say only whether a time works, never what else is there.' };
  },

  async add_to_calendar(env, ctx, args) {
    const { biz, errand, call } = ctx; if (!biz.cal_email) return { added: false, ...OFF };
    const title = clean(args.title, 120), note = clean(args.note, 600), place = clean(args.place, 300), office = [biz.cal_email, biz.mail_from].map((x) => String(x).toLowerCase());
    const guests = [...new Set((Array.isArray(args.guests) ? args.guests : []).map((g) => String(g || '').trim().toLowerCase()).filter((g) => g && !office.includes(g)))]; if (title.length < 2) return { added: false, reason: 'no_title', say: 'Say what it is.' };
    const t = when(ctx, args); if (t.reason) return { added: false, ...t };
    const start_at = new Date(t.a).toISOString(), end_at = new Date(t.b).toISOString(), said = { when: sayWhen(new Date(t.a), biz.tz), minutes: t.len };
    const again = await one(env, "SELECT * FROM events WHERE errand_id = ? AND status = 'on' AND title = ? AND start_at = ? AND (practice = 0 OR call_id = ?)", errand.id, title, start_at, call.id);
    const fresh = guests.filter((g) => !again || !again.guests.split(',').includes(g));
    if (again && !fresh.length && (again.guests || args.meeting !== true)) return { added: true, event: again.id, ...said, already: true }; // asked twice, added once
    if (!again && (await one(env, 'SELECT COUNT(*) n FROM events WHERE call_id = ?', call.id)).n >= MAX_EVENTS) return { added: false, reason: 'too_many', say: 'That is enough for one call. Note the rest.' };
    const r = again ? { busy: [] } : await busyOf(env, ctx, t.a, t.b), clash = taken(r, t.a, t.b);
    const there = args.there_already === true && clash.length > 0;
    if (clash.length && !there && args.overlap_ok !== true) return { added: false, reason: 'taken', taken: spans(clash, t.a, t.b, biz.tz), say: 'That time is taken. Agree on another one. When it is this very thing that stands there already, add it with there_already. With overlap_ok only when the office itself wants it there anyway.' };
    // a meeting has somebody else in it, and they get the invite too: nobody is left to remember it by themselves
    const last = await one(env, "SELECT text FROM turns WHERE call_id = ? AND role = 'line' ORDER BY id DESC LIMIT 1", call.id), gone = Boolean(last && BYE.test(last.text));
    if (args.meeting === true && !guests.length && !gone && !(args.no_email === true && await answered(env, call, await held(env, call, 'need_email')))) return { added: false, reason: 'need_email', say: 'Not added yet: they get an invite too. Ask which email it should go to and read it back. Then add it with guests, or with no_email when they do not want to give one.' };
    if (guests.some((g) => !ADDRESS.test(g) || g.length > 200)) return { added: false, ...BAD_ADDRESS };
    if (guests.length > MAX_GUESTS || (fresh.length && (await one(env, "SELECT COUNT(*) n FROM events WHERE business_id = ? AND guests != '' AND practice = 0 AND updated_at > ?", biz.id, new Date(Date.now() - 86400000).toISOString())).n >= MAX_MAILS_DAY)) return { added: false, reason: 'too_many_guests', say: 'That is more invites than you may send. Add it without guests and meeting false, and note who should get one.' };
    for (const g of fresh) if (!(await readBack(env, ctx, g))) return { added: false, to: g, ...READ_BACK };
    const none = args.meeting === true && !guests.length ? { invited: [], nobody_invited: 'they gave no email' } : {};
    if (again) { // it is there already, and somebody more comes
      const e = { ...again, guests: [...again.guests.split(',').filter(Boolean), ...fresh].join(',') }, got = await sendGuests(env, ctx, e, 'Invitation', false, fresh);
      if (got.length) await change(env, ctx, again, 'UPDATE events SET guests = ?, updated_at = ? WHERE id = ?', [...again.guests.split(',').filter(Boolean), ...got].join(','), now(), e.id);
      return { added: true, event: e.id, ...said, already: true, ...told(fresh, got), ...none };
    }
    const e = { id: crypto.randomUUID().replace(/-/g, '').slice(0, 10), title, note, place, guests: guests.join(','), there: there ? 1 : 0, start_at, end_at, seq: 0 };
    const m = await send(env, ctx, e, 'On your calendar');
    if (m.error) return { added: false, reason: 'not_sent', say: 'The calendar did not take it. Note the time instead.' };
    const got = await sendGuests(env, ctx, e, 'Invitation');
    await run(env, 'INSERT INTO events (id, business_id, errand_id, call_id, title, note, place, guests, there, start_at, end_at, practice, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', e.id, biz.id, errand.id, call.id, title, note, place, got.join(','), e.there, start_at, end_at, ctx.dry ? 1 : 0, now());
    return { added: true, event: e.id, ...said, ...told(guests, got), ...none, ...(clash.length ? { overlaps: spans(clash, t.a, t.b, biz.tz) } : {}), ...(r.seen ? {} : { not_checked: 'what else is at that time could not be seen' }) };
  },

  async move_on_calendar(env, ctx, args) {
    const { biz } = ctx; if (!biz.cal_email) return { moved: false, ...OFF };
    const e = await mine(env, ctx, args.event); if (!e) return { moved: false, ...MISSING };
    const t = when(ctx, { ...args, minutes: args.minutes || Math.round((Date.parse(e.end_at) - Date.parse(e.start_at)) / 60000) }); if (t.reason) return { moved: false, ...t };
    const clash = taken(await busyOf(env, ctx, t.a, t.b), t.a, t.b, e.id).filter((x) => x.id || x.start !== Date.parse(e.start_at) || x.end !== Date.parse(e.end_at)); // where it stood until now does not count
    if (clash.length) return { moved: false, reason: 'taken', taken: spans(clash, t.a, t.b, biz.tz), say: 'That time is taken. Agree on another one.' };
    Object.assign(e, { start_at: new Date(t.a).toISOString(), end_at: new Date(t.b).toISOString(), seq: e.seq + 1 });
    const m = await send(env, ctx, e, 'Moved'); if (m.error) return { moved: false, reason: 'not_sent', say: 'The calendar did not take it. Note the new time instead.' };
    await change(env, ctx, e, 'UPDATE events SET start_at = ?, end_at = ?, seq = ?, updated_at = ? WHERE id = ?', e.start_at, e.end_at, e.seq, now(), e.id);
    return { moved: true, event: e.id, when: sayWhen(new Date(t.a), biz.tz), minutes: t.len, ...told(e.guests.split(',').filter(Boolean), await sendGuests(env, ctx, e, 'New time')) };
  },

  async cancel_on_calendar(env, ctx, { event }) {
    const { biz } = ctx; if (!biz.cal_email) return { canceled: false, ...OFF };
    const e = await mine(env, ctx, event); if (!e) return { canceled: false, ...MISSING };
    e.seq += 1; const m = await send(env, ctx, e, 'Taken off your calendar', true); if (m.error) return { canceled: false, reason: 'not_sent', say: 'The calendar did not take it. Note that it is off.' };
    await change(env, ctx, e, "UPDATE events SET status = 'canceled', seq = ?, updated_at = ? WHERE id = ?", e.seq, now(), e.id);
    const got = await sendGuests(env, ctx, e, 'Canceled', true);
    return { canceled: true, event: e.id, title: e.title, ...(got.length ? { told: got } : {}) };
  },

  // from the office's own address, with a copy to it: their Sent folder does not know about this email
  async send_email(env, ctx, { to, subject, text }) {
    const { biz, call } = ctx; if (!biz.mail_from) return { sent: false, reason: 'no_email', say: 'You can not send email. Say the office will send it, and note the address.' };
    to = String(to || '').trim().toLowerCase(); subject = clean(subject, 160).replace(/[\r\n]+/g, ' '); text = clean(text, 4000);
    if (!ADDRESS.test(to) || to.length > 200) return { sent: false, ...BAD_ADDRESS };
    if (!subject || text.length < 10) return { sent: false, reason: 'empty', say: 'Give the subject and the whole text.' };
    if (!(await readBack(env, ctx, to))) return { sent: false, to, ...READ_BACK };
    const sent = async (where, ...b) => (await one(env, `SELECT COUNT(*) n FROM turns t JOIN calls c ON c.id = t.call_id WHERE t.role = 'tool' AND t.text = 'send_email' AND t.data LIKE '%"sent":true%' AND ${where}`, ...b)).n;
    if (await sent('c.id = ?', call.id) >= MAX_MAILS || await sent("c.business_id = ? AND c.channel = 'phone' AND t.at > ?", biz.id, new Date(Date.now() - 86400000).toISOString()) >= MAX_MAILS_DAY) return { sent: false, reason: 'too_many', say: 'That is enough email for now. Note what is still to be sent.' };
    const m = await email(env, ctx, { as: { email: maySendAs(env, biz.mail_from) ? biz.mail_from : from(env), name: biz.name }, replyTo: biz.mail_from, to, copy: biz.mail_from, // the log names who really sent it
      subject, heading: '', paras: text.split(/\n{2,}/), letter: true });
    if (m.error) return { sent: false, reason: 'not_sent', say: 'The email did not go out. Note the address and say the office will send it.' };
    return { sent: true, to, ...(ctx.dry ? { practice: true } : {}) };
  },
};
