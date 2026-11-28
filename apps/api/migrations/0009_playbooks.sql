-- Bridge schema v3, part 7: job-search playbooks (CH12). ADR-027.
-- EXPAND-ONLY: a new table and a nullable column on a v3 table (ADR-016).
-- @feature CH12

-- A chapter's own playbook. No row = the chapter shows the default playbook (shared constant).
CREATE TABLE chapter_playbooks (
  chapter_id TEXT PRIMARY KEY REFERENCES chapters(id),
  steps TEXT NOT NULL,                                     -- JSON: [{ id, title, body, serviceId|null }], max 12
  updated_by TEXT NOT NULL REFERENCES users(id),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Triage can point a help request at a playbook step (stable step id; ignored if the step is gone).
ALTER TABLE posts ADD COLUMN playbook_step_id TEXT;
