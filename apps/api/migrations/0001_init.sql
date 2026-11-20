-- Bridge D1 schema v1. See docs/ARCHITECTURE.md "Data model".
-- Every business table carries industry_id (C1). JSON columns hold id arrays.
-- Status columns hold states defined in packages/shared/src/flows.ts.

CREATE TABLE industries (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',          -- live | pilot | draft
  config TEXT NOT NULL DEFAULT '{}',             -- IndustryConfig JSON
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE domains (
  id TEXT PRIMARY KEY,
  industry_id TEXT NOT NULL REFERENCES industries(id),
  name TEXT NOT NULL,
  parent_id TEXT REFERENCES domains(id)
);
CREATE INDEX idx_domains_industry ON domains(industry_id);

CREATE TABLE skills (
  id TEXT PRIMARY KEY,
  industry_id TEXT REFERENCES industries(id),    -- NULL = cross-industry (C4)
  name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  trend TEXT NOT NULL DEFAULT 'stable'           -- emerging | stable | declining
);
CREATE INDEX idx_skills_industry ON skills(industry_id);

CREATE TABLE skill_domains (
  skill_id TEXT NOT NULL REFERENCES skills(id),
  domain_id TEXT NOT NULL REFERENCES domains(id),
  PRIMARY KEY (skill_id, domain_id)
);

CREATE TABLE role_profiles (
  id TEXT PRIMARY KEY,
  industry_id TEXT NOT NULL REFERENCES industries(id),
  title TEXT NOT NULL,
  level TEXT NOT NULL,
  required_skills TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  status TEXT NOT NULL DEFAULT 'active',          -- active | suspended
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE user_roles (
  user_id TEXT NOT NULL REFERENCES users(id),
  role TEXT NOT NULL,                            -- seeker | provider | admin | super_admin
  industry_id TEXT NOT NULL DEFAULT '*',         -- admins are scoped per industry; '*' = all
  PRIMARY KEY (user_id, role, industry_id)
);

CREATE TABLE otp_codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,                   -- epoch ms
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  industry_id TEXT REFERENCES industries(id),
  headline TEXT,
  location TEXT,
  years_experience INTEGER,
  current_status TEXT,
  provider_type TEXT,
  survival_story TEXT,
  weekly_hours INTEGER,
  verified INTEGER NOT NULL DEFAULT 0,
  rating REAL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE user_skills (
  user_id TEXT NOT NULL REFERENCES users(id),
  skill_id TEXT NOT NULL REFERENCES skills(id),
  level TEXT NOT NULL DEFAULT 'intermediate',
  PRIMARY KEY (user_id, skill_id)
);

CREATE TABLE seeker_needs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  industry_id TEXT NOT NULL REFERENCES industries(id),
  goal_type TEXT NOT NULL,
  target_role_id TEXT REFERENCES role_profiles(id),
  target_skills TEXT NOT NULL DEFAULT '[]',
  urgency TEXT NOT NULL,
  preferred_mode TEXT NOT NULL DEFAULT 'any',
  availability TEXT NOT NULL DEFAULT '["flexible"]',
  level TEXT NOT NULL DEFAULT 'intermediate',
  notes TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_needs_user ON seeker_needs(user_id, active);

CREATE TABLE offers (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES users(id),
  industry_id TEXT NOT NULL REFERENCES industries(id),
  service_type TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  skills TEXT NOT NULL DEFAULT '[]',
  capacity INTEGER,
  mode TEXT NOT NULL,
  availability TEXT,
  status TEXT NOT NULL DEFAULT 'draft',          -- FL1
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_offers_status ON offers(industry_id, status);
CREATE INDEX idx_offers_provider ON offers(provider_id);

CREATE TABLE offer_comments (
  id TEXT PRIMARY KEY,
  offer_id TEXT NOT NULL REFERENCES offers(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_offer_comments ON offer_comments(offer_id);

CREATE TABLE services (
  id TEXT PRIMARY KEY,
  industry_id TEXT NOT NULL REFERENCES industries(id),
  service_type TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  description TEXT NOT NULL,
  target_persona TEXT,
  prerequisites TEXT,
  skills TEXT NOT NULL DEFAULT '[]',
  level TEXT NOT NULL DEFAULT 'intermediate',
  mode TEXT NOT NULL,
  schedule TEXT NOT NULL DEFAULT 'flexible',
  duration TEXT,
  location TEXT,
  seats INTEGER,
  cost_model TEXT NOT NULL DEFAULT 'free',
  budget TEXT,
  status TEXT NOT NULL DEFAULT 'draft',          -- FL2
  created_by TEXT REFERENCES users(id),
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_services_status ON services(industry_id, status);

CREATE TABLE service_offers (
  service_id TEXT NOT NULL REFERENCES services(id),
  offer_id TEXT NOT NULL REFERENCES offers(id),
  PRIMARY KEY (service_id, offer_id)
);

CREATE TABLE service_providers (
  service_id TEXT NOT NULL REFERENCES services(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (service_id, user_id)
);
CREATE INDEX idx_service_providers_user ON service_providers(user_id);

CREATE TABLE enrollments (
  id TEXT PRIMARY KEY,
  service_id TEXT NOT NULL REFERENCES services(id),
  seeker_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL,                          -- FL3
  recommended_by TEXT REFERENCES users(id),
  admin_note TEXT,
  fit_score INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (service_id, seeker_id)
);
CREATE INDEX idx_enrollments_seeker ON enrollments(seeker_id);
CREATE INDEX idx_enrollments_status ON enrollments(status);

CREATE TABLE outcomes (
  id TEXT PRIMARY KEY,
  seeker_id TEXT NOT NULL REFERENCES users(id),
  service_id TEXT REFERENCES services(id),
  kind TEXT NOT NULL,                            -- hired | gig_completed | certified | skill_verified
  detail TEXT,
  amount REAL,
  status TEXT NOT NULL DEFAULT 'reported',       -- FL4
  verified_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_outcomes_seeker ON outcomes(seeker_id);

CREATE TABLE ratings (
  id TEXT PRIMARY KEY,
  enrollment_id TEXT NOT NULL REFERENCES enrollments(id),
  rater_id TEXT NOT NULL REFERENCES users(id),
  ratee_id TEXT NOT NULL REFERENCES users(id),
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (enrollment_id, rater_id)
);

-- Every flow transition is recorded here (who moved what, from, to).
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id TEXT,
  flow TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  from_state TEXT,
  to_state TEXT NOT NULL,
  note TEXT,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_audit_entity ON audit_log(flow, entity_id);
