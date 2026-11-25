-- Bridge schema v2: the 2026-11-25 marketplace flowchart (ADR-015).
-- Additive only: new columns get defaults, so every existing row stays valid.
-- See docs/ARCHITECTURE.md "Data model" and docs/FEATURES.md P14, P15, S16, S17, A19, FL5.

-- Donor page (P14, P15): offerings carry a cost; company listings carry the company.
ALTER TABLE offers ADD COLUMN cost_model TEXT NOT NULL DEFAULT 'free';
ALTER TABLE offers ADD COLUMN cost_note TEXT;              -- e.g. "INR 2,000 per learner", "INR 12 lakh investment"
ALTER TABLE offers ADD COLUMN company TEXT;                -- company listings only
ALTER TABLE profiles ADD COLUMN organisation TEXT;         -- the donor's company, used as the listing default

-- Recipient page (S17): one active need per horizon (short term and long term).
ALTER TABLE seeker_needs ADD COLUMN horizon TEXT NOT NULL DEFAULT 'short';   -- short | long
CREATE INDEX idx_needs_horizon ON seeker_needs(user_id, horizon, active);

-- Recipient page (S16): portfolio.
CREATE TABLE portfolio_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,                                       -- project | certificate | work | publication | link
  title TEXT NOT NULL,
  url TEXT,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_portfolio_user ON portfolio_items(user_id);

-- Facilitators finalize matches into training batches or projects to execute (A19, FL5).
CREATE TABLE deliveries (
  id TEXT PRIMARY KEY,
  service_id TEXT NOT NULL REFERENCES services(id),
  industry_id TEXT NOT NULL REFERENCES industries(id),
  kind TEXT NOT NULL,                                       -- batch (offerings) | project (company listings)
  title TEXT NOT NULL,
  starts_on TEXT NOT NULL,                                  -- YYYY-MM-DD
  ends_on TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'planned',                   -- FL5
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_deliveries_service ON deliveries(service_id);
CREATE INDEX idx_deliveries_status ON deliveries(industry_id, status);

-- The timeline of a batch or project.
CREATE TABLE delivery_milestones (
  id TEXT PRIMARY KEY,
  delivery_id TEXT NOT NULL REFERENCES deliveries(id),
  title TEXT NOT NULL,
  due_on TEXT NOT NULL,                                     -- YYYY-MM-DD
  done_at TEXT,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_milestones_delivery ON delivery_milestones(delivery_id, position);

-- A recipient's accepted enrollment is finalized into one batch or project.
ALTER TABLE enrollments ADD COLUMN delivery_id TEXT REFERENCES deliveries(id);
CREATE INDEX idx_enrollments_delivery ON enrollments(delivery_id);
