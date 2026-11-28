-- Seed pack 7: referrals (RF1-RF5, FL7). Fictional companies, people and requests only.
-- Load after seed-6-help.sql (needs migration 0006). Workplaces are private sample data.
-- @feature RF1 RF2 RF3 RF4 RF5 FL7

INSERT INTO companies (id, name, normalized_key) VALUES
('co-qalam', 'Qalam AI Labs', 'qalam ai labs'),
('co-crescent', 'Crescent Fintech', 'crescent fintech'),
('co-zephyr', 'Zephyr Systems', 'zephyr systems'),
('co-indus', 'Indus Motors', 'indus motors'),
('co-volta', 'Volta Drives', 'volta drives');

-- Who works where (RF1). Sohail has switched requests off, so he is never routed.
INSERT INTO user_workplaces (user_id, company_id, department, accepts_requests, updated_at) VALUES
('pr-016', 'co-qalam', 'Engineering', 1, '2026-11-26 10:00:00'),
('pr-015', 'co-crescent', 'AI Quality', 1, '2026-11-26 10:00:00'),
('pr-005', 'co-crescent', 'Data Platform', 1, '2026-11-26 10:00:00'),
('pr-002', 'co-zephyr', 'QA', 1, '2026-11-26 10:00:00'),
('pr-003', 'co-zephyr', 'Leadership', 0, '2026-11-26 10:00:00'),
('pr-013', 'co-indus', 'Embedded Software', 1, '2026-11-26 10:00:00');

-- Requests in several FL7 states. rr-001 and rr-002 are linked to the referral posts from pack 5.
INSERT INTO referral_requests (id, requester_id, chapter_id, post_id, company_id, role_title, job_url, note, share_profile, status, referrer_id, created_at, updated_at) VALUES
('rr-001', 'sk-115', 'ch-ai', 'po-ai-02', 'co-crescent', 'GenAI Developer', NULL,
 'I have built two RAG apps, one in production at my last job. I would be a good fit for the GenAI developer role in the payments team.', 1, 'open', NULL, '2026-11-27 11:30:00', '2026-11-27 11:30:00'),
('rr-002', 'sk-102', 'ch-java', 'po-java-02', 'co-zephyr', 'Java Developer (Spring Boot)', NULL,
 'Comfortable with Spring Boot and SQL, learning Kafka. Zephyr''s backend team works on the stack I know best.', 1, 'claimed', 'pr-002', '2026-11-26 17:45:00', '2026-11-27 09:00:00'),
('rr-003', 'sk-111', 'ch-ai', NULL, 'co-qalam', 'RAG Engineer', NULL,
 'Three months of hands-on RAG work, code reviewed in the AI chapter. I cleared one technical round elsewhere this week.', 1, 'interviewing', 'pr-016', '2026-11-20 10:00:00', '2026-11-27 15:00:00'),
('rr-004', 'sk-113', 'ch-embedded', NULL, 'co-volta', 'Embedded Software Intern', NULL,
 'Final-year ECE student, strong in C and FreeRTOS on STM32. Volta Drives builds motor controllers, which is exactly what I want to work on.', 1, 'open', NULL, '2026-11-27 18:00:00', '2026-11-27 18:00:00'),
('rr-005', 'sk-104', 'ch-hr', NULL, 'co-zephyr', 'HR Generalist', NULL,
 'Eight years in HR operations; I want to move to a product company.', 1, 'not_selected', 'pr-002', '2026-11-10 10:00:00', '2026-11-24 12:00:00');

INSERT INTO referral_routes (request_id, user_id, reason, seen_at, response, created_at) VALUES
('rr-001', 'pr-015', 'employee', NULL, NULL, '2026-11-27 11:30:00'),
('rr-001', 'pr-005', 'employee', '2026-11-27 13:00:00', NULL, '2026-11-27 11:30:00'),
('rr-001', 'pr-011', 'lead', NULL, NULL, '2026-11-27 11:30:00'),
('rr-002', 'pr-002', 'employee', '2026-11-27 08:50:00', NULL, '2026-11-26 17:45:00'),
('rr-002', 'pr-007', 'lead', NULL, NULL, '2026-11-26 17:45:00'),
('rr-003', 'pr-016', 'employee', '2026-11-20 12:00:00', NULL, '2026-11-20 10:00:00'),
('rr-003', 'pr-011', 'lead', NULL, NULL, '2026-11-20 10:00:00'),
('rr-004', 'pr-013', 'lead', NULL, NULL, '2026-11-27 18:00:00'),
('rr-004', 'pr-018', 'lead', NULL, NULL, '2026-11-27 18:00:00'),
('rr-005', 'pr-002', 'employee', '2026-11-10 12:00:00', NULL, '2026-11-10 10:00:00'),
('rr-005', 'pr-004', 'lead', NULL, NULL, '2026-11-10 10:00:00');

INSERT INTO audit_log (actor_id, flow, entity_id, from_state, to_state, note, at) VALUES
('sk-115', 'referral', 'rr-001', NULL, 'open', NULL, '2026-11-27 11:30:00'),
('sk-102', 'referral', 'rr-002', NULL, 'open', NULL, '2026-11-26 17:45:00'),
('pr-002', 'referral', 'rr-002', 'open', 'claimed', NULL, '2026-11-27 09:00:00'),
('sk-111', 'referral', 'rr-003', NULL, 'open', NULL, '2026-11-20 10:00:00'),
('pr-016', 'referral', 'rr-003', 'open', 'claimed', NULL, '2026-11-20 14:00:00'),
('pr-016', 'referral', 'rr-003', 'claimed', 'referred', 'Sent to the hiring manager', '2026-11-21 09:00:00'),
('sk-111', 'referral', 'rr-003', 'referred', 'interviewing', NULL, '2026-11-27 15:00:00'),
('sk-113', 'referral', 'rr-004', NULL, 'open', NULL, '2026-11-27 18:00:00');
