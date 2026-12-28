-- what happens with a suggested errand. ask: it waits for a yes, in the app or from the result's email. auto: Envoy does it by itself
ALTER TABLE businesses ADD COLUMN next_mode TEXT NOT NULL DEFAULT 'ask';
-- the address in the email that answers one suggestion, without signing in
ALTER TABLE followups ADD COLUMN token TEXT NOT NULL DEFAULT '';
-- how many calls in a row came out of each other with nobody's yes
ALTER TABLE errands ADD COLUMN auto_n INTEGER NOT NULL DEFAULT 0;
