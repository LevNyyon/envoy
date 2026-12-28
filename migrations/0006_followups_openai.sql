-- What Envoy (or a program) suggests to do next. Nothing happens by itself: a person says yes to it in the app.
CREATE TABLE IF NOT EXISTS followups (
  id TEXT PRIMARY KEY, business_id TEXT NOT NULL, errand_id TEXT NOT NULL DEFAULT '', call_id TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'call',         -- call: Envoy calls somebody | task: something the office does itself
  title TEXT NOT NULL, why TEXT NOT NULL DEFAULT '', org TEXT NOT NULL DEFAULT '', number TEXT NOT NULL DEFAULT '',
  goal TEXT NOT NULL DEFAULT '', details TEXT NOT NULL DEFAULT '', bring TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL DEFAULT '',               -- when. Empty: whenever they press Call
  status TEXT NOT NULL DEFAULT 'open',       -- open | yes | no | done
  practice INTEGER NOT NULL DEFAULT 0, source TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, answered_at TEXT);
CREATE INDEX IF NOT EXISTS followups_open ON followups (business_id, status);

-- a call a person set for later: the minute it is due Envoy makes it. Empty: none
ALTER TABLE errands ADD COLUMN call_at TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS errands_due ON errands (call_at) WHERE call_at != '';

-- what the operator changed in the app instead of in the installer: the OpenAI key, encrypted with the install key
CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL, hint TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL);
