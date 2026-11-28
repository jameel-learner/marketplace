-- Seed pack 5: chapter forum (CH6, CH7, CH9, CH13). Fictional people and posts only.
-- Load after seed-4-chapters.sql. Every author is an active member of the chapter.
-- @feature CH6 CH7 CH9 CH13

INSERT INTO posts (id, chapter_id, author_id, kind, title, body, anonymous, reply_count, last_activity_at, created_at) VALUES
('po-ai-01', 'ch-ai', 'sk-116', 'help', 'Back after a two-year career break: where do I start with GenAI?',
 'I was a Python developer for four years, then took two years off for family. Every job post now asks for LLM, RAG and agents. I do not know what to learn first or whether my old experience still counts. I am a bit embarrassed to ask, so posting anonymously.',
 1, 2, '2026-11-27 18:40:00', '2026-11-27 09:15:00'),
('po-ai-02', 'ch-ai', 'sk-115', 'referral', 'Looking for a referral for a GenAI developer role',
 'I have built two RAG apps (one in production at my last job) and I am applying for GenAI developer roles at product companies. If anyone works somewhere hiring, I would be grateful for a referral. Portfolio is on my profile.',
 0, 1, '2026-11-27 16:05:00', '2026-11-27 11:30:00'),
('po-ai-03', 'ch-ai', 'sk-111', 'story', 'Cleared my first RAG interview round',
 'Three months ago I could not explain embeddings. Today I cleared the technical round for a RAG engineer role. What helped most: building one small project end to end and getting my code reviewed here. Thank you all, next round on Monday.',
 0, 1, '2026-11-28 08:20:00', '2026-11-28 07:50:00'),
('po-ai-04', 'ch-ai', 'pr-012', 'promotion', 'Paid weekend workshop: AI agents in production',
 'Two Saturdays, 6 hours in total, online. Fee: 2,000 rupees, waived for anyone currently out of work (just reply here). Covers tool use, evals and cost control, with a project you keep.',
 0, 0, '2026-11-26 12:00:00', '2026-11-26 12:00:00'),
('po-ai-05', 'ch-ai', 'sk-120', 'discussion', 'Which LLM eval tools are people actually using?',
 'Interviewers keep asking how I would test an LLM feature. Which evaluation tools or approaches do teams use in practice, and what should a fresher learn first?',
 0, 1, '2026-11-27 13:10:00', '2026-11-27 10:00:00'),
('po-ai-06', 'ch-ai', 'sk-112', 'promotion', 'Guaranteed placement in 30 days, pay 50,000 upfront',
 'Pay the fee now and we guarantee a job offer in 30 days. Limited seats, decide today. DM me.',
 0, 0, '2026-11-28 06:30:00', '2026-11-28 06:30:00'),
('po-java-01', 'ch-java', 'sk-105', 'help', 'Java 8 developer, last job in 2021: how do I catch up?',
 'I worked on Java 8 and Struts until 2021. Interviews now ask about Spring Boot 3, microservices and sometimes GenAI. Where should I focus for the next two months?',
 0, 2, '2026-11-27 20:15:00', '2026-11-27 14:00:00'),
('po-java-02', 'ch-java', 'sk-102', 'referral', 'Referral wanted: junior Java roles in Hyderabad',
 'Looking for junior or mid Java roles. Comfortable with Spring Boot and SQL, learning Kafka. Happy to share my CV with anyone who can refer.',
 0, 0, '2026-11-26 17:45:00', '2026-11-26 17:45:00'),
('po-emb-01', 'ch-embedded', 'sk-113', 'discussion', 'AUTOSAR or bare-metal first, as a fresher?',
 'I am a final-year ECE student. Should I learn AUTOSAR concepts first or get strong at bare-metal C and RTOS on a cheap board?',
 0, 1, '2026-11-27 19:30:00', '2026-11-27 08:45:00');

INSERT INTO post_replies (id, post_id, author_id, body, anonymous, service_id, created_at) VALUES
('re-ai-01a', 'po-ai-01', 'pr-011', 'Your Python years absolutely count. Start with prompt engineering and one small RAG app, then build up. The foundations course below starts next month and is free.', 0, 'sv-212', '2026-11-27 12:30:00'),
('re-ai-01b', 'po-ai-01', 'sk-120', 'I came back after a break too. Building one project and posting it here for review helped me more than any course. You are not alone.', 0, NULL, '2026-11-27 18:40:00'),
('re-ai-02a', 'po-ai-02', 'pr-012', 'We are hiring for this exact role. Apply below and mention this post; I will put your name forward.', 0, 'sv-216', '2026-11-27 16:05:00'),
('re-ai-03a', 'po-ai-03', 'pr-015', 'Congratulations! For the next round, expect questions on how you would evaluate answer quality. Happy to do a mock call.', 0, NULL, '2026-11-28 08:20:00'),
('re-ai-05a', 'po-ai-05', 'pr-015', 'Start with a small golden dataset and simple pass/fail checks you write yourself; tools come later. The quality track in this chapter covers it.', 0, 'sv-218', '2026-11-27 13:10:00'),
('re-java-01a', 'po-java-01', 'pr-007', 'Spring Boot 3 first, then one microservice project with a database. If you want to add GenAI on top of Java, this course is a good next step.', 0, 'sv-202', '2026-11-27 17:00:00'),
('re-java-01b', 'po-java-01', 'pr-016', 'Also: we have junior openings. Your experience is more than enough to apply.', 1, 'sv-205', '2026-11-27 20:15:00'),
('re-emb-01a', 'po-emb-01', 'pr-018', 'Bare-metal C and an RTOS first. AUTOSAR makes far more sense once you have written drivers yourself.', 0, 'sv-220', '2026-11-27 19:30:00');

-- Two members reported the "guaranteed placement" post (CH13): it waits in the AI chapter's queue.
INSERT INTO content_reports (id, entity_type, entity_id, chapter_id, reporter_id, reason, note, created_at) VALUES
('rp-001', 'post', 'po-ai-06', 'ch-ai', 'sk-116', 'exploitation', 'Upfront fee with a guarantee: against principle 2.', '2026-11-28 07:00:00'),
('rp-002', 'post', 'po-ai-06', 'ch-ai', 'sk-115', 'spam', NULL, '2026-11-28 07:20:00');
