-- @feature A18 C1 C2 C4 (industry configuration seeded as data)
-- Bridge sample data (docs/FEATURES.md "Sample data"). All people and companies are fictional.
-- Load locally: pnpm db:reset:local   (drops local D1, applies migrations, runs this file)
-- Every seeded user signs in with email OTP; in development the code is shown on screen.

-- ── Industries (C1) ────────────────────────────────────────────────────────
INSERT INTO industries (id, name, status, config) VALUES
('it', 'Information Technology', 'live',
 '{"enabledServiceTypes":["training","mentoring","job_opening","freelance_project","career_coaching","mock_interview","workshop","program"],"intakeFields":[{"key":"portfolio","label":"GitHub or portfolio link","type":"url"}]}'),
('civil', 'Civil Engineering', 'pilot',
 '{"enabledServiceTypes":["training","mentoring","job_opening","freelance_project","career_coaching","workshop","program"],"matchWeights":{"scheduleFit":0.05,"urgency":0.15},"intakeFields":[{"key":"siteYears","label":"Years of site experience","type":"number"},{"key":"licences","label":"Licences held","type":"text"}],"extraApprovalSteps":["safety_certification"]}'),
('manufacturing', 'Manufacturing', 'pilot',
 '{"enabledServiceTypes":["training","mentoring","job_opening","freelance_project","career_coaching","workshop","program"],"matchWeights":{"scheduleFit":0.15,"urgency":0.15,"providerQuality":0.05},"intakeFields":[{"key":"shift","label":"Shift availability","type":"text"},{"key":"plantType","label":"Plant type","type":"text"}],"extraApprovalSteps":["safety_certification"]}');

-- ── Domains ────────────────────────────────────────────────────────────────
INSERT INTO domains (id, industry_id, name) VALUES
('it-cloud', 'it', 'Cloud'),
('it-data-ai', 'it', 'Data & AI'),
('it-qa', 'it', 'QA & Testing'),
('it-security', 'it', 'Cybersecurity'),
('it-devops', 'it', 'DevOps'),
('it-software', 'it', 'Software Engineering'),
('it-pm', 'it', 'Product & Project Management'),
('it-support', 'it', 'IT Support'),
('civil-bim', 'civil', 'BIM & Digital Construction'),
('civil-planning', 'civil', 'Project Planning'),
('civil-structural', 'civil', 'Structural Design'),
('civil-sustain', 'civil', 'Sustainability'),
('mfg-automation', 'manufacturing', 'Industrial Automation'),
('mfg-quality', 'manufacturing', 'Quality & Six Sigma'),
('mfg-maint', 'manufacturing', 'Maintenance & Reliability'),
('mfg-supply', 'manufacturing', 'Supply Chain');

-- ── Skills (C2; industry_id NULL = cross-industry, C4) ─────────────────────
INSERT INTO skills (id, industry_id, name, trend) VALUES
('aws', 'it', 'AWS', 'stable'),
('azure', 'it', 'Azure', 'stable'),
('kubernetes', 'it', 'Kubernetes', 'emerging'),
('docker', 'it', 'Docker', 'stable'),
('terraform', 'it', 'Terraform', 'emerging'),
('python', 'it', 'Python', 'stable'),
('sql', 'it', 'SQL', 'stable'),
('power-bi', 'it', 'Power BI', 'stable'),
('statistics', 'it', 'Statistics', 'stable'),
('genai-llm', 'it', 'GenAI / LLM apps', 'emerging'),
('rag', 'it', 'Retrieval-augmented generation', 'emerging'),
('vector-db', 'it', 'Vector databases', 'emerging'),
('prompt-engineering', 'it', 'Prompt engineering', 'emerging'),
('java', 'it', 'Java', 'stable'),
('dotnet', 'it', '.NET', 'stable'),
('react', 'it', 'React', 'stable'),
('selenium', 'it', 'Selenium', 'stable'),
('playwright', 'it', 'Playwright', 'emerging'),
('api-testing', 'it', 'API testing', 'stable'),
('manual-testing', 'it', 'Manual testing', 'declining'),
('ci-cd', 'it', 'CI/CD', 'stable'),
('siem', 'it', 'SIEM', 'emerging'),
('incident-response', 'it', 'Incident response', 'stable'),
('network-security', 'it', 'Network security', 'stable'),
('jira', 'it', 'Jira', 'stable'),
('agile-scrum', 'it', 'Agile / Scrum', 'stable'),
('product-analytics', 'it', 'Product analytics', 'emerging'),
('salesforce-admin', 'it', 'Salesforce admin', 'stable'),
('ux-design', 'it', 'UX design', 'stable'),
('revit', 'civil', 'Revit', 'emerging'),
('autocad-civil3d', 'civil', 'AutoCAD Civil 3D', 'stable'),
('navisworks', 'civil', 'Navisworks', 'emerging'),
('primavera-p6', 'civil', 'Primavera P6', 'stable'),
('leed', 'civil', 'Green building (LEED)', 'emerging'),
('drone-gis', 'civil', 'Drone survey & GIS', 'emerging'),
('plc', 'manufacturing', 'PLC programming', 'emerging'),
('scada', 'manufacturing', 'SCADA', 'stable'),
('sensors', 'manufacturing', 'Industrial sensors', 'emerging'),
('lean', 'manufacturing', 'Lean manufacturing', 'stable'),
('six-sigma', 'manufacturing', 'Six Sigma', 'stable'),
('predictive-maintenance', 'manufacturing', 'Predictive maintenance', 'emerging'),
('cnc', 'manufacturing', 'CNC operation', 'declining'),
('project-management', NULL, 'Project management', 'stable'),
('data-literacy', NULL, 'Data literacy', 'emerging'),
('stakeholder-reporting', NULL, 'Stakeholder reporting', 'stable'),
('communication', NULL, 'Interview & communication', 'stable');

INSERT INTO skill_domains (skill_id, domain_id) VALUES
('aws','it-cloud'),('azure','it-cloud'),('kubernetes','it-devops'),('docker','it-devops'),('terraform','it-devops'),
('python','it-data-ai'),('sql','it-data-ai'),('power-bi','it-data-ai'),('statistics','it-data-ai'),
('genai-llm','it-data-ai'),('rag','it-data-ai'),('vector-db','it-data-ai'),('prompt-engineering','it-data-ai'),
('java','it-software'),('dotnet','it-software'),('react','it-software'),
('selenium','it-qa'),('playwright','it-qa'),('api-testing','it-qa'),('manual-testing','it-qa'),('ci-cd','it-devops'),
('siem','it-security'),('incident-response','it-security'),('network-security','it-security'),
('jira','it-pm'),('agile-scrum','it-pm'),('product-analytics','it-pm'),('salesforce-admin','it-support'),('ux-design','it-software'),
('revit','civil-bim'),('navisworks','civil-bim'),('autocad-civil3d','civil-structural'),('primavera-p6','civil-planning'),
('leed','civil-sustain'),('drone-gis','civil-planning'),
('plc','mfg-automation'),('scada','mfg-automation'),('sensors','mfg-automation'),('lean','mfg-quality'),
('six-sigma','mfg-quality'),('predictive-maintenance','mfg-maint'),('cnc','mfg-automation');

-- ── Role profiles ──────────────────────────────────────────────────────────
INSERT INTO role_profiles (id, industry_id, title, level, required_skills) VALUES
('rp-sdet', 'it', 'SDET (Software Development Engineer in Test)', 'intermediate', '["playwright","api-testing","ci-cd","selenium","python"]'),
('rp-data-analyst', 'it', 'Data Analyst', 'beginner', '["sql","power-bi","statistics","data-literacy"]'),
('rp-cloud-eng', 'it', 'Cloud Engineer', 'intermediate', '["aws","terraform","kubernetes","docker"]'),
('rp-genai-backend', 'it', 'GenAI-enabled Backend Developer', 'intermediate', '["java","genai-llm","rag","vector-db"]'),
('rp-soc-analyst', 'it', 'SOC Analyst', 'intermediate', '["siem","incident-response","network-security"]'),
('rp-scrum-master', 'it', 'Scrum Master / Delivery Manager', 'intermediate', '["agile-scrum","jira","stakeholder-reporting"]'),
('rp-product-analyst', 'it', 'Product Analyst', 'intermediate', '["product-analytics","sql"]'),
('rp-junior-dev', 'it', 'Junior Developer', 'beginner', '["java","react","ci-cd"]'),
('rp-bim-coord', 'civil', 'BIM Coordinator', 'intermediate', '["revit","navisworks"]'),
('rp-planning-eng', 'civil', 'Planning Engineer', 'intermediate', '["primavera-p6","project-management"]'),
('rp-automation-tech', 'manufacturing', 'Automation Technician', 'beginner', '["plc","sensors"]'),
('rp-quality-eng', 'manufacturing', 'Quality Engineer', 'intermediate', '["six-sigma","lean"]');

-- ── Users and roles ────────────────────────────────────────────────────────
INSERT INTO users (id, email, name) VALUES
('adm-super', 'super@bridge.example', 'Platform Owner'),
('adm-it', 'admin@bridge.example', 'Ayesha Siddiqui'),
('adm-pilot', 'pilots@bridge.example', 'Imran Qureshi'),
('pr-001', 'mariam.iqbal@example.com', 'Mariam Iqbal'),
('pr-002', 'danish.khan@example.com', 'Danish Khan'),
('pr-003', 'sohail.ahmed@example.com', 'Sohail Ahmed'),
('pr-004', 'lubna.haddad@example.com', 'Lubna Haddad'),
('pr-005', 'kashif.raza@example.com', 'Kashif Raza'),
('pr-006', 'noor.analytics@example.com', 'Noor Analytics Pvt Ltd'),
('pr-007', 'hina.farooqui@example.com', 'Hina Farooqui'),
('pr-008', 'tariq.hussain@example.com', 'Tariq Hussain'),
('pr-009', 'amina.shaikh@example.com', 'Amina Shaikh'),
('pr-010', 'albarakah@example.com', 'Al-Barakah Components'),
('sk-101', 'rizwan.khan@example.com', 'Rizwan Khan'),
('sk-102', 'sana.mirza@example.com', 'Sana Mirza'),
('sk-103', 'arif.mansuri@example.com', 'Arif Mansuri'),
('sk-104', 'fatima.sheikh@example.com', 'Fatima Sheikh'),
('sk-105', 'junaid.malik@example.com', 'Junaid Malik'),
('sk-106', 'nida.ansari@example.com', 'Nida Ansari'),
('sk-107', 'waqar.ali@example.com', 'Waqar Ali'),
('sk-108', 'rashid.pathan@example.com', 'Rashid Pathan'),
('sk-109', 'shabana.yusuf@example.com', 'Shabana Yusuf'),
('sk-110', 'adil.rahman@example.com', 'Adil Rahman');

INSERT INTO user_roles (user_id, role, industry_id) VALUES
('adm-super', 'super_admin', '*'),
('adm-it', 'admin', 'it'),
('adm-pilot', 'admin', 'civil'),
('adm-pilot', 'admin', 'manufacturing'),
('pr-001', 'provider', '*'), ('pr-001', 'seeker', '*'),
('pr-002', 'provider', '*'), ('pr-003', 'provider', '*'), ('pr-004', 'provider', '*'),
('pr-005', 'provider', '*'), ('pr-006', 'provider', '*'), ('pr-007', 'provider', '*'),
('pr-008', 'provider', '*'), ('pr-009', 'provider', '*'), ('pr-010', 'provider', '*'),
('sk-101', 'seeker', '*'), ('sk-102', 'seeker', '*'), ('sk-103', 'seeker', '*'), ('sk-104', 'seeker', '*'),
('sk-105', 'seeker', '*'), ('sk-106', 'seeker', '*'), ('sk-107', 'seeker', '*'), ('sk-108', 'seeker', '*'),
('sk-109', 'seeker', '*'), ('sk-110', 'seeker', '*');

INSERT INTO profiles (user_id, industry_id, headline, location, years_experience, current_status, provider_type, survival_story, weekly_hours, verified, rating) VALUES
('adm-it', 'it', 'Coordinator, IT marketplace', 'Bengaluru', 15, NULL, NULL, NULL, 40, 1, NULL),
('adm-pilot', 'civil', 'Coordinator, Civil and Manufacturing pilots', 'Chennai', 12, NULL, NULL, NULL, 40, 1, NULL),
('pr-001', 'it', 'Cloud Architect', 'Hyderabad', 18, 'employed_upskilling', 'mentor', 'On-prem sysadmin for 11 years. When our data centre was shut in 2019 I rebuilt myself as an AWS architect in 9 months, mostly nights and weekends.', 3, 1, 4.8),
('pr-002', 'it', 'Senior SDET', 'Pune', 16, NULL, 'trainer', 'Manual tester until 38. I learned Selenium, then Playwright, by automating my own regression suite one test a day.', 4, 1, 4.9),
('pr-003', 'it', 'CTO, 60-person startup', 'Pune', 24, NULL, 'job_provider', 'Laid off twice in the 2008 and 2016 downturns. Now I hire people the way I wish I had been hired: for potential.', 2, 1, 4.6),
('pr-004', 'it', 'Career Coach, ex-HR Lead', 'Mumbai', 20, NULL, 'career_coach', 'My HR team was outsourced in 2021. I rebuilt my career coaching people through exactly that experience.', 5, 1, 4.7),
('pr-005', 'it', 'Data Engineer', 'Chennai', 19, NULL, 'trainer', 'Mainframe COBOL developer for 12 years. SQL was my bridge into data engineering.', 3, 1, 4.5),
('pr-006', 'it', '12-person analytics consultancy', 'Remote', NULL, NULL, 'freelance_provider', NULL, NULL, 1, 4.4),
('pr-007', 'it', 'ML Engineer', 'Bengaluru', 13, NULL, 'trainer', 'Java backend developer who moved to ML engineering in 2023 by shipping small LLM features at work.', 3, 1, 4.9),
('pr-008', 'it', 'SOC Lead', 'Noida', 15, NULL, 'trainer', 'Network admin whose role was automated away; moved into security operations through a home lab.', 2, 1, 4.6),
('pr-009', 'civil', 'BIM Coordinator', 'Bengaluru', 10, NULL, 'trainer', 'Site engineer for 7 years; learned Revit after hours and now runs BIM for a mid-size contractor.', 3, 1, 4.7),
('pr-010', 'manufacturing', 'Mid-size auto-parts maker', 'Chennai', NULL, NULL, 'job_provider', NULL, NULL, 1, 4.3),
('sk-101', 'it', 'Manual QA Lead', 'Pune', 14, 'laid_off', NULL, NULL, 15, 0, NULL),
('sk-102', 'it', 'Java Developer', 'Bengaluru', 9, 'at_risk', NULL, NULL, 6, 0, NULL),
('sk-103', 'it', 'IT Support Engineer', 'Kochi', 5, 'employed_upskilling', NULL, NULL, 10, 0, NULL),
('sk-104', 'it', 'Project Coordinator', 'Hyderabad', 11, 'laid_off', NULL, NULL, 20, 0, NULL),
('sk-105', 'it', '.NET Developer', 'Remote', 16, 'freelancing', NULL, NULL, 25, 0, NULL),
('sk-106', 'it', 'Business Analyst', 'Gurugram', 6, 'career_break', NULL, NULL, 12, 0, NULL),
('sk-107', 'it', 'Network Engineer', 'Noida', 12, 'laid_off', NULL, NULL, 20, 0, NULL),
('sk-108', 'civil', 'Site Engineer', 'Bengaluru', 8, 'employed_upskilling', NULL, NULL, 6, 0, NULL),
('sk-109', 'manufacturing', 'Machine Operator', 'Chennai', 10, 'laid_off', NULL, NULL, 30, 0, NULL),
('sk-110', 'it', 'Computer Science graduate', 'Hyderabad', 0, 'fresh_graduate', NULL, NULL, 30, 0, NULL);

-- ── Seeker needs (S2) ──────────────────────────────────────────────────────
INSERT INTO seeker_needs (id, user_id, industry_id, goal_type, target_role_id, target_skills, urgency, preferred_mode, availability, level, notes) VALUES
('nd-101', 'sk-101', 'it', 'job', 'rp-sdet', '["playwright","api-testing","ci-cd"]', 'high', 'online', '["weekends","evenings"]', 'intermediate', 'Role absorbed by AI test tools. Need a job within 6 months.'),
('nd-102', 'sk-102', 'it', 'upskill', 'rp-genai-backend', '["genai-llm","rag","vector-db"]', 'medium', 'online', '["evenings"]', 'intermediate', 'Team is shrinking; want to stay relevant.'),
('nd-103', 'sk-103', 'it', 'switch', 'rp-data-analyst', '["sql","power-bi","statistics"]', 'medium', 'online', '["evenings","weekends"]', 'beginner', 'Open to freelancing while I learn.'),
('nd-104', 'sk-104', 'it', 'job', 'rp-scrum-master', '["agile-scrum","jira","stakeholder-reporting"]', 'high', 'any', '["flexible"]', 'intermediate', NULL),
('nd-105', 'sk-105', 'it', 'freelance', 'rp-cloud-eng', '["azure","docker","kubernetes"]', 'medium', 'online', '["flexible"]', 'advanced', 'Want cloud-native contract work.'),
('nd-106', 'sk-106', 'it', 'job', 'rp-product-analyst', '["product-analytics","sql"]', 'medium', 'any', '["weekdays"]', 'intermediate', 'Returning after a 3-year career break.'),
('nd-107', 'sk-107', 'it', 'switch', 'rp-soc-analyst', '["siem","incident-response"]', 'high', 'online', '["weekdays","evenings"]', 'intermediate', NULL),
('nd-108', 'sk-108', 'civil', 'switch', 'rp-bim-coord', '["revit","navisworks"]', 'low', 'any', '["weekends"]', 'beginner', NULL),
('nd-109', 'sk-109', 'manufacturing', 'job', 'rp-automation-tech', '["plc","sensors"]', 'high', 'in_person', '["weekdays"]', 'beginner', 'Need income soon.'),
('nd-110', 'sk-110', 'it', 'job', 'rp-junior-dev', '["java","react","ci-cd"]', 'medium', 'any', '["flexible"]', 'beginner', 'Need real project experience.'),
('nd-001', 'pr-001', 'it', 'upskill', 'rp-genai-backend', '["genai-llm","rag"]', 'low', 'online', '["evenings"]', 'intermediate', 'Provider who is also upskilling.');

-- ── Offers (FL1) ───────────────────────────────────────────────────────────
INSERT INTO offers (id, provider_id, industry_id, service_type, title, description, skills, capacity, mode, availability, status) VALUES
('of-001', 'pr-002', 'it', 'training', 'Playwright + API testing for manual testers', 'Eight weekend sessions taking manual testers to writing maintainable Playwright and API tests in CI.', '["playwright","api-testing","ci-cd"]', 30, 'online', 'Weekends, 3 h', 'converted'),
('of-002', 'pr-004', 'it', 'mock_interview', 'SDET mock interviews', 'Two mock interviews per learner in the last month of an SDET track, with written feedback.', '["communication"]', 30, 'online', 'Weekday evenings', 'converted'),
('of-003', 'pr-003', 'it', 'job_opening', 'QA Engineer (automation)', 'One QA automation role for track graduates; Pune hybrid; CTC band discussed at shortlist.', '["playwright","api-testing"]', 1, 'hybrid', NULL, 'converted'),
('of-004', 'pr-007', 'it', 'training', 'GenAI apps for Java developers', 'Six evening sessions: LLM APIs, RAG, vector databases, evaluation, shipping to production.', '["genai-llm","rag","vector-db","java"]', 25, 'online', 'Tue/Thu evenings', 'converted'),
('of-005', 'pr-005', 'it', 'training', 'SQL + Power BI for career switchers', 'From zero to a portfolio dashboard in eight weeks.', '["sql","power-bi","statistics"]', 40, 'online', 'Evenings', 'converted'),
('of-006', 'pr-001', 'it', 'training', 'AWS migration bootcamp', 'Four intensive weeks migrating a real on-prem app to AWS, with 1:1 mentoring.', '["aws","terraform","docker"]', 20, 'online', 'Weekdays', 'converted'),
('of-007', 'pr-003', 'it', 'job_opening', 'Junior Java Developer x2', 'Two junior roles for graduates and returners; Pune hybrid.', '["java","react","ci-cd"]', 2, 'hybrid', NULL, 'converted'),
('of-008', 'pr-006', 'it', 'freelance_project', 'Sales dashboard build', 'Build a Power BI sales dashboard for an SME client. 3 weeks, INR 45,000.', '["power-bi","sql"]', 1, 'online', NULL, 'converted'),
('of-009', 'pr-008', 'it', 'training', 'SOC analyst foundations', 'Six weeks of SIEM, triage and incident response using a free home lab.', '["siem","incident-response","network-security"]', 25, 'online', 'Evenings', 'converted'),
('of-010', 'pr-004', 'it', 'career_coaching', 'Interview confidence clinic', 'Monthly group clinic plus a 1:1 slot for every attendee.', '["communication","stakeholder-reporting"]', 15, 'online', 'Monthly', 'converted'),
('of-011', 'pr-009', 'civil', 'training', 'Revit + BIM for site engineers', 'Six weekends taking site engineers from drawings to coordinated BIM models.', '["revit","navisworks"]', 20, 'hybrid', 'Weekends', 'converted'),
('of-012', 'pr-010', 'manufacturing', 'job_opening', 'Automation technicians x3', 'Three technician roles after a 2-week PLC bridge course on our shop floor.', '["plc","sensors"]', 3, 'in_person', NULL, 'converted'),
('of-013', 'pr-001', 'it', 'mentoring', 'Kubernetes for ops engineers', 'Small-group mentoring for ops engineers moving to Kubernetes. 64 seekers are asking for this.', '["kubernetes","docker"]', 12, 'online', 'Saturday mornings', 'submitted'),
('of-014', 'pr-007', 'it', 'workshop', 'Prompt engineering for non-developers', 'A 3-hour hands-on workshop for BAs, PMs and support staff.', '["prompt-engineering"]', 50, 'online', 'One Saturday a month', 'submitted'),
('of-015', 'pr-003', 'it', 'freelance_project', 'Regression suite for checkout flow', 'Automate 40 regression cases for our checkout. 4 weeks, INR 60,000.', '["playwright","api-testing"]', 1, 'online', NULL, 'under_review'),
('of-016', 'pr-005', 'it', 'training', 'Python for data analysis', 'Six weekends of pandas, notebooks and charts for analysts.', '["python","sql","statistics"]', 30, 'online', 'Weekends', 'in_design'),
('of-017', 'pr-006', 'it', 'freelance_project', 'Data cleaning gig', 'Clean and de-duplicate a 200k-row CRM export.', '["sql","python"]', 1, 'online', NULL, 'draft'),
('of-018', 'pr-008', 'it', 'workshop', 'Phishing awareness talk', 'A 1-hour awareness talk.', '["network-security"]', 100, 'online', NULL, 'declined');

INSERT INTO offer_comments (id, offer_id, author_id, body) VALUES
('cm-1', 'of-016', 'adm-it', 'Great fit for the Data Analyst switchers. Can we add a capstone using a public dataset?'),
('cm-2', 'of-016', 'pr-005', 'Yes: week 6 becomes a capstone on the city open-data portal.'),
('cm-3', 'of-015', 'adm-it', 'Please confirm the budget is paid on milestones, not at the end.');

-- ── Services (FL2) ─────────────────────────────────────────────────────────
INSERT INTO services (id, industry_id, service_type, title, summary, description, target_persona, prerequisites, skills, level, mode, schedule, duration, location, seats, cost_model, budget, status, created_by, published_at) VALUES
('sv-201', 'it', 'program', 'QA to SDET Track', 'Twelve weekends from manual testing to a hired SDET: Playwright, API testing, CI, mock interviews and a real QA opening.', 'Built from three offers. Weeks 1-8: Playwright and API testing with Danish Khan. Weeks 9-10: CI/CD and a portfolio project. Weeks 11-12: two mock interviews with Lubna Haddad. Graduates are shortlisted for a QA Engineer role at Sohail Ahmed''s startup.', 'Manual testers with 3+ years of experience', 'Comfortable writing test cases; basic programming helps', '["playwright","api-testing","ci-cd","selenium"]', 'intermediate', 'online', 'weekends', '12 weeks', NULL, 30, 'free', NULL, 'published', 'adm-it', '2026-08-04'),
('sv-202', 'it', 'training', 'Build GenAI Apps for Java Developers', 'Six evening sessions: LLM APIs, RAG and vector databases, taught by a Java developer who moved into ML.', 'Hands-on: each week ends with a working feature in a Spring Boot app. Final week covers evaluation and shipping.', 'Backend developers with 3+ years of Java', 'Java, REST APIs', '["genai-llm","rag","vector-db","java"]', 'intermediate', 'online', 'evenings', '6 weeks', NULL, 25, 'free', NULL, 'published', 'adm-it', '2026-09-01'),
('sv-203', 'it', 'training', 'Data Analyst Switch: SQL + Power BI', 'Eight weeks from zero to a portfolio dashboard, for people moving into data analytics.', 'SQL fundamentals, data modelling, Power BI and a capstone dashboard reviewed by a working data engineer.', 'Career switchers from support, operations or testing', 'None', '["sql","power-bi","statistics","data-literacy"]', 'beginner', 'online', 'evenings', '8 weeks', NULL, 40, 'free', NULL, 'published', 'adm-it', '2026-07-15'),
('sv-204', 'it', 'training', 'AWS Migration Bootcamp', 'Four intensive weeks migrating a real on-prem application to AWS, with 1:1 mentoring.', 'Lift-and-shift, then re-platform with containers and Terraform. Each learner gets three 1:1 mentoring calls.', 'Infrastructure and operations engineers', 'Linux administration', '["aws","terraform","docker"]', 'intermediate', 'online', 'weekdays', '4 weeks, intensive', NULL, 20, 'free', NULL, 'published', 'adm-it', '2026-10-01'),
('sv-205', 'it', 'job_opening', 'Junior Java Developer (2 roles)', 'Two full-time junior roles at a 60-person startup, open to graduates and career returners.', 'Java and React product work with a mentor for the first 90 days. Shortlist curated by the Bridge coordinator.', 'Graduates and returners', 'Java fundamentals, one project on GitHub', '["java","react","ci-cd"]', 'beginner', 'hybrid', 'weekdays', 'Full-time', 'Pune', 2, 'salaried', NULL, 'published', 'adm-it', '2026-10-20'),
('sv-206', 'it', 'freelance_project', 'Sales Dashboard Build', 'A paid 3-week gig building a Power BI sales dashboard for an SME client.', 'Scope: connect three data sources, build four report pages, hand over with a 30-minute walkthrough. Paid on two milestones.', 'Data analysts in training', 'SQL and Power BI basics', '["power-bi","sql"]', 'beginner', 'online', 'flexible', '3 weeks', NULL, 1, 'paid_gig', 'INR 45,000', 'published', 'adm-it', '2026-09-10'),
('sv-207', 'it', 'training', 'SOC Analyst Foundations', 'Six weeks of SIEM, alert triage and incident response, built for network and sysadmin switchers.', 'Uses a free home lab. Ends with a mock incident and a reference letter for strong performers.', 'Network engineers and sysadmins', 'Networking fundamentals', '["siem","incident-response","network-security"]', 'intermediate', 'online', 'evenings', '6 weeks', NULL, 25, 'free', NULL, 'published', 'adm-it', '2026-10-05'),
('sv-208', 'it', 'career_coaching', 'Interview Confidence Clinic', 'A monthly 2-hour group clinic plus a 1:1 session for every attendee.', 'Story-telling for career gaps, salary conversations and practice interviews with feedback.', 'All job seekers', 'None', '["communication","stakeholder-reporting"]', 'intermediate', 'online', 'flexible', 'Monthly, 2 h group + 1:1', NULL, 15, 'free', NULL, 'published', 'adm-it', '2026-06-01'),
('sv-209', 'civil', 'training', 'Revit + BIM for Site Engineers', 'Six weekends taking site engineers from 2D drawings to coordinated BIM models.', 'Revit modelling, clash detection in Navisworks and a capstone on a live project.', 'Civil site engineers', 'AutoCAD basics', '["revit","navisworks"]', 'beginner', 'hybrid', 'weekends', '6 weeks', 'Bengaluru + online', 20, 'free', NULL, 'published', 'adm-pilot', '2026-10-12'),
('sv-210', 'manufacturing', 'job_opening', 'Automation Technician Roles (3)', 'Three technician roles after a paid 2-week PLC bridge course on the shop floor.', 'Bridge course covers PLC basics, sensors and safety. Completing it leads to a hiring interview.', 'Machine operators', 'Shop-floor experience', '["plc","sensors"]', 'beginner', 'in_person', 'weekdays', '2-week bridge course, then hire', 'Chennai', 3, 'salaried', NULL, 'published', 'adm-pilot', '2026-10-25'),
('sv-211', 'it', 'training', 'Python for Data Analysis', 'Six weekends of pandas, notebooks and charts, ending in a capstone on open city data.', 'Designed with the provider in the co-design thread. Awaiting provider approval before publishing.', 'Analysts and Data Analyst Switch graduates', 'SQL basics', '["python","sql","statistics"]', 'beginner', 'online', 'weekends', '6 weeks', NULL, 30, 'free', NULL, 'pending_approval', 'adm-it', NULL);

INSERT INTO service_offers (service_id, offer_id) VALUES
('sv-201','of-001'),('sv-201','of-002'),('sv-201','of-003'),('sv-202','of-004'),('sv-203','of-005'),
('sv-204','of-006'),('sv-205','of-007'),('sv-206','of-008'),('sv-207','of-009'),('sv-208','of-010'),
('sv-209','of-011'),('sv-210','of-012'),('sv-211','of-016');

INSERT INTO service_providers (service_id, user_id) VALUES
('sv-201','pr-002'),('sv-201','pr-004'),('sv-201','pr-003'),('sv-202','pr-007'),('sv-203','pr-005'),
('sv-204','pr-001'),('sv-205','pr-003'),('sv-206','pr-006'),('sv-207','pr-008'),('sv-208','pr-004'),
('sv-209','pr-009'),('sv-210','pr-010'),('sv-211','pr-005');

-- ── Enrollments (FL3) ──────────────────────────────────────────────────────
INSERT INTO enrollments (id, service_id, seeker_id, status, recommended_by, admin_note, fit_score) VALUES
('en-01', 'sv-201', 'sk-101', 'in_progress', 'adm-it', 'Covers your top 3 gaps. Week 9 of 12.', 92),
('en-02', 'sv-208', 'sk-101', 'accepted', 'adm-it', 'Book your 1:1 before the QA shortlist goes out.', 81),
('en-03', 'sv-202', 'sk-102', 'waitlisted', 'adm-it', 'Cohort is full; you are first on the waitlist for January.', 88),
('en-04', 'sv-203', 'sk-103', 'completed', 'adm-it', NULL, 90),
('en-05', 'sv-206', 'sk-103', 'completed', 'adm-it', 'First paid gig for your portfolio.', 84),
('en-06', 'sv-208', 'sk-104', 'completed', 'adm-it', NULL, 79),
('en-07', 'sv-207', 'sk-107', 'in_progress', 'adm-it', NULL, 87),
('en-08', 'sv-209', 'sk-108', 'accepted', 'adm-pilot', NULL, 85),
('en-09', 'sv-210', 'sk-109', 'in_progress', 'adm-pilot', 'Bridge course week 2.', 91),
('en-10', 'sv-205', 'sk-110', 'recommended', 'adm-it', 'Apply: your GitHub project is a good fit.', 83),
('en-11', 'sv-203', 'sk-106', 'applied', NULL, NULL, NULL),
('en-12', 'sv-204', 'sk-105', 'applied', NULL, NULL, NULL);

-- ── Outcomes (FL4) ─────────────────────────────────────────────────────────
INSERT INTO outcomes (id, seeker_id, service_id, kind, detail, amount, status, verified_by) VALUES
('oc-1', 'sk-104', 'sv-208', 'hired', 'Scrum Master at a fintech', NULL, 'verified', 'adm-it'),
('oc-2', 'sk-103', 'sv-206', 'gig_completed', 'Sales dashboard delivered', 45000, 'verified', 'adm-it'),
('oc-3', 'sk-103', 'sv-203', 'certified', 'Data Analyst Switch completion', NULL, 'verified', 'adm-it'),
('oc-4', 'sk-109', 'sv-210', 'hired', 'Offer pending signature', NULL, 'reported', NULL);
