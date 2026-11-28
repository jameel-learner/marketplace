# Bridge: Architecture

> Tracks **how** Bridge is built and where every feature lives. **What** Bridge does is in [FEATURES.md](FEATURES.md),
> the source of truth. **When** each piece is built is in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).
> **Why** choices were made is in [DECISIONS.md](DECISIONS.md).
> Feature IDs (`S7`, `A9`, `FL2`…) connect all four documents and the code (`@feature` tags). `pnpm check:trace` enforces the link.

Last updated: 2026-11-28 (v3 part 1 built: platform groundwork and the chapters core; §14 versions, §15 modules).
Sections 1–13 describe what is built, including the v3 chapters core. §15.2–15.3 still list planned v3 routes and
tables; rows move into §6–§9 as they are built.

## 1. System at a glance

One Cloudflare Worker serves both the web app (static assets) and the JSON API. The mobile app is an Expo
(React Native) app that calls the same API with a bearer token. All three share one TypeScript package that defines
types, validation, flows and the matching engine.

```mermaid
flowchart LR
  subgraph Clients
    W[Web SPA<br/>React + Vite<br/>apps/web]
    M[Mobile app<br/>Expo / React Native<br/>apps/mobile]
  end
  subgraph CF[Cloudflare - free tier]
    A[Static assets<br/>web/dist<br/>free, no Worker run]
    K[Worker 'bridge'<br/>Hono API /api/*<br/>apps/api]
    D[(D1 SQLite<br/>bridge-db)]
  end
  R[Gmail SMTP or Resend<br/>OTP email]
  S[[packages/shared<br/>types, zod schemas,<br/>flows.ts, matching.ts,<br/>api-client]]
  W -- "same origin, cookie" --> A
  W -- "/api/*" --> K
  M -- "HTTPS + Bearer token" --> K
  K --> D
  K --> R
  S -.imported by.-> W & M & K
```

## 2. Repository layout

```
marketplace/                    pnpm workspace (pnpm 12, Node >= 22)
├─ CLAUDE.md                    working rules for AI-assisted sessions (read first)
├─ docs/
│  ├─ FEATURES.md               source of truth: feature IDs, statuses, flow tables
│  ├─ ARCHITECTURE.md           this file
│  ├─ IMPLEMENTATION_PLAN.md    phases, tasks, session log, "resume here"
│  └─ DECISIONS.md              architecture decision records (ADR-001…)
├─ packages/shared/src/
│  ├─ flows.ts                  FL1-FL4 state machines (ONE implementation)
│  ├─ matching.ts               M1/M3 matching engine (pure)
│  ├─ schemas.ts                zod request schemas (API + forms)
│  ├─ types.ts                  API response DTOs
│  ├─ constants.ts              closed vocabularies, default weights
│  ├─ api-client.ts             typed fetch client (web + mobile)
│  └─ shared.test.ts            vitest: flows + matching
├─ apps/api/                    Cloudflare Worker
│  ├─ wrangler.jsonc            Worker + static assets + D1 binding
│  ├─ migrations/0001_init.sql  D1 schema
│  ├─ seed/seed.sql             sample marketplace (core)
│  ├─ seed/seed-2-scenarios.sql GenAI, Embedded, Cyber, QA guardrails pack
│  ├─ seed/wipe.sql             empties all tables (db:reseed:remote)
│  └─ src/
│     ├─ index.ts               app, CORS, session middleware, error handler
│     ├─ env.ts                 bindings + session types
│     ├─ lib/{auth,email,http,repo,transitions}.ts
│     └─ routes/{auth,me,catalogue,offers,flows,admin}.ts
├─ apps/web/                    React 19 + React Router 7 + TanStack Query + Tailwind 4
│  └─ src/{router.tsx,api.ts,components/,pages/}
├─ apps/mobile/                 Expo SDK 58, expo-router (file routes in src/app/)
│  └─ src/{app/,components/,constants/theme.ts,lib/api.ts}
└─ scripts/check-traceability.mjs
```

## 3. Cloudflare free-tier fit

| Resource | Free allowance | How Bridge uses it |
| --- | --- | --- |
| Workers requests | 100,000 / day | Only `/api/*` runs the Worker (`assets.run_worker_first: ["/api/*"]`). Page loads, JS and CSS are static. |
| Workers CPU | 10 ms / request | No password hashing (ADR-004). Sessions are a SHA-256 lookup. Matching is in-memory over at most 100 services. |
| Static assets | Free, unlimited requests | `apps/web/dist`, SPA fallback via `not_found_handling: "single-page-application"`. |
| D1 | 5 GB storage, 5M rows read / day, 100k rows written / day | All data. Indexed by industry and status. List endpoints cap at 100–200 rows. |
| R2 (later) | 10 GB | Offer letters, materials, avatars (Phase 2). |
| Cron Triggers (later) | Included | Nudges, outcome check-ins (N2). |
| Email (external) | Gmail SMTP about 500 / day, or Resend 3,000 / month | OTP emails only. Driver chosen by secrets in `lib/email.ts`; Gmail goes over Cloudflare TCP sockets (`cloudflare:sockets`, port 465 TLS). |

Mobile binaries are built with **EAS** (Expo's free tier), not Cloudflare. `pnpm --filter @bridge/mobile export:web`
also produces a static web build that could be hosted on Cloudflare Pages if ever needed.

## 4. Request lifecycle and auth (P1, S1)

1. `POST /api/auth/otp/request` stores `sha256(email:code:OTP_PEPPER)` with a 10-minute TTL and a 60-second resend
   limit, then emails the code. Drivers: Gmail SMTP (`SMTP_USER` + `SMTP_PASS`) or Resend (`RESEND_API_KEY`).
   In `APP_ENV=development` with no driver, the code is returned as `devCode`.
   **Demo inbox:** an address on a `SEED_EMAIL_DOMAINS` domain (sample accounts) is delivered to the `DEMO_INBOX`
   secret instead, and the response says so (`demo: true`, masked `deliveredTo`). Only the inbox owner can then sign
   in as sample accounts.
2. `POST /api/auth/otp/verify` allows 5 attempts. It creates the user on first sign-in and a 30-day session
   (random 32-byte token, stored hashed).
   - `client: "web"` → `HttpOnly; Secure; SameSite=Lax` cookie `bridge_session`.
   - `client: "mobile"` → token in the body; stored in the keychain via `expo-secure-store`.
3. Middleware on every `/api` request reads `Authorization: Bearer` or the cookie, then loads the user and role grants.
4. Role checks: `requireRole(c, role, industryId?)`. Admin grants are scoped per industry, `super_admin` implies admin
   everywhere, and a grant with industry `*` covers all industries.
5. **Temporary demo login (T6):** with `DEMO_LOGIN=on`, `POST /api/auth/demo-login {email}` issues a session for
   a sample account without a code. It refuses non-sample domains and super admins, and logs each use to `audit_log`
   (`flow = auth`). The sign-in screens read `GET /api/auth/config` to decide whether to offer it.
6. CSRF: the cookie is `SameSite=Lax` and every mutation takes JSON. CORS allows only `ALLOWED_ORIGINS`, with credentials.

## 5. Flow engine (FL1–FL5)

Flows are data in `packages/shared/src/flows.ts`: `states`, `initial` and `transitions` (each with `from`, `to` and
the `actors` allowed).

- **API:** a single endpoint, `POST /api/flows/:flow/:id/transition {to, note}` (`routes/flows.ts`). It works out which
  actors the caller is *for this entity*: owner provider, service provider, the seeker, or admin of the entity's
  industry. Actor codes are internal; the UI calls them Donor (`provider`), Recipient (`seeker`) and Facilitator
  (`admin`) (`ROLE_LABELS`, ADR-015). It then asks `canTransition`, runs guards (seat limit on accept) and calls `recordTransition`.
- **`recordTransition`** (`lib/transitions.ts`) runs `UPDATE … WHERE id = ? AND status = ?`. A changed row gives
  409 `stale_state`. Every move writes an `audit_log` row (actor, flow, from, to, note).
- **UIs** never hard-code buttons. They render `nextStates(flow, status, actor)`.
- **Docs:** FEATURES.md holds the same transition tables. `check:trace` fails if they differ.

### Changing a flow (the "seamless" path)

1. Edit the table in `docs/FEATURES.md` (Flows section) and add a Changelog line.
2. Edit `packages/shared/src/flows.ts` to match.
3. If a new state needs side effects (e.g. timestamps, seat checks), add them in `routes/flows.ts` `resolve()`.
4. If the state is new, add a lozenge tone in `apps/web/src/components/ui.tsx` and `apps/mobile/src/constants/theme.ts`.
5. `pnpm verify`. The flow tests, typecheck and traceability check catch the rest. The UIs pick up new buttons automatically.

## 6. API route map

All routes are under `/api`. Auth: `-` public, `user` any signed-in user, `seeker` / `provider` / `admin` role required.

| Method | Path | Auth | Features | File |
| --- | --- | --- | --- | --- |
| GET | `/health` | - (`branch`, `commit` stamped by `pnpm deploy`) | PL1 | index.ts |
| GET | `/meta` | - (version, branch, commit, enabled modules) | PL2 | index.ts, lib/modules.ts |
| POST | `/auth/otp/request` | - | P1 S1 | routes/auth.ts |
| POST | `/auth/otp/verify` | - | P1 S1 | routes/auth.ts |
| POST | `/auth/logout` | user | P1 S1 | routes/auth.ts |
| GET | `/auth/config` | - | T6 | routes/auth.ts |
| POST | `/auth/demo-login` | - (sample accounts only, `DEMO_LOGIN=on`) | T6 | routes/auth.ts |
| GET | `/me` | - | S1 | routes/me.ts |
| PUT | `/me/onboarding` | user | S1 | routes/me.ts |
| PUT | `/me/profile` | user (name, details; donors add `organisation`) | P2 S8 | routes/me.ts |
| POST | `/me/needs` | seeker (`horizon`: short or long; replaces that horizon's active need) | S2 S17 | routes/me.ts |
| GET | `/me/journey` | user (`needs.short`, `needs.long`, enrollments, outcomes) | S8 S17 | routes/me.ts |
| GET | `/me/recommendations` | user (ranked against both needs; each match carries `horizon`) | S6 S17 M1 M3 | routes/me.ts |
| GET / POST | `/me/portfolio` | user (max 30 items) | S16 | routes/me.ts |
| DELETE | `/me/portfolio/:id` | owner | S16 | routes/me.ts |
| POST | `/me/outcomes` | seeker | S13 FL4 | routes/me.ts |
| GET | `/me/services` | provider | P5 P8 | routes/me.ts |
| GET | `/industries` | - | C1 | routes/catalogue.ts |
| GET | `/industries/:id/taxonomy` | - | C2 C4 | routes/catalogue.ts |
| GET | `/stats` | - (aggregate counts only, incl. offerings, listings, live batches and projects) | U4 U6 | routes/catalogue.ts |
| GET | `/services?industry&type&skill&track&mode&q` | - | S5 U4 | routes/catalogue.ts |
| GET | `/services/:id` | - (unpublished: admin / provider) | S5 | routes/catalogue.ts |
| POST | `/services/:id/enroll` | seeker | S7 FL3 | routes/catalogue.ts |
| GET | `/offers/mine` | provider | P3 | routes/offers.ts |
| POST | `/offers` | provider (`costModel` must suit the family; listings get `company`) | P3 P14 P15 FL1 | routes/offers.ts |
| GET / POST | `/offers/:id/comments` | owner provider or admin | P4 | routes/offers.ts |
| POST | `/flows/:flow/:id/transition` | per flows.ts | FL1–FL5 P5 A2 A6 A11 A14 A19 | routes/flows.ts |
| GET | `/deliveries/mine` | user (recipients: batches they are in, no member names; donors: batches of services they deliver) | A19 S8 P8 | routes/deliveries.ts |
| POST | `/deliveries/:id/milestones/:mid/toggle` | admin of the industry or delivering donor | A19 | routes/deliveries.ts |
| GET | `/admin/offers?status` | admin | A1 | routes/admin.ts |
| GET | `/admin/services?status` | admin | A6 | routes/admin.ts |
| POST | `/admin/services` | admin | A3 | routes/admin.ts |
| GET | `/admin/seekers` | admin | A7 | routes/admin.ts |
| GET | `/admin/seekers/:id/matches` | admin | A8 A9 | routes/admin.ts |
| POST | `/admin/recommendations` | admin | A9 FL3 | routes/admin.ts |
| GET | `/admin/enrollments?status&service&unassigned=1` | admin (`unassigned`: the finalize queue) | A11 A19 | routes/admin.ts |
| GET | `/admin/deliveries?kind` | admin | A19 | routes/admin.ts |
| POST | `/admin/deliveries` | admin (published service; kind from the service type; milestones; enrollments) | A19 FL5 | routes/admin.ts |
| POST | `/admin/deliveries/:id/members` | admin | A19 | routes/admin.ts |
| POST | `/admin/deliveries/:id/milestones` | admin (max 20) | A19 | routes/admin.ts |
| GET | `/admin/outcomes?status` | admin | A14 | routes/admin.ts |
| GET | `/admin/reports/summary` | admin (includes `pipeline`: count per state per flow, and `awaitingFinalize`) | A17 A19 | routes/admin.ts |

**Chapters module** (v3, `apps/api/src/modules/chapters/`; every route answers 404 unless `MODULES` lists `chapters`):

| Method | Path | Auth | Features |
| --- | --- | --- | --- |
| GET | `/chapters?industry` | - (active chapters; with `industry`, that industry's plus cross-industry ones) | CH1 |
| GET | `/chapters/mine` | user | CH2 |
| GET | `/chapters/principles` | - (`acceptedVersion` for the caller) | CH5 |
| POST | `/chapters/principles/accept` | user (`version` must be current) | CH5 |
| POST | `/chapters/auto-join` | user (industry, domain, principles version; joins mapped chapters or the industry's top chapter) | CH2 CH5 |
| POST | `/chapters/proposals` | user (principles version; max 3 open; slug must be free and not reserved) | CH4 FL6 |
| GET | `/chapters/review?status` | admin (their industries; cross-industry needs an all-industry grant) | CH4 FL6 |
| GET | `/chapters/:slug` | - (non-active: proposer, members, facilitators only; contact: members always, public if opted in; member list: leads and facilitators) | CH1 CH3 CH10 |
| POST | `/chapters/:slug/join` | user (`409 principles_required` until the current version is accepted) | CH2 CH5 |
| POST | `/chapters/:slug/leave` | member (a lead must hand over first) | CH2 |
| PUT | `/chapters/:slug/members/:userId` | lead, co-lead or facilitator (only facilitators appoint or change leads) | CH3 |
| PUT | `/chapters/:slug/contact` | lead or facilitator | CH3 |
| GET | `/chapters/:slug/posts?kind&cursor&limit` | member or the chapter's facilitator (`403 members_only` otherwise); 20 a page, max 50; `nextCursor` | CH6 CH7 |
| POST | `/chapters/:slug/posts` | member or facilitator; chapter active; principles current; caps: 10 posts a day, 1 promotion a week per chapter | CH6 CH7 |
| GET | `/chapters/:slug/reports` | lead, co-lead or facilitator (open reports grouped by item) | CH13 |
| GET | `/posts/:id` | as the feed; hidden posts only for moderators and the author; up to 200 replies | CH6 CH7 CH9 |
| POST | `/posts/:id/replies` | as posting; `serviceId` must be a published service; cap 60 a day | CH6 CH9 |
| POST | `/posts/:id/report`, `/posts/:id/replies/:replyId/report` | reader, not the author (reason, note; once per person; cap 30 a day) | CH13 |
| POST | `/posts/:id/moderate`, `/posts/:id/replies/:replyId/moderate` | lead, co-lead or facilitator (`hide`, `restore`, `dismiss`) | CH13 |
| POST | `/posts/:id/triage` | FL8 `open -> triaged` actors (panel, lead, facilitator): `problemType`, `assigneeId` (a lead or co-lead), `note`; re-assigns while triaged | CH8 FL8 |
| POST | `/flows/help/:id/transition` | per FL8 (`resolved`, `closed`, reopen); `triaged` refused with 422 `use_triage` | CH8 FL8 |
| GET | `/chapters/:slug/dashboard` | chapter team (lead, co-lead, panel) or facilitator: help desk counts and queues | CH11 |
| POST | `/flows/chapter/:id/transition` | per FL6 (approval makes the proposer the lead) | FL6 CH4 |

**Referrals module** (v3, `apps/api/src/modules/referrals/`; 404 unless `MODULES` lists `referrals`, which needs `chapters`):

| Method | Path | Auth | Features |
| --- | --- | --- | --- |
| GET / PUT | `/referrals/workplace` | user (own only; `companyName: null` clears) | RF1 |
| GET | `/referrals/companies?q` | user (names only, max 20) | RF1 |
| POST | `/referrals` | user (consent required; chapter must be mine; optional forum post; 5 active, 3 a day); routes at creation | RF2 RF3 |
| GET | `/referrals/mine`, `/referrals/inbox`, `/referrals/connector` | user (my requests; routed to me or taken on by me; leads: open requests that reached nobody at the company) | RF2 RF3 RF4 |
| GET | `/referrals/:id` | requester, routed person, referrer, chapter lead or facilitator (marks my route seen) | RF2 RF3 |
| GET | `/referrals/by-post/:postId` | user (the request if visible, `canVolunteer`, `requestId`) | RF3 |
| POST | `/referrals/:id/decline`, `/referrals/:id/volunteer` | routed person / chapter member from the forum post | RF3 |
| POST | `/referrals/:id/invites` | routed person, referrer or chapter lead (one-time token, shown once, 14 days, 10 a day) | RF3 RF4 |
| GET | `/referrals/invites/:token` | - (company, role, chapter, inviter's first name) | RF4 |
| POST | `/referrals/invites/:token/accept` | user (principles when the request has a chapter; joins it) | RF4 |
| POST | `/flows/referral/:id/transition` | per FL7; `hired` creates an FL4 outcome | FL7 RF5 |

Errors are always `{ "error": { "code", "message" } }`. The codes are `unauthenticated` 401, `forbidden` 403,
`not_found` 404, `invalid` 422, `bad_transition` / `stale_state` / `full` / `already_enrolled` / `not_placeable` /
`not_live` / `closed` / `limit` / `slug_taken` / `principles_required` / `not_member` / `lead_cannot_leave` / `chapter_inactive` /
`post_hidden` / `own_content` / `not_help` / `not_routed` / `not_open` / `own_request` / `own_invite` / `invite_used` 409, `members_only` 403, `use_triage` 422, `too_soon` / `rate_limited` 429
and `email_unconfigured` 503.

## 7. Web routes (apps/web/src/router.tsx)

| Path | Page | Features |
| --- | --- | --- |
The pages follow the marketplace flowchart (FEATURES.md §1, ADR-015).

| Path | Page | Features |
| --- | --- | --- |
| `/` | Landing: "Who are you?" (donor / recipient), the flowchart with live counts, tracks, open services | U4 U6 |
| `/services` | Catalogue, filters in the URL (`?type=…&q=…`); sidebar groups Offerings and Company listings | S5 |
| `/services/:id` | Service page + enroll / apply | S5 S7 |
| `/login?as=donor\|recipient` | Email OTP; the landing choice is carried through | P1 S1 U6 |
| `/onboarding?as=…` | "Who are you?" (donor, recipient or both), name, industry | S1 U6 |
| `/recipient` | Personal details, portfolio, short- and long-term needs, matches, my batches and projects, my services, outcomes | S2 S6 S7 S8 S13 S16 S17 |
| `/donor` | Details and profile, Offerings, Company listings, co-design thread, services to approve, batches and projects I run | P2 P3 P4 P5 P8 P14 P15 |
| `/facilitate` | Overview (flow strip, KPIs, FL1–FL5 pipelines), donor offers and builder, services, match recipients, enrollments, batches and projects (finalize queue, timelines), outcomes | A1–A3 A6–A9 A11 A14 A17 A19 |
| `/chapters` | Chapters directory grouped by industry, my chapters, propose a chapter, facilitator review queue (v3 module) | CH1 CH2 CH4 FL6 |
| `/chapters/:slug` | Chapter page: about, forum (feed, kind filter, new post, help desk for the chapter team, reports queue for moderators), who to go to, lead contact, services, chapters inside, join / leave, members and roles, contact settings; `?welcome=1` after onboarding | CH1 CH2 CH3 CH6 CH10 CH11 CH13 FL6 |
| `/referrals` | My workplace, ask for a referral, requests for me, my requests, needs a connector, invite links (v3 module) | RF1 RF2 RF3 RF4 RF5 FL7 |
| `/referrals/invite/:token` | Invite preview; sign in (returns via `?next=`) and accept | RF4 |
| `/chapters/:slug/posts/:id` | Post with replies, reply with a suggested service and one-click apply, report, hide / restore / dismiss; for help requests: status, triage form, FL8 buttons from `nextStates()`; for referral posts: the request or "I can refer" | CH6 CH7 CH8 CH9 CH13 FL8 RF3 |
| `/journey`, `/provider`, `/admin` | Redirect to `/recipient`, `/donor`, `/facilitate` | — |

Shared pieces: `components/Delivery.tsx` (batch / project card with the timeline), `components/MarketplaceFlow.tsx`
(landing choice and flowchart). v3 module pages live in `src/modules/<id>/`; the nav shows them only when
`/api/meta` lists the module (`useModule`). Onboarding adds a chapter step when the chapters module is on (CH2, CH5).

## 8. Mobile routes (apps/mobile/src/app, expo-router)

| File | Screen | Features |
| --- | --- | --- |
| `(tabs)/index.tsx` | Services catalogue | S5 |
| `(tabs)/journey.tsx` | Recipient page: short- and long-term needs, matches, batches and projects, services, outcomes (tab label "Recipient") | S6 S7 S8 S17 A19 |
| `(tabs)/account.tsx` | Account, sign out | S1 |
| `service/[id].tsx` | Service page + enroll / apply | S5 S7 |
| `login.tsx` (modal) | Email OTP, token saved to the keychain | P1 S1 |

Admin and provider work are web-only by design (ADR-007). Expo SDK 58 notes: `Stack` comes from
`expo-router/stack`, tabs from `expo-router/native-tabs` (native) and `expo-router/ui` (web).

## 9. Data model (D1, migrations/0001_init.sql, 0002_flowchart.sql, 0003_chapters.sql, 0004_forum.sql, 0005_help_requests.sql, 0006_referrals.sql)

| Table | Purpose | Key columns |
| --- | --- | --- |
| industries | Partition and per-industry config (C1) | id, status, config JSON (enabledServiceTypes, matchWeights, intakeFields, extraApprovalSteps) |
| domains, skills, skill_domains, role_profiles | Taxonomy (C2). `skills.industry_id NULL` = cross-industry (C4) | |
| users, user_roles | Identity and role grants; `user_roles.industry_id` scopes admins | role ∈ seeker, provider, admin, super_admin |
| otp_codes, sessions | Auth; only hashes are stored | |
| profiles, user_skills | P2 / S2 profile data, provider rating | organisation (donor's company) |
| seeker_needs | S2 intake; one `active` per user **per horizon** (S17) | horizon (short, long), target_skills JSON, availability JSON |
| portfolio_items | S16 recipient portfolio | kind, title, url |
| offers, offer_comments | FL1 and P4 thread; offerings and company listings (P14, P15) | status, cost_model, cost_note, company |
| services, service_offers, service_providers | FL2; many offers → one service, many providers | status, seats, skills JSON |
| enrollments | FL3; unique (service, seeker) | status, recommended_by, fit_score, delivery_id (A19) |
| deliveries, delivery_milestones | FL5: training batches (offerings) and projects (listings), with a milestone timeline (A19) | kind, starts_on, ends_on, status; milestones: due_on, done_at |
| outcomes | FL4 | kind, amount, status, verified_by |
| ratings | T2 (table only, Phase 2) | |
| audit_log | Every flow transition | flow, entity_id, from_state, to_state |
| chapters (v3) | CH1, FL6; `industry_id NULL` = cross-industry, `parent_id` nests | slug, status, contact_email, contact_whatsapp, contact_public, settings JSON, proposed_by, proposal_note, approved_by |
| chapter_domains (v3) | Domains a chapter serves (CH2 auto-join) | chapter_id, domain_id |
| chapter_members (v3) | Membership and chapter roles (CH2, CH3); never in `user_roles` | role (lead, co_lead, panel, member), focus, status (active, left) |
| chapter_services (v3) | Services listed in chapters (CH10) | chapter_id, service_id |
| principles, principle_acceptances (v3) | CH5; version 1 is a draft inserted by 0003 | version, body; user_id, version, accepted_at |
| posts (v3) | CH6, CH7, CH8; moderation is `hidden_at`, never a status (ADR-022); `status` is FL8 on `help` posts only (ADR-023) | chapter_id, author_id, kind, title, body, anonymous, reply_count (visible), last_activity_at, hidden_at, hidden_by, status, problem_type, assignee_id, triaged_by, triaged_at |
| post_replies (v3) | CH6, CH9 | post_id, author_id, body, anonymous, service_id, helpful_at (RC1, later), hidden_at |
| companies (v3) | RF1 shared company list | name, normalized_key UNIQUE |
| user_workplaces (v3) | RF1; private, routing only | user_id PK, company_id, department, accepts_requests |
| referral_requests (v3) | RF2, FL7 | requester_id, chapter_id, post_id, company_id, role_title, job_url, note, share_profile, status, referrer_id, outcome_id |
| referral_routes (v3) | RF3, RF4 | (request_id, user_id) PK, reason (employee, lead, forwarded, invited, volunteer), forwarded_by, seen_at, response |
| referral_invites (v3) | RF3, RF4 one-time links; only the token's SHA-256 is stored | token_hash UNIQUE, request_id, created_by, reason, expires_at, used_by |
| content_reports (v3) | CH13, reusable by T4; open while `resolution` is NULL | entity_type, entity_id, chapter_id, reporter_id, reason, note, resolution (actioned, dismissed); unique per reporter and item |

Schema changes go in a **new** numbered migration (`0007_…sql` next). Never edit an applied migration, and from 0003
on every migration is expand-only (§14, ADR-016).

## 10. Design system (U1)

Confluence-inspired layout with colours from the partner palette (U2; the partner logo is not used), defined once per platform. Bridge uses its own name and logo, with no Atlassian marks
(ADR-008).

| Token | Value | Use |
| --- | --- | --- |
| brand-700 / brand-800 | `#0273BE` / `#025C98` | Primary buttons, links, selected nav (ocean blue, U2) |
| brand-50 | `#E6F2FA` | Selected sidebar item, info panels |
| sun-400 / sun-100 | `#E8BD51` / `#FDF6CC` | Accent strip under the top bar, space badge, note panels (U2) |
| sunset-500 | `#C58540` | Reserved secondary accent (U2) |
| ink / muted / subtle | `#10304F` / `#3F5670` / `#5F7186` | Text levels (navy, tuned to the blue) |
| line / surface / hover | `#D9E1E8` / `#F5F8FA` / `#EDF2F6` | Borders, sidebar, hover |
| Lozenges | success, inprogress, moved, removed, new, default | Status of every flow state (one shared mapping) |
| Radius | 3 px controls, 6 px cards | |

**Light / dark (U3):** tokens are CSS variables on `:root` and `[data-theme="dark"]`, exposed to Tailwind through
`@theme inline` (`bg-card`, `text-ink`, `border-line`, `bg-primary`…). Components never use raw colours. An inline
script in `index.html` sets the theme before first paint; `src/lib/theme.ts` toggles and remembers it.
Service-type hues `--t-1…--t-8` are the validated categorical palette, in a fixed order, with separate dark steps.

**Motion and interaction (U4, U5):** `src/lib/motion.ts` (count-up, cursor spotlight, stagger) and keyframes in
`index.css` (fade-up, float, shimmer, ring-fill, bar-grow, pop-in). All of it is disabled under
`prefers-reduced-motion`. The command palette is `components/CommandPalette.tsx`. Component classes live in
`@layer components` so utilities such as `w-auto` override them.

The shell is a top bar (logo, primary nav, "+ Create offer", search, avatar), a collapsible left "space" sidebar
(overview, sections, service-type page tree) and page content with breadcrumb → title → byline.
The files are `apps/web/src/index.css`, `components/Layout.tsx`, `components/ui.tsx` and
`apps/mobile/src/constants/theme.ts`.

## 11. Local development

```bash
pnpm install
pnpm db:reset:local        # create local D1, apply migrations, load seed
pnpm dev                   # builds web, runs the Worker on http://127.0.0.1:8787 (API + web)
pnpm dev:web               # optional: Vite HMR on :5173, proxies /api to :8787
pnpm dev:mobile            # Expo; set apps/mobile/.env EXPO_PUBLIC_API_URL (see .env.example)
pnpm verify                # typecheck + tests + traceability
```

## 12. Deploying (Cloudflare free tier)

Full step-by-step guide: [DEPLOYMENT.md](DEPLOYMENT.md). Summary:

```bash
npx wrangler login
npx wrangler d1 create bridge-db              # paste database_id into apps/api/wrangler.jsonc
pnpm --filter @bridge/api db:migrate:remote
pnpm --filter @bridge/api db:seed:remote      # optional: sample data
npx wrangler secret put RESEND_API_KEY        # from resend.com (free tier)
npx wrangler secret put OTP_PEPPER            # any long random string
# set EMAIL_FROM in wrangler.jsonc to a sender on your verified Resend domain
pnpm deploy                                   # builds web + deploys the Worker -> https://bridge.<subdomain>.workers.dev
```

Mobile: set `EXPO_PUBLIC_API_URL` in `apps/mobile/eas.json` to the Worker URL, then
`npx eas-cli@latest build --profile preview`.

## 13. Known gaps and risks

- No automated API integration tests yet. The API flow is covered by a manual smoke script (see the plan's session
  log). Plan item 1.7 adds `@cloudflare/vitest-pool-workers`.
- OTP abuse: per-email resend limit only. Add a Cloudflare rate-limiting rule on `/api/auth/*` before public launch (1.8).
- The `full` seat guard is checked, then written, without a lock. D1 writes are serialized per database, so the race
  is narrow. Revisit if cohorts get large.
- v3: a shared database means a v3 bug that writes bad data also affects v2 after a rollback. Mitigation: D1 Time
  Travel (7 days on the free plan) and expand-only migrations (§14).

## 14. Versions and branches (PL1, ADR-016)

| Ref | Points at | Purpose |
| --- | --- | --- |
| tag `v2.0-donor-recipient` | `3932ff4` | Immutable marker of the v2 release (donor / recipient / facilitator, flowchart) |
| branch `version2_donor_recipient` | starts at `3932ff4` | Fallback line; fixes only |
| branch `version3_chapters` | v2 + chapters work | All v3 development |
| branch `main` | v2 until v3 is accepted | Receives `version3_chapters` by merge when v3 is signed off |

```mermaid
flowchart LR
  V2[version2_donor_recipient] -- pnpm deploy --> W[Worker 'bridge']
  V3[version3_chapters] -- pnpm deploy --> W
  W --> D[(D1 bridge-db<br/>one schema, only moves forward)]
```

**One Worker, one database, either branch.** Code is swapped atomically by `wrangler deploy`. The database is shared, so:

1. **Expand-only migrations** from `0003`: new tables, or new columns that are nullable or defaulted. Never drop,
   rename, or repurpose anything v2 reads, and never add new values to a v2 enum column (`user_roles.role`,
   `services.status`, …). A v2 Worker therefore runs unchanged on a v3 database; v3 tables are simply unused.
2. **Applying migrations:** run `db:migrate:remote` only from the newest branch. Wrangler records applied files in
   `d1_migrations`; a v2 checkout sees nothing to apply and ignores the newer rows (verified locally 2026-11-28:
   "No migrations to apply", and the v2 Worker passed 12 read and write checks on the v3 database).
3. **Build stamp:** `pnpm deploy` passes `--var BUILD_BRANCH:<branch> --var BUILD_COMMIT:<sha>` and a deploy message;
   `GET /api/health` returns `{ ok, env, branch, commit }`. Cloudflare also keeps each deployment in its Versions
   list, so a dashboard rollback is still available.
4. **Clients:** `GET /api/meta` lists enabled modules. The web app is bundled with the Worker so it always matches;
   the mobile app reads `/api/meta` and hides tabs for modules the live Worker does not have.
5. **Seeds:** v3 sample data is an additive pack (`seed-4-chapters.sql`). Reseeding (`wipe.sql`) only from the newest
   branch, because v2's wipe does not know v3 tables and D1 enforces foreign keys.

## 15. Modules and the chapters design (PL2, CH, RF, RC; ADR-017 to ADR-021)

### 15.1 Module layout

```
packages/shared/src/modules/
  index.ts              registry: { id, title, features[], dependsOn[], nav[] } per module
  chapters.ts           CH: schemas, constants (post kinds, problem types, chapter roles), DTOs
  referrals.ts          RF
  recognition.ts        RC: point rules as data
packages/shared/src/flows.ts   FL6-FL8 added here (flows stay in one file, ADR-006)
apps/api/src/
  lib/modules.ts        reads env.MODULES, mounts enabled module routers, serves GET /api/meta
  modules/chapters/{routes,repo}.ts     /api/chapters/*, /api/posts/*
  modules/referrals/{routes,repo}.ts    /api/referrals/*, /api/companies
  modules/recognition/{routes,repo}.ts  /api/recognition/*
  routes/flows.ts       resolve() learns FL6-FL8 and the author / lead / panel / referrer actors
apps/web/src/modules/{chapters,referrals,recognition}/   pages and components
apps/mobile/src/app/(tabs)/chapters.tsx, chapter/[slug].tsx, post/[id].tsx   (CH14)
```

**Built so far:** registry, `lib/modules.ts`, `/meta`, `modules/chapters/{routes,repo,forum,forum-repo}.ts`,
`modules/referrals/{routes,repo}.ts`, web `modules/referrals/ReferralsPage.tsx` and
`modules/chapters/{ChaptersPage,ChapterPage,common}.tsx`. Switching off: any `MODULES` value without `chapters` (for
example `none`; wrangler ignores an empty `--var`).

Module ids: `chapters` (CH1–CH14), `referrals` (RF1–RF6, depends on chapters), `recognition` (RC1–RC3, depends on
chapters). `MODULES` in `wrangler.jsonc` is `""` on v2 and `"chapters,referrals"` on v3 today (`recognition` is added when built).

### 15.2 Planned API routes (built chapter routes are in §6; paths changed while building: `/me/chapters` became
`/chapters/mine`, `/principles/*` became `/chapters/principles*`, `/admin/chapters` became `/chapters/review`)

| Method | Path | Auth | Features |
| --- | --- | --- | --- |
| GET | `/meta` | - | PL2 |
| GET | `/chapters?industry&parent` | - (active chapters only) | CH1 |
| GET | `/chapters/:slug` | - (members, lead contact only if opted in) | CH1 CH3 |
| POST | `/chapters/:slug/join`, `/leave` | user (join requires current principles accepted) | CH2 CH5 |
| GET | `/me/chapters` | user (memberships and roles) | CH2 |
| POST | `/chapters/proposals` | user | CH4 FL6 |
| GET | `/admin/chapters?status` | admin | CH4 FL6 |
| PUT | `/chapters/:slug/members/:userId` | lead or admin (role, focus) | CH3 |
| GET / POST | `/principles/current`, `/principles/accept` | - / user | CH5 |
| GET | `/chapters/:slug/posts?kind&cursor` | member (public preview of titles: open question) | CH6 |
| POST | `/chapters/:slug/posts` | member (`kind`, `anonymous`) | CH6 CH7 CH8 |
| GET / POST | `/posts/:id`, `/posts/:id/replies` | member (`serviceId` optional on a reply) | CH6 CH7 CH9 |
| POST | `/posts/:id/report`, `/posts/:id/hide` | member / lead or admin | CH13 |
| GET | `/chapters/:slug/lead` | lead (dashboard counts and queues) | CH11 |
| PUT | `/me/workplace` | user (company, department, `acceptsReferralRequests`) | RF1 |
| GET | `/companies?q` | user (capped 20) | RF1 |
| POST | `/referrals` | user | RF2 FL7 |
| GET | `/referrals/inbox` | user (requests routed to me) | RF3 |
| POST | `/referrals/:id/forward` | referrer (email invite) | RF3 RF4 |
| GET | `/recognition/leaderboard?chapter&month` | - | RC2 |
| GET | `/me/points` | user (ledger with reasons) | RC1 |
| POST | `/flows/:flow/:id/transition` | existing endpoint, now also `chapter`, `referral`, `help` | FL6 FL7 FL8 |

All lists keep the free-tier caps (max 50 per page, cursor on `last_activity_at, id`). No full-text index at first:
`LIKE` on titles within one chapter, capped.

### 15.3 Planned data model (migration `0003_chapters.sql` and later, all additive)

| Table | Purpose | Key columns |
| --- | --- | --- |
| chapters | CH1, FL6 | slug UNIQUE, name, description, industry_id NULL, parent_id NULL, status (FL6), contact_email, contact_whatsapp, contact_public, settings JSON, proposed_by, approved_by |
| chapter_domains | CH2 auto-join | chapter_id, domain_id |
| chapter_members | CH2 CH3 | (chapter_id, user_id) PK, role (member, panel, co_lead, lead), focus, status (active, left), joined_at |
| chapter_services | CH10 | chapter_id, service_id |
| principles, principle_acceptances | CH5 (T5 consent log) | version, body; user_id, version, accepted_at |
| posts | CH6 CH7 CH8 | chapter_id, author_id, kind, title, body, anonymous, status (`visible`/`hidden`, or FL8 for help), problem_type, assignee_id, reply_count, last_activity_at |
| post_replies | CH6 CH9 | post_id, author_id, body, anonymous, service_id NULL, helpful_at |
| content_reports | CH13 (generic, reusable by T4) | entity_type, entity_id, reporter_id, reason, status |
| companies | RF1 | name, normalized_key UNIQUE |
| user_workplaces | RF1 | user_id PK, company_id, department, domain_id, accepts_requests, updated_at |
| referral_requests | RF2 RF5, FL7 | requester_id, chapter_id NULL, post_id NULL, company_id, role_title, job_url, note, status, referrer_id NULL, outcome_id NULL |
| referral_routes | RF3 RF4 | request_id, user_id NULL, invite_email_hash NULL, reason (employee, lead, forwarded, invited), forwarded_by, seen_at, response |
| points_ledger | RC1 RC2 | user_id, chapter_id NULL, rule, points, entity_type, entity_id; UNIQUE (rule, entity_type, entity_id, user_id) |

No v2 table is altered except by optional new columns. Chapter roles never go into `user_roles` (ADR-016, ADR-018).
Indexes: `posts(chapter_id, last_activity_at)`, `chapter_members(user_id)`, `user_workplaces(company_id)`,
`referral_routes(user_id, seen_at)`, `points_ledger(chapter_id, created_at)`.

### 15.4 How chapters join the v2 marketplace

- Onboarding (S1) adds an industry/domain step; the API joins the chapter mapped to that domain (CH2).
- A reply's suggested service links to `/services/:id`; applying uses the existing enrol endpoint (FL3, S7).
- A referral `hired` creates an FL4 outcome (`reported`) for the requester; verifying it awards points (RC1) and
  triggers the pay-it-forward invite (RC3, S14).
- Facilitators see chapter proposals and the chapter tags on services inside `/facilitate`.
