-- Seed pack 9: job-search playbooks (CH12). Fictional content only. Load after seed-8-recognition.sql
-- (needs migration 0009). The Java chapter has its own playbook; the other chapters show the default.
-- @feature CH12

INSERT INTO chapter_playbooks (chapter_id, steps, updated_by, updated_at) VALUES
('ch-java', '[
  {"id":"java-referral","title":"Ask for a referral before you apply","body":"Post a referral request here with the company and role. Most Java openings at product companies are filled through referrals, and the co-lead for referrals reads every request.","serviceId":null},
  {"id":"java-modern","title":"Bring your Java up to date","body":"If your last project was on Java 8, learn Spring Boot 3 and one microservice with a database first. Build it end to end and put it in your portfolio.","serviceId":"sv-202"},
  {"id":"java-interview","title":"Practise the interview","body":"Expect questions on collections, concurrency basics, REST design and one system you built. Ask the chapter for a mock interview a week before the real one.","serviceId":null},
  {"id":"java-apply","title":"Apply to the openings listed here","body":"Our donors list junior and mid Java roles. Apply in one click from the chapter page, and tell your referrer when you do.","serviceId":"sv-205"}
]', 'pr-007', '2026-11-27 12:00:00');

-- Triage pointed these help requests at a step.
UPDATE posts SET playbook_step_id = 'java-modern' WHERE id = 'po-java-01';
UPDATE posts SET playbook_step_id = 'default-1' WHERE id = 'po-ai-07';
