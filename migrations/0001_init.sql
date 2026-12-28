-- Envoy, first schema. Every row that belongs to an office carries business_id.
CREATE TABLE IF NOT EXISTS logins (
  token TEXT PRIMARY KEY, email TEXT NOT NULL,
  kind TEXT NOT NULL,          -- link (emailed, 20 minutes, one use) | session (cookie, 30 days) | owner (the install key) | notify (confirms an office's report address)
  business_id TEXT, expires_at TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS logins_email ON logins (email, created_at);

-- the office Envoy calls for
CREATE TABLE IF NOT EXISTS businesses (
  id TEXT PRIMARY KEY, owner_email TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '',
  tz TEXT NOT NULL DEFAULT 'America/New_York',
  about TEXT NOT NULL DEFAULT '',            -- what it may say about the office on any call: NPI, tax ID, fax, account holder
  notify_email TEXT NOT NULL DEFAULT '', notify_pending TEXT NOT NULL DEFAULT '',
  rep_name TEXT NOT NULL DEFAULT 'Avery', notes TEXT NOT NULL DEFAULT '',
  voice TEXT NOT NULL DEFAULT '',            -- one of OpenAI's live voices. Empty: the install's default (VOICE)
  step INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS businesses_owner ON businesses (owner_email);

-- one thing to get done on the phone
CREATE TABLE IF NOT EXISTS errands (
  id TEXT PRIMARY KEY, business_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '', org TEXT NOT NULL DEFAULT '', number TEXT NOT NULL DEFAULT '',   -- who is called, and the number (E.164)
  goal TEXT NOT NULL DEFAULT '',             -- what done looks like
  details TEXT NOT NULL DEFAULT '',          -- everything it may say on this call
  bring TEXT NOT NULL DEFAULT '',            -- what it must come back with, one per line
  menu TEXT NOT NULL DEFAULT '',             -- what is known about the phone menu
  max_wait INTEGER NOT NULL DEFAULT 120,     -- minutes one call may last, hold included (OpenAI ends a call at 120)
  status TEXT NOT NULL DEFAULT 'ready',      -- ready | calling | done | partial | failed | needs_you | voicemail
  summary TEXT NOT NULL DEFAULT '', next_step TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS errands_business ON errands (business_id, updated_at);

CREATE TABLE IF NOT EXISTS calls (
  id TEXT PRIMARY KEY, business_id TEXT NOT NULL, errand_id TEXT NOT NULL,
  channel TEXT NOT NULL,       -- text | web (rehearsals: you play the other side) | phone (the real call)
  thread TEXT,                 -- the last Responses id of a typed rehearsal
  state TEXT NOT NULL DEFAULT '',            -- phone: dialing | ringing | connected | ended
  started_at TEXT NOT NULL, answered_at TEXT, ended_at TEXT,
  outcome TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '', next_step TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS calls_business ON calls (business_id, started_at);
CREATE INDEX IF NOT EXISTS calls_errand ON calls (errand_id, started_at);

CREATE TABLE IF NOT EXISTS turns (
  id INTEGER PRIMARY KEY AUTOINCREMENT, call_id TEXT NOT NULL,
  role TEXT NOT NULL,          -- line (the other side) | envoy | tool
  text TEXT NOT NULL DEFAULT '', data TEXT, at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS turns_call ON turns (call_id, id);

-- what a call brought back: an authorization number, a date, a name
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, errand_id TEXT NOT NULL, call_id TEXT NOT NULL,
  item TEXT NOT NULL, value TEXT NOT NULL, at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS notes_call ON notes (call_id, id);

-- a question the other side asked that the errand does not answer: Envoy asks the owner, during the call when they are there
CREATE TABLE IF NOT EXISTS asks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, errand_id TEXT NOT NULL, call_id TEXT NOT NULL,
  question TEXT NOT NULL, answer TEXT NOT NULL DEFAULT '', at TEXT NOT NULL, answered_at TEXT);
CREATE INDEX IF NOT EXISTS asks_errand ON asks (errand_id, id);
