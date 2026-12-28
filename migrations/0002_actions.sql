-- What a call does outside the conversation, and the owner's own systems it can reach.

-- the trail: everything a call did, in order, with the data. kind: tool (an action the agent took) | record (a row it wrote here) |
-- email | request (sent to a connected system). practice = 1: shown as it would go out, nothing was sent.
CREATE TABLE IF NOT EXISTS effects (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, call_id TEXT NOT NULL,
  kind TEXT NOT NULL, title TEXT NOT NULL, data TEXT, result TEXT,
  ok INTEGER NOT NULL DEFAULT 1, practice INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS effects_call ON effects (business_id, call_id, id);

-- a connected action: one HTTPS request to a system of the owner's (a CRM, a sheet, a webhook), written by the owner's own AI assistant
CREATE TABLE IF NOT EXISTS actions (
  id TEXT PRIMARY KEY, business_id TEXT NOT NULL,
  name TEXT NOT NULL,                        -- snake_case: how the agent and the workflows call it
  title TEXT NOT NULL DEFAULT '', system TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',      -- when to use it during a call. Empty: only workflows run it
  spec TEXT NOT NULL,                        -- JSON: fields, request (method, url, headers, body with {{placeholders}}), returns, say, reads_only, setup
  secret TEXT NOT NULL DEFAULT '',           -- the system's key, encrypted with the install key
  created_at TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS actions_name ON actions (business_id, name);

-- when something happens on a call, do something: email somebody, or run a connected action
CREATE TABLE IF NOT EXISTS workflows (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL,
  event TEXT NOT NULL, kind TEXT NOT NULL,   -- kind: email | action
  target TEXT NOT NULL,                      -- an email address, or an action's id
  only_urgent INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS workflows_event ON workflows (business_id, event);
