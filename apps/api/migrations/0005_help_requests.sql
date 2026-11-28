-- Bridge schema v3, part 3: help requests and triage (CH8, CH11, FL8). ADR-023.
-- EXPAND-ONLY: nullable columns on a v3 table, plus indexes. No v2 table is touched (ADR-016).
-- @feature CH8 CH11 FL8

-- FL8 state of a `help` post; NULL for every other kind. Changed only by recordTransition.
ALTER TABLE posts ADD COLUMN status TEXT;
-- Set by triage: motivation | job_search | skill_gap | outdated_skills | other.
ALTER TABLE posts ADD COLUMN problem_type TEXT;
-- The lead or co-lead who takes the request on.
ALTER TABLE posts ADD COLUMN assignee_id TEXT REFERENCES users(id);
ALTER TABLE posts ADD COLUMN triaged_by TEXT REFERENCES users(id);
ALTER TABLE posts ADD COLUMN triaged_at TEXT;

-- Help posts written before this migration start in FL8's initial state.
UPDATE posts SET status = 'open' WHERE kind = 'help' AND status IS NULL;

CREATE INDEX idx_posts_help ON posts(chapter_id, kind, status);
CREATE INDEX idx_posts_assignee ON posts(assignee_id, status);
