-- Seed pack 8: recognition (RC1-RC3). Fictional people only. Load after seed-7-referrals.sql
-- (needs migration 0007). Points match events already in packs 1-7, as the award hook would give them.
-- @feature RC1 RC2 RC3

-- Replies the post's author marked helpful (CH6). re-java-01b is anonymous: its points carry no chapter.
UPDATE post_replies SET helpful_at = '2026-11-27 19:00:00' WHERE id IN ('re-ai-01a', 're-java-01a', 're-java-01b');
UPDATE post_replies SET helpful_at = '2026-11-28 08:40:00' WHERE id IN ('re-ai-03a', 're-ai-09a');

INSERT OR IGNORE INTO points_ledger (user_id, chapter_id, rule, points, entity_type, entity_id, created_at) VALUES
('pr-011', 'ch-ai', 'helpful_reply', 5, 'reply', 're-ai-01a', '2026-11-27 19:00:00'),
('pr-007', 'ch-java', 'helpful_reply', 5, 'reply', 're-java-01a', '2026-11-27 19:00:00'),
('pr-016', NULL, 'helpful_reply', 5, 'reply', 're-java-01b', '2026-11-27 19:00:00'),
('pr-015', 'ch-ai', 'helpful_reply', 5, 'reply', 're-ai-03a', '2026-11-28 08:40:00'),
('pr-011', 'ch-ai', 'helpful_reply', 5, 'reply', 're-ai-09a', '2026-11-28 08:40:00'),
('pr-011', 'ch-ai', 'help_resolved', 10, 'post', 'po-ai-09', '2026-11-26 09:00:00'),
('pr-016', 'ch-ai', 'referral_made', 10, 'referral', 'rr-003', '2026-11-21 09:00:00'),
('pr-002', 'ch-hr', 'referral_made', 10, 'referral', 'rr-005', '2026-11-12 10:00:00');

-- Donors of every completed enrolment in the sample data (service_delivered, no chapter).
INSERT OR IGNORE INTO points_ledger (user_id, chapter_id, rule, points, entity_type, entity_id, created_at)
SELECT sp.user_id, NULL, 'service_delivered', 5, 'enrollment', e.id, e.updated_at
  FROM enrollments e JOIN service_providers sp ON sp.service_id = e.service_id
 WHERE e.status = 'completed' AND sp.user_id != e.seeker_id;

-- Verification records for outcomes the sample data already marks verified, so the monthly chapter board has data.
INSERT INTO audit_log (actor_id, flow, entity_id, from_state, to_state, note, at) VALUES
('adm-it', 'outcome', 'oc-5', 'reported', 'verified', NULL, '2026-11-18 11:00:00'),
('adm-it', 'outcome', 'oc-6', 'reported', 'verified', NULL, '2026-11-24 11:00:00'),
('adm-it', 'outcome', 'oc-7', 'reported', 'verified', NULL, '2026-11-25 11:00:00'),
('pr-002', 'referral', 'rr-005', 'claimed', 'referred', NULL, '2026-11-12 10:00:00');

-- Ibrahim has already said "not now" to pay it forward for oc-6; Asma (oc-7) still sees the prompt.
INSERT INTO recognition_prompts (user_id, kind, entity_id, dismissed_at) VALUES ('sk-115', 'pay_it_forward', 'oc-6', '2026-11-25 12:00:00');
