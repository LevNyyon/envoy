-- A meeting has somebody else in it. guests: their emails, with a comma between them: they got the invite too, and hear when it moves or
-- is off. place: where it is, or its link. It stands on every invite.
ALTER TABLE events ADD COLUMN guests TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN place TEXT NOT NULL DEFAULT '';
-- 1: it stood on the office's calendar already, so only the guests get the invite
ALTER TABLE events ADD COLUMN there INTEGER NOT NULL DEFAULT 0;
