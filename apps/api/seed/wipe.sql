-- Deletes ALL rows (children first) so the seed files can be reloaded.
-- Used by db:reseed:remote. Never run against a database with real users.
-- Run only from the newest branch (ADR-016): v3 tables go first because D1 enforces foreign keys.
DELETE FROM contact_messages;
DELETE FROM help_answers; DELETE FROM help_usage; DELETE FROM digest_log; DELETE FROM digest_prefs; DELETE FROM chapter_playbooks; DELETE FROM chapter_suspensions; DELETE FROM recognition_prompts; DELETE FROM points_ledger;
DELETE FROM referral_invites; DELETE FROM referral_routes; DELETE FROM referral_requests;
DELETE FROM user_workplaces; DELETE FROM companies;
DELETE FROM content_reports; DELETE FROM post_replies; DELETE FROM posts;
DELETE FROM principle_acceptances; DELETE FROM chapter_services; DELETE FROM chapter_members;
DELETE FROM chapter_domains; DELETE FROM chapters;
DELETE FROM audit_log; DELETE FROM ratings; DELETE FROM outcomes; DELETE FROM enrollments;
DELETE FROM delivery_milestones; DELETE FROM deliveries; DELETE FROM portfolio_items;
DELETE FROM service_providers; DELETE FROM service_offers; DELETE FROM services;
DELETE FROM offer_comments; DELETE FROM offers; DELETE FROM seeker_needs; DELETE FROM user_skills;
DELETE FROM profiles; DELETE FROM sessions; DELETE FROM otp_codes; DELETE FROM user_roles; DELETE FROM users;
DELETE FROM role_profiles; DELETE FROM skill_domains; DELETE FROM skills; DELETE FROM domains; DELETE FROM industries;
