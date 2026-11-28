-- Bridge schema v3, part 2: chapter forum (CH6, CH7, CH9, CH13). ADR-020, ADR-022.
-- EXPAND-ONLY: new tables only, so the v2 Worker keeps running on this schema (ADR-016).
-- @feature CH6 CH7 CH9 CH13

-- A post in a chapter's forum. Moderation is hidden_at / hidden_by, never a status (ADR-022).
-- Help-request triage (FL8) adds its own nullable columns in a later migration.
CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  chapter_id TEXT NOT NULL REFERENCES chapters(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,                                      -- discussion | help | referral | story | promotion
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  anonymous INTEGER NOT NULL DEFAULT 0,                    -- 1 = author shown only to author, leads, panel, facilitators
  reply_count INTEGER NOT NULL DEFAULT 0,                  -- visible replies
  last_activity_at TEXT NOT NULL DEFAULT (datetime('now')),
  hidden_at TEXT,
  hidden_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_posts_feed ON posts(chapter_id, last_activity_at, id);
CREATE INDEX idx_posts_author ON posts(author_id, created_at);

-- A reply; may suggest one published service the reader can apply to (CH9).
CREATE TABLE post_replies (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  anonymous INTEGER NOT NULL DEFAULT 0,
  service_id TEXT REFERENCES services(id),
  helpful_at TEXT,                                         -- marked helpful by the post author (RC1, later)
  hidden_at TEXT,
  hidden_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_post_replies_post ON post_replies(post_id, created_at);
CREATE INDEX idx_post_replies_author ON post_replies(author_id, created_at);

-- Reports on any content (CH13, reusable by T4). Open while resolution IS NULL.
CREATE TABLE content_reports (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,                               -- post | reply
  entity_id TEXT NOT NULL,
  chapter_id TEXT REFERENCES chapters(id),                 -- scope for the chapter's moderators
  reporter_id TEXT NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,                                    -- spam | exploitation | harassment | privacy | other
  note TEXT,
  resolution TEXT,                                         -- NULL (open) | actioned | dismissed
  resolved_by TEXT REFERENCES users(id),
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (entity_type, entity_id, reporter_id)
);
CREATE INDEX idx_content_reports_open ON content_reports(chapter_id, resolution, created_at);
CREATE INDEX idx_content_reports_entity ON content_reports(entity_type, entity_id);
