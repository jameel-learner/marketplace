# Bridge: Architecture

> Tracks **how** Bridge is built and where every feature lives. **What** Bridge does is in [FEATURES.md](FEATURES.md),
> the source of truth. **When** each piece is built is in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).
> **Why** choices were made is in [DECISIONS.md](DECISIONS.md).
> Feature IDs (`S7`, `A9`, `FL2`…) connect all four documents and the code (`@feature` tags). `pnpm check:trace` enforces the link.

Last updated: 2026-11-20 (Phase 1, slice 1).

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
| GET | `/health` | - | — | index.ts |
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

Errors are always `{ "error": { "code", "message" } }`. The codes are `unauthenticated` 401, `forbidden` 403,
`not_found` 404, `invalid` 422, `bad_transition` / `stale_state` / `full` / `already_enrolled` / `not_placeable` /
`not_live` / `closed` / `limit` 409, `too_soon` 429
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
| `/journey`, `/provider`, `/admin` | Redirect to `/recipient`, `/donor`, `/facilitate` | — |

Shared pieces: `components/Delivery.tsx` (batch / project card with the timeline), `components/MarketplaceFlow.tsx`
(landing choice and flowchart).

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

## 9. Data model (D1, migrations/0001_init.sql, 0002_flowchart.sql)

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

Schema changes go in a **new** numbered migration (`0003_…sql` next). Never edit an applied migration.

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
