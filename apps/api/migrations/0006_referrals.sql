-- Bridge schema v3, part 4: referrals module (RF1-RF5, FL7). ADR-020, ADR-024.
-- EXPAND-ONLY: new tables only, so the v2 Worker keeps running on this schema (ADR-016).
-- @feature RF1 RF2 RF3 RF4 RF5 FL7

-- Shared company list, matched on a normalised name ("Acme Pvt. Ltd." = "acme").
CREATE TABLE companies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  normalized_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Where a member works (RF1). PRIVATE: returned only to its owner, used only for routing.
CREATE TABLE user_workplaces (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  company_id TEXT NOT NULL REFERENCES companies(id),
  department TEXT,
  accepts_requests INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_user_workplaces_company ON user_workplaces(company_id, accepts_requests);

-- A referral request (RF2, FL7). Status changes only through recordTransition.
CREATE TABLE referral_requests (
  id TEXT PRIMARY KEY,
  requester_id TEXT NOT NULL REFERENCES users(id),
  chapter_id TEXT REFERENCES chapters(id),
  post_id TEXT REFERENCES posts(id),
  company_id TEXT NOT NULL REFERENCES companies(id),
  role_title TEXT NOT NULL,
  job_url TEXT,
  note TEXT NOT NULL,
  share_profile INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'open',                     -- FL7
  referrer_id TEXT REFERENCES users(id),
  outcome_id TEXT REFERENCES outcomes(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_referral_requests_requester ON referral_requests(requester_id, status);
CREATE INDEX idx_referral_requests_chapter ON referral_requests(chapter_id, status);
CREATE INDEX idx_referral_requests_post ON referral_requests(post_id);

-- Who a request reached (RF3, RF4): employee | lead | forwarded | invited | volunteer.
CREATE TABLE referral_routes (
  request_id TEXT NOT NULL REFERENCES referral_requests(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  forwarded_by TEXT REFERENCES users(id),
  seen_at TEXT,
  response TEXT,                                           -- NULL | declined
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (request_id, user_id)
);
CREATE INDEX idx_referral_routes_user ON referral_routes(user_id, seen_at);

-- One-time invite links (RF3 forward, RF4 connector). Only the SHA-256 of the token is stored;
-- Bridge never stores the address of the person it is sent to (ADR-024).
CREATE TABLE referral_invites (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  request_id TEXT NOT NULL REFERENCES referral_requests(id),
  created_by TEXT NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,                                    -- forwarded | invited
  expires_at TEXT NOT NULL,
  used_by TEXT REFERENCES users(id),
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_referral_invites_creator ON referral_invites(created_by, created_at);
