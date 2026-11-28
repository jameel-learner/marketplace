-- Bridge schema v3, part 6: forum suspensions (CH13). ADR-026.
-- EXPAND-ONLY: a new table only, so the v2 Worker keeps running on this schema (ADR-016).
-- @feature CH13

-- A facilitator stops a member from writing in one chapter's forum (chapter_id) or in all chapters (NULL).
-- Active while lifted_at IS NULL and (ends_at IS NULL OR ends_at > now). Rows are kept for the record.
CREATE TABLE chapter_suspensions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  chapter_id TEXT REFERENCES chapters(id),
  reason TEXT NOT NULL,                                    -- spam | exploitation | harassment | privacy | other
  note TEXT,
  ends_at TEXT,                                            -- NULL = until lifted
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  lifted_by TEXT REFERENCES users(id),
  lifted_at TEXT
);
CREATE INDEX idx_chapter_suspensions_user ON chapter_suspensions(user_id, lifted_at);
CREATE INDEX idx_chapter_suspensions_chapter ON chapter_suspensions(chapter_id, lifted_at);
