-- Bridge schema v3, part 9: help assistant (HL5, HL6). ADR-030.
-- EXPAND-ONLY: new tables only (ADR-016).
-- @feature HL5 HL6

-- Answers to free-text questions, cached by normalised question and knowledge-base version.
CREATE TABLE help_answers (
  key TEXT PRIMARY KEY,                                    -- sha256(normalised question + index version)
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  topics TEXT NOT NULL,                                    -- JSON array of cited topic ids
  hits INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Daily counts for limits and cost: who = 'all' | 'u:<user id>' | 'ip:<salted hash>'. No question text here.
CREATE TABLE help_usage (
  day TEXT NOT NULL,                                       -- YYYY-MM-DD (UTC)
  who TEXT NOT NULL,
  answers INTEGER NOT NULL DEFAULT 0,                      -- AI answers generated
  cached INTEGER NOT NULL DEFAULT 0,                       -- answers served from the cache
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, who)
);
