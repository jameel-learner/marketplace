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
│  ├─ DECISIONS.md              architecture decision records (ADR-001…)
│  ├─ DEPLOYMENT.md             local and production runbook
│  └─ chapters_discussion/      meeting notes (git-ignored: they name real people)
├─ packages/shared/src/
│  ├─ flows.ts                  FL1-FL8 state machines (ONE implementation)
│  ├─ matching.ts               M1/M3 matching engine (pure)
│  ├─ schemas.ts, types.ts, constants.ts
│  ├─ modules/                  v3 modules: index.ts (registry), chapters.ts, forum.ts, referrals.ts, recognition.ts (+ tests)
│  ├─ api-client.ts             typed fetch client (web + mobile)
│  └─ shared.test.ts            vitest: flows + matching
├─ apps/api/                    Cloudflare Worker
│  ├─ wrangler.jsonc            Worker + static assets + D1 binding + MODULES var
│  ├─ migrations/0001…0007      D1 schema (0003 on: v3, expand-only)
│  ├─ seed/seed*.sql            sample packs 1-8 (all fictional); wipe.sql empties every table
│  └─ src/
│     ├─ index.ts               app, CORS, session middleware, module mounts, error handler
│     ├─ env.ts                 bindings + session types
│     ├─ lib/{auth,email,http,modules,repo,transitions}.ts
│     ├─ routes/{auth,me,catalogue,offers,deliveries,flows,admin}.ts
│     └─ modules/chapters/{routes,repo,forum,forum-repo}.ts, referrals/{routes,repo}.ts, recognition/{routes,awards}.ts
├─ apps/web/                    React 19 + React Router 7 + TanStack Query + Tailwind 4
│  └─ src/{router.tsx,api.ts,components/,pages/,modules/{chapters,referrals,recognition}/}
├─ apps/mobile/                 Expo SDK 58, expo-router (file routes in src/app/)
│  └─ src/{app/,components/,constants/theme.ts,lib/api.ts}
└─ scripts/
   ├─ check-traceability.mjs    docs <-> code check (part of pnpm verify)
   ├─ deploy.mjs                pnpm deploy with the branch / commit stamp (PL1)
   └─ smoke/                    API smoke suites for the v3 modules (pnpm smoke)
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

## 5. Flow engine (FL1–FL8)

Flows are data in `packages/shared/src/flows.ts`: `states`, `initial` and `transitions` (each with `from`, `to` and
the `actors` allowed).

- **API:** a single endpoint, `POST /api/flows/:flow/:id/transition {to, note}` (`routes/flows.ts`). It works out which
  actors the caller is *for this entity*: owner provider, service provider, the seeker, or admin of the entity's
  industry. Actor codes are internal; the UI calls them Donor (`provider`), Recipient (`seeker`) and Facilitator
  (`admin`) (`ROLE_LABELS`, ADR-015). It then asks `canTransition`, runs guards (seat limit on accept) and calls `recordTransition`.
- **v3 actors** (ADR-019) are worked out per entity in `resolve()`: `author` (created it), `lead` (lead or co-lead of
  its chapter), `panel` (its triage panel), `referrer` (FL7: routed while open, then the person who took it on).
  Module flows (FL6–FL8) answer 404 when their module is off.
- **Moves that carry data** keep their own endpoint but still ask `canTransition` and call `recordTransition`:
  FL8 `open -> triaged` is `POST /api/posts/:id/triage` (problem type, assignee; ADR-023).
- **Side effects** live in `resolve()` hooks (`extraValues`, `after`): FL6 approval makes the proposer lead, FL7 claim
  sets the referrer and `hired` creates an FL4 outcome. After every move the endpoint calls the recognition award hook
  (`awardForTransition`, ADR-025), which does nothing when that module is off.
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
| GET | `/services?industry&type&skill&track&mode&q&chapter&family` | - (`chapter` is a chapter slug, used only when the chapters module is on; `family` = `offering` or `listing`) | S5 S18 U4 CH10 | routes/catalogue.ts |
| GET | `/mentors?industry` | - (names and published mentoring, counselling and mock-interview services; no contact details) | S19 | routes/catalogue.ts |
| POST | `/contact` | - (consent required; 3 a day per sender, 100 a day overall; emailed to the platform inbox) | U9 | routes/contact.ts |
| GET | `/services/:id` | - (unpublished: admin / provider) | S5 | routes/catalogue.ts |
| POST | `/services/:id/enroll` | seeker | S7 FL3 | routes/catalogue.ts |
| GET | `/offers/mine` | provider | P3 | routes/offers.ts |
| POST | `/offers` | provider (`costModel` must suit the family; listings get `company`) | P3 P14 P15 FL1 | routes/offers.ts |
| GET / POST | `/offers/:id/comments` | owner provider or admin | P4 | routes/offers.ts |
| POST | `/flows/:flow/:id/transition` | per flows.ts (v3 flows FL6–FL8 only when their module is on; awards points after each move) | FL1–FL8 P5 A2 A6 A11 A14 A19 CH4 CH8 RF5 RC1 | routes/flows.ts |
| GET | `/deliveries/mine` | user (recipients: batches they are in, no member names; donors: batches of services they deliver) | A19 S8 P8 | routes/deliveries.ts |
| POST | `/deliveries/:id/milestones/:mid/toggle` | admin of the industry or delivering donor | A19 | routes/deliveries.ts |
| GET | `/deliveries/queue` | provider: applications (applied, waitlisted) and accepted people waiting for a batch, for services I deliver | P16 | routes/deliveries.ts |
| POST | `/deliveries`, `/deliveries/:id/members` | admin of the industry or a provider of the service: form a batch or project, add people from the queue (batch size enforced for offerings) | A19 P16 | routes/deliveries.ts, lib/batches.ts |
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
| GET | `/admin/people` | admin: real accounts in their industries (super admin: all) with offers, needs, applications, chapters and a waiting count; capped at 500 | A21 | routes/admin.ts |
| GET, POST | `/admin/team`, `/admin/team/revoke` | super admin: list, appoint (by email: super admin, or facilitator for all or one industry), remove; audit-logged | A20 | routes/admin.ts |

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
| GET | `/chapters/service-tags/:serviceId` | - (tagged chapters; unpublished services only for their facilitators and donors; `options` and `canEdit` for facilitators of the service's industry) | CH10 |
| PUT | `/chapters/service-tags/:serviceId` | facilitator of the service's industry (`chapterIds`, max 20, active chapters of that industry or cross-industry; replaces the active tags, keeps paused ones) | CH10 |
| GET | `/chapters/:slug/posts?kind&cursor&limit` | member or the chapter's facilitator (`403 members_only` otherwise); 20 a page, max 50; `nextCursor` | CH6 CH7 |
| POST | `/chapters/:slug/posts` | member or facilitator; chapter active; principles current; caps: 10 posts a day, 1 promotion a week per chapter | CH6 CH7 |
| GET | `/chapters/:slug/reports` | lead, co-lead or facilitator (open reports grouped by item) | CH13 |
| GET | `/help/index` | - (generated knowledge base; cached 5 minutes) | HL2 HL3 |
| GET | `/help/showcase/:kind` | - (chapters, posts, help, services, referrals, playbook, recognition: sample accounts only; anonymous stays anonymous; no names on referrals) | HL4 |
| GET | `/help/search?q` | - (keyword search) | HL5 |
| POST | `/help/ask` | - (`question` 3–300 chars; cache, then limits: 20 a day signed in, 10 signed out, `HELP_DAILY_LIMIT` overall; keyword answer without a key) | HL5 HL6 |
| GET / PUT | `/chapters/digest` | user (CH11 settings: `isLead`, `enabled`, `lastSentAt`, this week's `preview` / switch on or off) | CH11 |
| POST | `/chapters/digest/test` | lead or co-lead (emails their digest now; one every 10 minutes) | CH11 |
| GET | `/chapters/:slug/playbook` | - (anyone who can see the chapter; the default until the team writes one; `canEdit`) | CH12 |
| PUT | `/chapters/:slug/playbook` | lead, co-lead or facilitator (`steps`: max 12, ids kept, published services only; `[]` returns to the default) | CH12 |
| GET / POST | `/chapters/:slug/suspensions` | facilitator of the chapter (active suspensions here and for all chapters / suspend: `userId`, `reason`, `note`, `days` 1–365 or null, `allChapters` needs an all-industry grant, `hideContent`) | CH13 |
| POST | `/chapters/suspensions/:id/lift` | facilitator of that chapter (all-chapter ones: all-industry facilitator) | CH13 |
| GET | `/posts/:id` | as the feed; hidden posts only for moderators and the author; up to 200 replies | CH6 CH7 CH9 |
| POST | `/posts/:id/replies` | as posting; `serviceId` must be a published service; cap 60 a day | CH6 CH9 |
| POST | `/posts/:id/report`, `/posts/:id/replies/:replyId/report` | reader, not the author (reason, note; once per person; cap 30 a day) | CH13 |
| POST | `/posts/:id/moderate`, `/posts/:id/replies/:replyId/moderate` | lead, co-lead or facilitator (`hide`, `restore`, `dismiss`) | CH13 |
| POST | `/posts/:id/replies/:replyId/helpful` | the post's author, not on their own reply; once (RC1 points when recognition is on) | CH6 RC1 |
| POST | `/posts/:id/triage` | FL8 `open -> triaged` actors (panel, lead, facilitator): `problemType`, `assigneeId` (a lead or co-lead), `note`, optional `playbookStepId` (CH12); re-assigns while triaged | CH8 CH12 FL8 |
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
| GET | `/referrals/:id/suggestions` | the request's chapter lead, co-lead or facilitator (open requests with a chapter; up to 10, with reasons; no workplaces) | RF6 |
| POST | `/referrals/:id/ask` | same (`userId` must be a suggestible member; routes the request as `invited`; 20 a day) | RF6 |
| POST | `/referrals/:id/decline`, `/referrals/:id/volunteer` | routed person / chapter member from the forum post | RF3 |
| POST | `/referrals/:id/invites` | routed person, referrer or chapter lead (one-time token, shown once, 14 days, 10 a day) | RF3 RF4 |
| GET | `/referrals/invites/:token` | - (company, role, chapter, inviter's first name) | RF4 |
| POST | `/referrals/invites/:token/accept` | user (principles when the request has a chapter; joins it) | RF4 |
| POST | `/flows/referral/:id/transition` | per FL7; `hired` creates an FL4 outcome | FL7 RF5 |

**Recognition module** (v3, `apps/api/src/modules/recognition/`; 404 unless `MODULES` lists `recognition`, which needs `chapters`):

| Method | Path | Auth | Features |
| --- | --- | --- | --- |
| GET | `/recognition/me` | user (own ledger only: total, this month, by rule, last 30; pay-it-forward prompt) | RC1 RC3 |
| GET | `/recognition/chapters?month` | - (public: active chapters ranked by verified outcomes, referrals, help resolved, hours to triage) | RC2 |
| GET | `/recognition/chapters/:slug?month` | chapter member or facilitator (top 10 helpers) | RC2 |
| POST | `/recognition/pay-it-forward/dismiss` | user (own verified outcome) | RC3 |
| POST | `/recognition/pay-it-forward/donor` | user (adds the self-serve `provider` role) | RC3 S14 |

Points are written only by `modules/recognition/awards.ts`: from the transition endpoint after every move and from
"mark helpful" (ADR-025).

Errors are always `{ "error": { "code", "message" } }`. The codes are `unauthenticated` 401, `forbidden` 403,
`not_found` 404, `invalid` 422, `bad_transition` / `stale_state` / `full` / `already_enrolled` / `not_placeable` /
`not_live` / `closed` / `limit` / `slug_taken` / `principles_required` / `not_member` / `lead_cannot_leave` / `chapter_inactive` /
`post_hidden` / `own_content` / `not_help` / `not_routed` / `not_open` / `own_request` / `own_invite` / `invite_used` /
`already_suspended` / `own_account` / `facilitator` / `not_candidate` / `not_lead` 409, `suspended` 403, `members_only` 403, `use_triage` 422, `too_soon` / `rate_limited` 429
and `email_unconfigured` 503.

## 7. Web routes (apps/web/src/router.tsx)

| Path | Page | Features |
| --- | --- | --- |
The pages follow the marketplace flowchart (FEATURES.md §1, ADR-015).

| Path | Page | Features |
| --- | --- | --- |
| `/` | Home: three choices (I need help, I can help, Find a mentor), how it works in three steps, live numbers, open now | U4 U6 U7 |
| `/services` | Services: offerings only (counselling, training, workshops, programmes, mentoring), filters in the URL (`?type=…&q=…`) | S5 U7 |
| `/opportunities` | Careers and Opportunities: verified listings (jobs and internships, freelance work, franchises) | S18 U7 |
| `/mentors` | Find a mentor: mentoring, counselling and mock-interview services by domain | S19 |
| `/about` | About Bridge | U8 |
| `/contact` | Register or contact: register link, and a message form with consent (`/register` redirects here) | U9 |
| `/privacy` | Privacy, in plain language | U8 |
| `/terms` | Terms of use | U8 |
| `/services/:id` | Service page + enroll / apply | S5 S7 |
| `/login?as=donor\|recipient` | Email OTP; the landing choice is carried through | P1 S1 U6 |
| `/onboarding?as=…` | "Who are you?" (opportunity provider, job seeker or both), name, industry | S1 U6 |
| `/recipient` | Personal details, portfolio, short- and long-term needs, matches, my batches and projects, my services, outcomes | S2 S6 S7 S8 S13 S16 S17 |
| `/donor` | Details and profile, Offerings, Company listings, co-design thread, services to approve, batches and projects I run | P2 P3 P4 P5 P8 P14 P15 |
| `/facilitate` | Overview (flow strip, KPIs, FL1–FL5 pipelines), opportunity provider offers and builder, services, match job seekers, enrollments, batches and projects (finalize queue, timelines), outcomes | A1–A3 A6–A9 A11 A14 A17 A19 |
| `/chapters` | Chapters directory grouped by industry, my chapters, propose a chapter, facilitator review queue (v3 module) | CH1 CH2 CH4 FL6 |
| `/chapters/:slug` | Chapter page: about, forum (feed, kind filter, new post, help desk for the chapter team, reports queue for moderators), who to go to, lead contact, services, chapters inside, join / leave, members and roles, contact settings; `?welcome=1` after onboarding | CH1 CH2 CH3 CH6 CH10 CH11 CH13 FL6 |
| `/chapters/:slug/playbook` | Job-search playbook: numbered steps with services, anchors `#step-<id>`; editor for the chapter team | CH12 |
| `/referrals` | My workplace, ask for a referral, requests for me, my requests, needs a connector, invite links (v3 module) | RF1 RF2 RF3 RF4 RF5 FL7 |
| `/referrals/invite/:token` | Invite preview; sign in (returns via `?next=`) and accept | RF4 |
| any page (`?help=<topic>` or `?help=1`) | Help drawer on the right: Ask (journeys, guided questions, free text), Browse (tree down to each workflow step), topic pages with links and sample examples | HL1 HL3 HL4 HL5 |
| `/recognition` | My points and recent entries, pay-it-forward prompt, top helpers of my chapters, public chapter ranking, month picker (v3 module) | RC1 RC2 RC3 |
| `/services?chapter=` | Catalogue filtered by chapter (chapter select when the chapters module is on) | S5 CH10 |
| `/services/:id` | Service page gains "Listed in chapters" with an editor for facilitators | S7 CH10 |
| `/chapters/:slug/posts/:id` | Post with replies, reply with a suggested service and one-click apply, report, hide / restore / dismiss, suspend author (facilitators); for help requests: status, triage form, FL8 buttons from `nextStates()`; for referral posts: the request or "I can refer" | CH6 CH7 CH8 CH9 CH13 FL8 RF3 |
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

## 9. Data model (D1, migrations/0001_init.sql, 0002_flowchart.sql, 0003_chapters.sql, 0004_forum.sql, 0005_help_requests.sql, 0006_referrals.sql, 0007_recognition.sql, 0008_chapter_suspensions.sql, 0009_playbooks.sql, 0010_digest.sql, 0011_help.sql)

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
| services, service_offers, service_providers | FL2; many offers → one service, many providers | status, seats, skills JSON, runs (`recurring` or `one_time`; NULL = default for the type, ADR-037) |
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
| posts (v3) | CH6, CH7, CH8; moderation is `hidden_at`, never a status (ADR-022); `status` is FL8 on `help` posts only (ADR-023) | chapter_id, author_id, kind, title, body, anonymous, reply_count (visible), last_activity_at, hidden_at, hidden_by, status, problem_type, assignee_id, triaged_by, triaged_at, playbook_step_id (CH12) |
| post_replies (v3) | CH6, CH9, RC1 | post_id, author_id, body, anonymous, service_id, helpful_at (marked by the post's author), hidden_at |
| companies (v3) | RF1 shared company list | name, normalized_key UNIQUE |
| user_workplaces (v3) | RF1; private, routing only | user_id PK, company_id, department, accepts_requests |
| referral_requests (v3) | RF2, FL7 | requester_id, chapter_id, post_id, company_id, role_title, job_url, note, share_profile, status, referrer_id, outcome_id |
| referral_routes (v3) | RF3, RF4 | (request_id, user_id) PK, reason (employee, lead, forwarded, invited, volunteer), forwarded_by, seen_at, response |
| referral_invites (v3) | RF3, RF4 one-time links; only the token's SHA-256 is stored | token_hash UNIQUE, request_id, created_by, reason, expires_at, used_by |
| help_answers (v3) | HL5 answer cache, keyed by normalised question and knowledge-base version | key PK, question, answer, topics JSON, hits |
| contact_messages (v3) | U9 Contact page messages, saved only with consent | id, name, email, topic, message, user_id?, who (salted IP hash or user), consent_at, emailed |
| help_usage (v3) | HL5, HL6 daily counts for limits and cost (no question text) | (day, who) PK, answers, cached, tokens_in, tokens_out |
| digest_prefs (v3) | CH11 per-person choice (no row = on), last test send | user_id PK, weekly, test_sent_at |
| digest_log (v3) | CH11 one row per person and week: makes the Monday runs idempotent | (user_id, week) PK, chapters, sent |
| chapter_playbooks (v3) | CH12; one row per chapter that wrote its own (none = the default) | chapter_id PK, steps JSON `[{id, title, body, serviceId}]`, updated_by, updated_at |
| chapter_suspensions (v3) | CH13 forum suspensions (ADR-026); active while not lifted and not past `ends_at` | user_id, chapter_id (NULL = all chapters), reason, note, ends_at, created_by, lifted_by, lifted_at |
| points_ledger (v3) | RC1, RC2; append-only, written only by `recognition/awards.ts` | user_id, chapter_id (NULL keeps it off boards), rule, points, entity_type, entity_id; UNIQUE (rule, entity_type, entity_id, user_id) |
| recognition_prompts (v3) | RC3 dismissed prompts | (user_id, kind, entity_id) PK, dismissed_at |
| content_reports (v3) | CH13, reusable by T4; open while `resolution` is NULL | entity_type, entity_id, chapter_id, reporter_id, reason, note, resolution (actioned, dismissed); unique per reporter and item |

Schema changes go in a **new** numbered migration (`0014_…sql` next). Never edit an applied migration, and from 0003
on every migration is expand-only (§14, ADR-016).

## 10. Design system (U1)

Confluence-inspired layout with colours from the partner palette (U2; the partner logo is not used), defined once per platform. Bridge uses its own name and logo, with no Atlassian marks
(ADR-008).

**Logo** (`apps/web/public/`, served as static assets): `logo.svg` is the full logo (card, BRIDGE, "Seekers ·
Providers") shown on Sign in; `logo-dark.svg` is the same with a light wordmark, shown in dark mode; `logo-mark.svg`
is the card without the wordmark (viewBox cropped) for the 32 px header mark, and `favicon.svg` is a copy of it.
The mobile app icons (`apps/mobile/assets/images/`) are still the earlier ones; regenerate them from `logo-mark.svg`
in the mobile slice (V3.7).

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

**Scheduled work (CH11, ADR-029).** `src/index.ts` exports `{ fetch, scheduled }`; `wrangler.jsonc` has
`triggers.crons: ["30 3-12 * * 1"]` (hourly 03:30–12:30 UTC on Mondays). Each run sends at most 10 digests
(`DIGEST_LIMITS.perRun`, inside the free plan's 50 outgoing connections) and logs each person in `digest_log`, so runs
are idempotent. `APP_URL` sets the links in emails; `DIGEST_SAMPLES` (`"off"` in production) decides whether sample
accounts get digests. Locally, trigger a run with `curl http://127.0.0.1:8787/cdn-cgi/local/scheduled`; production
runs show in the Worker's logs (`weekly digest {…}` lines).

## 13. Known gaps and risks

- No automated API integration tests yet. The API flow is covered by a manual smoke script (see the plan's session
  log). Plan item 1.7 adds `@cloudflare/vitest-pool-workers`.
- OTP abuse: per-email resend limit only. Add a Cloudflare rate-limiting rule on `/api/auth/*` before public launch (1.8).
- The `full` seat guard is checked, then written, without a lock. D1 writes are serialized per database, so the race
  is narrow. Revisit if cohorts get large.
- v3: a shared database means a v3 bug that writes bad data also affects v2 after a rollback. Mitigation: D1 Time
  Travel (7 days on the free plan) and expand-only migrations (§14).
- v3 module checks are API smoke suites (`scripts/smoke/`, `pnpm smoke`, 439 checks; plus `samples.mjs`, 22 checks, against a Worker with `SAMPLE_DATA=help-only`) run against a local Worker, not
  yet automated tests in CI (plan V3.10). The recognition suite checks monthly figures for the sample month.

## 14. Versions and branches (PL1, ADR-016)

| Ref | Points at | Purpose |
| --- | --- | --- |
| tag `v2.0-donor-recipient` | `3932ff4` | Immutable marker of the v2 release (donor / recipient / facilitator, flowchart) |
| branch `version2_donor_recipient` | starts at `3932ff4` | Fallback line; fixes only |
| branch `version3_chapters` | `7e0855d` (retired 2026-12-23) | Where v3 was built; no new work |
| branch `main` | v3, live | **All work, and what production runs** (owner, 2026-12-23; ADR-033) |

```mermaid
flowchart LR
  V2[version2_donor_recipient] -- pnpm deploy --> W[Worker 'bridge']
  V3[main] -- pnpm deploy --> W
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
5. **Seeds:** v3 sample data is additive packs 4–8 (chapters, forum, help, referrals, recognition). Reseeding
   (`wipe.sql`) only from the newest branch, because v2's wipe does not know v3 tables and D1 enforces foreign keys.
6. **Re-checking v2:** `scripts/smoke/v2-on-v3.mjs` (12 checks) against a v2 Worker on the v3 database. Last run on
   migration 0003; 0004–0007 add only v3 tables and nullable columns on v3 tables.

## 15. Modules and the chapters design (PL2, CH, RF, RC; ADR-017 to ADR-025)

### 15.1 Module layout (as built)

```
packages/shared/src/modules/
  index.ts              registry: { id, title, features[], dependsOn[], nav[] } per module; parseModules(); AppMeta
  chapters.ts           CH1-CH5: roles, schemas, chapter DTOs
  forum.ts              CH6-CH9, CH11, CH13: post kinds, problem types, limits, cursor, post / reply / dashboard DTOs
  playbook.ts           CH12: DEFAULT_PLAYBOOK, schema, DTO
  digest.ts             CH11: digestWeek(), limits, DTOs
  referrals.ts          RF1-RF5: companyKey(), limits, schemas, request and invite DTOs
  recognition.ts        RC1-RC3: POINT_RULES (data), month helpers, DTOs
packages/shared/src/flows.ts   FL6 chapter, FL7 referral, FL8 help (flows stay in one file, ADR-006)
apps/api/src/
  lib/modules.ts        MODULES var -> enabled modules; requireModule() (404 when off); GET /api/meta
  modules/chapters/     routes.ts, repo.ts (CH1-CH5, CH10), forum.ts, forum-repo.ts (CH6-CH9, CH11, CH13, FL8 triage),
                        playbook.ts (CH12), digest.ts (CH11: Cron Trigger handler, settings routes)
  modules/referrals/    routes.ts, repo.ts (RF1-RF5; FL7 actors, hire -> outcome), suggest.ts (RF6)
  modules/recognition/  routes.ts (RC1-RC3), awards.ts (the only writer of points_ledger)
  routes/flows.ts       resolve() for FL6-FL8 and the author / lead / panel / referrer actors; award hook
apps/web/src/modules/
  chapters/             ChaptersPage, ChapterPage, common, forum (feed, post page, help desk, triage, moderation,
                        suspensions), Playbook, ServiceChapters, Digest
  referrals/            ReferralsPage (workplace, ask, inbox, connector, invite links, invite page, post panel)
  recognition/          RecognitionPage (points, boards, pay it forward), TopHelpers
apps/mobile/            no v3 screens yet (CH14, plan V3.7)
```

Module ids and dependencies: `chapters` (CH1–CH14), `referrals` (RF1–RF6, needs chapters), `recognition` (RC1–RC3,
needs chapters). `MODULES` in `wrangler.jsonc` is `"chapters,referrals,recognition"` on v3 and unset on v2. Switching
one off: list the others (for example `"chapters"`), or `"none"` for all (wrangler ignores an empty `--var`). Its
routes answer 404, the nav hides it, its data stays, and awards stop.

### 15.2 From the planning routes to what was built

The planning session (ADR-016 to ADR-021) listed routes before any code existed. Built routes are in §6; this table
keeps the trail from each planned route to its built form.

| Planned | Built | Why it changed |
| --- | --- | --- |
| `GET /me/chapters` | `GET /chapters/mine` | Module routes live under the module's mount (ADR-017) |
| `GET /principles/current`, `POST /principles/accept` | `GET /chapters/principles`, `POST /chapters/principles/accept` | Same |
| `GET /admin/chapters?status` | `GET /chapters/review?status` | Same; review stays on `/chapters`, not `/facilitate` |
| `GET /chapters/:slug/posts` (public titles: open question) | Members and facilitators only | ADR-022 |
| `POST /posts/:id/hide` | `POST /posts/:id/moderate` (`hide`, `restore`, `dismiss`), also on replies | ADR-022: moderation is not a flow |
| `GET /chapters/:slug/lead` | `GET /chapters/:slug/dashboard` | Team (lead, co-leads, panel) and facilitators, not only leads (ADR-023) |
| — | `POST /posts/:id/triage` | FL8 triage carries data (ADR-023) |
| `PUT /me/workplace`, `GET /companies` | `GET / PUT /referrals/workplace`, `GET /referrals/companies` | Module mount (ADR-024) |
| `POST /referrals/:id/forward` (email invite) | `POST /referrals/:id/invites` (one-time link the member sends) | Bridge emails no non-member (ADR-024) |
| — | `/referrals/mine`, `/connector`, `/by-post/:postId`, `/:id/decline`, `/:id/volunteer`, `/invites/:token[/accept]` | Needed by RF3, RF4 |
| `GET /recognition/leaderboard?chapter&month` | `GET /recognition/chapters?month` (public) and `/recognition/chapters/:slug?month` (members) | ADR-025: people boards are members-only |
| `GET /me/points` | `GET /recognition/me` | Module mount |
| `POST /flows/:flow/:id/transition` + `chapter`, `referral`, `help` | As planned | — |

### 15.3 Data model: planned vs built

The built tables are in §9. Differences from the plan: posts use `hidden_at` for moderation and a separate FL8
`status` only on help posts (ADR-022, ADR-023); `content_reports` resolves with `resolution`, not `status`;
`user_workplaces` has no `domain_id`; `referral_routes` stores no email hash, because invites became one-time links in
`referral_invites`, which store only the token's SHA-256 (ADR-024); recognition adds `recognition_prompts` (RC3).

### 15.4 How chapters join the v2 marketplace (as built)

- Onboarding (S1) has a chapter step: domain and principles, then the API joins the mapped chapter (CH2).
- A reply's suggested service links to `/services/:id`; Apply uses the existing enrol endpoint (FL3, S7).
- A referral `hired` creates an FL4 outcome (`reported`) for the requester, crediting the referrer; facilitators
  verify it in `/facilitate` as any other outcome. A verified outcome then shows the pay-it-forward prompt (RC3, S14).
- Completing an enrolment (FL3, v2 flow) awards `service_delivered` to the service's donors when recognition is on.
- Facilitators list services in chapters in the service builder or on the service page; the catalogue filters by
  chapter. Both use the chapters module's `/chapters/service-tags/:serviceId`, so the v2 builder API is unchanged
  and a v2 Worker never sees the tags (CH10).

## 16. Help assistant (HL, ADR-030, ADR-031)

```
scripts/build-help.mjs                 FEATURES.md + flows.ts + modules + web routes -> topics tree
                                       (+ embeddings for changed topics when OPENROUTER_API_KEY is set)
apps/api/src/generated/help-index.ts   topics, guided questions, journeys, version (committed, generated)
apps/api/src/generated/help-vectors.ts int8 topic vectors for semantic search (committed, generated; empty without a key)
apps/api/src/modules/help/             routes.ts (GET /api/help/index, /showcase/:kind, /search; POST /ask),
                                       search.ts (keyword + semantic), showcase.ts (sample accounts only)
apps/web/src/modules/help/             HelpDrawer.tsx: HelpProvider, HelpButton (header), drawer with Ask, Browse, topic pages
migration 0011_help.sql                help_answers (cache), help_usage (daily counts)
```

| Setting | Where | Purpose |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | secret (and `.dev.vars` for local builds) | embeddings and answers; Help still works without it (keywords) |
| `HELP_DAILY_LIMIT` | var | global answers per day (default 300) |
| `HELP_MODEL`, `HELP_EMBED_MODEL` | var | `openai/gpt-4o-mini`, `openai/text-embedding-3-small` |
