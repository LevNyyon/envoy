-- The office's calendar and its email, for the calls Envoy makes.
-- cal_email: the address of the calendar: invites go there. Empty: no calendar. cal_feed: the iCal address its busy times are read
-- from. Empty: Envoy can add, and not see what is taken. mail_from: the address Envoy may send email as. Empty: it may not.
ALTER TABLE businesses ADD COLUMN cal_email TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN cal_feed TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN mail_from TEXT NOT NULL DEFAULT '';

-- what Envoy put on the calendar. seq goes up with every change, the calendar takes the highest. practice = 1: from a rehearsal, never sent
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, business_id TEXT NOT NULL, errand_id TEXT NOT NULL, call_id TEXT NOT NULL,
  title TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', start_at TEXT NOT NULL, end_at TEXT NOT NULL,
  seq INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'on', -- on | canceled
  practice INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS events_errand ON events (business_id, errand_id);
