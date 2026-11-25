-- Deletes ALL rows (children first) so the seed files can be reloaded.
-- Used by db:reseed:remote. Never run against a database with real users.
DELETE FROM audit_log; DELETE FROM ratings; DELETE FROM outcomes; DELETE FROM enrollments;
DELETE FROM delivery_milestones; DELETE FROM deliveries; DELETE FROM portfolio_items;
DELETE FROM service_providers; DELETE FROM service_offers; DELETE FROM services;
DELETE FROM offer_comments; DELETE FROM offers; DELETE FROM seeker_needs; DELETE FROM user_skills;
DELETE FROM profiles; DELETE FROM sessions; DELETE FROM otp_codes; DELETE FROM user_roles; DELETE FROM users;
DELETE FROM role_profiles; DELETE FROM skill_domains; DELETE FROM skills; DELETE FROM domains; DELETE FROM industries;
