# Bridge: Phased implementation plan

> Use this file to **resume development at any time without losing context**. It records what is done, what is
> next, and every decision taken along the way (decisions are detailed in [DECISIONS.md](DECISIONS.md)).
> Feature IDs refer to [FEATURES.md](FEATURES.md), the source of truth. Code locations are in [ARCHITECTURE.md](ARCHITECTURE.md).

## ▶ Resume here

**Branches (ADR-016, ADR-033):** you should be on `main`; production always runs `main` (owner, 2026-12-23). Work,
push and `pnpm deploy` from `main`. `version3_chapters` is retired (level with `main` at `7e0855d`). v2 is frozen as
branch `version2_donor_recipient` and tag `v2.0-donor-recipient` (`3932ff4`).
**Current phase:** Version 3, Chapters. V3.0 to V3.6 are built (platform, chapters core, leads and proposals with
service tagging, forum, help requests, referrals, recognition). The web side of v3 is complete; mobile is next. Phase 1 v2 slices 1.1–1.5b are done; 1.6–1.12 still apply to v3.
**Owner decision 2026-11-28:** build now, in parallel with the group review (V3.G). Fold group feedback into
FEATURES.md as it arrives. The forum is ready to show the group; its provisional rules (ADR-022) are listed under
Open questions.
**Launched 2026-12-23 (Session 22):** real users sign up; sample data shows only inside Help; the owner is super admin.
**Next task:** owner's go-ahead on the group feedback (V3.F: terms, simple structure, privacy, case stages); set up real
chapters (then invite the three members of hidden sample chapters); then H5 owner screen for Help usage
and the B9 pre-launch items (auth rate-limit rule). Mobile (V3.7) is on hold (owner, 2026-11-28). GitHub pushes go over
SSH. Never run seed packs or `wipe.sql` against production now that real users exist. Run `pnpm smoke` (with
`pnpm dev`) as well as `pnpm verify` before and after; release by DEPLOYMENT.md B13.
**Live:** production runs v3 (`version3_chapters`, launch release 2026-12-23, see Session 22) with migrations 0001–0011
and sample packs 1–9 kept for Help (`SAMPLE_DATA = "help-only"`); demo login off; the weekly digest Cron Trigger is
registered. Local has the same migrations and sample data, shown (`SAMPLE_DATA=visible`). Email sends through the Bridge
Gmail. Rollback and restore bookmark: DEPLOYMENT.md B13.
**Production:** runs the 2026-11-20 build until the flowchart release is deployed with DEPLOYMENT.md B11 (migration 0002 + seed pack 3 + `pnpm deploy`).
**Live:** https://bridge.jameel-outskill.workers.dev (Cloudflare account of the owner, D1 `bridge-db` in APAC, sample data loaded).
**Temporary:** demo login (T6) is ON in production, so sample accounts sign in with one click. Turn it off before real users (DEPLOYMENT.md B7a).
**Blocked on the owner:** real-address sign-in needs the `SMTP_PASS` secret (Gmail App Password, DEPLOYMENT.md B4a). `SMTP_USER` and `DEMO_INBOX` are already set.

### How to resume (human or AI session)

1. Read this section, then the latest entry in the [Session log](#session-log).
2. `pnpm install` → `pnpm db:reset:local` → `pnpm dev` → open http://127.0.0.1:8787. Sign in with `admin@bridge.example`;
   the OTP is shown on screen in development.
3. `pnpm verify` must pass before you start and before you stop.
4. Pick the next unchecked task below. When behaviour changes, update FEATURES.md (status, flows, changelog),
   ARCHITECTURE.md (routes, tables) and add `@feature` tags. `pnpm check:trace` tells you what you missed.
5. Before you stop: tick tasks, move "Resume here" and append a Session log entry with decisions and open questions.

---

## Phase 0: Foundation ✅

Exit criteria (met): the monorepo builds, the local Worker serves the API and web, D1 is seeded, and docs are linked by `check:trace`.

- [x] 0.1 pnpm monorepo, shared TS config. Features: (infra)
- [x] 0.2 `@bridge/shared`: constants, types, zod schemas, flows, matching, API client, tests. Features: FL1 FL2 FL3 FL4 M1 M3
- [x] 0.3 D1 schema `0001_init.sql` for the whole MVP domain. Features: C1 C2
- [x] 0.4 Sample data `seed/seed.sql` (3 industries, 23 users, 18 offers, 11 services). Features: A18 C4
- [x] 0.5 Worker skeleton: Hono, sessions, CORS, errors, static assets + SPA fallback.
- [x] 0.6 Web app skeleton (Vite, React Router, TanStack Query, Tailwind 4).
- [x] 0.7 Mobile app skeleton (Expo SDK 58, expo-router, secure token storage).
- [x] 0.8 Docs: FEATURES, ARCHITECTURE, IMPLEMENTATION_PLAN, DECISIONS, CLAUDE.md; `scripts/check-traceability.mjs`.

## Phase 1: MVP, IT coordinated loop (in progress)

Exit criteria (from FEATURES): 50 providers, 500 seekers, 20 services and 25 verified outcomes in IT, on the
Cloudflare free tier.

- [x] 1.1 Email OTP auth, onboarding, roles. Features: P1 S1
- [x] 1.2 Taxonomy + catalogue browse/search, web and mobile. Features: C1 C2 C4 S5
- [x] 1.3 Seeker journey (web): intake, explained recommendations, enroll/apply, journey, outcome reporting. Features: S2 S6 S7 S8 S13 M1 M3
- [x] 1.4 Provider (web): offers, submit, co-design thread, approve/send back services. Features: P3 P4 P5 P8
- [x] 1.5 Coordinator console (web): inbox, transitions, service builder, publish, triage, matches + recommend, enrollments, outcome verification, summary. Features: A1 A2 A3 A6 A7 A8 A9 A11 A14 A17
- [x] 1.5a Confluence-style UI on web and mobile. Features: U1
- [x] 1.5b Align to the marketplace flowchart: landing "Who are you?", donor page (profile, offerings with cost, company listings incl. franchises), recipient page (personal details, portfolio, short/long-term needs), facilitator finalize into training batches and projects with timelines. Features: P14 P15 S16 S17 A19 U6 FL5
- [ ] 1.6 Mobile recipient parity: intake form per horizon, portfolio, outcome report, pull-to-refresh, empty states. Features: S2 S13 S16 S17
- [ ] 1.7 API integration tests with `@cloudflare/vitest-pool-workers` (auth, each flow, permissions); add to `pnpm verify`.
- [ ] 1.8 Launch hardening: rate-limit rule on `/api/auth/*`, profile edit UI, privacy controls, conduct/report, anti-exploitation checks on gigs. Features: P2 S15 T3 T4 T5
- [ ] 1.9 Email notifications on key transitions (recommended, accepted/waitlisted, service published, outcome verified). Features: A15 N1 N2
- [ ] 1.10 Delivery basics: provider applicant review + shortlist, provider records outcomes, coordinator chat request, simple session list. Features: P7 P10 A10 S9 S11 A13
- [ ] 1.11 (mostly done: D1 created and migrated, seed loaded, OTP_PEPPER set, Worker deployed; remaining: Resend key, first admin, EAS build) First deploy: `wrangler d1 create`, migrate, secrets, `pnpm deploy`; EAS preview build pointing at the Worker. (Needs the owner's accounts.)
- [ ] 1.12 Provider verification v1 (work-email domain check) and badge. Features: P1 T1

## Version 3: Chapters (branch `version3_chapters`)

Input: the 2026-11-28 chapters discussion. Design: FEATURES.md (PL, CH, RF, RC, FL6–FL8), ARCHITECTURE.md §14–15,
ADR-016 to ADR-021. Every migration is expand-only, so v2 can be redeployed at any point.
Exit criteria: three pilot chapters live (for example Embedded, Software sales, HR) with leads, at least one help
request triaged and resolved, one referral taken from request to `referred`, and v2 redeployed and rolled forward
again on the same database without errors.

- [x] V3.P Planning: branches and tag, FEATURES (PL1–PL2, CH1–CH14, RF1–RF6, RC1–RC3, FL6–FL8), ADR-016 to ADR-021, ARCHITECTURE §14–15, DEPLOYMENT B12, CLAUDE.md rules, `check:trace` prefixes. Features: PL1 PL2
- [ ] V3.G (owner) Share the feature list with the group and Zakir; fold feedback into FEATURES.md; settle the open questions below.
- [x] V3.0 Platform groundwork: build stamp in `pnpm deploy` and `/api/health`; `packages/shared/src/modules/` registry; `lib/modules.ts` + `MODULES` var; `GET /api/meta`; web nav from `/api/meta`; test locally that a v2 checkout runs on a v3-migrated database and that `migrations apply` from v2 ignores newer rows. Features: PL1 PL2
- [x] V3.1 Chapters core: migration `0003_chapters.sql` (chapters, chapter_domains, chapter_members, chapter_services, principles, principle_acceptances); FL6 in `flows.ts` + new actors in `resolve()`; directory and chapter pages; join / leave; onboarding auto-join; principles acceptance; seed pack 4 (fictional chapters, leads, members). Features: CH1 CH2 CH5 FL6
- [x] V3.2 Leads and proposals: propose a chapter, facilitator approval queue (built on `/chapters`, not `/facilitate`), roles and focus, contact matrix with opt-in contact; services tagged to chapters in the builder and on the service page, catalogue filter by chapter. Features: CH3 CH4 CH10
- [x] V3.3 Forum: posts and replies, kinds, anonymous handling in every response, cursor paging, report / hide, suggested service on a reply with one-click apply. Features: CH6 CH7 CH9 CH13
- [x] V3.4 Help requests: FL8, triage panel queue, problem types, assignment, lead dashboard (help desk). Features: CH8 CH11 FL8
- [x] V3.5 Referrals: companies + workplace on profile, request form, routing across chapters, inbox, forward by one-time invite link (ADR-024), "needs a connector" queue, FL7, hire → FL4 outcome. Features: RF1 RF2 RF3 RF4 RF5 FL7
- [x] V3.6 Recognition: points ledger and rules, awards on events, leaderboards, pay-it-forward invite on verified outcomes. Features: RC1 RC2 RC3
- [ ] V3.7 Mobile chapters: feed, post, help and referral requests; tabs from `/api/meta`. Features: CH14 PL2
- [x] V3.8 Weekly lead digest by Cron Trigger and email (ADR-029). Features: CH11 N1
- [x] V3.9 Job-search playbook (ADR-027), suggested referrers (ADR-028). Features: CH12 RF6
- [ ] V3.H Help assistant (owner, 2026-11-28; mobile on hold until done): ADR-030, ADR-031. H1–H4 and H7 done; H5 partial; H6 partial.
  - [x] H1 Knowledge base generator `scripts/build-help.mjs` from FEATURES.md, flows.ts, modules and web routes; staleness check in `pnpm verify`; wired into `pnpm build` / `pnpm deploy`. Features: HL2
  - [x] H2 Help module API: index, topic, showcase of sample data (sample accounts only), keyword search. Features: HL2 HL4
  - [x] H3 Web drawer: Help button, Ask with guided questions, Browse tree to the leaf, topic pages with links and showcases. Features: HL1 HL3 HL4
  - [x] H4 Free-text answers: OpenRouter embeddings (build-time topics, ask-time question), gpt-4o-mini grounded answers with citations, cache, per-person and daily limits, keyword fallback. Features: HL5
  - [ ] H5 Usage counts for the owner (counts stored; a screen for the owner still to do). Features: HL6
  - [ ] H6 Owner: create an OpenRouter key, set `OPENROUTER_API_KEY` (secret, and `.dev.vars` for local builds), set a spending limit on OpenRouter. Secret set in production; `.dev.vars` not yet saved locally (no vectors yet).
  - [x] H7 Sample data only inside Help (owner decision, ADR-031, ADR-032): `SAMPLE_DATA = "help-only"` hides sample-owned rows from live lists, pages, counts, queues, matches and referral routes; demo login off; `DEMO_INBOX` removed. Released at the launch, 2026-12-23. Features: HL4 T6
  - [x] H9 People directory and recipient triage fix (owner, after the launch): Facilitator console → People; triage lists anyone with needs or an open application. Features: A21 A7
  - [x] H8 Platform team (launch): super admins appoint super admins and facilitators (Facilitator console → Team); first real super admin granted on production. Features: A20
- [ ] V3.10 Release: API tests for FL6–FL8 and anonymity, deploy v3 per DEPLOYMENT.md B12, verify v2 rollback and roll forward, merge `version3_chapters` into `main`.

## Phase 2: Scale and intelligence

- [ ] 2.1 Gap analysis + skill self-assessment. Features: S3 S4
- [ ] 2.2 Learned ranking, reverse matching, unmet-demand report. Features: M2 M4 M5 A5
- [ ] 2.3 Programs and journey plans. Features: A4 A12
- [ ] 2.4 Two-way blind ratings, impact dashboard, recognition. Features: T2 P11 P12
- [ ] 2.5 Community: stories, cohort circles, peer circles (the forum moved to V3 as CH6). Features: CM1 CM4 S12
- [ ] 2.6 Portfolio + certificates, pay-it-forward invite. Features: S10 S14
- [ ] 2.7 Calendar + progress views; R2 for materials. Features: P6 P9
- [ ] 2.8 Dynamic forms from industry config; configuration UI. Features: C3 A18
- [ ] 2.9 KPI reporting (placement rate, time to outcome, earnings). Features: K1 A17
- [ ] 2.10 Mobile provider basics; WhatsApp/SMS. Features: N2

## Phase 3: Multi-industry and ecosystem

- [ ] 3.1 Civil and Manufacturing go live via the new-industry checklist. Features: C5
- [ ] 3.2 Organisation accounts. Features: P13
- [ ] 3.3 Events, partnerships, regional languages. Features: CM3

---

## Decisions taken along the way

The summary is below; full reasoning is in [DECISIONS.md](DECISIONS.md).

- One Worker serves API and web; static assets are free (ADR-002).
- Email OTP, no passwords, to fit the 10 ms CPU budget (ADR-004).
- Flows are data in `flows.ts`; one transition endpoint; UIs render `nextStates` (ADR-006).
- FL1 gained a `draft` state and FL2 an explicit `approved` state, so provider sign-off is a recorded step (FEATURES changelog 2026-11-20).
- Mobile is seeker-focused; provider and admin work stay on web (ADR-007).
- Confluence-style design with Bridge's own branding (ADR-008).
- The agreed flowchart drives the structure; UI says Donor / Recipient / Facilitator while codes stay provider / seeker / admin; batches and projects are one `deliveries` entity with flow FL5 (ADR-015).
- pnpm isolated installs, build scripts allowed for esbuild/workerd (ADR-010).
- v2 and v3 are branches deploying to one Worker and one D1; migrations are expand-only so either can be live (ADR-016).
- New capabilities are switchable modules announced by `/api/meta` (ADR-017).
- Chapters overlay industries; chapter roles live on the membership, not in `user_roles` (ADR-018).
- Chapter, referral and help-request lifecycles are flows FL6–FL8 with per-entity actors (ADR-019).
- Anonymous posts and workplace data are hidden by default (ADR-020); recognition is a points ledger (ADR-021).
- The forum is members-only and moderation is `hidden_at`, not a flow (ADR-022, provisional).
- Help requests are `help` posts with FL8; triage has its own endpoint; the team gets a help desk (ADR-023).
- Referrals are a module; workplaces are private; forwarding is by one-time link, no email to non-members (ADR-024, provisional).
- Recognition: point rules as data, one award hook after flow moves, members-only people boards (ADR-025, provisional).

## V3.F Group website feedback (2026-12-23, not built yet)

From the group's website review, after the launch. The group said these will be refined once members have gone
through the site, so they wait for the owner's go-ahead. Bridge branding stays (no organisation names in the app).

- [x] F1 Remove courses and old data: done by H7 (sample data only inside Help; ADR-031, ADR-032).
- [x] F2 Terminology (done 2026-12-23, ADR-034; Mentors wait for F3): "Donor" → **Opportunity Provider** (jobs, internships, training, space); "Recipient" / "Seeker" →
  **Job Seeker** or **Learner**; people offering guidance listed as **Mentors**. UI labels live in `ROLE_LABELS`
  (ADR-015), so role codes, routes and data stay; Help, emails and FEATURES wording follow.
- [x] F3 Simple structure (done 2026-12-23, ADR-035; U7 U8 U9 S18 S19): Home with three choices ("I need help", "I can help", "Find a mentor"); About; Services
  (counselling, training, internships, mentorship); Careers and Opportunities (verified listings); Mentor Directory (by
  domain); Register / Contact; Privacy and Terms. Hide advanced pages behind these.
- [ ] F4 Privacy by default: collect the minimum, consent before saving, personal details visible only to facilitators
  (already true for contact details: CH3, ADR-020; A21 shows them to facilitators only). Partly done with F3: Privacy and
  Terms pages, consent on the contact form. Still to do: consent at registration and before saving needs and profile.
- [ ] F5 Simple case tracking: each person's case moves new → contacted → connected → placed (a new flow, FL9, in
  flows.ts and FEATURES; shown in People, A21).
- [ ] F6 Members review the site and send inputs (group action, not a build task).

## Open questions (owner to decide)

From the 2026-11-28 chapters discussion (to settle in V3.G):
- Which chapters launch first, and who leads each? Are the first chapters created by facilitators directly?
- Who approves new chapters: any facilitator of the industry, or only the super admin?
- Anonymous posts: should chapter leads and the triage panel see the author (built this way, ADR-022), or only facilitators?
- Can non-members read a chapter's forum? Built as members-only, showing only the post count (ADR-022).
- Wording of the core principles (CH5), and who signs it off.
- Promotion posts and paid offerings: allowed in every chapter? Built as labelled, one per person per chapter a week (ADR-022).
- Referral routing: may Bridge email a member's colleague who is not on Bridge (RF3 forward), and with what consent text? Built
  for now as a one-time link the member sends themselves (ADR-024).
- What earns points and how much, and whether people boards are public. Built: the five rules in ADR-025; people
  boards members-only, chapter ranking public.
- How the triage panel is chosen (lead picks, or volunteers).

From FEATURES.md:
- Funding model.
- Paid premium services, or volunteer-only?
- Who the Admins are at launch.
- First geography.
- Escrow for freelance payments.
- Outcome-verification depth.
- Build vs integrate LMS / meeting tools.

Technical:
- Production domain and email sender (needed for Resend).
- Whether to keep `*.workers.dev` for launch.

---

## Session log

### 2026-11-20: Session 1 (Phase 0 + Phase 1 slices 1.1–1.5a)

- Built the monorepo, shared package, D1 schema and seed, the Worker API (auth, me, catalogue, offers, flows, admin),
  the web app (all MVP pages) and the mobile app (catalogue, service, login, journey, account).
- A laptop restart interrupted `pnpm install`. The re-run hit pnpm 12's build-script approval (fixed with
  `allowBuilds`) and pnpm 12 ignoring `.npmrc` (kept isolated installs, ADR-010).
- Mid-session the owner asked for a Confluence look and feel. Applied it to both apps (U1, ADR-008).
- Expo SDK 58 API differences found: `Stack` comes from `expo-router/stack`, and `Link` from `expo-router/link`.
  The mobile code uses `router.push`.
- **Verified:**
  - `pnpm verify` passes: typecheck on all 4 packages, 7 shared unit tests, traceability.
  - The web production build succeeds.
  - Local Worker smoke test passed: OTP sign-in; recommendations with reasons; triage order; admin recommend →
    seeker apply → admin accept. The seeker accept attempt got 403. The illegal `pending_approval → published` got 403.
    Provider approve → admin publish succeeded. A non-admin on an admin route got 403.
  - Web UI checked in Chrome: home, sign-in and coordinator console (overview and seekers with matches), no console errors.
- **Not verified:**
  - The mobile app has not been run on a device or simulator; it is only typechecked.
  - Nothing is deployed to Cloudflare yet.

### 2026-11-20: Session 2 (theme colours, deployment guide, GitHub, Cloudflare)

- **U2 palette.** Took the theme colours from the partner (MFIRD) logo palette: ocean blue `#0273BE` brand, sun gold
  `#E8BD51` and sunset `#C58540` accents, cream `#FDF6CC`. The logo itself is not used anywhere, as the owner asked.
  The colours were sampled from the image file. Applied to web tokens, favicon, header accent strip, note panels,
  mobile theme and app.json.
- **DEPLOYMENT.md.** Added a step-by-step guide covering local, Cloudflare production, EAS mobile, optional GitHub
  Actions deploy and troubleshooting.
- **Repo.** Created the git repo (author `jameel-learner`). Removed the nested `apps/mobile/.git` left by the Expo
  generator. Git-ignored `.claude/`. Added `.gitattributes` with LF line endings.
- **Verified:** `pnpm verify` passes and the web app renders with the new palette (checked in Chrome).
- **Cloudflare (owner's account):** created D1 `bridge-db` (`791b1af2-…`, APAC), applied migration 0001,
  loaded the seed, set the `OTP_PEPPER` secret and deployed to https://bridge.jameel-outskill.workers.dev.
  Verified live: health, catalogue (8 IT services) and SPA routes. OTP request correctly returns `email_unconfigured`
  until `RESEND_API_KEY` is set.
- **GitHub:** pushed `main` to https://github.com/jameel-learner/marketplace.

### 2026-11-20: Session 3 (scenario data, Muslim names, Gmail sign-in email)

- **Sample data pack 2** (`seed/seed-2-scenarios.sql`): GenAI training and app builds, Embedded / IoT, Cybersecurity
  and QA Guardrails. Adds 2 domains, 18 skills, 10 role profiles, 18 users, 21 offers, 16 services, 18 enrollments
  and 6 outcomes. Every FL1 and FL3 state is now present, including rejected, dropped and waitlisted.
- **Names:** every sample person now has a Muslim name, in the seeds, web and mobile sign-in screens, docs and tests.
  The two companies were renamed to Noor Analytics and Al-Barakah Components.
- **Email (N1, ADR-011):** added a Gmail SMTP driver over `cloudflare:sockets`. Sample-account codes are routed to
  `DEMO_INBOX`. Clicking a sample account on the Sign in page now sends its code immediately and says where it went.
- **Reloaded data:** local (`db:reset:local`) and Cloudflare (`db:reseed:remote`, after confirming 0 non-sample
  users). Both now hold 41 users, 27 services, 39 offers, 30 enrollments and 10 outcomes.
- **Cloudflare secrets set:** `DEMO_INBOX` and `SMTP_USER` (the owner's Gmail). **`SMTP_PASS` is still missing**: it is a
  Gmail App Password only the owner can create (DEPLOYMENT.md B4a). Until it is set, production sign-in returns
  `email_unconfigured`.
- **Verified locally** against a fake SMTP server: SMTP exchange, demo routing for `admin@bridge.example`, sign-in
  with the emailed code, and no redirect for a non-sample address. GenAI matches for Bilal rank GenAI services with
  reasons. **Not verified:** a real Gmail send (needs `SMTP_PASS`).
- **Privacy fix:** removed the owner's email, which had been written into this file in session 2. The repo is public,
  so it remains in git history (commits 71de705..5cd90c6) unless history is rewritten.

### 2026-11-20: Session 4 (temporary demo login, T6)

- At the owner's request, added one-click sign-in for sample accounts with no code, locally and in production, so
  each dashboard can be explored while sign-in is reworked later.
  - `GET /api/auth/config` and `POST /api/auth/demo-login`.
  - Web and mobile sign-in screens use them.
  - Behind `DEMO_LOGIN = "on"` in `wrangler.jsonc`.
  - Refused for real addresses and super admins; each use is logged to `audit_log` (flow `auth`).
- **Verified locally:**
  - A coordinator, a seeker and a provider+seeker each got a token or cookie; Bilal's journey loaded.
  - Refusals returned the right errors: super admin 403, real address 403, unknown sample 404.
  - Clicking Bilal on the Sign in page lands on his journey.
- **Follow-up (when the sign-in module is reworked):** set `DEMO_LOGIN` to `"off"` (or delete T6), add `SMTP_PASS`,
  and test a real Gmail send. Tracked in the open item below.

### 2026-11-20: Session 5 (showcase UI: dark mode, motion, interactive cards)

- **U3 light/dark mode:** CSS-variable tokens with a top-bar toggle that follows the OS until chosen, and no flash.
- **U4 showcase UI:**
  - Animated gradient hero with live count-up stats (new public `/api/stats`).
  - Six track tiles with live counts (new `TRACKS` in shared; `?track=` filter on services).
  - Interactive service cards: lift, cursor spotlight, type hue and icon, seat bar, cost pill.
  - Fit-score rings on recommendations and the matching board.
  - Count-up KPI tiles, and a workflow-pipeline view on the coordinator overview (FL1–FL4 counts per state).
  - Staggered entrances, page transitions and shimmer skeletons.
- **U5:** Ctrl/⌘+K command palette with live service search.
- **Palette:** validated with the dataviz skill's script in both modes (all checks pass; relief rule applied in light).
- **Bug found and fixed in review:** custom component classes outranked Tailwind utilities (filters stretched full
  width). Moved them into `@layer components`.
- **Verified in Chrome (local):** home (light and dark), services track page with card hover, Bilal's journey with
  rings, command palette search, coordinator overview with pipelines (dark and light). No console errors checked
  this session. Mobile is unchanged: it already follows the OS theme.

### 2026-11-25: Session 6 (aligned to the marketplace flowchart)

- **Input:** the team's finalised flowchart (landing "Who are you?" → donor / recipient pages → facilitators → training
  batches and projects, each with a timeline). Recorded in FEATURES.md §1 and ADR-015.
- **Schema:** migration `0002_flowchart.sql` (additive): offer cost and company, profile organisation, need horizon,
  `portfolio_items`, `deliveries` + `delivery_milestones`, `enrollments.delivery_id`.
- **Shared:** `ROLE_LABELS`, `OFFERING_TYPES` / `LISTING_TYPES`, `franchise` type, cost models per family,
  need horizons, a "Start my own business" goal, portfolio kinds, flow **FL5** (`DELIVERY_FLOW`). 14 unit tests.
- **API:** portfolio CRUD, needs per horizon, merged matching with a `horizon` per match, offer family/cost validation,
  `/deliveries/mine`, milestone toggle, facilitator finalize endpoints, FL5 in the generic transition endpoint,
  triage fixed to one row per recipient, report gains the FL5 pipeline and `awaitingFinalize`, public stats gain
  offerings / listings / batches / projects.
- **Web:** new pages `/donor`, `/recipient`, `/facilitate` (old URLs redirect); landing choice carried through sign-in
  and onboarding; live flowchart on the home page; shared timeline card (`components/Delivery.tsx`).
- **Mobile:** tab renamed "Recipient"; shows both needs, matches with horizon, batches and projects with progress.
- **Data:** `seed-3-flowchart.sql` (additive): costs and companies, 3 franchises (2 live), 7 long-term needs,
  11 portfolio items, 13 batches/projects with 46 milestones.
- **Bug caught in testing:** the ISO-date regex lost its backslashes when written by a script, so every timeline was
  refused. Fixed and covered by a new unit test.
- **Verified:** `pnpm verify` (typecheck all packages, 14 tests, traceability: 85 features, 5 flows match). Local API
  smoke test, 22 checks (needs per horizon, portfolio, permissions, family/cost rules, finalize, duplicate placement,
  date validation, FL5 moves, milestone toggle, report, triage). Chrome (local): landing + flowchart, recipient
  sign-in via "Who are you?", recipient page, donor page (listings, project timelines), facilitator overview and
  finalize from the UI, dark mode; no console errors.
- **Not verified:** production (not deployed this session), mobile on a device or EAS build, the edit forms for
  personal details and donor profile (rendered, not submitted), adding a milestone from the UI.
- **Known gaps:** two milestones on the same day draw on top of each other on the timeline; donors cannot yet see a
  recipient's portfolio (A10 shortlist).

### 2026-11-28: Session 7 (version 3 planning: chapters; version branches)

- **Input:** the owner's 2026-11-28 call about chapters (domain circles with leads, a forum, anonymous help requests,
  triage, referrals routed to people at the target company, points and leaderboards, chapter proposals with approval,
  core principles, paid services welcome). The transcripts (`docs/discussion_irfan*.txt`) are **not committed**: they
  name real people and the repo is public. The features they contain are recorded in FEATURES.md.
- **Git:** created branch `version2_donor_recipient` and annotated tag `v2.0-donor-recipient` at `3932ff4` (the pushed
  `main`), and branch `version3_chapters` for v3. `main` unchanged. Nothing pushed yet.
- **Docs:** FEATURES.md gains principle 6, chapter roles, PL1–PL2, CH1–CH14, RF1–RF6, RC1–RC3 and planned flows
  FL6–FL8; CM2 dropped (superseded by CH6). ADR-016 to ADR-021. ARCHITECTURE.md §14 (versions and branches) and §15
  (modules, planned routes and tables). DEPLOYMENT.md B12 (deploy either branch, rollback rules). CLAUDE.md rules
  (expand-only migrations, branches, modules).
- **Tooling:** `check:trace` recognises the PL, CH, RF and RC prefixes and takes flow IDs from `flows.ts` instead of a
  hard-coded FL1–FL5 list.
- **Verified:** `pnpm verify` green before the change (85 features, 5 flows) and after it (113 features: 38 built,
  9 partial, 65 planned, 1 dropped; 5 flows match).
- **Not verified:** that a v2 Worker runs on a v3-migrated database and that `migrations apply` from the v2 branch
  ignores newer rows. Both are designed for, and are the first checks in V3.0.
- **Production:** unchanged (still the 2026-11-20 build; the flowchart release has not been deployed).

### 2026-11-28: Session 8 (v3 build part 1: platform groundwork and chapters core)

- **Owner:** moved the meeting transcripts and notes into `docs/chapters_discussion/` and asked for it to be git-ignored
  (done). Asked to start building now rather than wait for the group review. The meeting summary refined CH3: lead
  contact is visible to all chapter members (public only if opted in).
- **Platform (PL1, PL2):** `scripts/deploy.mjs` stamps `BUILD_BRANCH` / `BUILD_COMMIT` (and a `branch@commit` deploy
  message); `/api/health` reports them; `GET /api/meta`; module registry `packages/shared/src/modules/`;
  `lib/modules.ts` guards module routes with the `MODULES` var (`"chapters"` in `wrangler.jsonc`); web nav from `/meta`.
- **Chapters (CH1–CH5, CH10 read side, FL6):** migration `0003_chapters.sql` (6 new tables, principles draft v1, no
  v2 table touched); FL6 in `flows.ts` with new actors `author` and `lead`; approval makes the proposer the lead;
  module routes for directory, mine, principles, auto-join, proposals, review queue, chapter page, join / leave, roles,
  contact; web `/chapters` and `/chapters/:slug`; onboarding chapter step (domain + principles → auto-join → welcome).
  Seed pack 4; `wipe.sql` clears v3 tables first.
- **Tests:** 8 new unit tests (22 total). `check:trace`: 113 features (45 built, 11 partial), 6 flows match.
- **Verified locally:**
  - Chapters API smoke script, 45 checks, passed twice (the second time on a freshly reset database): privacy of contact
    and member lists, roles (leads cannot appoint leads), principles gate, join / leave / rejoin, auto-join by domain
    and fallback, proposals (duplicate, reserved slug, limit), review scoping (IT facilitator cannot see or approve
    cross-industry), FL6 approve / withdraw / pause / reopen and refusals.
  - **v2 on the v3 database:** a `version2_donor_recipient` worktree pointed at the same local D1 reported "No
    migrations to apply", and the v2 Worker passed 12 checks, including writes by chapter members (enrol, accept with
    audit row, profile edit). `/chapters` and the chapter flow are 404 there.
  - v3 code with `MODULES=none`: `/meta` lists no modules; chapter routes and flow 404; catalogue normal.
  - `pnpm deploy -- --dry-run`: branch and commit injected.
  - Chrome: directory and nav (as an AI chapter lead), chapter page with team, contact, services and members-and-roles,
    new-user sign-up → onboarding chapter step → auto-joined Embedded & IoT with the welcome panel; no console errors.
- **Found while testing:** on Windows, stopping a background `wrangler dev` leaves `workerd` running on the port, so a
  later server silently loses the port to the stale one. Stop the process tree (or check the port) before restarting.
- **Not verified:** production deploy; mobile (no chapters screens yet); the propose form and member-role save were
  exercised through the API, not clicked in the browser.

### 2026-11-28: Session 9 (v3 build part 2: chapter forum)

- **Owner:** pushed `7ea03df` to `version3_chapters` and asked to continue with the forum (V3.3 before finishing V3.2).
- **Decisions (ADR-022, provisional):** the forum is members-only (plus the chapter's facilitators); anonymous authors
  are visible to the author, lead, co-leads, panel and facilitators; moderation is `hidden_at` (not a flow), by leads,
  co-leads and facilitators; generic `content_reports`; promotions one a week per chapter; daily caps 10 posts, 60
  replies, 30 reports; posting needs an active chapter and the current principles.
- **Built:** migration `0004_forum.sql` (posts, post_replies, content_reports); shared `modules/forum.ts` (kinds,
  schemas, cursor, DTOs); API `modules/chapters/forum.ts` and `forum-repo.ts` (feed, post, reply with suggested
  service, report, moderate, reports queue) and a `forum` block on the chapter detail; client methods; web feed on the
  chapter page and `/chapters/:slug/posts/:id`; seed pack 5; `wipe.sql` clears the forum tables first. `posts` added
  to the reserved chapter slugs. CH6, CH7, CH9 Built; CH13 Partial.
- **Tests:** 6 new unit tests (28 total).
- **Verified locally:**
  - Forum API smoke script, 61 checks, on a freshly seeded database: members-only access (signed out, non-member, IT
    facilitator on a cross-industry chapter), anonymity for members vs panel vs author vs facilitator, cursor paging
    and kind filter, validation, promotion limit, reply with service (count, feed order, the reader's enrolment status,
    one-click apply), principles gate for a facilitator, reports (own content refused, duplicates ignored, queue),
    hide / restore / dismiss for posts and replies with visible counts, paused chapter read-only.
  - Chrome (Vite on :5173 against the Worker): lead view of an anonymous post with hide controls; member view shows
    "Anonymous member"; created an anonymous help request through the composer; replied with a suggested mentoring
    service and applied in one click (status became Applied); no console errors.
- **Found while testing:** `pnpm db:reset:local` while `pnpm dev` is running fails with EPERM part-way, after it has
  deleted the local database. Recover with `wrangler d1 migrations apply bridge-db --local` and `pnpm db:seed:local`.
- **Not verified:** production deploy; mobile (CH14); the reports queue and the report form were checked through the
  API, not clicked in the browser.

### 2026-11-28: Session 10 (v3 build part 3: help requests)

- **Owner:** pushed `ffa7df3` and asked to continue with help requests (V3.4).
- **Decisions (ADR-023):** help requests stay forum posts with FL8 columns (migration 0005, nullable only); new actor
  `panel`; facilitators may triage and close too; triage (problem type + a lead or co-lead) has its own endpoint that
  still uses `canTransition` / `recordTransition`; re-assigning while triaged writes an audit row; responses carry
  `help.myActors` so the UI asks `nextStates()`.
- **Built:** FL8 in `flows.ts` and FEATURES (marker `flow:help`); `posts` in the transition table list; help posts
  start `open`; `POST /posts/:id/triage`; FL8 in the generic flow resolver; `GET /chapters/:slug/dashboard`; web help
  panel (status, triage form, buttons from `nextStates()`), help status on feed rows, and the chapter team's help desk;
  seed pack 6. CH8 Built, CH11 Partial, FL8 Built.
- **Tests:** 2 new unit tests (30 total). `check:trace`: 7 flows match.
- **Verified locally:**
  - Help smoke script, 35 checks, on a freshly seeded database: dashboard access and numbers, queue order, assigned to
    me, actors per person, triage refusals (member, non-lead assignee, unknown type, non-help post), triage by the
    panel and by an all-industry facilitator, re-assign, generic endpoint refusing `triaged`, resolve / reopen /
    close rules, a closed request staying closed, new help posts starting `open`.
  - The forum smoke script (61 checks) still passes with the extra sample posts.
  - Chrome: as the AI chapter's panel member, the help desk shows the counts and queue; triaged the anonymous request
    to the co-lead through the form; the panel then sees only "Re-assign"; no console errors.
- **Found while testing:** a sample timestamp later than "now" sorts above fresh activity in the feed; keep seed times
  in the past.
- **Not verified:** production deploy; v2 against migration 0005 was not re-run (0005 only adds nullable columns to
  the v3 `posts` table, which v2 never reads); the author's resolve and reopen buttons were checked through the API,
  not clicked in the browser.

### 2026-11-28: Session 11 (v3 build part 4: referrals)

- **Owner:** pushed `9e2e2f5` and asked to continue with referrals (V3.5).
- **Decisions (ADR-024, provisional):** referrals are their own module (`referrals`, depends on `chapters`);
  workplaces are private and used only for routing; routing happens once at creation (employees who accept requests,
  max 20, plus chapter leads, max 5); the requester sees counts, not names; forwarding and the leads' connector use
  one-time invite links the member sends (Bridge emails no non-member, as the consent wording is open); FL7 with the
  `referrer` actor; `hired` creates an FL4 outcome; limits 5 active, 3 a day, 10 invites a day.
- **Built:** FL7 in `flows.ts` and FEATURES (marker `flow:referral`); migration `0006_referrals.sql` (companies,
  user_workplaces, referral_requests, referral_routes, referral_invites); shared `modules/referrals.ts`; API module
  `modules/referrals/{routes,repo}.ts`; FL7 in the generic flow resolver; `referral_requests` in the transition table
  list; `MODULES: "chapters,referrals"`; web `/referrals` (workplace, ask, requests for you, my requests, needs a
  connector, invite links with copy and WhatsApp) and `/referrals/invite/:token`; the request or "I can refer" on
  referral posts; login keeps a same-site `?next=`; seed pack 7. RF1–RF5 Built, FL7 Built.
- **Tests:** 5 new unit tests (35 total).
- **Verified locally:**
  - Referrals smoke script, 54 checks, on a freshly seeded database: workplace privacy and company matching; who can
    see a request and what (requester sees counts only; routed people see the consented profile); routing to
    employees who accept requests and to chapter leads; consent and chapter checks; daily limit; claim, release,
    refer, interview, hire (outcome reported, credited, in the facilitator queue); decline; volunteer from the post;
    connector list; invite link preview, accept (route, chapter join), one use only, principles for a new user,
    forward by an employee; requester closing a claimed request.
  - Forum (61) and help (35) smoke scripts still pass on a fresh seed.
  - Chrome: as the Embedded lead, "Needs a connector" and an invite link with copy / WhatsApp; signed out, the link
    previews only company, role, chapter and first name; signing in through it returns to the invite; accepting shows
    the full request; no console errors. Fixed after: a lead's request no longer appears twice on the page.
- **Not verified:** production deploy; the ask form and the "I can refer" button in the browser (API only); module
  switch `MODULES=chapters` was checked through the unit test of `parseModules`, not on a running Worker; v2 on
  migration 0006 was not re-run (new tables only).

### 2026-11-28: Session 12 (v3 build part 5: recognition; docs audit)

- **Owner:** pushed `f1f1a7a`, asked to continue with recognition (V3.6) and to keep every relevant document updated so
  everything is traceable.
- **Decisions (ADR-025, provisional):** recognition is a module (needs chapters); five rules as data (helpful reply 5,
  help resolved 10, referral made 10, hired through referral 25, service delivered 5); one award hook after every flow
  move plus "mark helpful"; awards never repeat or reverse; anonymous replies earn off-board; people boards are
  members-only, the chapter ranking is public aggregates; pay-it-forward prompt after a verified outcome.
- **Built:** migration `0007_recognition.sql` (points_ledger, recognition_prompts); shared `modules/recognition.ts`;
  API `modules/recognition/{routes,awards}.ts`; `awardForTransition` in the transition endpoint;
  `POST /posts/:id/replies/:replyId/helpful`; `MODULES: "chapters,referrals,recognition"`; web `/recognition`, "Mark
  helpful" on replies, top helpers on chapter pages; seed pack 8. RC1–RC3 Built, S14 Partial.
- **Fixed while testing:** after a forum action the post page did not refresh when only the post was updated (the
  cache key includes the viewer); every forum action now updates all cached copies of the post.
- **Docs audit (traceability):** ARCHITECTURE §2 (layout), §5 (flow engine now FL1–FL8 with v3 actors, triage
  endpoint, hooks, award hook), §13 (gaps), §14 (seeds, v2 re-check), and §15 rewritten to describe what was built,
  with a planned-to-built route table and data-model differences; README gains versions and modules; FEATURES sample
  data now lists eight packs; the plan's decisions summary gains ADR-022 to ADR-025; CLAUDE.md gains `pnpm smoke`.
  The API smoke suites that back every "N checks" line are now in the repo (`scripts/smoke/`, `pnpm smoke`).
- **Tests:** 3 new unit tests (38 total). `check:trace`: 8 flows match.
- **Verified locally:**
  - `pnpm smoke`: chapters 45, forum 61, help 35, referrals 54, recognition 35, all passing (230 checks), each on a
    freshly reloaded database. Recognition covers: own ledger only; members-only boards (outsider and an IT facilitator
    refused for a cross-industry chapter); anonymous points off the board but in the total; public ranking figures
    (verified outcomes, referrals, help resolved, hours to triage 1.4 and 7); empty month; helpful marking (author only,
    once, not own reply); awards on resolve (once despite reopen), referral and hire (requester earns nothing), and
    enrolment completion (v2 flow); pay-it-forward show, dismiss, become a donor.
  - Chrome: as Asma (verified outcome), the pay-it-forward prompt, points and the AI chapter's top helpers; on her post,
    "Mark helpful" turns into "Helpful" at once (after the fix); no console errors.
- **Not verified:** production deploy; v2 on migrations 0004–0007 (only v3 tables and nullable v3 columns, see
  ARCHITECTURE §14); the public chapter ranking and the month picker were checked through the API, not clicked.

### 2026-11-28: Session 13 (v3 build part 6: services in chapters, CH10)

- **Owner:** pushed `9a7c7bc` and asked to finish V3.2 service tagging.
- **Decision:** tagging lives in the chapters module (`GET / PUT /api/chapters/service-tags/:serviceId`), not in the
  v2 builder API, so v2 code paths and the fallback branch stay untouched; the builder calls it right after creating a
  service. Only facilitators of the service's industry tag (chapter leads do not curate services); choices are active
  chapters of that industry and cross-industry ones; saving replaces active tags and keeps tags on paused chapters.
  The catalogue's `?chapter=` filter is applied only when the chapters module is on. `service-tags` is a reserved slug.
- **Built:** shared `ServiceChapterTagsSchema` / `ServiceChapters`; API tag routes; `chapter` in `listServices` and the
  catalogue route; web `modules/chapters/ServiceChapters.tsx` (service page card and editor, builder picker,
  catalogue filter), chapter page links to its filtered catalogue. CH10 Built; V3.2 done.
- **Tests:** 1 new unit test (39 total); the chapters smoke suite gains 14 CH10 checks (59).
- **Verified locally:** `pnpm smoke chapters` 59/59 (public vs facilitator view, member and lead refused, proposed
  chapter and other-industry service refused, duplicates ignored, catalogue filter in and out, chapter page listing,
  unpublished service hidden). Chrome as the IT facilitator: tagged a service in AI from its page; the catalogue
  filtered by AI shows it; built a draft service from an offer with AI and QA & Testing ticked, and both tags were
  saved; no console errors.
- **Not verified:** production deploy; mobile (no catalogue chapter filter there yet, CH14).

### 2026-11-28: Session 14 (logo, production release prep)

- **Owner:** supplied the Bridge logo (SVG); asked to push, prepare the production deploy of the Cloudflare Worker, and
  to finish all web action items of the chapters enhancement before the mobile build.
- **Built:** `apps/web/public/logo.svg` (as supplied), `logo-dark.svg` (only the wordmark colours changed, for dark
  mode), `logo-mark.svg` (the card, viewBox cropped, no wordmark) used as the header mark, and `favicon.svg`. Sign in
  shows the full logo. Mobile icons are left for V3.7.
- **Release prep (read-only checks, nothing changed in production):** wrangler logged in; production D1 has 0001–0002,
  with 0003–0007 pending; 41 users, all sample; secrets `DEMO_INBOX`, `OTP_PEPPER`, `SMTP_USER` (no `SMTP_PASS`); last
  deploy 2026-11-25. Dry-run deploy: about 1 MB, all three modules on, stamp applied. Checklist with Time Travel
  bookmark, migrations, sample packs, deploy, live checks and rollback written as DEPLOYMENT.md B13.
- **Remaining web items of the chapters enhancement** (for the owner to keep or defer before mobile): CH13 suspending
  users (A16, Partial); CH11 weekly digest (needs email: `SMTP_PASS`, N1); CH12 job-search playbook and RF6 suggested
  referrers (planned as "later", V3.9); V3.G group review of the open questions. PL2 is Partial only because of mobile.
- **Verified locally:** Chrome: logo on Sign in in light and dark mode, header mark; `pnpm build` copies the logo files
  to `dist`; `pnpm verify` green.
- **Not done:** the production release itself (waiting for the owner's go-ahead).

### 2026-11-28: Session 14b (v3 released to production)

- **Owner:** approved the release with sample packs; kept in web scope before mobile: CH11 weekly lead digest, CH13
  suspend users, CH12 playbook and RF6 suggested referrers.
- **Done, by DEPLOYMENT.md B13:** clean tree at `b4ca341`; Time Travel bookmark
  `00000059-00000000-00005131-89df9708823ad0c0a786e210fbdc8e3f`; `db:migrate:remote` applied 0003–0007; packs 4–8 loaded
  in order (no errors); `pnpm deploy` stamped `version3_chapters@b4ca341`, Worker version
  `969376b3-19f2-4163-a353-95af32074897`, https://bridge.jameel-outskill.workers.dev.
- **Verified live:** `/api/health` and `/api/meta` (branch, commit, three modules); chapters list; catalogue filtered by
  the AI chapter (7 services); public chapter ranking (AI first); logo and favicon served; v2 catalogue API. Chrome:
  signed in as a sample chapter lead through `?next=`, chapter page with forum, help desk and team; v2 donor page; no
  console errors; signed out afterwards.
- **Not verified live:** every v3 flow by hand (the smoke suites cover them locally); email (no `SMTP_PASS`).

### 2026-11-28: Session 15 (CH13 forum suspensions; email set-up)

- **Owner:** asked for suspensions; has created a dedicated Gmail account for Bridge and asked for the steps to make
  sign-up and sign-in emails real (answered in chat; DEPLOYMENT.md B4a gains the check and troubleshooting steps; the
  address is not written into the public repo).
- **Decision (ADR-026):** forum suspension, not account suspension: facilitators block writing (posts, referral posts,
  replies, reports, mark helpful) in one chapter or all chapters (all-industry facilitators), 1–365 days or until
  lifted, optional clean-up that hides the member's posts; reading stays; leads do not suspend; facilitators cannot be
  suspended; `users.status` (A16, v2) untouched.
- **Built:** migration `0008_chapter_suspensions.sql`; `activeSuspension()`; `ForumAccess.suspension` and
  `requireNotSuspended()`; routes `GET/POST /chapters/:slug/suspensions`, `POST /chapters/suspensions/:id/lift`;
  chapter detail `forum.canSuspend` / `forum.mySuspension`; post `canSuspend` / `suspended`; referral post blocked when
  suspended; web: notice for the member, "Suspended from writing" list with Lift, "Suspend …" on posts, replies and the
  members list. CH13 Built.
- **Found and fixed:** `seed/wipe.sql` did not clear the new table, so the local reset failed half-way (D1 foreign
  keys) and left stale data; the smoke runner crashed but the failure was easy to miss. Wipe fixed, and the runner now
  stops with "Could not reload the sample data … wipe.sql" and the SQL error.
- **Tests:** 1 new unit test (40 total); forum suite +25 checks (86). `pnpm smoke`: 59 + 86 + 35 + 54 + 35 = 269, all
  passing on fresh data.
- **Verified locally (Chrome):** as the IT facilitator, suspended a member from a Java post (form: reason, length,
  note, clean-up, all chapters); the chapter page lists the suspension with Lift and offers Suspend per member; as the
  member, the forum shows the notice and no "New post", and posts can still be read.
- **Not verified:** production (needs the next release: migration 0008 and deploy, DEPLOYMENT.md B13 steps 2 and 4).

### 2026-11-28: Session 16 (suspensions released; CH12 job-search playbook)

- **Owner:** asked to push and release suspensions, then build the playbook.
- **Released:** `7e57538` pushed; restore bookmark `0000005c-00000000-00005131-58147f038f55801c1bb55f59d5b9e1f9`;
  migration 0008 applied remotely; deployed, Worker version `0ede8199-6f70-408b-b636-d9c8a575d339`; `/api/health` shows
  `7e57538`; the suspensions route answers 401 signed out.
- **Decision (ADR-027, provisional):** every chapter shows a default playbook until its team writes its own (lead,
  co-leads, facilitators; whole-list saves; empty list returns to the default); public to read; up to 12 steps, each
  optionally with a published service; stable step ids so triage can link help requests to a step.
- **Built:** migration `0009_playbooks.sql` (`chapter_playbooks`, `posts.playbook_step_id`); shared
  `modules/playbook.ts` (`DEFAULT_PLAYBOOK`, schema, DTO); API `modules/chapters/playbook.ts` (GET / PUT
  `/chapters/:slug/playbook`); playbook steps on `ForumAccess`; triage accepts `playbookStepId`; `help.playbookStep` on
  posts; web `/chapters/:slug/playbook` (page and editor: reorder, remove, add, services, back to default), playbook card
  on the chapter page, step picker in triage, "Suggested step" on help requests, playbook link in the help composer;
  seed pack 9; `wipe.sql` clears the new table. CH12 Built.
- **Found:** the owner's `pnpm dev` on 8787 stopped serving after a reload (wrangler alive, runtime not listening); left
  alone. Testing used a second Worker on 8790; `pnpm smoke` gained `SMOKE_PORT`, and `chapters.mjs` now takes a base URL
  like the other suites. Restart `pnpm dev` to get 8787 back. (The "runtime crashed" lines seen while testing came from
  stopping servers with a time limit, not from the code.)
- **Tests:** 2 new unit tests (42 total); help suite +14 playbook checks (49). `SMOKE_PORT=8790 pnpm smoke`: 59 + 86 +
  49 + 54 + 35 = 283, all passing on fresh data.
- **Verified locally (Chrome, on 8790):** as the Java lead, the playbook page with services, edit, move a step up, save;
  the help request still links to the same step under its new number; no console errors.
- **Not verified:** production (next release: migration 0009, deploy, optionally `db:seed9:remote`).

### 2026-11-28: Session 17 (playbook released; RF6 suggested referrers)

- **Owner:** asked to push and release the playbook, then build suggested referrers; confirmed the Gmail app password is
  set and sign-in codes are sent and received in production.
- **Push blocked:** `git push` waited on a Git Credential Manager sign-in (GitHub needs the owner to sign in again); the
  hung push was stopped. `b931026` is not on GitHub yet.
- **Released anyway (production does not depend on GitHub):** RF6 work stashed so the tree was clean; bookmark
  `0000005f-00000000-00005131-c06ee24df6fb6174949900a5ace05c9b`; migration 0009; `db:seed9:remote`; deployed `b931026`,
  Worker `1ddb3659-6bf2-4179-97f2-44970bffc902`; live: Java's own playbook (4 steps), default elsewhere (5).
- **Incident, no harm:** the first scripted release piped `git push` into `tail`, so the failed push did not stop the
  chain; it later took a bookmark and ran `db:migrate:remote` (nothing left to apply) and stopped before reloading
  pack 9. Checked production: 9 migrations, one playbook, two linked help requests. DEPLOYMENT.md B13 now warns
  against pipes in release chains.
- **Decision (ADR-028, provisional):** suggestions only for the request's chapter leads and facilitators; candidates from
  the chapter and chapters sharing its domains; score from chapter (3), related chapter (2), shared skills (1 each, max
  3), past referrals (3, no count), donor (1), forum activity this month (1); left out: requester, people already
  reached, and people at the company who switched requests off; "Ask" routes the request as `invited` (20 a day).
- **Built:** shared `AskReferrerSchema`, `SuggestedReferrer`; API `modules/referrals/suggest.ts` and
  `GET /referrals/:id/suggestions`, `POST /referrals/:id/ask`; web "Suggested people to ask" panel on requests a lead can
  act on. RF6 Built. No migration.
- **Tests:** referrals suite +14 checks (68). `SMOKE_PORT=8790 pnpm smoke`: 59 + 86 + 49 + 68 + 35 = 297, all passing.
- **Verified locally (Chrome, 8790):** as the Embedded lead, suggestions on the Volta Drives request (Huda Saleem,
  "Member of Embedded & IoT"); Ask moved it out of "Needs a connector" ("1 by invite or offer"); no console errors.
- **Not verified:** production (needs a deploy of the RF6 commit).

### 2026-11-28: Session 18 (GitHub over SSH; RF6 released; CH11 weekly digest)

- **Owner:** GitHub flagged the account ("cannot authorize a third party application"), so Git Credential Manager could
  not sign in. The owner first offered a personal access token; I did not enter or store it (credentials are the
  owner's to handle) and advised revoking it, since it had been pasted into chat. The owner then added an SSH key and
  pushed `e6cf585` themselves; the remote is now `git@github.com:jameel-learner/marketplace.git` and pushes work here
  without prompts. The flag itself still needs GitHub Support.
- **Released:** `e6cf585` (RF6), bookmark `00000062-00000000-00005131-df818b52e4ebe18a9f8da223f3ffc5cb`, no migration,
  Worker `830fdd9b-fc4e-4b87-86ee-20ba3b9b3398`; suggestions route answers 401 signed out.
- **Decision (ADR-029):** Monday-morning Cron Trigger (hourly 03:30–12:30 UTC), 10 digests per run (free-plan
  connection limit), `digest_log` per person and week for idempotency, no email in a quiet week, opt-out
  (`digest_prefs`, on by default), sample accounts excluded unless `DIGEST_SAMPLES` is on, preview and test email.
- **Built:** migration `0010_digest.sql`; shared `modules/digest.ts` (`digestWeek`, limits, DTOs); API
  `modules/chapters/digest.ts` (`collectDigest`, `renderDigest`, `runWeeklyDigest`, `GET/PUT /chapters/digest`,
  `POST /chapters/digest/test`); `scheduled` handler in `src/index.ts`; `triggers.crons`, `APP_URL`, `DIGEST_SAMPLES` in
  `wrangler.jsonc`; `sendEmail` takes a `demoNote` for redirected sample mail; web "Weekly email digest" card for leads
  (switch, preview, test). `digest` reserved as a chapter slug; `wipe.sql` clears the new tables. CH11 Built; V3.8 and
  V3.9 ticked.
- **Tests:** 2 new unit tests (44 total); new `digest.mjs` suite (13). `SMOKE_PORT=8790 pnpm smoke`: 59 + 86 + 49 + 68 +
  35 + 13 = 310, all passing.
- **Scheduled run, checked by hand (local, no mail secrets so nothing really sent):** with `DIGEST_SAMPLES` on and one
  lead opted out: run 1 processed 10 of 11 leads (the opted-out one skipped), runs 2 and 3 processed none, `digest_log`
  has 10 rows for week 2026-11-23. With production settings (`DIGEST_SAMPLES` off): 0 processed, as every lead is a
  sample account. Local trigger is `/cdn-cgi/local/scheduled` (not `/__scheduled`, which the SPA fallback answers).
- **Verified (Chrome, 8790):** as the AI lead, the digest card, its switch, and the preview text with links; no console
  errors.
- **Not verified:** a real Monday run in production (no real leads yet), and the Cron Trigger in the dashboard (after
  the release).

### 2026-11-28: Session 19 (digest released; local in sync; Help assistant planned)

- **Owner:** release the digest, bring local in sync with production, hold mobile; then build a Help manual that works
  like a chatbot over the platform and its sample data (right-hand drawer, guided questions for every journey, free-text
  questions with OpenRouter and gpt-4o-mini at minimal cost, sample data kept after demo login is off, future features
  included automatically).
- **Released:** `e623ca3`; bookmark `00000063-00000000-00005131-203952475a7784c12b777a40bf07f034`; migration 0010; the
  deploy registered the Cron Trigger `30 3-12 * * 1`; Worker `1aa6e7af-a9b8-4619-9756-0f73bd08a6cc`; digest route 401
  signed out.
- **Local sync, checked:** local and production both have migrations 0001–0010 (last `0010_digest.sql`) and the same
  sample data (chapters 9, posts 12, referral requests 5, points 15, playbooks 1, companies 5); code at `e623ca3` on
  both. Not done: restarting the owner's stuck `pnpm dev` on 8787 (stopping their terminal's processes was declined by
  the permission system; the owner restarts it). Local has no mail secrets on purpose, so local runs never send email.
- **Planned (no code yet):** FEATURES HL1–HL6; ADR-030 (generated knowledge base, guided questions at no AI cost,
  OpenRouter embeddings + gpt-4o-mini for free text, cache, limits, keyword fallback, privacy) and ADR-031 (sample data
  as a read-only showcase; open question: hide samples from live lists once real users arrive); ARCHITECTURE §16;
  plan tasks H1–H6; `HL` prefix in `check:trace`. Checked: OpenRouter has an OpenAI-compatible embeddings endpoint and
  gpt-4o-mini at $0.15 / $0.60 per million tokens.

### 2026-12-23: Session 23 (People directory, recipient fix, group feedback)

- **Owner:** as super admin could not see the real donors and recipients anywhere, or anything to approve.
- **Found (production, statuses only):** no real offering submitted yet (nothing to approve); two recipients were in
  Match recipients with no needs; a Civil account that had re-onboarded as donor only still had 2 needs and an
  application to a sample training (sv-209), so it showed nowhere; three people were members of sample chapters (All
  IT, AI) that H7 hides. There was no list of people in the console at all.
- **Built:** A21 People tab (`/admin/people`, `apps/web/src/pages/People.tsx`); A7 triage now includes anyone with
  active needs or an open application (re-onboarding replaces roles, which is how the Civil account lost the recipient
  role; their roles were left as they chose).
- **Done on production (owner decision):** the application to the hidden sample training was declined
  (`applied → rejected`, written like `recordTransition`: status, `updated_at`, an `admin_note` the person sees, and an
  `audit_log` row with the owner as actor).
- **Feedback:** the group's website review recorded as phase V3.F (F1 done by H7; F2–F5 wait for the owner).
- **Verified:** `pnpm smoke` (9 suites, 377 checks, people 13 new), `samples.mjs` 21/21 in hidden mode, People tab
  and "Needs and matches" checked in Chrome (no console errors).
- **Terminology (F2, owner go-ahead):** Donor → Opportunity provider, Recipient → Job seeker (or learner); landing and
  onboarding choices "I can help" / "I need help" (ADR-034). Labels only: `ROLE_LABELS`, web and mobile strings, five
  API messages, the Help generator's actor names and journeys, FEATURES and ARCHITECTURE §7 outside backticks (changelog
  and ADRs keep the old words). Routes, role codes and data unchanged.
- **Simple site structure (F3, owner go-ahead, ADR-035):** top menu, footer, sidebar for signed-in people only, new home
  with three choices, Services (offerings) and Careers and Opportunities (listings), mentor directory, About, Register or
  contact (migration 0012, consent, emailed to the platform inbox), Privacy, Terms. `site.mjs` 12/12; pages checked in
  Chrome.
- **Button fix (owner):** labels wrapped onto two lines inside fixed-height buttons (+ Add offering, + Add listing).
  The shared `btn` style now keeps labels on one line and never shrinks (`whitespace-nowrap shrink-0`); the offering
  card header wraps on small screens instead. "+ Offer an opportunity" (dropped from the header by the F3 menu change)
  is back for opportunity providers on wide screens. Checked in Chrome.
- **Match blocked (owner, 2026-12-24):** the owner's AI training offering was moved to "converted" with the status
  button, which created no service, so there was nothing to publish or match. Fix: only Build service converts (API
  guard on the offer flow, button hidden). On the owner's request the production offering was put back to "in design"
  (status, `updated_at`, audit row with the owner as actor, only if no service was attached), so Build service can
  create its service. Released `26e578e`. `match.mjs` (23) proves the whole path.
- **Batch model (owner, ADR-036):** services stay open; batches carry in progress and completed and move their
  learners; offering seats are the batch size; providers see applications and the queue and form batches (P16,
  `lib/batches.ts`, `/deliveries` routes, shared `BatchForm`). FL2 changed in flows.ts and FEATURES together.
  `match.mjs` 38/38.
- **One-time services (owner, ADR-037):** Runs setting in the builder (recurring or one-time, defaults by type),
  migration 0013; one-time fills, takes one run, closes when it starts and completes with it. `match.mjs` 50/50.
- **Open:** invite the three members of hidden chapters into real chapters once those exist; F4 consent at registration.

### 2026-12-23: Session 22 (Launch)

- **Owner:** build H7 with the switch on (samples hidden); make the owner's production account super admin, able to
  approve live entries and to appoint more super admins; "today is the launch day".
- **Built:** H7 (`apps/api/src/lib/samples.ts`, `SAMPLE_DATA`): one SQL condition from the sample domains added to the
  catalogue and service pages, matching, offers, deliveries, enrollments, outcomes, seeker triage, public stats, chapter
  directory, pages, auto-join and service tags (hidden chapters hide their forums, playbooks and boards), referral
  routing and suggested referrers. Help: links into sample records marked by the generator (`sample: true`) and dropped
  while hidden; examples shown without links. A hidden chapter keeps its slug (the duplicate check is unfiltered).
  Empty state on the chapter directory. A20 platform team (`/admin/team`, Facilitator console → Team). Production
  refuses sign-in codes for sample addresses when there is no demo inbox. ADR-032.
- **Released:** bookmark `00000110-00000000-0000514a-946bba13ce5c64f1316076cace6a6ff8`, no migration, deploy (`DEMO_LOGIN`
  off, `SAMPLE_DATA` help-only); owner's account granted `super_admin` by one SQL statement (audit-logged; address not
  recorded here); `DEMO_INBOX` secret deleted. Live: chapters and services lists empty of samples, sample pages 404,
  Help examples without links, demo login 404.
- **Verified:** `pnpm smoke` 8 suites, 364 checks (team 20 new; recognition made month-independent: its "5 + 10"
  check failed in December because the sample points are dated November); `samples.mjs` 17/17 against a Worker with
  `SAMPLE_DATA=help-only`; `pnpm verify` green (194 Help topics); hidden-mode pages checked in Chrome.
- **Follow-up (owner):** the Sign in page still listed the sample accounts (clicking them did nothing in production).
  It now lists them only while demo login is on (local dev) and otherwise offers "Open Help"; checked in Chrome on a
  Worker with demo login off.
- **Branches (owner):** `main` fast-forwarded to `version3_chapters` (`3932ff4..5f3d9ec`); v2 stays as branch
  `version2_donor_recipient` and tag `v2.0-donor-recipient`.
- **Not verified:** the owner's own sign-in and the Team tab in production (needs the owner's email code).
- **Follow-up (owner):** the Facilitate tab still showed sample figures: the report summary (A17) and its pipeline
  badges now leave out sample rows, and so do company suggestions in referrals. Overview's 3 donors and 2 recipients are
  real Gmail sign-ups (4 accounts, one both), not samples. Swept every GET the web app calls; no page hard-codes sample
  content. `samples.mjs` 20/20, `pnpm smoke` 8 suites green.
- **Branch (owner):** production always runs `main` (ADR-033). Switched the working copy to `main` and deployed from it:
  bookmark `00000117-00000000-0000514a-88ce9635c2d8614250033f4b937a3116`, no migration, Worker version
  `d256c545-a035-437c-828d-30a235e0fa33`; `/api/health` reports `main` at `7e0855d`. `version3_chapters` retired.
- **Open:** real chapters must be created (all sample chapters are hidden).

### 2026-11-28: Session 21 (Help released)

- **Owner:** approved releasing Help to production.
- **Done:** `OPENROUTER_API_KEY` was now saved in `.dev.vars`, so `pnpm help:build` embedded all 193 topics (`e0ce63c`).
  Release by B13: bookmark `00000064-00000000-00005131-50589a86e11e854d4be7df78e9bc12d7`, migration 0011, deploy.
  Live: `/meta` lists help, index has 193 topics (no vector leak), all 7 example kinds return sample items.
- **Found and fixed:** live written answers fell back to keywords (OpenRouter 400). Hardening (`689935d`, `7b9b9ea`): the
  key is trimmed of spaces and quotes; a failed embedding no longer stops the written answer (keyword retrieval instead);
  OpenRouter's reason and the key's *shape* (length, prefix, odd characters; never the value) are logged. The log showed
  the production secret is **one unusual character long** (a Ctrl+V into `wrangler secret put` on Windows can store a
  control character). The owner re-sets it (DEPLOYMENT.md, Help). Help works meanwhile with keyword answers.
- **Verified locally with the key:** semantic search plus gpt-4o-mini answered "Can a chapter lead pause a member who
  keeps posting spam?" from CH13 with a citation; `pnpm smoke assistant` 34/34 with AI on; `pnpm verify` green. An
  orphaned wrangler from the earlier session held port 8787 with the old settings; stopped it.
- **Then:** the owner re-set the secret by piping it from `.dev.vars` (`pnpm.cmd`, since PowerShell blocks `pnpm.ps1`).
  **Verified live:** "How does a facilitator approve a new chapter proposal?" answered with `source: "ai"`, citing CH4 and
  the chapter workflow; the same question again came from the cache; no errors in `wrangler tail`. Final Worker version `0ab43c2b-caba-4c14-bb3c-c1637d425739`.

### 2026-11-28: Session 20 (Help assistant built)

- **Owner:** closed all terminals and asked to stop any leftover servers (none were running: no node, workerd, esbuild or
  Vite process, no dev port listening); added `OPENROUTER_API_KEY` to production secrets (confirmed by name) and meant to
  add it to `.dev.vars` (not saved yet, so no vectors locally); decided that once real users arrive, sample data stays
  only inside Help (ADR-031, task H7). Asked to build the help assistant.
- **Built:**
  - H1 `scripts/build-help.mjs`: 193 topics from FEATURES.md (areas, 110 features with statuses), flows.ts (8 workflows,
    every step as a leaf with who moves it), ARCHITECTURE §7 (links to screens, sample ids for paths with parameters),
    roles and vision; five journeys grouped by ID prefix and by who a description mentions (ranked by focus), guided
    questions, starters. Writes `apps/api/src/generated/help-index.ts` and `help-vectors.ts` (int8 vectors, embedded
    only for new or changed topics when a key is available). `pnpm help:build`; run by `pnpm build` and `pnpm deploy`;
    `pnpm check:trace` (so `pnpm verify`) fails when the index is older than the docs.
  - H2 module `help` (registry, `MODULES`): `GET /api/help/index`, `/showcase/:kind` (sample accounts only; anonymity kept;
    referral examples without names), `/search`.
  - H4 `POST /api/help/ask`: cache → per-person and daily limits → semantic search (OpenRouter embeddings vs topic
    vectors, blended with keywords) or keyword search → `openai/gpt-4o-mini` grounded in the topics and examples, citing
    `[#topic]` → cache and count tokens; keyword answer without a key, over a limit or on any error. Migration
    `0011_help.sql` (help_answers, help_usage).
  - H3 web: Help button in the header; right drawer (full screen on phones), Ask with five journeys, guided questions and
    free text, Browse tree to the leaf with a filter, topic pages with "Open" links, sample examples and "More about
    this"; `?help=<topic>` deep links; Esc closes.
- **Found and fixed:** clicking a guided question crashed the page: an effect returned `scrollIntoView()`, which is a
  Promise in current browsers, and React treated it as a cleanup function. The lead journey first listed general
  chapter features; journeys are now ranked by how much a feature is about that role.
- **Tests:** new `assistant.mjs` suite (34). `pnpm smoke`: 59 + 86 + 49 + 68 + 35 + 13 + 34 = 344, all passing. The
  runner now retries a reload once (a busy local database) and prints the real error.
- **Verified locally (Chrome, `pnpm dev` on 8787):** Help button, drawer, journeys, guided answer for chapter leads, a
  topic with live sample examples (the Java playbook), Browse tree, `?help=1`; no console errors after the fix.
- **Not verified:** AI answers (no key locally; production has it, so they are checked after the release); semantic
  search (no vectors until the key is in `.dev.vars` and `pnpm help:build` runs).
