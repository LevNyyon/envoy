-- The office's own phone as the line (a spare Android phone with the Phone Line app): the code the phone signs in with, kept only
-- as a hash, and what the phone last said about itself (its model, its Android) with the time it was last heard from.
-- A call that waits for that phone is a row of calls with the state 'waiting', then 'taken': no new column for it.
ALTER TABLE businesses ADD COLUMN line_code TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN line_device TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN line_seen_at TEXT NOT NULL DEFAULT '';
