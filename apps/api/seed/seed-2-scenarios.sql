-- @feature A18 C2
-- Scenario pack 2 (loaded after seed.sql): GenAI training & app builds, Embedded / IoT,
-- Cybersecurity and QA Guardrails (testing LLM apps). Covers every flow state.
-- All people and companies are fictional.

INSERT INTO domains (id, industry_id, name) VALUES
('it-embedded', 'it', 'Embedded & IoT'),
('it-ai-quality', 'it', 'AI Quality & Guardrails');

INSERT INTO skills (id, industry_id, name, trend) VALUES
('llm-agents', 'it', 'AI agents & tool use', 'emerging'),
('llm-orchestration', 'it', 'LLM orchestration (LangChain / LlamaIndex)', 'emerging'),
('fine-tuning', 'it', 'LLM fine-tuning', 'emerging'),
('genai-product', 'it', 'GenAI product management', 'emerging'),
('llm-evaluation', 'it', 'LLM evaluation (evals)', 'emerging'),
('guardrails', 'it', 'Guardrails & content safety', 'emerging'),
('prompt-injection', 'it', 'Prompt-injection testing', 'emerging'),
('ai-red-teaming', 'it', 'AI red teaming', 'emerging'),
('embedded-c', 'it', 'Embedded C', 'stable'),
('rtos', 'it', 'RTOS (FreeRTOS / Zephyr)', 'stable'),
('embedded-linux', 'it', 'Embedded Linux / Yocto', 'emerging'),
('iot-protocols', 'it', 'IoT protocols (MQTT, BLE, LoRa)', 'emerging'),
('firmware-security', 'it', 'Firmware & IoT security', 'emerging'),
('hw-debugging', 'it', 'Hardware debugging (JTAG, logic analysers)', 'stable'),
('appsec', 'it', 'Application security (OWASP)', 'stable'),
('cloud-security', 'it', 'Cloud security', 'emerging'),
('pen-testing', 'it', 'Penetration testing', 'stable'),
('threat-hunting', 'it', 'Threat hunting', 'emerging');

INSERT INTO skill_domains (skill_id, domain_id) VALUES
('llm-agents','it-data-ai'),('llm-orchestration','it-data-ai'),('fine-tuning','it-data-ai'),('genai-product','it-pm'),
('llm-evaluation','it-ai-quality'),('guardrails','it-ai-quality'),('prompt-injection','it-ai-quality'),('ai-red-teaming','it-ai-quality'),
('prompt-injection','it-security'),('ai-red-teaming','it-security'),('llm-evaluation','it-qa'),('guardrails','it-qa'),
('embedded-c','it-embedded'),('rtos','it-embedded'),('embedded-linux','it-embedded'),('iot-protocols','it-embedded'),
('firmware-security','it-embedded'),('firmware-security','it-security'),('hw-debugging','it-embedded'),
('appsec','it-security'),('cloud-security','it-security'),('cloud-security','it-cloud'),('pen-testing','it-security'),('threat-hunting','it-security');

INSERT INTO role_profiles (id, industry_id, title, level, required_skills) VALUES
('rp-genai-app-dev', 'it', 'GenAI App Developer', 'intermediate', '["python","genai-llm","rag","llm-agents","llm-orchestration"]'),
('rp-llm-qa', 'it', 'LLM QA / Guardrails Engineer', 'intermediate', '["llm-evaluation","guardrails","prompt-injection","api-testing"]'),
('rp-ai-red-team', 'it', 'AI Red Teamer', 'intermediate', '["ai-red-teaming","prompt-injection","guardrails"]'),
('rp-embedded-eng', 'it', 'Embedded Software Engineer', 'intermediate', '["embedded-c","rtos","embedded-linux","hw-debugging"]'),
('rp-iot-eng', 'it', 'IoT Firmware Engineer', 'intermediate', '["embedded-c","iot-protocols","firmware-security"]'),
('rp-cloud-sec', 'it', 'Cloud Security Engineer', 'intermediate', '["cloud-security","aws","appsec"]'),
('rp-appsec', 'it', 'Application Security Engineer', 'intermediate', '["appsec","pen-testing","api-testing"]'),
('rp-threat-hunter', 'it', 'Threat Hunter', 'advanced', '["threat-hunting","siem","incident-response"]'),
('rp-genai-pm', 'it', 'GenAI Product Manager', 'intermediate', '["genai-product","prompt-engineering","product-analytics"]'),
('rp-ai-content', 'it', 'AI Content Operations Specialist', 'beginner', '["prompt-engineering","genai-llm"]');

INSERT INTO users (id, email, name) VALUES
('pr-011', 'zainab.hashmi@example.com', 'Zainab Hashmi'),
('pr-012', 'omar.abdullah@example.com', 'Omar Abdullah'),
('pr-013', 'yusuf.patel@example.com', 'Yusuf Patel'),
('pr-014', 'salman.rizvi@example.com', 'Salman Rizvi'),
('pr-015', 'rukhsar.begum@example.com', 'Rukhsar Begum'),
('pr-016', 'hamza.siddiqui@example.com', 'Hamza Siddiqui'),
('pr-017', 'safeer.cyber@example.com', 'Safeer Cyber Defense'),
('pr-018', 'nadia.karim@example.com', 'Nadia Karim'),
('sk-111', 'bilal.chaudhry@example.com', 'Bilal Chaudhry'),
('sk-112', 'mehwish.akhtar@example.com', 'Mehwish Akhtar'),
('sk-113', 'faisal.nadeem@example.com', 'Faisal Nadeem'),
('sk-114', 'samina.qadri@example.com', 'Samina Qadri'),
('sk-115', 'ibrahim.lodhi@example.com', 'Ibrahim Lodhi'),
('sk-116', 'asma.javed@example.com', 'Asma Javed'),
('sk-117', 'kamran.baig@example.com', 'Kamran Baig'),
('sk-118', 'huda.saleem@example.com', 'Huda Saleem'),
('sk-119', 'talha.usmani@example.com', 'Talha Usmani'),
('sk-120', 'zoya.kazmi@example.com', 'Zoya Kazmi');

INSERT INTO user_roles (user_id, role, industry_id) VALUES
('pr-011','provider','*'),('pr-012','provider','*'),('pr-013','provider','*'),('pr-014','provider','*'),
('pr-015','provider','*'),('pr-016','provider','*'),('pr-017','provider','*'),('pr-018','provider','*'),
('pr-015','seeker','*'),
('sk-111','seeker','*'),('sk-112','seeker','*'),('sk-113','seeker','*'),('sk-114','seeker','*'),('sk-115','seeker','*'),
('sk-116','seeker','*'),('sk-117','seeker','*'),('sk-118','seeker','*'),('sk-119','seeker','*'),('sk-120','seeker','*');

INSERT INTO profiles (user_id, industry_id, headline, location, years_experience, current_status, provider_type, survival_story, weekly_hours, verified, rating) VALUES
('pr-011', 'it', 'Senior AI Engineer, GenAI trainer', 'Hyderabad', 12, NULL, 'trainer', '.NET developer for 8 years. In 2023 I rebuilt our support search as a RAG app on weekends, and it became my new job.', 4, 1, 4.9),
('pr-012', 'it', 'Founder, AI agents studio', 'Bengaluru', 15, NULL, 'mentor', 'My outsourcing firm lost two clients to automation. We pivoted to building AI agents for them instead.', 3, 1, 4.8),
('pr-013', 'it', 'Embedded Systems Lead (automotive)', 'Pune', 17, NULL, 'trainer', 'Hardware test technician who taught himself C on a 16-bit microcontroller. Now leads an ECU firmware team.', 3, 1, 4.7),
('pr-014', 'it', 'Cloud Security Architect', 'Mumbai', 14, NULL, 'trainer', 'Data-centre network admin until 2020. Moved into cloud security through a free-tier AWS lab and two certifications.', 3, 1, 4.8),
('pr-015', 'it', 'AI Quality Lead (LLM evals & guardrails)', 'Chennai', 11, 'employed_upskilling', 'trainer', 'Manual tester for 9 years. When LLM features arrived nobody knew how to test them, so I learned evals and red teaming and now lead AI quality.', 4, 1, 4.9),
('pr-016', 'it', 'CTO, Qalam AI Labs', 'Hyderabad', 16, NULL, 'job_provider', 'Twice laid off. I now hire career switchers into GenAI roles because that is how I got my own break.', 2, 1, 4.6),
('pr-017', 'it', 'Security services firm (SOC + AppSec)', 'Noida', NULL, NULL, 'job_provider', NULL, NULL, 1, 4.5),
('pr-018', 'it', 'IoT consultancy owner', 'Kochi', 13, NULL, 'freelance_provider', 'Left a shrinking set-top-box firmware team to start an IoT shop for agritech clients.', 2, 1, 4.6),
('sk-111', 'it', 'Java Backend Developer', 'Lucknow', 7, 'laid_off', NULL, NULL, 25, 0, NULL),
('sk-112', 'it', 'QA Analyst', 'Bengaluru', 6, 'at_risk', NULL, NULL, 8, 0, NULL),
('sk-113', 'it', 'Firmware Engineer (automotive)', 'Pune', 9, 'at_risk', NULL, NULL, 6, 0, NULL),
('sk-114', 'it', 'Network Administrator', 'Mumbai', 10, 'laid_off', NULL, NULL, 25, 0, NULL),
('sk-115', 'it', 'B.Tech graduate (AI/ML)', 'Aligarh', 0, 'fresh_graduate', NULL, NULL, 30, 0, NULL),
('sk-116', 'it', 'Product Manager', 'Gurugram', 8, 'employed_upskilling', NULL, NULL, 4, 0, NULL),
('sk-117', 'it', 'Manual Tester', 'Hyderabad', 8, 'laid_off', NULL, NULL, 25, 0, NULL),
('sk-118', 'it', 'Electronics Engineer', 'Kochi', 4, 'career_break', NULL, NULL, 15, 0, NULL),
('sk-119', 'it', 'SOC L1 Analyst', 'Noida', 3, 'at_risk', NULL, NULL, 8, 0, NULL),
('sk-120', 'it', 'Content Writer', 'Bhopal', 6, 'freelancing', NULL, NULL, 20, 0, NULL);

INSERT INTO seeker_needs (id, user_id, industry_id, goal_type, target_role_id, target_skills, urgency, preferred_mode, availability, level, notes) VALUES
('nd-111', 'sk-111', 'it', 'job', 'rp-genai-app-dev', '["genai-llm","rag","llm-agents","llm-orchestration"]', 'high', 'online', '["weekdays","evenings"]', 'intermediate', 'Laid off from a fintech in August. Want a GenAI app developer role within 3 months.'),
('nd-112', 'sk-112', 'it', 'switch', 'rp-llm-qa', '["llm-evaluation","guardrails","prompt-injection"]', 'medium', 'online', '["evenings","weekends"]', 'intermediate', 'Our chatbot ships without proper tests. I want to become the person who tests LLM apps.'),
('nd-113', 'sk-113', 'it', 'upskill', 'rp-embedded-eng', '["embedded-linux","rtos","firmware-security"]', 'medium', 'online', '["weekends"]', 'intermediate', 'Automotive programme cuts. Embedded Linux keeps me employable.'),
('nd-114', 'sk-114', 'it', 'switch', 'rp-cloud-sec', '["cloud-security","appsec","aws"]', 'high', 'online', '["weekdays"]', 'intermediate', NULL),
('nd-115', 'sk-115', 'it', 'freelance', 'rp-genai-app-dev', '["rag","llm-agents","python"]', 'medium', 'online', '["flexible"]', 'beginner', 'Want paid GenAI gigs to build a portfolio.'),
('nd-116', 'sk-116', 'it', 'upskill', 'rp-genai-pm', '["genai-product","prompt-engineering","llm-evaluation"]', 'low', 'online', '["evenings"]', 'intermediate', NULL),
('nd-117', 'sk-117', 'it', 'switch', 'rp-ai-red-team', '["ai-red-teaming","prompt-injection","guardrails"]', 'high', 'online', '["weekdays","evenings"]', 'intermediate', 'Manual testing jobs disappeared. Red teaming uses the same instincts.'),
('nd-118', 'sk-118', 'it', 'job', 'rp-iot-eng', '["embedded-c","iot-protocols","hw-debugging"]', 'medium', 'any', '["weekdays"]', 'beginner', 'Returning after a 2-year career break.'),
('nd-119', 'sk-119', 'it', 'upskill', 'rp-threat-hunter', '["threat-hunting","cloud-security"]', 'medium', 'online', '["evenings"]', 'intermediate', 'L1 alert triage is being automated.'),
('nd-120', 'sk-120', 'it', 'freelance', 'rp-ai-content', '["prompt-engineering","genai-llm"]', 'high', 'online', '["flexible"]', 'beginner', 'Content clients now use AI. I want to sell AI-assisted content operations instead.'),
('nd-015', 'pr-015', 'it', 'upskill', 'rp-ai-red-team', '["ai-red-teaming","fine-tuning"]', 'low', 'online', '["evenings"]', 'advanced', 'Provider who is also upskilling.');

INSERT INTO offers (id, provider_id, industry_id, service_type, title, description, skills, capacity, mode, availability, status) VALUES
('of-019', 'pr-011', 'it', 'training', 'LLM foundations and prompt engineering', 'Four evenings: how LLMs work, prompting patterns, limits and safe use. No coding needed.', '["genai-llm","prompt-engineering"]', 60, 'online', 'Evenings', 'converted'),
('of-020', 'pr-011', 'it', 'training', 'RAG apps in Python', 'Six weekends building a retrieval-augmented app: chunking, embeddings, vector DBs, evaluation.', '["rag","vector-db","python","llm-evaluation"]', 30, 'online', 'Weekends', 'converted'),
('of-021', 'pr-012', 'it', 'program', 'Build and ship a GenAI app in 8 weeks', 'Cohort programme: pick a real problem, build an agent with tools, add evals and guardrails, deploy, demo day.', '["llm-agents","llm-orchestration","rag","guardrails"]', 24, 'online', 'Weekday evenings + Saturday', 'converted'),
('of-022', 'pr-012', 'it', 'mentoring', 'GenAI app code reviews', 'Weekly 30-minute 1:1 reviews of your GenAI app code and architecture.', '["llm-agents","llm-orchestration"]', 10, 'online', 'Flexible', 'converted'),
('of-023', 'pr-016', 'it', 'job_opening', 'GenAI App Developer x3', 'Three roles building RAG and agent features for edtech customers. Hyderabad hybrid.', '["genai-llm","rag","llm-agents","python"]', 3, 'hybrid', NULL, 'converted'),
('of-024', 'pr-016', 'it', 'freelance_project', 'Customer-support chatbot with RAG', 'Build a RAG chatbot over 400 help articles with evals. 5 weeks, INR 80,000.', '["rag","llm-evaluation","python"]', 1, 'online', NULL, 'converted'),
('of-025', 'pr-015', 'it', 'training', 'Testing LLM apps: evals and guardrails', 'Six evenings for testers: test design for non-deterministic output, eval sets, LLM-as-judge, guardrail testing.', '["llm-evaluation","guardrails","prompt-injection","api-testing"]', 30, 'online', 'Evenings', 'converted'),
('of-026', 'pr-015', 'it', 'workshop', 'AI red-teaming lab', 'A hands-on Saturday attacking a sample chatbot: jailbreaks, prompt injection, data leakage, then writing the report.', '["ai-red-teaming","prompt-injection","guardrails"]', 40, 'online', 'Monthly Saturday', 'converted'),
('of-027', 'pr-013', 'it', 'training', 'Embedded C + RTOS for automotive', 'Eight weekends on real boards: drivers, interrupts, FreeRTOS tasks, MISRA basics.', '["embedded-c","rtos","hw-debugging"]', 20, 'hybrid', 'Weekends', 'converted'),
('of-028', 'pr-013', 'it', 'training', 'Embedded Linux for firmware engineers', 'Six weekends: Yocto builds, device trees, kernel drivers, secure boot.', '["embedded-linux","firmware-security"]', 20, 'online', 'Weekends', 'converted'),
('of-029', 'pr-018', 'it', 'freelance_project', 'Firmware for an IoT soil sensor', 'ESP32 firmware with LoRa uplink and OTA updates for an agritech client. 6 weeks, INR 1,20,000.', '["embedded-c","iot-protocols","firmware-security"]', 1, 'online', NULL, 'converted'),
('of-030', 'pr-014', 'it', 'program', 'Cloud security engineer path', 'Ten weeks: IAM, network security, logging, CSPM, incident response on AWS free tier. Ends with a portfolio lab.', '["cloud-security","aws","incident-response"]', 25, 'online', 'Weekdays', 'converted'),
('of-031', 'pr-014', 'it', 'training', 'AppSec for developers and testers', 'OWASP Top 10 plus the OWASP Top 10 for LLM apps, with hands-on fixes.', '["appsec","prompt-injection","api-testing"]', 40, 'online', 'Evenings', 'converted'),
('of-032', 'pr-017', 'it', 'job_opening', 'AppSec Engineer / SOC L2 (4 roles)', 'Four roles in a growing security services firm. Noida, on-site.', '["appsec","siem","incident-response","threat-hunting"]', 4, 'in_person', NULL, 'converted'),
('of-033', 'pr-017', 'it', 'freelance_project', 'Pentest of a fintech web app', 'Grey-box web and API pentest with a written report. 3 weeks, INR 90,000.', '["pen-testing","appsec","api-testing"]', 1, 'online', NULL, 'converted'),
('of-034', 'pr-016', 'it', 'freelance_project', 'Guardrail test suite for an HR chatbot', 'Write 300 adversarial and policy test cases plus automated evals for an HR assistant. 4 weeks, INR 60,000.', '["llm-evaluation","guardrails","prompt-injection"]', 1, 'online', NULL, 'converted'),
('of-035', 'pr-011', 'it', 'workshop', 'GenAI for non-coders', 'A 3-hour workshop for operations and support staff on using GenAI safely at work.', '["prompt-engineering","genai-llm"]', 80, 'online', 'Monthly', 'submitted'),
('of-036', 'pr-018', 'it', 'mentoring', 'IoT security mentoring', 'Monthly mentoring for firmware engineers moving into IoT security.', '["firmware-security","iot-protocols"]', 8, 'online', 'Monthly', 'under_review'),
('of-037', 'pr-015', 'it', 'mentoring', 'LLM QA career-switch mentoring', 'Six fortnightly calls for testers switching into LLM QA, with a portfolio review.', '["llm-evaluation","guardrails"]', 12, 'online', 'Fortnightly evenings', 'in_design'),
('of-038', 'pr-014', 'it', 'workshop', 'Threat hunting with free tools', 'Half-day hunt using open-source tools and public datasets.', '["threat-hunting","siem"]', 50, 'online', NULL, 'submitted'),
('of-039', 'pr-012', 'it', 'freelance_project', 'AI agent for invoice processing', 'Agent that reads PDF invoices and posts to an accounting API.', '["llm-agents","python"]', 1, 'online', NULL, 'draft');

INSERT INTO offer_comments (id, offer_id, author_id, body) VALUES
('cm-4', 'of-037', 'adm-it', 'Kamran and Mehwish asked for exactly this. Can the last call be a mock interview?'),
('cm-5', 'of-037', 'pr-015', 'Yes. Call 6 becomes a mock LLM QA interview with a take-home eval task.'),
('cm-6', 'of-036', 'adm-it', 'Please share a sample agenda for the first session.');

INSERT INTO services (id, industry_id, service_type, title, summary, description, target_persona, prerequisites, skills, level, mode, schedule, duration, location, seats, cost_model, budget, status, created_by, published_at) VALUES
('sv-212', 'it', 'training', 'LLM Foundations and Prompt Engineering', 'Four evenings on how LLMs work, prompting patterns and safe use at work. No coding needed.', 'For anyone whose work is changing because of GenAI: writers, analysts, support, PMs. Each session ends with a prompt you can use on Monday.', 'Non-technical and semi-technical professionals', 'None', '["genai-llm","prompt-engineering"]', 'beginner', 'online', 'evenings', '4 evenings', NULL, 60, 'free', NULL, 'published', 'adm-it', '2026-09-15'),
('sv-213', 'it', 'training', 'RAG Apps in Python', 'Six weekends building a retrieval-augmented app end to end, with evaluation.', 'Chunking, embeddings, vector databases, hybrid search, answer evaluation and cost control. You leave with a deployed RAG app.', 'Developers with basic Python', 'Python basics', '["rag","vector-db","python","llm-evaluation"]', 'intermediate', 'online', 'weekends', '6 weeks', NULL, 30, 'free', NULL, 'published', 'adm-it', '2026-08-20'),
('sv-214', 'it', 'program', 'Build and Ship a GenAI App in 8 Weeks', 'A cohort programme: build an AI agent with tools, add evals and guardrails, deploy it and demo it to hiring partners.', 'Weeks 1-2 problem framing and LLM APIs. Weeks 3-5 agents, tools and orchestration. Week 6 evals and guardrails with the AI quality track. Weeks 7-8 deploy and demo day. Graduates are shortlisted for Qalam AI Labs roles.', 'Developers moving into GenAI', 'Comfortable in Python or Java', '["llm-agents","llm-orchestration","rag","guardrails","genai-llm"]', 'intermediate', 'online', 'evenings', '8 weeks', NULL, 24, 'free', NULL, 'published', 'adm-it', '2026-09-01'),
('sv-215', 'it', 'mentoring', 'GenAI App Code Reviews (1:1)', 'Weekly 30-minute 1:1 reviews of your GenAI app with a founder who ships agents for clients.', 'Bring your repo. Reviews cover prompt design, tool contracts, retries, cost and failure handling.', 'Anyone building a GenAI app', 'A working prototype', '["llm-agents","llm-orchestration"]', 'intermediate', 'online', 'flexible', 'Weekly, 30 min', NULL, 10, 'free', NULL, 'published', 'adm-it', '2026-10-02'),
('sv-216', 'it', 'job_opening', 'GenAI App Developer (3 roles)', 'Three roles building RAG and agent features for edtech customers.', 'Python, LLM APIs, retrieval and evals. Career switchers welcome; graduates of the 8-week build programme are prioritised.', 'Developers with GenAI projects', 'One shipped GenAI project', '["genai-llm","rag","llm-agents","python"]', 'intermediate', 'hybrid', 'weekdays', 'Full-time', 'Hyderabad', 3, 'salaried', NULL, 'published', 'adm-it', '2026-10-28'),
('sv-217', 'it', 'freelance_project', 'Customer-Support Chatbot with RAG', 'A paid 5-week gig: a RAG chatbot over 400 help articles, with an eval set.', 'Deliverables: ingestion pipeline, chatbot API, 100-question eval set, handover call. Paid on three milestones.', 'RAG course graduates', 'RAG basics', '["rag","llm-evaluation","python"]', 'intermediate', 'online', 'flexible', '5 weeks', NULL, 1, 'paid_gig', 'INR 80,000', 'published', 'adm-it', '2026-10-10'),
('sv-218', 'it', 'training', 'Testing LLM Apps: Evals and Guardrails', 'Six evenings that turn testers into LLM QA engineers: eval sets, LLM-as-judge and guardrail testing.', 'Test design for non-deterministic output, building golden datasets, automated evals in CI, toxicity and PII guardrails, prompt-injection test packs.', 'Manual and automation testers', 'Some API testing', '["llm-evaluation","guardrails","prompt-injection","api-testing"]', 'intermediate', 'online', 'evenings', '6 weeks', NULL, 30, 'free', NULL, 'published', 'adm-it', '2026-09-22'),
('sv-219', 'it', 'workshop', 'AI Red-Teaming Lab', 'A hands-on Saturday attacking a sample chatbot, then writing a findings report.', 'Jailbreaks, indirect prompt injection, data exfiltration and over-reliance. Uses an intentionally vulnerable demo app.', 'Testers and security analysts', 'Testing Evals and Guardrails, or equivalent', '["ai-red-teaming","prompt-injection","guardrails"]', 'intermediate', 'online', 'weekends', '1 day', NULL, 40, 'free', NULL, 'published', 'adm-it', '2026-10-15'),
('sv-220', 'it', 'training', 'Embedded C + RTOS for Automotive', 'Eight weekends on real boards: drivers, interrupts, FreeRTOS and MISRA basics.', 'Boards are lent for the course. Capstone: a CAN-connected sensor node. Strong graduates are referred to tier-1 suppliers.', 'Electronics and firmware engineers', 'C basics', '["embedded-c","rtos","hw-debugging"]', 'intermediate', 'hybrid', 'weekends', '8 weeks', 'Pune + online', 20, 'free', NULL, 'published', 'adm-it', '2026-09-05'),
('sv-221', 'it', 'training', 'Embedded Linux for Firmware Engineers', 'Six weekends: Yocto builds, device trees, kernel drivers and secure boot.', 'Designed in the co-design thread. Awaiting provider approval before publishing.', 'Firmware engineers', 'Embedded C', '["embedded-linux","firmware-security"]', 'intermediate', 'online', 'weekends', '6 weeks', NULL, 20, 'free', NULL, 'pending_approval', 'adm-it', NULL),
('sv-222', 'it', 'freelance_project', 'Firmware for an IoT Soil Sensor', 'A paid 6-week gig: ESP32 firmware with LoRa uplink and OTA updates.', 'Client is an agritech start-up. Milestones: sensor drivers, LoRa uplink, OTA plus security review.', 'Embedded engineers', 'Embedded C, one IoT project', '["embedded-c","iot-protocols","firmware-security"]', 'intermediate', 'online', 'flexible', '6 weeks', NULL, 1, 'paid_gig', 'INR 1,20,000', 'published', 'adm-it', '2026-10-18'),
('sv-223', 'it', 'program', 'Cloud Security Engineer Path', 'Ten weeks from network admin to cloud security engineer on the AWS free tier.', 'IAM, VPC security, logging and detection, CSPM, incident response, plus a portfolio lab reviewed by the provider.', 'Network and system administrators', 'Networking fundamentals', '["cloud-security","aws","incident-response","appsec"]', 'intermediate', 'online', 'weekdays', '10 weeks', NULL, 25, 'free', NULL, 'published', 'adm-it', '2026-08-25'),
('sv-224', 'it', 'training', 'AppSec for Developers and Testers', 'The OWASP Top 10 and the OWASP Top 10 for LLM apps, with hands-on fixes.', 'Each evening covers one class of flaw, how to test for it and how to fix it, including prompt injection in LLM features.', 'Developers, testers, SOC analysts', 'Web basics', '["appsec","prompt-injection","api-testing"]', 'intermediate', 'online', 'evenings', '5 weeks', NULL, 40, 'free', NULL, 'published', 'adm-it', '2026-07-28'),
('sv-225', 'it', 'job_opening', 'AppSec Engineer / SOC L2 (4 roles)', 'Four roles at a growing security services firm.', 'Two AppSec roles and two SOC L2 roles. Graduates of the Cloud Security Path and AppSec course are fast-tracked.', 'Security career switchers', 'One security course or certification', '["appsec","siem","incident-response","threat-hunting"]', 'intermediate', 'in_person', 'weekdays', 'Full-time', 'Noida', 4, 'salaried', NULL, 'published', 'adm-it', '2026-11-02'),
('sv-226', 'it', 'freelance_project', 'Pentest of a Fintech Web App', 'A paid 3-week grey-box web and API pentest with a written report.', 'Scope agreed in writing. Report reviewed by a senior tester before delivery.', 'Pentesters and AppSec engineers', 'Pentest experience', '["pen-testing","appsec","api-testing"]', 'advanced', 'online', 'flexible', '3 weeks', NULL, 1, 'paid_gig', 'INR 90,000', 'published', 'adm-it', '2026-11-05'),
('sv-227', 'it', 'freelance_project', 'Guardrail Test Suite for an HR Chatbot', 'A paid 4-week QA-guardrails gig: 300 adversarial and policy tests plus automated evals.', 'Covers bias, PII leakage, policy compliance and prompt injection. Ideal first gig for LLM QA graduates.', 'LLM QA graduates', 'Testing Evals and Guardrails', '["llm-evaluation","guardrails","prompt-injection"]', 'intermediate', 'online', 'flexible', '4 weeks', NULL, 1, 'paid_gig', 'INR 60,000', 'published', 'adm-it', '2026-11-08');

INSERT INTO service_offers (service_id, offer_id) VALUES
('sv-212','of-019'),('sv-213','of-020'),('sv-214','of-021'),('sv-215','of-022'),('sv-216','of-023'),('sv-217','of-024'),
('sv-218','of-025'),('sv-219','of-026'),('sv-220','of-027'),('sv-221','of-028'),('sv-222','of-029'),('sv-223','of-030'),
('sv-224','of-031'),('sv-225','of-032'),('sv-226','of-033'),('sv-227','of-034');

INSERT INTO service_providers (service_id, user_id) VALUES
('sv-212','pr-011'),('sv-213','pr-011'),('sv-214','pr-012'),('sv-214','pr-015'),('sv-214','pr-016'),('sv-215','pr-012'),
('sv-216','pr-016'),('sv-217','pr-016'),('sv-218','pr-015'),('sv-219','pr-015'),('sv-220','pr-013'),('sv-221','pr-013'),
('sv-222','pr-018'),('sv-223','pr-014'),('sv-224','pr-014'),('sv-225','pr-017'),('sv-226','pr-017'),('sv-227','pr-016');

INSERT INTO enrollments (id, service_id, seeker_id, status, recommended_by, admin_note, fit_score) VALUES
('en-13', 'sv-214', 'sk-111', 'in_progress', 'adm-it', 'Covers your top 4 gaps. Demo day is your interview.', 93),
('en-14', 'sv-216', 'sk-111', 'recommended', 'adm-it', 'Apply now: Qalam AI Labs prioritises programme graduates.', 89),
('en-15', 'sv-218', 'sk-112', 'accepted', 'adm-it', 'Starts Tuesday. Bring one chatbot you use at work.', 94),
('en-16', 'sv-219', 'sk-112', 'applied', NULL, NULL, NULL),
('en-17', 'sv-220', 'sk-113', 'in_progress', 'adm-it', 'Weekend batch. Ask Yusuf about Embedded Linux next.', 82),
('en-18', 'sv-223', 'sk-114', 'in_progress', 'adm-it', 'Week 6 of 10.', 92),
('en-19', 'sv-224', 'sk-114', 'completed', 'adm-it', NULL, 85),
('en-20', 'sv-213', 'sk-115', 'completed', 'adm-it', NULL, 88),
('en-21', 'sv-217', 'sk-115', 'accepted', 'adm-it', 'Your RAG capstone won you this gig.', 90),
('en-22', 'sv-212', 'sk-116', 'completed', NULL, NULL, NULL),
('en-23', 'sv-219', 'sk-117', 'accepted', 'adm-it', NULL, 91),
('en-24', 'sv-227', 'sk-117', 'recommended', 'adm-it', 'A paid first gig once the red-teaming lab is done.', 87),
('en-25', 'sv-220', 'sk-118', 'waitlisted', 'adm-it', 'Batch full; you are first for the January batch.', 80),
('en-26', 'sv-224', 'sk-119', 'in_progress', NULL, NULL, 78),
('en-27', 'sv-212', 'sk-120', 'completed', 'adm-it', NULL, 86),
('en-28', 'sv-213', 'sk-102', 'accepted', 'adm-it', 'While you wait for the GenAI-for-Java cohort, start with RAG.', 84),
('en-29', 'sv-226', 'sk-117', 'rejected', NULL, 'Needs more pentest experience; try the AppSec course first.', 41),
('en-30', 'sv-218', 'sk-101', 'dropped', 'adm-it', 'Paused to focus on the SDET track.', 76);

INSERT INTO outcomes (id, seeker_id, service_id, kind, detail, amount, status, verified_by) VALUES
('oc-5', 'sk-114', 'sv-224', 'certified', 'AppSec for Developers and Testers', NULL, 'verified', 'adm-it'),
('oc-6', 'sk-115', 'sv-213', 'certified', 'RAG Apps in Python capstone', NULL, 'verified', 'adm-it'),
('oc-7', 'sk-116', 'sv-212', 'skill_verified', 'Prompt engineering', NULL, 'verified', 'adm-it'),
('oc-8', 'sk-120', NULL, 'gig_completed', 'AI-assisted content operations retainer', 30000, 'reported', NULL),
('oc-9', 'sk-112', NULL, 'hired', 'Internal move to AI QA team (pending confirmation)', NULL, 'reported', NULL),
('oc-10', 'sk-117', NULL, 'gig_completed', 'Unpaid trial task', NULL, 'rejected', 'adm-it');
