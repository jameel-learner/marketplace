-- Bridge schema v3, part 8: weekly lead digest (CH11). ADR-029.
-- EXPAND-ONLY: new tables only (ADR-016).
-- @feature CH11

-- A person's digest choice; no row = on.
CREATE TABLE digest_prefs (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  weekly INTEGER NOT NULL DEFAULT 1,
  test_sent_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One row per person and week (the Monday's date): makes the weekly send idempotent.
CREATE TABLE digest_log (
  user_id TEXT NOT NULL REFERENCES users(id),
  week TEXT NOT NULL,
  chapters INTEGER NOT NULL,
  sent INTEGER NOT NULL,                                   -- 1 = handed to the mail driver, 0 = skipped or not configured
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, week)
);
