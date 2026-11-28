-- Bridge schema v3, part 5: recognition module (RC1-RC3). ADR-021, ADR-025.
-- EXPAND-ONLY: new tables only, so the v2 Worker keeps running on this schema (ADR-016).
-- @feature RC1 RC2 RC3

-- Append-only points ledger (RC1). One row per rule, entity and person, so nothing is earned twice.
-- chapter_id is NULL for points that must not appear on a chapter board (anonymous replies, ADR-025).
CREATE TABLE points_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id),
  chapter_id TEXT REFERENCES chapters(id),
  rule TEXT NOT NULL,                                      -- helpful_reply | help_resolved | referral_made | referral_hired | service_delivered
  points INTEGER NOT NULL,
  entity_type TEXT NOT NULL,                               -- reply | post | referral | enrollment
  entity_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (rule, entity_type, entity_id, user_id)
);
CREATE INDEX idx_points_user ON points_ledger(user_id, created_at);
CREATE INDEX idx_points_chapter ON points_ledger(chapter_id, created_at);

-- Prompts a person dismissed (RC3 pay-it-forward), one per kind and entity.
CREATE TABLE recognition_prompts (
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,                                      -- pay_it_forward
  entity_id TEXT NOT NULL,                                 -- the verified outcome
  dismissed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, kind, entity_id)
);
