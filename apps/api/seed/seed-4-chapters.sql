-- Sample data pack 4: chapters (v3; CH1-CH5, CH10, FL6). Additive: load after packs 1-3.
-- Everything here is fictional and reuses the sample people from packs 1 and 2.
-- @feature CH1 CH2 CH3 CH4 CH5 CH10

-- ── Chapters: 7 active (one parent, five nested, two cross-industry), 2 proposed ──
INSERT INTO chapters (id, slug, name, description, industry_id, parent_id, status, contact_email, contact_whatsapp, contact_public, proposed_by, proposal_note, approved_by) VALUES
('ch-all-it', 'all-it', 'All IT', 'The home chapter for everyone in IT. Not sure which chapter fits you? Start here, and the lead will connect you to the right people.', 'it', NULL, 'active', 'mariam.iqbal@example.com', NULL, 1, 'pr-001', 'Umbrella chapter so nobody in IT is left without a home.', 'adm-it'),
('ch-java', 'java', 'Java', 'Backend Java and Spring developers: switching stacks, getting interview-ready again after years on one product, and moving into GenAI work.', 'it', 'ch-all-it', 'active', 'hina.farooqui@example.com', '+91 90000 00107', 0, 'pr-007', 'I moved from Java backend to ML; many in this group want the same path.', 'adm-it'),
('ch-embedded', 'embedded-iot', 'Embedded & IoT', 'Firmware, RTOS, automotive and IoT engineers. Freshers from electronics welcome: we have a co-lead just for you.', 'it', 'ch-all-it', 'active', 'yusuf.patel@example.com', '+91 90000 00113', 1, 'pr-013', 'Automotive layoffs hit firmware teams hard this year; I can help with referrals in Pune.', 'adm-it'),
('ch-qa', 'qa-testing', 'QA & Testing', 'Manual testers moving to automation and SDET roles, and testers learning to test AI apps.', 'it', 'ch-all-it', 'active', 'danish.khan@example.com', NULL, 0, 'pr-002', 'Manual QA is shrinking fast; the SDET track works and I want to scale it.', 'adm-it'),
('ch-security', 'cybersecurity', 'Cybersecurity', 'Network and support engineers moving into SOC, cloud security and AppSec.', 'it', 'ch-all-it', 'active', 'salman.rizvi@example.com', NULL, 0, 'pr-014', 'Network admins have the right base for security; they need a guided path.', 'adm-it'),
('ch-ai', 'ai', 'AI', 'Everyone learning to build, test or use AI at work, from any industry: GenAI apps, LLM evaluation, data and ML.', NULL, NULL, 'active', 'zainab.hashmi@example.com', '+91 90000 00111', 1, 'pr-011', 'AI cuts across every domain; one chapter keeps the trainers and learners together.', 'adm-super'),
('ch-hr', 'hr-career-transitions', 'HR & Career Transitions', 'For HR professionals affected by automation, and for anyone who needs help with the job market itself: CVs, LinkedIn, referrals and confidence.', NULL, NULL, 'active', 'lubna.haddad@example.com', NULL, 0, 'pr-004', 'Senior people often do not know how to job-hunt after 15 years in one company. That is what I coach.', 'adm-super'),
('ch-sw-sales', 'software-sales', 'Software Sales & Pre-sales', 'Sales, pre-sales and account managers in software and SaaS looking for their next role.', 'it', 'ch-all-it', 'proposed', NULL, NULL, 0, 'pr-016', 'We hire pre-sales people at Qalam AI Labs and I know many sales leaders. Software sales people have no home on Bridge today.', NULL),
('ch-civil-site', 'civil-site-engineers', 'Civil Site Engineers', 'Site engineers moving into BIM, planning and digital construction.', 'civil', NULL, 'proposed', NULL, NULL, 0, 'pr-009', 'I made the move from site to BIM myself and run BIM for a contractor.', NULL);

UPDATE chapters SET created_at = '2026-11-26 10:00:00', updated_at = '2026-11-26 10:00:00' WHERE status = 'active';
UPDATE chapters SET created_at = '2026-11-28 08:30:00', updated_at = '2026-11-28 08:30:00' WHERE status = 'proposed';

-- ── Domains each chapter serves (auto-join at onboarding, CH2) ──
INSERT INTO chapter_domains (chapter_id, domain_id) VALUES
('ch-all-it', 'it-cloud'), ('ch-all-it', 'it-devops'), ('ch-all-it', 'it-pm'), ('ch-all-it', 'it-support'),
('ch-java', 'it-software'),
('ch-embedded', 'it-embedded'),
('ch-qa', 'it-qa'),
('ch-security', 'it-security'),
('ch-ai', 'it-data-ai'), ('ch-ai', 'it-ai-quality'),
('ch-sw-sales', 'it-pm'),
('ch-civil-site', 'civil-planning'), ('ch-civil-site', 'civil-bim');

-- ── Members and roles (CH2, CH3) ──
INSERT INTO chapter_members (chapter_id, user_id, role, focus) VALUES
('ch-all-it', 'pr-001', 'lead', NULL),
('ch-all-it', 'pr-003', 'panel', 'Hiring managers'' view'),
('ch-all-it', 'pr-004', 'panel', 'Motivation and confidence'),
('ch-all-it', 'sk-103', 'member', NULL),
('ch-all-it', 'sk-104', 'member', NULL),
('ch-all-it', 'sk-110', 'member', NULL),
('ch-java', 'pr-007', 'lead', NULL),
('ch-java', 'pr-016', 'co_lead', 'Referrals and hiring'),
('ch-java', 'sk-102', 'member', NULL),
('ch-java', 'sk-111', 'member', NULL),
('ch-java', 'sk-105', 'member', NULL),
('ch-embedded', 'pr-013', 'lead', NULL),
('ch-embedded', 'pr-018', 'co_lead', 'Freshers'),
('ch-embedded', 'sk-113', 'member', NULL),
('ch-embedded', 'sk-118', 'member', NULL),
('ch-qa', 'pr-002', 'lead', NULL),
('ch-qa', 'pr-015', 'co_lead', 'Testing AI apps'),
('ch-qa', 'sk-101', 'member', NULL),
('ch-qa', 'sk-112', 'member', NULL),
('ch-qa', 'sk-117', 'member', NULL),
('ch-security', 'pr-014', 'lead', NULL),
('ch-security', 'pr-008', 'panel', 'SOC careers'),
('ch-security', 'sk-114', 'member', NULL),
('ch-security', 'sk-119', 'member', NULL),
('ch-security', 'sk-107', 'member', NULL),
('ch-ai', 'pr-011', 'lead', NULL),
('ch-ai', 'pr-015', 'co_lead', 'AI quality and evals'),
('ch-ai', 'pr-012', 'panel', 'Building with agents'),
('ch-ai', 'sk-111', 'member', NULL),
('ch-ai', 'sk-115', 'member', NULL),
('ch-ai', 'sk-116', 'member', NULL),
('ch-ai', 'sk-120', 'member', NULL),
('ch-ai', 'sk-102', 'member', NULL),
('ch-ai', 'sk-112', 'member', NULL),
('ch-hr', 'pr-004', 'lead', NULL),
('ch-hr', 'pr-003', 'co_lead', 'CVs and referrals'),
('ch-hr', 'sk-104', 'member', NULL),
('ch-hr', 'sk-106', 'member', NULL),
('ch-hr', 'sk-101', 'member', NULL);

UPDATE chapter_members SET joined_at = '2026-11-26 10:00:00';

-- ── Curated services listed in chapters (CH10) ──
INSERT INTO chapter_services (chapter_id, service_id) VALUES
('ch-java', 'sv-202'), ('ch-java', 'sv-205'), ('ch-java', 'sv-214'),
('ch-embedded', 'sv-220'), ('ch-embedded', 'sv-222'),
('ch-qa', 'sv-201'), ('ch-qa', 'sv-218'), ('ch-qa', 'sv-227'),
('ch-security', 'sv-207'), ('ch-security', 'sv-223'), ('ch-security', 'sv-224'), ('ch-security', 'sv-225'),
('ch-ai', 'sv-212'), ('ch-ai', 'sv-213'), ('ch-ai', 'sv-214'), ('ch-ai', 'sv-215'), ('ch-ai', 'sv-216'), ('ch-ai', 'sv-218'), ('ch-ai', 'sv-219'),
('ch-hr', 'sv-208'),
('ch-all-it', 'sv-204'), ('ch-all-it', 'sv-208');

-- ── Everyone above accepted principles version 1 (CH5) ──
INSERT INTO principle_acceptances (user_id, version, accepted_at)
SELECT DISTINCT user_id, 1, '2026-11-26 10:00:00' FROM chapter_members;
INSERT OR IGNORE INTO principle_acceptances (user_id, version, accepted_at) VALUES
('pr-016', 1, '2026-11-28 08:30:00'), ('pr-009', 1, '2026-11-28 08:30:00');
