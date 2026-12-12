-- ArchMakers — migration 002: sign-in and accepting one quote
-- Based on docs/flow-1.md and rules 17–18 in docs/rules-and-flows.md.
-- Adds columns and one table; changes and deletes nothing. No data is inserted.

-- ---------------------------------------------------------------
-- Sign-in
-- ---------------------------------------------------------------

-- The Argon2id hash made by @node-rs/argon2 (salt and settings are inside it).
-- Empty is allowed: accounts from the later one-time-link login have no password.
ALTER TABLE users ADD COLUMN password_hash TEXT;

-- Signed-in sessions (express-session). sid = session id from the cookie,
-- sess = the session as JSON, expires_at = when it stops being valid (UTC).
CREATE TABLE sessions (
  sid        TEXT PRIMARY KEY,
  sess       TEXT NOT NULL,
  expires_at TEXT NOT NULL
) STRICT;

CREATE INDEX idx_sessions_expires ON sessions (expires_at);

-- ---------------------------------------------------------------
-- Accepting one quote (rule 18)
-- ---------------------------------------------------------------

-- open = makers can still quote; accepted = the architect chose one quote.
ALTER TABLE quote_requests ADD COLUMN status TEXT NOT NULL DEFAULT 'open'
  CHECK (status IN ('open', 'accepted'));
ALTER TABLE quote_requests ADD COLUMN accepted_at TEXT;

-- Set on the one quote (recipient row) the architect accepted.
-- A new column instead of a new status value, because SQLite can't change
-- the CHECK on quote_request_recipients.status without rebuilding the table.
-- Only a quote the maker actually sent (status 'replied') can be accepted.
ALTER TABLE quote_request_recipients ADD COLUMN accepted_at TEXT
  CHECK (accepted_at IS NULL OR status = 'replied');

-- The database itself refuses a second accepted quote on the same request.
CREATE UNIQUE INDEX one_accepted_quote_per_request
  ON quote_request_recipients (quote_request_id)
  WHERE accepted_at IS NOT NULL;
