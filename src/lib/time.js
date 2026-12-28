// Pure: wall clock time in a time zone, both ways. Intl does the zone rules.
const fmt = new Map();
const f = (tz) => fmt.get(tz) || fmt.set(tz, new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' })).get(tz);

// a moment -> { date: 'YYYY-MM-DD', time: 'HH:MM', dow: 'mon' } as a clock in tz shows it
export function parts(date, tz) {
  const p = Object.fromEntries(f(tz).formatToParts(date).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, dow: p.weekday.toLowerCase().slice(0, 3) };
}

// 'YYYY-MM-DDTHH:MM' on a clock in tz -> the moment. Two passes, so the hours around a clock change come out right.
export function toUtc(local, tz) {
  const want = new Date(`${local.slice(0, 16)}:00Z`).getTime();
  let t = want;
  for (let i = 0; i < 2; i++) { const p = parts(new Date(t), tz); t -= new Date(`${p.date}T${p.time}:00Z`).getTime() - want; }
  return new Date(t);
}

export const validTz = (tz) => { try { f(tz); return true; } catch { return false; } };
export const DOWS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const dowOf = (date) => DOWS[new Date(`${date}T12:00:00Z`).getUTCDay()];
export const addDays = (date, n) => new Date(new Date(`${date}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
// "Tuesday, December 29 at 9:00 AM", the way the rep and the emails say a time
export const sayWhen = (date, tz) => new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date);
// is the office open at this moment
export function isOpen(hours, tz, now = new Date()) {
  const p = parts(now, tz); const h = hours && hours[p.dow];
  return Boolean(h && p.time >= h[0] && p.time < h[1]);
}
