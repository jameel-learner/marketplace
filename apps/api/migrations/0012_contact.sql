-- U9 (ADR-035): messages from the public Contact page. Expand-only (ADR-016).
-- Only what is needed to answer: name, email, topic, message, and the consent the person gave.
-- The IP is never stored, only a salted hash used for the daily limit.
CREATE TABLE contact_messages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  topic TEXT NOT NULL,
  message TEXT NOT NULL,
  user_id TEXT REFERENCES users(id),
  who TEXT NOT NULL,                       -- salted hash of the IP, or u:<user id>, for the daily limit
  consent_at TEXT NOT NULL,
  emailed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_contact_who ON contact_messages(who, created_at);
