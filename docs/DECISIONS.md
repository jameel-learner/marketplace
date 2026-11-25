# Bridge: Decision log (ADRs)

Each entry records a decision, why it was made, and what it rules out. Decisions are **appended**, never rewritten.
To reverse one, add a new ADR that supersedes it and mark the old one "Superseded by ADR-0xx".

| ADR | Date | Decision | Status |
| --- | --- | --- | --- |
| 001 | 2026-11-20 | pnpm monorepo: `apps/api`, `apps/web`, `apps/mobile`, `packages/shared` | Accepted |
| 002 | 2026-11-20 | One Cloudflare Worker serves the API and the web SPA (static assets) | Accepted |
| 003 | 2026-11-20 | D1 with hand-written SQL migrations and a thin repo layer, no ORM | Accepted |
| 004 | 2026-11-20 | Passwordless email OTP with opaque hashed sessions | Accepted |
| 005 | 2026-11-20 | Resend for email behind `lib/email.ts`; dev mode returns the OTP | Accepted |
| 006 | 2026-11-20 | Flows as data in `packages/shared/src/flows.ts`, one transition endpoint | Accepted |
| 007 | 2026-11-20 | Mobile covers seekers (browse, journey, enroll); provider and admin work stay on web | Accepted |
| 008 | 2026-11-20 | Confluence-inspired design language, Bridge branding only | Accepted |
| 009 | 2026-11-20 | Docs are the source of truth; `@feature` tags plus `check:trace` keep code and docs linked | Accepted |
| 010 | 2026-11-20 | pnpm isolated node_modules (pnpm 12 ignores `.npmrc`; Expo SDK 58 supports it) | Accepted |
| 011 | 2026-11-20 | Gmail SMTP driver plus demo-inbox routing for sample accounts | Accepted |
| 012 | 2026-11-20 | Sample data split into a core seed and scenario packs; reseed by wipe + reload | Accepted |
| 013 | 2026-11-20 | Temporary one-click demo login for sample accounts (T6) | Accepted (temporary) |
| 014 | 2026-11-20 | Token-based theming, a validated categorical palette for service types, motion that respects reduced-motion | Accepted |
| 015 | 2026-11-25 | Structure the app on the agreed marketplace flowchart (donor / recipient / facilitator, batches and projects) | Accepted |

---

### ADR-001 Monorepo with a shared package
Web, mobile and API share types, validation, flows and matching. One package (`@bridge/shared`, TypeScript source
consumed directly by Vite, Metro and wrangler) means a change is made once. No build step for shared code.

### ADR-002 One Worker for API + web
Same origin means no CORS for the web app and a cookie session that just works. On the free tier, static asset
requests do not count as Worker invocations (`run_worker_first: ["/api/*"]`), so the 100k/day limit applies to API
calls only. One deploy command. *Rules out:* independent web and API release cadences. Splitting into Pages plus a
Worker later is easy.

### ADR-003 D1 + plain SQL
D1 is the free-tier relational store. Plain SQL keeps queries visible and cheap (no ORM runtime in a 10 ms CPU budget).
JSON columns hold small id arrays (skills, availability), queried with `json_each`. *Revisit* if the schema grows past
about 30 tables.

### ADR-004 Email OTP, no passwords
Strong password hashing (PBKDF2, scrypt) costs tens of ms of CPU and would breach the free-tier 10 ms limit. A weak
hash would be unsafe. OTP also suits the audience: people in a stressful transition, many not technical. Sessions
are 32 random bytes, stored as SHA-256. Web uses an HttpOnly cookie; mobile uses a bearer token in the keychain.
*Later:* LinkedIn sign-in for providers (P1 verification).

### ADR-005 Email via Resend
Cloudflare Email Workers cannot send to arbitrary recipients. Resend's free tier is 3,000 emails/month over plain
`fetch`. Without a key in development, the API returns `devCode`. In production it fails with 503 rather than
silently skipping.

### ADR-006 Flows as data
The lifecycle is the core of the product (curation → publish → enroll → deliver → outcome) and will change often.
Flows defined as data let the API authorise, the UIs render buttons, the tests check consistency and the docs stay
identical (`check:trace`). *Rule:* never write `UPDATE … SET status` outside `recordTransition`. The service
builder's `in_design → converted` batch is the one documented exception, done atomically with service creation.

### ADR-007 Mobile scope
Seekers are the mobile audience (browsing, checking status, acting on recommendations). Curation and matching need
wide screens. Provider basics on mobile are Phase 2.

### ADR-008 Design language
The user asked for the look and feel of Atlassian Confluence. Bridge adopts the *style* (top bar, left space sidebar
with page tree, breadcrumbs, page title + byline, lozenges, info panels, ADS-like colour tokens and 3 px radii).
It does not copy Atlassian's logos, product names or proprietary fonts, so Bridge never looks like an Atlassian product.

### ADR-009 Docs as source of truth
FEATURES.md owns IDs, statuses and flow tables. Code carries `@feature` tags. `scripts/check-traceability.mjs` fails
the build on drift. IMPLEMENTATION_PLAN.md owns task status and the session log, so any session (human or AI) can
resume with full context.

### ADR-010 pnpm isolated install
pnpm 12 reads settings only from `pnpm-workspace.yaml`, so the planned `node-linker=hoisted` in `.npmrc` was ignored.
The isolated layout works with Vite, wrangler and Expo SDK 58, so it was kept. `allowBuilds` in
`pnpm-workspace.yaml` permits `esbuild` and `workerd` install scripts. *If* Metro ever fails to resolve a package,
add `nodeLinker: hoisted` to `pnpm-workspace.yaml`.

### ADR-011 Gmail SMTP and the demo inbox
The owner asked for sign-in emails to be sent with their Gmail account, and for sample accounts to be usable on
production. Sample addresses (`@example.com`, `@bridge.example`) cannot receive mail, so their codes go to the
`DEMO_INBOX` secret. Only the inbox owner can sign in as a sample account, and nobody else gains access.
Gmail is reached over Cloudflare TCP sockets (`cloudflare:sockets`, implicit TLS on 465) with a Gmail **App Password**
(`SMTP_PASS`), which only the owner can create. Resend stays as an alternative driver.
*Tested:* against a local fake SMTP server (full EHLO / AUTH / MAIL / RCPT / DATA exchange, demo routing, sign-in
with the emailed code). Not yet tested against Gmail itself, because it needs the App Password.
*Limits:* Gmail allows about 500 messages a day. Move to Resend with a verified domain before public launch.
The owner's address lives only in Cloudflare secrets and the git-ignored `.dev.vars`, never in the public repo.

### ADR-012 Seed packs
`seed.sql` holds the core marketplace. Scenario packs (`seed-2-scenarios.sql`: GenAI, Embedded, Cyber, QA guardrails)
add to it without editing it. `db:reseed:remote` runs `wipe.sql`, then the packs. That is only safe while
production holds sample data; check for non-sample users first.

### ADR-013 Temporary demo login (T6)
The owner wants each sample account's dashboard viewable on production now, and will rework sign-in with final SMTP
details later. Clicking a sample account therefore signs in with no code.
*Guardrails:* it is behind the `DEMO_LOGIN` setting, which makes switching it off a one-line change. It works only
for `SEED_EMAIL_DOMAINS` addresses that exist in the database, never for super admins, and every use is logged.
*Accepted risk:* anyone with the URL can act as any sample provider, seeker or coordinator, including editing sample
data through the coordinator console. That is acceptable only while production holds sample data. **Turn it off
before inviting real users.**

### ADR-014 Showcase UI without losing rigour
The owner wants the UI to show off creative capability (colour, motion, interactivity) while still reading as
corporate and robust.
- **Tokens only.** Every colour is a CSS variable with light and dark values. That is what makes dark mode correct
  everywhere, and a future rebrand is a one-file change.
- **Identity colour is computed, not eyeballed.** The 8 service types use the dataviz skill's validated categorical
  palette, in a fixed order. It was run through `validate_palette.js` against Bridge's own card surfaces (light
  `#ffffff`, dark `#111d2b`): all checks pass. Three light hues are below 3:1 contrast, so every swatch sits next to
  its text label (the relief rule).
- **Motion is decoration, never information.** Every animation stops under `prefers-reduced-motion`; numbers are
  always printed; lozenges carry text.
- **"Robust" is shown with real data:** the home-page engineering strip and the coordinator pipeline view are computed
  from `flows.ts` and live counts, not copywriting.

### ADR-015 Structure the app on the agreed marketplace flowchart
The team agreed a flowchart for the marketplace: a landing page asking "Who are you?"; a donor page (details and
profile, Offerings with cost, Company listings including franchises); a recipient page (personal details, portfolio,
short-term and long-term needs); facilitators who match and finalize; and two outcomes, training batches and projects
to execute, each with its own timeline.
- **Names in the UI, codes unchanged.** The UI says Donor, Recipient and Facilitator (`ROLE_LABELS`). Role codes,
  flow actors and database values stay `provider`, `seeker` and `admin`. Renaming them would rewrite every flow
  table, the audit history and live sessions for no user benefit. Old URLs redirect.
- **Two donor families, derived from the service type.** `OFFERING_TYPES` and `LISTING_TYPES` split the existing
  types; `franchise` is a new listing type. The cost model must suit the family (validated in the API).
- **Franchise shares the job-opening hue.** The validated categorical palette has 8 slots (ADR-014) and a 9th hue is
  never generated. Both are company listings, and the hue never appears without its label and icon.
- **Batches and projects are one entity (`deliveries`, flow FL5)**, with `kind` derived from the service type, so
  the timeline, permissions and audit are written once. Enrollments point at the delivery they were finalized into.
  Recipients see their batch without other members' names (dignity and privacy principle).
- **Needs have a horizon** rather than a second table. Matching ranks against both needs and keeps each service's
  best score, labelled with the horizon it serves. A "Start my own business" goal makes franchises rank for the people
  they are meant for.
- **Additive migration (0002) and an additive seed pack (3)**, so production can be upgraded without a wipe.
