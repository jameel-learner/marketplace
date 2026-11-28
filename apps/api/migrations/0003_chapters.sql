-- Bridge schema v3, part 1: chapters (CH1-CH5, CH10, FL6). ADR-016 to ADR-018.
-- EXPAND-ONLY: new tables only. No v2 table, column or status value is changed, so the
-- v2 Worker (branch version2_donor_recipient) keeps running on this schema.
-- @feature CH1 CH2 CH3 CH4 CH5 CH10 FL6

-- A domain community. industry_id NULL = cross-industry (AI, HR); parent_id nests chapters.
CREATE TABLE chapters (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  industry_id TEXT REFERENCES industries(id),
  parent_id TEXT REFERENCES chapters(id),
  status TEXT NOT NULL DEFAULT 'proposed',                 -- FL6
  contact_email TEXT,
  contact_whatsapp TEXT,
  contact_public INTEGER NOT NULL DEFAULT 0,               -- members always see contact; public only if 1
  settings TEXT NOT NULL DEFAULT '{}',                     -- per-chapter options (room for new ideas)
  proposed_by TEXT REFERENCES users(id),
  proposal_note TEXT,
  approved_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_chapters_status ON chapters(status, industry_id);
CREATE INDEX idx_chapters_parent ON chapters(parent_id);

-- Which taxonomy domains a chapter serves: drives auto-join at onboarding (CH2).
CREATE TABLE chapter_domains (
  chapter_id TEXT NOT NULL REFERENCES chapters(id),
  domain_id TEXT NOT NULL REFERENCES domains(id),
  PRIMARY KEY (chapter_id, domain_id)
);
CREATE INDEX idx_chapter_domains_domain ON chapter_domains(domain_id);

-- Membership and chapter roles (CH2, CH3). Roles never go into user_roles (ADR-016).
CREATE TABLE chapter_members (
  chapter_id TEXT NOT NULL REFERENCES chapters(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  role TEXT NOT NULL DEFAULT 'member',                     -- lead | co_lead | panel | member
  focus TEXT,                                              -- e.g. "HR", "Freshers", "Interview prep"
  status TEXT NOT NULL DEFAULT 'active',                   -- active | left
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (chapter_id, user_id)
);
CREATE INDEX idx_chapter_members_user ON chapter_members(user_id, status);
CREATE INDEX idx_chapter_members_role ON chapter_members(chapter_id, status, role);

-- A curated service can be listed in several chapters (CH10).
CREATE TABLE chapter_services (
  chapter_id TEXT NOT NULL REFERENCES chapters(id),
  service_id TEXT NOT NULL REFERENCES services(id),
  PRIMARY KEY (chapter_id, service_id)
);
CREATE INDEX idx_chapter_services_service ON chapter_services(service_id);

-- Core principles, versioned (CH5). Acceptances are a consent log (first slice of T5).
CREATE TABLE principles (
  version INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  published_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE principle_acceptances (
  user_id TEXT NOT NULL REFERENCES users(id),
  version INTEGER NOT NULL REFERENCES principles(version),
  accepted_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, version)
);

-- Version 1 is a DRAFT for the group to agree (FEATURES.md principle 6). Publish a reworded
-- text as version 2 in a later migration; members are asked to accept it again.
INSERT INTO principles (version, title, body) VALUES (1, 'Bridge chapter principles (draft 1)',
'1. We are here for economic upliftment: every post, reply and referral should help someone towards a job, a skill or fair income.
2. No exploitation. No placement fees, no unpaid "trial" work, no misleading offers. Report anything that looks like it.
3. Paid help is welcome when it is honest. State the price and what is included; never pressure anyone to buy.
4. Dignity and privacy. Respect anonymous posts. Never share a member''s situation, CV or contact outside the chapter without asking.
5. Help generously, ask without shame. Once you are back on your feet, pay it forward.');
