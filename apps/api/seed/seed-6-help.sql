-- Seed pack 6: help requests and triage (CH8, CH11, FL8). Fictional people and posts only.
-- Load after seed-5-forum.sql (needs migration 0005). Shows every FL8 state in the AI chapter.
-- @feature CH8 CH11 FL8

-- Help posts from pack 5 start open (as migration 0005 does for existing rows).
UPDATE posts SET status = 'open' WHERE kind = 'help' AND status IS NULL;

-- Java: the panel-less chapter's co-lead triaged it to the lead.
UPDATE posts SET status = 'triaged', problem_type = 'outdated_skills', assignee_id = 'pr-007', triaged_by = 'pr-016',
  triaged_at = '2026-11-27 21:00:00' WHERE id = 'po-java-01';

INSERT INTO posts (id, chapter_id, author_id, kind, title, body, anonymous, reply_count, last_activity_at, created_at,
                   status, problem_type, assignee_id, triaged_by, triaged_at) VALUES
('po-ai-07', 'ch-ai', 'sk-102', 'help', 'Eighty applications, not one callback',
 'I have applied to about eighty GenAI and Java roles in six weeks through job portals and heard nothing back. My CV lists two projects. I am starting to think something is wrong with me.',
 0, 0, '2026-11-28 07:10:00', '2026-11-28 07:10:00', 'triaged', 'job_search', 'pr-015', 'pr-012', '2026-11-28 08:00:00'),
('po-ai-08', 'ch-ai', 'sk-120', 'help', 'Should I learn agents or get deeper in RAG first?',
 'I have one RAG project done. Every post says agents are the future. With three months of savings left, which should I focus on to get hired soonest?',
 0, 0, '2026-11-28 05:30:00', '2026-11-28 05:30:00', 'open', NULL, NULL, NULL, NULL),
('po-ai-09', 'ch-ai', 'sk-111', 'help', 'Need help explaining embeddings in interviews',
 'I freeze when interviewers ask me to explain embeddings and vector search simply. Can someone help me practise?',
 0, 1, '2026-11-24 18:00:00', '2026-11-22 10:00:00', 'resolved', 'skill_gap', 'pr-011', 'pr-012', '2026-11-22 12:00:00');

INSERT INTO post_replies (id, post_id, author_id, body, anonymous, service_id, created_at) VALUES
('re-ai-09a', 'po-ai-09', 'pr-011', 'Let us do two short practice calls this week. Explain it to me as if I were your grandmother first, then as an engineer.', 0, NULL, '2026-11-24 18:00:00');

INSERT INTO audit_log (actor_id, flow, entity_id, from_state, to_state, note, at) VALUES
('pr-016', 'help', 'po-java-01', 'open', 'triaged', 'Spring Boot 3 refresh; Hina to plan it with him', '2026-11-27 21:00:00'),
('pr-012', 'help', 'po-ai-07', 'open', 'triaged', 'CV and approach, not skills: referrals first', '2026-11-28 08:00:00'),
('pr-012', 'help', 'po-ai-09', 'open', 'triaged', NULL, '2026-11-22 12:00:00'),
('sk-111', 'help', 'po-ai-09', 'triaged', 'resolved', 'Two practice calls did it', '2026-11-26 09:00:00');
