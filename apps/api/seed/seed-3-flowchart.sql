-- Bridge sample data, pack 3: the 2026-11-25 marketplace flowchart (ADR-015).
-- Loaded after seed.sql and seed-2-scenarios.sql. Needs migration 0002.
-- Additive: UPDATEs on sample rows plus new rows with new ids, so it is safe to run
-- once on a database that already holds packs 1 and 2. All people and companies are fictional.
-- @feature P14 P15 S16 S17 A19

-- ── Franchises become a listing type for IT and Manufacturing ────────────────
UPDATE industries SET config = json_insert(config, '$.enabledServiceTypes[#]', 'franchise')
 WHERE id IN ('it', 'manufacturing') AND config NOT LIKE '%"franchise"%';

-- ── Donor profiles: the company behind each company listing (P15) ──────────
UPDATE profiles SET organisation = 'Nimbus Product Labs' WHERE user_id = 'pr-003';
UPDATE profiles SET organisation = 'Noor Analytics Pvt Ltd' WHERE user_id = 'pr-006';
UPDATE profiles SET organisation = 'Al-Barakah Components' WHERE user_id = 'pr-010';
UPDATE profiles SET organisation = 'Qalam AI Labs' WHERE user_id IN ('pr-012', 'pr-016');
UPDATE profiles SET organisation = 'Safeer Cyber Defense' WHERE user_id = 'pr-017';
UPDATE profiles SET organisation = 'Kisan IoT Works' WHERE user_id = 'pr-018';

-- ── Offerings: what each training module costs (P14) ───────────────────────
UPDATE offers SET cost_model = 'free', cost_note = 'Free for Bridge recipients'
 WHERE service_type IN ('training', 'workshop', 'program', 'mentoring', 'career_coaching', 'mock_interview');
UPDATE offers SET cost_model = 'fee', cost_note = 'INR 3,000 refundable on completion' WHERE id IN ('of-006', 'of-027');
UPDATE offers SET cost_model = 'stipend', cost_note = 'INR 5,000 monthly stipend to learners' WHERE id IN ('of-021', 'of-030');

-- ── Company listings: company and pay (P15) ────────────────────────────────
UPDATE offers SET cost_model = 'salaried', company = (SELECT organisation FROM profiles WHERE user_id = offers.provider_id)
 WHERE service_type = 'job_opening';
UPDATE offers SET cost_note = 'CTC INR 6-9 LPA' WHERE id IN ('of-003', 'of-007');
UPDATE offers SET cost_note = 'CTC INR 8-12 LPA' WHERE id = 'of-023';
UPDATE offers SET cost_note = 'CTC INR 7-11 LPA' WHERE id = 'of-032';
UPDATE offers SET cost_note = 'INR 22,000 a month after the bridge course' WHERE id = 'of-012';
UPDATE offers SET cost_model = 'paid_gig', company = (SELECT organisation FROM profiles WHERE user_id = offers.provider_id)
 WHERE service_type = 'freelance_project';
UPDATE offers SET cost_note = 'INR 45,000' WHERE id = 'of-008';
UPDATE offers SET cost_note = 'INR 60,000' WHERE id = 'of-015';
UPDATE offers SET cost_note = 'INR 80,000' WHERE id = 'of-024';
UPDATE offers SET cost_note = 'INR 1,10,000' WHERE id = 'of-029';
UPDATE offers SET cost_note = 'INR 90,000' WHERE id = 'of-033';
UPDATE offers SET cost_note = 'INR 70,000' WHERE id = 'of-034';

-- ── Franchises (P15): two live, one in the facilitator inbox ──────────────
INSERT INTO offers (id, provider_id, industry_id, service_type, title, description, skills, capacity, mode, availability, cost_model, cost_note, company, status) VALUES
('of-040', 'pr-016', 'it', 'franchise', 'GenAI training centre franchise', 'Run a Qalam AI Labs training centre in your city. We provide the GenAI curriculum, trainer certification, lab cloud credits and placement tie-ups; you run the centre and its batches.', '["genai-llm","rag","prompt-engineering"]', 4, 'in_person', 'Tier-2 cities, 2027 launches', 'investment', 'INR 12 lakh setup, 15% revenue share', 'Qalam AI Labs', 'converted'),
('of-041', 'pr-017', 'it', 'franchise', 'SOC-as-a-service franchise', 'A managed security operations desk for small businesses in your region, run on the Safeer platform. Includes SIEM licences, playbooks and an L2 escalation line.', '["siem","incident-response","threat-hunting"]', 3, 'hybrid', 'Pilot regions only', 'investment', 'INR 18 lakh setup, 20% revenue share', 'Safeer Cyber Defense', 'submitted'),
('of-042', 'pr-010', 'manufacturing', 'franchise', 'Authorised PLC service point', 'Become an Al-Barakah authorised service point for PLC and sensor repairs in your industrial area. Training, spares and warranty work included.', '["plc","sensors"]', 5, 'in_person', 'Chennai, Hosur, Coimbatore', 'investment', 'INR 6 lakh setup', 'Al-Barakah Components', 'converted');

INSERT INTO services (id, industry_id, service_type, title, summary, description, target_persona, prerequisites, skills, level, mode, schedule, duration, location, seats, cost_model, budget, status, created_by, published_at) VALUES
('sv-228', 'it', 'franchise', 'Qalam AI Labs: GenAI Training Centre Franchise', 'Run a GenAI training centre in your city with a proven curriculum, certified trainers and placement tie-ups.', 'Qalam AI Labs provides the curriculum, trainer certification, cloud lab credits and an employer network. Franchisees run the centre, its batches and local outreach. Bridge facilitators help shortlist people who have been through disruption themselves and want to build a business.', 'Experienced professionals ready to start a business', 'Business plan; 2 years of IT experience', '["genai-llm","rag","prompt-engineering"]', 'advanced', 'in_person', 'flexible', '6-month launch plan', 'Tier-2 cities', 4, 'investment', 'INR 12 lakh setup, 15% revenue share', 'published', 'adm-it', '2026-11-10 09:00:00'),
('sv-229', 'manufacturing', 'franchise', 'Al-Barakah Authorised PLC Service Point', 'Open an authorised service point for PLC and sensor repairs, with training, spares and warranty work.', 'Al-Barakah trains you and your technicians, supplies spares at dealer price and routes warranty work in your area.', 'Technicians and supervisors who want to run their own workshop', 'PLC basics', '["plc","sensors"]', 'intermediate', 'in_person', 'weekdays', '3-month launch plan', 'Chennai, Hosur, Coimbatore', 5, 'investment', 'INR 6 lakh setup', 'published', 'adm-pilot', '2026-11-12 09:00:00');

INSERT INTO service_offers (service_id, offer_id) VALUES ('sv-228', 'of-040'), ('sv-229', 'of-042');
INSERT INTO service_providers (service_id, user_id) VALUES ('sv-228', 'pr-016'), ('sv-229', 'pr-010');

-- ── Recipients: long-term needs alongside the short-term ones (S17) ────────
INSERT INTO seeker_needs (id, user_id, industry_id, horizon, goal_type, target_role_id, target_skills, urgency, preferred_mode, availability, level, notes) VALUES
('nd-101l', 'sk-101', 'it', 'long', 'upskill', 'rp-llm-qa', '["llm-evaluation","guardrails"]', 'low', 'online', '["weekends"]', 'intermediate', 'In a year: lead an AI-quality team, not just automate tests.'),
('nd-105l', 'sk-105', 'it', 'long', 'business', NULL, '["genai-llm","prompt-engineering"]', 'low', 'any', '["flexible"]', 'advanced', 'Sixteen years in .NET. I want to build a training business in my home town.'),
('nd-111l', 'sk-111', 'it', 'long', 'business', NULL, '["llm-agents","genai-product"]', 'low', 'online', '["flexible"]', 'intermediate', 'Two years out: run my own small GenAI consultancy.'),
('nd-112l', 'sk-112', 'it', 'long', 'switch', 'rp-ai-red-team', '["ai-red-teaming","prompt-injection"]', 'low', 'online', '["evenings"]', 'intermediate', 'After LLM QA, move into AI red teaming.'),
('nd-114l', 'sk-114', 'it', 'long', 'upskill', 'rp-threat-hunter', '["threat-hunting","incident-response"]', 'low', 'online', '["evenings"]', 'intermediate', NULL),
('nd-109l', 'sk-109', 'manufacturing', 'long', 'business', NULL, '["plc","sensors"]', 'low', 'in_person', '["weekdays"]', 'intermediate', 'Once settled in the new job, open a repair workshop with my brother.'),
('nd-115l', 'sk-115', 'it', 'long', 'job', 'rp-genai-app-dev', '["llm-agents","llm-orchestration"]', 'low', 'online', '["flexible"]', 'intermediate', 'Turn gigs into a full-time GenAI role within a year.');

-- ── Recipients: portfolio (S16) ─────────────────────────────────────────────
INSERT INTO portfolio_items (id, user_id, kind, title, url, description) VALUES
('pf-01', 'sk-101', 'project', 'Playwright suite for a demo e-commerce site', 'https://example.com/rizwan/playwright-shop', '180 UI and API tests running in GitHub Actions, built during the SDET track.'),
('pf-02', 'sk-101', 'certificate', 'ISTQB Foundation', NULL, 'Certified 2015.'),
('pf-03', 'sk-111', 'project', 'Invoice Q&A agent', 'https://example.com/bilal/invoice-agent', 'RAG over 2,000 invoices with tool calls to a mock ERP. Programme capstone, in progress.'),
('pf-04', 'sk-111', 'work', 'Payments microservices (Java)', NULL, 'Seven years on Spring Boot services handling 3M transactions a day.'),
('pf-05', 'sk-112', 'project', 'Eval set for a support chatbot', 'https://example.com/mehwish/chatbot-evals', '120 test cases with LLM-as-judge scoring and a regression report.'),
('pf-06', 'sk-114', 'certificate', 'AppSec for Developers and Testers (Bridge)', NULL, 'Completed November 2026.'),
('pf-07', 'sk-114', 'project', 'AWS free-tier security baseline', 'https://example.com/samina/aws-baseline', 'IAM, CloudTrail, GuardDuty and alarms as Terraform.'),
('pf-08', 'sk-115', 'certificate', 'RAG Apps in Python capstone', NULL, 'Verified outcome on Bridge.'),
('pf-09', 'sk-115', 'link', 'GitHub profile', 'https://example.com/ibrahim', NULL),
('pf-10', 'sk-103', 'project', 'Sales dashboard for an SME client', NULL, 'Power BI, three data sources, delivered as a paid gig through Bridge.'),
('pf-11', 'sk-109', 'work', 'Ten years on CNC and press lines', NULL, 'Shift lead for the last three years.');

-- ── Enrollments for the franchises ──────────────────────────────────────────
INSERT INTO enrollments (id, service_id, seeker_id, status, recommended_by, admin_note, fit_score) VALUES
('en-31', 'sv-228', 'sk-105', 'accepted', 'adm-it', 'Your long-term need is a training business. Qalam has shortlisted you for the Indore centre.', 88),
('en-32', 'sv-228', 'sk-111', 'recommended', 'adm-it', 'For later: a franchise fits your two-year plan once the programme ends.', 74);

-- ── Training batches and projects to execute, with timelines (A19, FL5) ─────
INSERT INTO deliveries (id, service_id, industry_id, kind, title, starts_on, ends_on, notes, status, created_by) VALUES
('dl-01', 'sv-201', 'it', 'batch', 'SDET weekend batch 4', '2026-09-05', '2026-11-29', 'Saturdays and Sundays, 10:00-13:00 online.', 'in_progress', 'adm-it'),
('dl-02', 'sv-214', 'it', 'batch', 'GenAI build cohort 3', '2026-10-05', '2026-11-30', 'Demo day with Qalam AI Labs hiring managers.', 'in_progress', 'adm-it'),
('dl-03', 'sv-218', 'it', 'batch', 'LLM QA evening batch, December', '2026-12-01', '2027-01-09', 'Tuesdays and Thursdays, 19:00-21:00.', 'planned', 'adm-it'),
('dl-04', 'sv-220', 'it', 'batch', 'Embedded C + RTOS weekend batch', '2026-10-03', '2026-11-29', 'Boards are lent for the batch.', 'in_progress', 'adm-it'),
('dl-05', 'sv-223', 'it', 'batch', 'Cloud security path, autumn', '2026-10-12', '2026-12-21', NULL, 'in_progress', 'adm-it'),
('dl-06', 'sv-207', 'it', 'batch', 'SOC foundations batch 2', '2026-10-19', '2026-11-30', NULL, 'in_progress', 'adm-it'),
('dl-07', 'sv-224', 'it', 'batch', 'AppSec evening batch', '2026-10-06', '2026-11-27', NULL, 'in_progress', 'adm-it'),
('dl-08', 'sv-219', 'it', 'batch', 'Red-teaming lab, 5 December', '2026-12-05', '2026-12-05', 'One Saturday, in Hyderabad and online.', 'planned', 'adm-it'),
('dl-09', 'sv-209', 'civil', 'batch', 'Revit + BIM weekend batch', '2026-12-05', '2027-01-10', NULL, 'planned', 'adm-pilot'),
('dl-10', 'sv-217', 'it', 'project', 'Support chatbot for an edtech client', '2026-11-16', '2026-12-20', 'Client data shared under NDA.', 'in_progress', 'adm-it'),
('dl-11', 'sv-210', 'manufacturing', 'project', 'Automation technician onboarding', '2026-11-09', '2026-12-04', 'Two-week PLC bridge course, then shop-floor onboarding.', 'in_progress', 'adm-pilot'),
('dl-12', 'sv-228', 'it', 'project', 'Indore centre launch', '2026-12-07', '2027-05-31', 'First franchise launch through Bridge.', 'planned', 'adm-it'),
('dl-13', 'sv-203', 'it', 'batch', 'Data analyst switch, summer batch', '2026-06-06', '2026-08-01', NULL, 'completed', 'adm-it');

INSERT INTO delivery_milestones (id, delivery_id, title, due_on, done_at, position) VALUES
('ms-0101', 'dl-01', 'Playwright basics', '2026-09-20', '2026-09-20 13:00:00', 0),
('ms-0102', 'dl-01', 'API testing', '2026-10-11', '2026-10-11 13:00:00', 1),
('ms-0103', 'dl-01', 'CI pipeline', '2026-11-01', '2026-11-01 13:00:00', 2),
('ms-0104', 'dl-01', 'Mock interviews', '2026-11-22', '2026-11-22 13:00:00', 3),
('ms-0105', 'dl-01', 'QA shortlist to Nimbus', '2026-11-29', NULL, 4),
('ms-0201', 'dl-02', 'Pick a real problem', '2026-10-10', '2026-10-10 18:00:00', 0),
('ms-0202', 'dl-02', 'Agent with tools', '2026-10-24', '2026-10-24 18:00:00', 1),
('ms-0203', 'dl-02', 'Evals and guardrails', '2026-11-07', '2026-11-08 18:00:00', 2),
('ms-0204', 'dl-02', 'Deploy', '2026-11-21', NULL, 3),
('ms-0205', 'dl-02', 'Demo day', '2026-11-30', NULL, 4),
('ms-0301', 'dl-03', 'Test design for LLM output', '2026-12-08', NULL, 0),
('ms-0302', 'dl-03', 'Eval sets and LLM-as-judge', '2026-12-17', NULL, 1),
('ms-0303', 'dl-03', 'Guardrail testing', '2026-12-31', NULL, 2),
('ms-0304', 'dl-03', 'Capstone review', '2027-01-09', NULL, 3),
('ms-0401', 'dl-04', 'Drivers and interrupts', '2026-10-25', '2026-10-25 13:00:00', 0),
('ms-0402', 'dl-04', 'FreeRTOS tasks', '2026-11-15', '2026-11-15 13:00:00', 1),
('ms-0403', 'dl-04', 'MISRA review and demo', '2026-11-29', NULL, 2),
('ms-0501', 'dl-05', 'IAM and VPC security', '2026-10-26', '2026-10-26 20:00:00', 0),
('ms-0502', 'dl-05', 'Logging and CSPM', '2026-11-16', '2026-11-16 20:00:00', 1),
('ms-0503', 'dl-05', 'Incident response drill', '2026-12-07', NULL, 2),
('ms-0504', 'dl-05', 'Portfolio review', '2026-12-21', NULL, 3),
('ms-0601', 'dl-06', 'SIEM home lab', '2026-11-01', '2026-11-01 20:00:00', 0),
('ms-0602', 'dl-06', 'Alert triage', '2026-11-15', '2026-11-16 20:00:00', 1),
('ms-0603', 'dl-06', 'Mock SOC interview', '2026-11-30', NULL, 2),
('ms-0701', 'dl-07', 'OWASP Top 10', '2026-10-27', '2026-10-27 21:00:00', 0),
('ms-0702', 'dl-07', 'OWASP Top 10 for LLM apps', '2026-11-17', '2026-11-17 21:00:00', 1),
('ms-0703', 'dl-07', 'Fix-it capstone', '2026-11-27', NULL, 2),
('ms-0801', 'dl-08', 'Attack the sample chatbot', '2026-12-05', NULL, 0),
('ms-0802', 'dl-08', 'Findings report', '2026-12-05', NULL, 1),
('ms-0901', 'dl-09', 'Revit modelling', '2026-12-20', NULL, 0),
('ms-0902', 'dl-09', 'Clash detection', '2027-01-10', NULL, 1),
('ms-1001', 'dl-10', 'Kick-off and data access', '2026-11-18', '2026-11-18 11:00:00', 0),
('ms-1002', 'dl-10', 'Ingestion and chunking', '2026-11-27', NULL, 1),
('ms-1003', 'dl-10', 'Eval set agreed with client', '2026-12-04', NULL, 2),
('ms-1004', 'dl-10', 'User acceptance testing', '2026-12-14', NULL, 3),
('ms-1005', 'dl-10', 'Handover and payment', '2026-12-20', NULL, 4),
('ms-1101', 'dl-11', 'PLC bridge course', '2026-11-20', '2026-11-20 17:00:00', 0),
('ms-1102', 'dl-11', 'Shop-floor shadowing', '2026-11-27', NULL, 1),
('ms-1103', 'dl-11', 'Offer letters', '2026-12-04', NULL, 2),
('ms-1201', 'dl-12', 'Site shortlisted', '2026-12-21', NULL, 0),
('ms-1202', 'dl-12', 'Franchise agreement signed', '2027-01-15', NULL, 1),
('ms-1203', 'dl-12', 'Trainers certified', '2027-03-15', NULL, 2),
('ms-1204', 'dl-12', 'First batch launched', '2027-05-31', NULL, 3),
('ms-1301', 'dl-13', 'SQL fundamentals', '2026-06-27', '2026-06-27 13:00:00', 0),
('ms-1302', 'dl-13', 'Power BI dashboards', '2026-07-18', '2026-07-18 13:00:00', 1),
('ms-1303', 'dl-13', 'Portfolio dashboard', '2026-08-01', '2026-08-01 13:00:00', 2);

-- Finalized matches: accepted or started enrollments placed in their batch or project.
UPDATE enrollments SET delivery_id = 'dl-01' WHERE id = 'en-01';
UPDATE enrollments SET delivery_id = 'dl-02' WHERE id = 'en-13';
UPDATE enrollments SET delivery_id = 'dl-03' WHERE id = 'en-15';
UPDATE enrollments SET delivery_id = 'dl-04' WHERE id = 'en-17';
UPDATE enrollments SET delivery_id = 'dl-05' WHERE id = 'en-18';
UPDATE enrollments SET delivery_id = 'dl-06' WHERE id = 'en-07';
UPDATE enrollments SET delivery_id = 'dl-07' WHERE id = 'en-26';
UPDATE enrollments SET delivery_id = 'dl-08' WHERE id = 'en-23';
UPDATE enrollments SET delivery_id = 'dl-09' WHERE id = 'en-08';
UPDATE enrollments SET delivery_id = 'dl-10' WHERE id = 'en-21';
UPDATE enrollments SET delivery_id = 'dl-11' WHERE id = 'en-09';
UPDATE enrollments SET delivery_id = 'dl-12' WHERE id = 'en-31';
UPDATE enrollments SET delivery_id = 'dl-13' WHERE id = 'en-04';
-- Left unplaced on purpose so the facilitator "Ready to finalize" queue has work:
-- en-02 (Rizwan, interview clinic) and en-28 (Sana, RAG apps).

INSERT INTO audit_log (actor_id, flow, entity_id, from_state, to_state, note) VALUES
('adm-it', 'delivery', 'dl-01', NULL, 'planned', 'Seed'), ('pr-002', 'delivery', 'dl-01', 'planned', 'in_progress', 'Seed'),
('adm-it', 'delivery', 'dl-02', NULL, 'planned', 'Seed'), ('pr-012', 'delivery', 'dl-02', 'planned', 'in_progress', 'Seed'),
('adm-it', 'delivery', 'dl-10', NULL, 'planned', 'Seed'), ('pr-016', 'delivery', 'dl-10', 'planned', 'in_progress', 'Seed'),
('adm-it', 'delivery', 'dl-12', NULL, 'planned', 'Seed');
