// Pure: calendar files. busyFromIcs reads a calendar feed into busy stretches (repeating events and time zones included);
// invite writes the file that puts an event on the owner's calendar (the shape Gmail and Outlook take). The same uid with a higher seq
// moves that event; cancel takes it off.
import { toUtc, parts, validTz, addDays, dowOf } from './time.js';

const DAY = { SU: 'sun', MO: 'mon', TU: 'tue', WE: 'wed', TH: 'thu', FR: 'fri', SA: 'sat' };

// one DTSTART/DTEND/EXDATE value -> { ms, local: 'YYYY-MM-DDTHH:MM', tz, allDay }
function stamp(value, params, calTz) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (!m[4]) return { ms: toUtc(`${date}T00:00`, calTz).getTime(), local: `${date}T00:00`, tz: calTz, allDay: true };
  const local = `${date}T${m[4]}:${m[5]}`;
  if (m[7]) { const ms = Date.parse(`${local}:00Z`); const p = parts(new Date(ms), calTz); return { ms, local: `${p.date}T${p.time}`, tz: calTz }; }
  const named = (/TZID=([^;:]+)/.exec(params) || [])[1];
  const tz = named && validTz(named) ? named : calTz; // ponytail: Windows zone names (Outlook's "Eastern Standard Time") fall back to the business's zone; map them if a client's feed uses another zone
  return { ms: toUtc(local, tz).getTime(), local, tz };
}

function duration(v) {
  const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v || '');
  return m ? ((+m[1] || 0) * 604800 + (+m[2] || 0) * 86400 + (+m[3] || 0) * 3600 + (+m[4] || 0) * 60 + (+m[5] || 0)) * 1000 : 0;
}

// the starts of a repeating event that touch [from, to]
// ponytail: FREQ with INTERVAL, UNTIL, COUNT and weekly BYDAY. "First Monday of the month" (BYDAY with a number, BYSETPOS, BYMONTHDAY) repeats
// on the start's day of the month instead; add them when a client's calendar relies on them.
function repeats(ev, from, to) {
  const r = Object.fromEntries(ev.rrule.split(';').map((x) => x.split('=')));
  const unit = { DAILY: 86400000, WEEKLY: 604800000, MONTHLY: 31 * 86400000, YEARLY: 366 * 86400000 }[r.FREQ];
  if (!unit) return [ev.start.ms];
  const every = Math.max(1, +r.INTERVAL || 1), count = +r.COUNT || Infinity;
  const until = r.UNTIL ? ((stamp(r.UNTIL, '', ev.start.tz) || {}).ms ?? Infinity) + (r.UNTIL.includes('T') ? 0 : 86399000) : Infinity;
  const days = r.FREQ === 'WEEKLY' && r.BYDAY ? r.BYDAY.split(',').map((d) => DAY[d.slice(-2)]).filter(Boolean) : null;
  const [d0, clock] = ev.start.local.split('T'); const [y, mo, d] = d0.split('-').map(Number);
  const out = []; let n = 0;
  const take = (date) => { // false: the series is over
    const ms = toUtc(`${date}T${clock}`, ev.start.tz).getTime();
    if (ms < ev.start.ms) return true; // an earlier weekday of the first week
    if (ms > until || n >= count) return false;
    n++;
    if (ms + ev.len > from && ms < to) out.push(ms);
    return true;
  };
  // a series with no COUNT can start years back: jump to just before the window
  let i = count === Infinity ? Math.max(0, Math.floor((from - ev.start.ms) / (unit * every)) - 1) : 0;
  for (let guard = 0; guard < 5000; guard++, i++) {
    if (r.FREQ === 'WEEKLY') {
      const sunday = addDays(d0, i * every * 7 - new Date(`${d0}T12:00:00Z`).getUTCDay());
      if (toUtc(`${sunday}T00:00`, ev.start.tz).getTime() > to) break;
      let more = true;
      for (let k = 0; k < 7 && more; k++) { const dd = addDays(sunday, k); if ((days || [dowOf(d0)]).includes(dowOf(dd))) more = take(dd); }
      if (!more) break;
      continue;
    }
    let date;
    if (r.FREQ === 'DAILY') date = addDays(d0, i * every);
    else if (r.FREQ === 'MONTHLY') { const t = new Date(Date.UTC(y, mo - 1 + i * every, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); if (d > last) continue; date = `${t.toISOString().slice(0, 8)}${String(d).padStart(2, '0')}`; }
    else date = `${y + i * every}-${d0.slice(5)}`;
    if (toUtc(`${date}T00:00`, ev.start.tz).getTime() > to || !take(date)) break;
  }
  return out;
}

// feed text -> [{ start, end }] in ms, inside [from, to]. Canceled and "free" (transparent) events do not block.
export function busyFromIcs(text, from, to, calTz) {
  const lines = String(text).replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const events = []; let ev = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = { ex: [] }; continue; }
    if (!ev) continue;
    if (line === 'END:VEVENT') { events.push(ev); ev = null; continue; }
    const i = line.indexOf(':'); if (i < 0) continue;
    const [name, ...rest] = line.slice(0, i).split(';'); const params = rest.join(';'); const value = line.slice(i + 1);
    if (name === 'DTSTART') ev.start = stamp(value, params, calTz);
    else if (name === 'DTEND') ev.end = stamp(value, params, calTz);
    else if (name === 'DURATION') ev.dur = duration(value);
    else if (name === 'RRULE') ev.rrule = value;
    else if (name === 'EXDATE') for (const v of value.split(',')) { const s = stamp(v, params, calTz); if (s) ev.ex.push(s.ms); }
    else if (name === 'RECURRENCE-ID') ev.rid = (stamp(value, params, calTz) || {}).ms;
    else if (name === 'UID') ev.uid = value;
    else if (name === 'STATUS') ev.status = value;
    else if (name === 'TRANSP') ev.transp = value;
  }
  const moved = new Map(); // a changed single occurrence replaces the repeating one at that time
  for (const e of events) if (e.rid != null && e.uid) moved.set(e.uid, [...(moved.get(e.uid) || []), e.rid]);
  const busy = [];
  for (const e of events) {
    if (!e.start || e.status === 'CANCELLED' || e.transp === 'TRANSPARENT') continue;
    e.len = e.end ? e.end.ms - e.start.ms : e.dur || (e.start.allDay ? 86400000 : 0);
    if (e.len <= 0) continue;
    const skip = new Set([...e.ex, ...(e.rid == null ? moved.get(e.uid) || [] : [])]);
    const starts = e.rrule && e.rid == null ? repeats(e, from, to) : [e.start.ms];
    for (const s of starts) if (!skip.has(s) && s < to && s + e.len > from) busy.push({ start: s, end: s + e.len });
  }
  return busy;
}

const enc = new TextEncoder();
const txt = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const utc = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const fold = (l) => { const out = []; let cur = ''; for (const ch of l) { if (enc.encode(cur + ch).length > 74) { out.push(cur); cur = ` ${ch}`; } else cur += ch; } return [...out, cur].join('\r\n'); };
const who = (s) => String(s).replace(/["\r\n]/g, '');

// organizer: { name, email, by } (by: the address that sends it, when it is not the organizer's own). to: one address or several
export const invite = ({ uid, start, end, title, about, place = '', organizer, to, seq = 0, cancel = false }) => ['BEGIN:VCALENDAR', 'PRODID:-//nyyon//envoy//EN', 'VERSION:2.0', 'CALSCALE:GREGORIAN', `METHOD:${cancel ? 'CANCEL' : 'REQUEST'}`, 'BEGIN:VEVENT',
  `UID:${uid}`, `SEQUENCE:${seq}`, `DTSTAMP:${utc(Date.now())}`, `DTSTART:${utc(start)}`, `DTEND:${utc(end)}`, `SUMMARY:${txt(title)}`, `DESCRIPTION:${txt(about)}`, ...(place ? [`LOCATION:${txt(place)}`] : []),
  `ORGANIZER;CN="${who(organizer.name)}"${organizer.by && organizer.by !== organizer.email ? `;SENT-BY="mailto:${organizer.by}"` : ''}:mailto:${organizer.email}`,
  ...[].concat(to).map((x) => `ATTENDEE;CN="${who(x)}";ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${x}`),
  `STATUS:${cancel ? 'CANCELLED' : 'CONFIRMED'}`, 'TRANSP:OPAQUE', 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
