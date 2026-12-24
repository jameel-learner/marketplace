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
| 016 | 2026-11-28 | Version branches (v2, v3) deploy to the same Worker and D1; schema changes are expand-only | Accepted |
| 017 | 2026-11-28 | New capabilities are switchable modules (own migration, routes, shared file, pages), announced by `GET /api/meta` | Accepted |
| 018 | 2026-11-28 | Chapters are a community layer over industries, not a replacement; chapter roles live on the membership | Accepted |
| 019 | 2026-11-28 | Chapter, referral and help-request lifecycles are flows FL6–FL8 in `flows.ts`, with per-entity actors | Accepted |
| 020 | 2026-11-28 | Anonymous posts and workplace data: hidden by default, revealed only to the people who must act | Accepted |
| 021 | 2026-11-28 | Recognition is an append-only points ledger with rules as data | Accepted |
| 022 | 2026-11-28 | Chapter forum: members-only, moderation by hide (not a flow), cursor pages, provisional answers to the forum questions | Accepted (provisional) |
| 023 | 2026-11-28 | Help requests: FL8 on `help` posts, triage through its own endpoint, the chapter team's help desk | Accepted |
| 024 | 2026-11-28 | Referrals: a module of its own, private workplaces, routing at creation, forward by one-time link (no email to non-members), FL7 | Accepted (provisional) |
| 025 | 2026-11-28 | Recognition: point rules, awards in one hook after flow moves, members-only people boards, public chapter boards, pay-it-forward prompt | Accepted (provisional) |
| 026 | 2026-11-28 | Forum suspensions: facilitators block writing in one chapter or all chapters, for days or until lifted; reading stays; account suspension (A16) stays separate | Accepted |
| 027 | 2026-11-28 | Job-search playbook: a default for every chapter, rewritten by its team, public to read, linked from help requests by step | Accepted (provisional) |
| 028 | 2026-11-28 | Suggested referrers: ranked for the request's chapter leads only, from chapter, domain, skills and past referrals, never from workplaces; leads ask in one click | Accepted (provisional) |
| 029 | 2026-11-28 | Weekly lead digest: Cron Trigger on Monday mornings, batched within free-tier limits, once per lead per week, skipped when empty, opt-out, sample accounts excluded | Accepted |
| 030 | 2026-11-28 | Help assistant: a knowledge base generated from the docs and code, guided questions at no AI cost, semantic search and gpt-4o-mini answers via OpenRouter with caching and daily caps | Accepted (provisional) |
| 031 | 2026-11-28 | Sample data stays after demo login is switched off, as a read-only showcase for Help; only sample accounts' data is ever shown there | Accepted (provisional) |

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

### ADR-016 Version branches on one Worker, expand-only schema
**Context.** On 2026-11-28 the team discussed "chapters" (domain communities with leads, a forum, referrals and
recognition). The owner wants the current product kept as a fallback, the new work done on its own branch, and the
ability to deploy **either** branch to the same Cloudflare Worker at any time.
**Decision.**
- `version2_donor_recipient` (branch) and `v2.0-donor-recipient` (annotated tag) mark the v2 release, commit `3932ff4`.
  The tag never moves; the branch takes only fixes. `version3_chapters` carries the chapters work. `main` stays on
  v2 until v3 is accepted, then `version3_chapters` is merged into `main`.
- Both branches deploy to the **same** Worker (`bridge`) and the **same** D1 database (`bridge-db`). A deploy swaps the
  code atomically; the database is shared and only moves forward.
- That only works if older code runs on a newer schema, so **migrations are expand-only** from `0003` on:
  - add tables, or add columns that are nullable or have a default;
  - never drop, rename or change the meaning of a column, a table or a status value that v2 reads;
  - new concepts get new tables or columns, never new values in a v2 enum column (for example, chapter leads are a
    `chapter_members.role`, not a new `user_roles.role` that v2 would not understand);
  - a "contract" migration (dropping old structures) is allowed only after v2 is retired, in its own ADR.
- Every deploy stamps the branch and commit (`wrangler deploy --var`), and `GET /api/health` reports them, so anyone
  can see which version is live.
- Seed rules: v3 sample data is an additive pack (pack 4). `db:reseed:remote` must be run from the newest branch only,
  because the v2 `wipe.sql` does not know the v3 tables and D1 enforces foreign keys.
**Consequences.** Rolling back from v3 to v2 is a deploy from the v2 branch (or a Cloudflare dashboard rollback); v3
data stays in the database, dormant, and reappears when v3 is deployed again. Nothing is lost either way.
**Rules out:** destructive refactors of v2 tables while both versions are supported; separate staging databases on
the free tier (one D1 is plenty; a second Worker `bridge-v3` with its own D1 stays possible if parallel testing is ever
needed).

### ADR-017 Features as switchable modules
**Context.** The owner wants the product to stay flexible for "more innovative ideas". The chapters discussion already
holds four separable capabilities (chapters, forum, referrals, recognition), and the group will propose more.
**Decision.** From v3, each new capability is a **module**:
- `packages/shared/src/modules/<id>.ts`: zod schemas, constants and DTOs for the module (flows still live only in
  `flows.ts`, per ADR-006);
- `apps/api/src/modules/<id>/routes.ts` (+ `repo.ts`), mounted under `/api/<id>` only when the module is enabled;
- `apps/api/migrations/000N_<id>.sql`, expand-only (ADR-016);
- `apps/web/src/modules/<id>/` pages, and screens under `apps/mobile/src/app/` when the module has mobile scope;
- a feature-ID prefix in FEATURES.md (`CH`, `RF`, `RC`; platform work is `PL`) and in `check:trace`.

A registry in `packages/shared/src/modules/index.ts` lists each module: id, title, feature IDs, dependencies, nav
entries. The Worker reads the comma-separated `MODULES` var (`wrangler.jsonc`), and `GET /api/meta` returns
`{ version, branch, commit, modules }`. Web and mobile build their navigation from it, so a mobile build made for v3
still works against a v2 Worker (the chapters tab just does not appear).
**Consequences.** A new idea is a new folder plus a migration, not edits across the core. Switching a module off is a
one-line change. D1 grows past the ~30 tables at which ADR-003 said to revisit plain SQL: still the right call (no ORM
runtime under a 10 ms CPU budget), but SQL now lives in each module's `repo.ts` rather than one shared file.
**Rules out:** runtime plugin loading (Workers bundle at deploy time) and per-user feature flags (not needed yet).

### ADR-018 Chapters overlay industries
**Context.** Chapters are domain communities (Embedded, Java, .NET, AI, HR, software sales, radiology) led by a
volunteer. Industries (C1) already partition data and scope facilitators.
**Decision.**
- A chapter **optionally** belongs to an industry and may have a parent chapter ("All IT" → "Java"). Cross-industry
  chapters (AI, HR) have no industry, like cross-industry skills (C4).
- Chapters map to taxonomy domains (`chapter_domains`), which is how onboarding suggests and auto-joins them.
- Membership is many-to-many; a person can be in several chapters, and a service can be listed in several.
- Chapter roles (`lead`, `co_lead` with a focus such as "HR" or "freshers", `panel`, `member`) live on
  `chapter_members`. Facilitators keep their industry-scoped `admin` grants and approve chapters; they are not chapter
  leads by default. Super admins see everything.
- Chapters do not replace the curated marketplace: a chapter member's suggestion of a service links to the existing
  catalogue and enrolment flow (FL3), and referral hires become FL4 outcomes.

**Rules out:** using chapters as the data partition (industries stay that), and letting anyone create a chapter
without approval (the call agreed on an approval step and a responsible lead).

### ADR-019 Community lifecycles are flows
**Decision.** Chapter proposals (FL6), referral requests (FL7) and help requests (FL8) are state machines in
`packages/shared/src/flows.ts`, with tables in FEATURES.md, the same transition endpoint and the same `audit_log`.
The `Actor` type gains entity-relative actors, worked out per entity in `routes/flows.ts` `resolve()`:
`author` (created it), `lead` (lead or co-lead of its chapter), `panel` (triage panel of its chapter) and `referrer`
(a member the referral request was routed to, or the one who claimed it). `admin` keeps its meaning.
**Why.** Same reasons as ADR-006: the UIs render buttons from `nextStates()`, the API authorises once, and the docs
cannot drift. Forum posts that are not help requests have no flow (just `visible` / `hidden` by moderation).

### ADR-020 Privacy for anonymous posts and workplace data
**Decision.**
- A post or reply can be **anonymous**. The author is stored (needed for moderation and flows) but the API returns
  it only to that chapter's leads and panel, facilitators of the chapter's industry, and the author. Everyone else sees
  "Anonymous member". Whether leads should see the identity is an open question for the group; the default favours
  being able to help.
- **Workplace** (current company and department) is private by default and used only to route referral requests. It
  is never listed publicly or searchable by other members. A member can switch off receiving referral requests.
- Lead contact details (email, WhatsApp) are public only when the lead opts in.
- Acceptance of the core principles is logged with its version (a first piece of T5's consent log).

**Why.** The call raised privacy concerns directly ("some people have concerns about anonymization", "if somebody is
really bothered about privacy"). It also follows principle 5, dignity and privacy.

### ADR-021 Recognition as a points ledger
**Decision.** Points are rows in an append-only `points_ledger` (user, chapter, rule, points, the entity that earned
them), unique per (rule, entity, user) so nothing is double-counted. Rules and their weights are data in the shared
module. Leaderboards (people per chapter, chapters by verified outcomes) are capped aggregate queries.
**Why.** Points must be explainable ("why do I have 40?") and the rules will change as the group learns what motivates
people; a ledger keeps history when weights change. Points are recognition only, with no money value.

### ADR-022 Chapter forum design (V3.3)
**Decision.**
- The forum of a chapter is **members-only**: active members of any role and facilitators of the chapter's industry
  read it. Signed-out people and non-members get `403 members_only` and the chapter page invites them to join.
  The chapter page shows only the post count to them.
- Posting and replying need an active membership (facilitators may also reply), an `active` chapter (a paused chapter
  is read-only) and the current principles (CH5), so a new principles version is accepted on the next post.
- Post kinds: `discussion`, `help`, `referral`, `story`, `promotion`. Help requests get their triage flow (FL8) in V3.4;
  until then `help` is only a label. A `promotion` is labelled as such and limited to one per person per chapter per
  7 days. Daily caps per person: 10 posts and 60 replies across all chapters.
- **Anonymous** posts and replies follow ADR-020: the author is shown to the author, the chapter's lead, co-leads and
  panel, and facilitators; everyone else sees "Anonymous member" and no user id.
- **Moderation is not a flow.** Hiding sets `hidden_at` / `hidden_by` on the post or reply; it is never a `status`
  column, so the rule "status changes only in transitions.ts" stays true. Leads, co-leads and facilitators hide,
  restore, or dismiss reports. Hidden items are seen only by moderators and their author. Reports live in a generic
  `content_reports` table (one per person per item) so T4 can reuse it; a report is resolved by a `resolution`
  (`actioned`, `dismissed`). Suspending users (A16) is left for later.
- A reply may carry one published service (CH9). The reply shows whether the viewer has already applied, and "Apply"
  calls the existing enrol endpoint (FL3). Paid services show their cost model as everywhere else.
- Feeds are ordered by latest activity and cursor-paged on `(last_activity_at, id)`, 20 per page (max 50). A post
  page returns up to 200 replies, oldest first.

**Why.** The group asked for a loosely structured, Reddit-style space with anonymity and honesty about paid help.
Members-only reading is the privacy-first answer to an open question and is easy to relax later (a setting in
`chapters.settings`); the opposite is not. Keeping moderation out of the flow table avoids a second state machine on
every post, while help and referral posts still get real flows in V3.4 and V3.5.
**Provisional.** The members-only rule, who sees anonymous authors and the promotion limit answer open questions in
IMPLEMENTATION_PLAN.md; the group can change them, and each is a small change.

### ADR-023 Help requests and triage (V3.4)
**Decision.**
- A help request is a forum post of kind `help`; it is not a separate table. Migration 0005 adds nullable columns to
  `posts`: `status` (FL8, NULL for other kinds), `problem_type`, `assignee_id`, `triaged_by`, `triaged_at`. Help
  posts written before it start `open`.
- FL8 is in `flows.ts` with a new entity-relative actor, `panel` (ADR-019). Facilitators of the chapter (`admin`)
  may triage and close as well as the team.
- `open -> triaged` must carry a problem type and an assignee (a lead or co-lead of the chapter), so it has its own
  endpoint, `POST /api/posts/:id/triage`, which checks `canTransition` and calls `recordTransition` like any other
  move. The generic transition endpoint refuses `triaged` (422 `use_triage`). While a request is `triaged`, the same
  people may re-assign it through the triage endpoint: no state change, but an audit row (`triaged -> triaged`).
- Post responses carry `help.myActors`, so the web asks `nextStates()` itself and never hard-codes buttons.
- The chapter team (lead, co-leads, panel) and facilitators get a help desk (`GET /api/chapters/:slug/dashboard`):
  counts by status and problem type, the queue (oldest first), requests assigned to me, unanswered posts and new
  members. The weekly digest waits for email (N1).

**Why.** Keeping help requests as posts keeps one feed, one anonymity rule and one moderation path, as the group
wanted a loosely structured forum. The data that triage records is what the lead dashboard and the later
recognition points (RC1) need. A dedicated endpoint for the one move that carries data keeps the generic endpoint
simple without weakening "flows.ts decides who may move what".

### ADR-024 Referrals (V3.5)
**Decision.**
- Referrals are their own module, `referrals`, which depends on `chapters` (ADR-017): `packages/shared/src/modules/referrals.ts`,
  `apps/api/src/modules/referrals/`, `apps/web/src/modules/referrals/`, migration `0006_referrals.sql`. With the module
  off, its routes answer 404 and the nav hides it; chapters keep working.
- **Workplace (RF1)** is a company (shared list, matched on a normalised name) and an optional department. It is
  returned only to its owner and used only for routing (ADR-020). `acceptsRequests` switches routing off.
- **Request (RF2)**: company, role, optional job link, why the person fits, optional chapter. The requester must tick
  "share my profile and portfolio" so the people it is routed to can see the headline and portfolio (S16). If they
  also choose, a `referral` post is created in that chapter, linked to the request; chapter members who can help say
  so from the post ("I can refer"), which routes the request to them.
- **Routing (RF3)** happens once, at creation: everyone whose workplace is that company and who accepts requests (max
  20), plus the lead and co-leads of the request's chapter, or with no chapter, of the requester's chapters (max 5).
  The requester sees how many people it reached, never who, until someone takes it on.
- **Forward and connector (RF3, RF4)**: a routed person, or a lead, creates a **one-time invite link** (stored hashed,
  valid 14 days) and sends it themselves (WhatsApp, email). Bridge does not email or store the address of someone who
  is not a member, because the consent wording for that is still an open question. Opening the link and accepting
  (signed in, principles accepted) routes the request to that person and, if it has a chapter, joins them to it.
  Leads see a "needs a connector" list: open requests in their chapters that reached nobody at the company.
- **FL7** is in `flows.ts` as designed in ADR-019, with actors `author`, `lead` and `referrer`. While a request is
  `open`, `referrer` means anyone it is routed to (and has not declined); from `claimed` on, only the person who took
  it on. Claiming records `referrer_id`; releasing clears it.
- **Outcome (RF5)**: `hired` creates an FL4 outcome (`reported`, kind `hired`) for the requester, crediting the
  referrer in its detail; facilitators verify it as any other outcome.
- **Limits**: 5 active (open or claimed) requests per person, 3 new a day, 10 invite links a day.

**Why.** Referrals were the most concrete help the group asked for ("get a referral first"), and they touch the most
private data (where people work). Routing once at creation keeps the cost per request fixed on the free tier and the
behaviour explainable. One-time links let the feature work now without deciding, for the group, how Bridge may contact
people who never signed up.
**Provisional.** Emailing invites from Bridge, the limits and the routing caps are small changes once the group decides.

### ADR-025 Recognition: rules, awards and boards (V3.6)
Builds on ADR-021 (points are an append-only ledger, unique per rule, entity and user).
**Decision.**
- Recognition is its own module, `recognition`, which depends on `chapters` (ADR-017), with migration
  `0007_recognition.sql` (`points_ledger`, `recognition_prompts`). With it off, nothing is awarded or shown.
- **Rules (RC1)**, as data in `packages/shared/src/modules/recognition.ts`:
  `helpful_reply` 5 (the post's author marks a reply helpful), `help_resolved` 10 (to the lead or co-lead a help
  request was assigned to, when it is resolved), `referral_made` 10 (to the referrer, on `referred`),
  `referral_hired` 25 (to the referrer, on `hired`), `service_delivered` 5 (to each donor of a service, per
  enrolment `completed`). Nobody earns points for their own post or request.
- **One award hook.** The generic transition endpoint calls `awardForTransition(flow, id, to)` after every successful
  move; marking a reply helpful calls the same award function. Awards are `INSERT OR IGNORE`, so a repeat move (for
  example resolve, reopen, resolve) never earns twice, and points are never taken back.
- **Marking helpful** belongs to the forum (CH6): only the post's author, never on their own reply, and it cannot be
  undone. It works without the recognition module (a "Helpful" badge); points are added only when the module is on.
- **Privacy (ADR-020).** Points from anonymous replies are recorded without a chapter, so they never appear on a
  chapter board where they could reveal the author. A person's ledger is shown only to them.
- **Boards (RC2)**, per calendar month (UTC): the top 10 people of a chapter by points, shown to its members and
  facilitators only; and a public ranking of active chapters by verified outcomes of their members, referrals made,
  help requests resolved and average hours from a help request to its triage. Both are capped aggregate queries.
- **Pay it forward (RC3, S14).** When a member has a verified outcome, their recognition page asks them to help in
  their chapter, add their workplace to become a referrer, or become a donor (adds the self-serve `provider` role,
  as onboarding does). "Not now" hides the prompt for that outcome.

**Why.** The group wanted people who help to be seen, and leaders to see which chapters are working. Awarding in one
hook after flow moves keeps every rule next to the flow that triggers it and testable in one place. Members-only
people boards and the anonymous-reply rule keep recognition from undoing the privacy promises of ADR-020.
**Provisional.** The weights, and whether people boards should be public, are open questions for the group; weights
are one constant each.

### ADR-026 Forum suspensions (CH13)
**Decision.**
- A **forum suspension** stops a member from writing in chapter forums: no posts (including the referral post a
  referral request can create), replies, reports or "mark helpful". They can still read, and their membership, role
  and points are unchanged. It is not an account suspension: `users.status` (A16) is v2 data and stays untouched.
- Only **facilitators** suspend: of the chapter's industry for one chapter, or with an all-industry grant for all
  chapters at once (`chapter_id` NULL). Leads report and hide; they do not suspend. Facilitators cannot suspend
  themselves or another facilitator.
- A suspension has a reason (the report reasons), an optional note, and either an end (1–365 days) or no end until a
  facilitator lifts it. It is active while not lifted and not past its end. Rows are kept for the record
  (`created_by`, `lifted_by`, timestamps) in `chapter_suspensions` (migration 0008).
- Optionally, suspending also **hides the member's visible posts and replies** in that scope (spam clean-up), resolving
  their open reports as actioned and recounting visible replies. Lifting does not restore them; moderators restore
  items one by one (ADR-022).
- The member sees why and until when on the chapter page; the API answers `403 suspended`.

**Why.** The group asked for a safe space without exploitation (principle 2). Facilitators already curate services
and approve chapters, so the stronger tool stays with them; leads keep the lighter tools. Keeping it in the chapters
module means v2 and the fallback branch behave exactly as before.

### ADR-027 Job-search playbook (CH12)
**Decision.**
- Every chapter has a **playbook**: an ordered list of up to 12 steps (title, guidance text, optionally one published
  service to take). Until its team writes one, a chapter shows the **default playbook** (shared constant): get a
  referral first, prepare for the role, practise interviews, apply and follow up, pay it forward, which is the order
  the group described.
- The chapter's **lead, co-leads and facilitators** edit it; saving replaces the whole list (`chapter_playbooks`, one
  row per chapter with the steps as JSON, `updated_by`, `updated_at`; migration 0009). Saving an empty list returns
  the chapter to the default.
- **Anyone who can see the chapter can read it**, signed in or not: it is general guidance, holds nothing personal,
  and shows newcomers what the chapter does.
- Steps keep **stable ids** (`default-1`… for the default, random ids for written ones), so triage can link a help
  request to a step (`posts.playbook_step_id`, nullable) and the link survives reordering. A link to a step that was
  later removed is simply not shown.
- The help-request composer points to the playbook, and the help panel shows "Suggested step" with a link.

**Why.** The group's advice for job seekers was a sequence ("get a referral first, then prepare, then interview"),
and leads wanted to answer the same questions once. One JSON row per chapter is cheap on the free tier and fits a
list that is always read and written whole.
**Provisional.** The default wording is a draft for the group, like the principles.

### ADR-028 Suggested referrers (RF6)
**Decision.**
- Members at the target company are already reached by routing (RF3). RF6 adds **suggestions for the request's
  chapter leads** (lead, co-leads, and facilitators of the chapter): other members who are likely to know someone there
  or to help, for open requests that have a chapter.
- **Candidates:** active members of the request's chapter and of chapters that serve one of its domains (max 200).
  Left out: the requester, anyone the request already reached, and anyone whose workplace is that company but who has
  switched requests off (their opt-out is respected without saying why).
- **Score and reasons** (shown as plain reasons, never as a workplace): member of the request's chapter 3; member of a
  related chapter 2; skills shared with the requester, 1 each up to 3; has made a referral on Bridge 3 (no count: the
  points ledger is private, ADR-025); donor on Bridge 1; replied in the chapter forum in the last 30 days 1. Top 10.
- **Ask in one click:** `POST /api/referrals/:id/ask` routes the request to that member (reason `invited`, forwarded by
  the lead), as an invite link would, without leaving Bridge. Up to 20 asks a day per lead.
- Workplaces are never read for ranking beyond the opt-out rule, and the requester never sees the suggestions.

**Why.** "Who should I ask?" is the lead's job in the connector role (RF4); a ranked list with reasons makes it quick
and explainable, and keeping it to leads keeps ADR-020's promise that workplaces are not used to expose people.
**Provisional.** Weights are constants in one function; the group can tune them, and a later version can learn from
which suggestions led to referrals (M4).

### ADR-029 Weekly lead digest (CH11)
**Decision.**
- A **Cron Trigger** runs every hour from 03:30 to 08:30 UTC on Mondays (09:00–14:00 India time). Each run sends at
  most 15 digests, because the free plan allows 50 outgoing connections per run and each email opens one to Gmail;
  later runs pick up the rest. A `digest_log` row per lead and week (`YYYY-MM-DD` of that Monday) makes sending
  idempotent, so retries and overlapping runs never send twice.
- **Recipients:** leads and co-leads of active chapters (one email per person, all their chapters in it), unless they
  switched the digest off (`digest_prefs`, on by default). Addresses of sample accounts (`SEED_EMAIL_DOMAINS`) are
  skipped unless `DIGEST_SAMPLES` is `"on"` (testing only; their mail then goes to `DEMO_INBOX`).
- **Content, per chapter, last 7 days:** new members; help requests waiting for triage, triaged ones assigned to the
  reader, and resolved ones; posts with no reply after a day (titles of the oldest three); open reports; referral
  requests needing a connector (when referrals are on). Plain text with links (`APP_URL`). **Nothing new, no email.**
- Leads see a preview on the chapter page, switch the digest on or off, and can email themselves a test (one every
  10 minutes). The scheduled run is also triggerable locally (`curl http://127.0.0.1:8787/cdn-cgi/local/scheduled`).

**Why.** Leads asked to know what needs them without checking the site daily. Batching and the weekly log keep it
inside the free tier and safe to retry; skipping empty digests and sample addresses keeps inboxes quiet.

### ADR-030 Help assistant (HL1–HL6)
**Decision.**
- **One source of truth, generated.** `scripts/build-help.mjs` builds the knowledge base from FEATURES.md (areas,
  features, statuses, roles), `flows.ts` (every flow, state and move as leaves), the module registry and the web routes
  (ARCHITECTURE §7). It writes `apps/api/src/generated/help-index.json` (topics as a tree, each with plain-language text,
  links and guided questions). `pnpm build` and `pnpm deploy` regenerate it; `pnpm verify` fails when the docs changed
  and the index did not. A new feature row is therefore in Help in the same commit, with no extra writing.
- Only **Built** and **Partial** features are presented as available; **Planned** ones appear as "coming later".
- **Guided questions** (per journey, area and flow) are generated and answered from the topics directly: no AI call,
  no cost, instant.
- **Free-text questions:** (1) answer cache in D1, keyed by the normalised question and the index version; (2) the
  question is embedded with OpenRouter `openai/text-embedding-3-small` (256 dimensions) and compared with topic vectors
  computed at build time (only changed topics are re-embedded; vectors are stored compactly in the generated file);
  (3) the top topics and live sample examples go to `openai/gpt-4o-mini` with instructions to answer simply, only from
  that context, and cite topic ids; (4) the answer is cached. Without `OPENROUTER_API_KEY`, or once the daily budget is
  spent, it falls back to keyword search over the same topics and shows the best topics instead of a generated answer.
- **Cost controls:** per person per day (signed in 20, signed out 10, counted by a salted hash of the IP), a global
  daily cap (`HELP_DAILY_LIMIT`, default 300 answers), answers capped at about 350 tokens, context at about 2,000. At
  OpenRouter's prices ($0.15 / $0.60 per million tokens) an answer costs well under a tenth of a cent, so the cap
  bounds the worst case to a few dollars a month.
- **Privacy:** Help never sends personal data to OpenRouter: only the question and public help topics and sample
  examples. Questions are not stored beyond the answer cache.
- Help is a module (`help`, ADR-017) available to everyone, signed in or not.

**Why.** The owner wants anyone to understand everything the platform offers, kept current automatically, at almost
no cost. Generating from FEATURES.md reuses the traceability discipline already in place; guided questions cover most
needs for free; the AI is used only for open questions, and grounded so it cannot invent features.
**Provisional.** Limits, model and the embedding size are settings to revisit once real usage is known.

### ADR-031 Sample data as a showcase
**Decision.** The fictional sample data stays in production after demo login (T6) is switched off. Help shows it
read-only as examples (HL4) to everyone, through a Help endpoint that only returns rows owned by sample accounts
(addresses in `SEED_EMAIL_DOMAINS`) and keeps the forum's anonymity rules.
**Why.** Visitors understand the app fastest by seeing it in use, and the owner asked for the samples to stay.
**Owner decision (2026-11-28):** when real users arrive, sample data is kept **only inside Help**: hidden from the live
lists (catalogue, chapters, forums, referrals, boards) by a switch, and still shown by the Help showcase. Built as task
H7 when the owner is ready to invite real users (together with turning demo login off).

### ADR-032 Launch: samples hidden by a switch, a real platform team
**Date.** 2026-12-23 (owner: "today is the launch day").
**Decision.** (1) H7 is a configuration switch, not a data change: `SAMPLE_DATA = "help-only"` makes every live list,
page, public count, facilitator queue, match and referral route leave out rows owned by sample accounts
(`SEED_EMAIL_DOMAINS`), decided by the owner column of each table (`services.created_by`, `offers.provider_id`,
`deliveries.created_by`, `chapters.proposed_by`, the user of a role, enrollment or outcome). Sample chapters therefore
hide their forums, playbooks and referrals too. Help keeps reading the samples (ADR-031) and drops links into hidden
pages. A hidden sample chapter keeps its slug (a new chapter cannot reuse the name). Local dev and the smoke suites use
`"visible"`. (2) Demo login (T6) is off in production and the `DEMO_INBOX` secret is removed, so nobody can sign in
as a sample account. (3) A20: super admins appoint super admins and facilitators from the console; the first real
super admin was granted once by SQL on the production database (the owner's account, not recorded here because the
repository is public). Nobody removes their own super admin role or the last real one.
**Why.** Real users must see only real activity, Help must keep explaining the app with examples, and the switch is
reversible with no data loss. The sample super admin cannot sign in once the demo doors are closed, so the platform
needs a real owner and a way to grow the team without SQL.

### ADR-033 Production always runs main
**Date.** 2026-12-23 (owner).
**Decision.** `main` is the working branch and the only branch deployed to production; `/api/health` must report
`"branch":"main"`. `version3_chapters` (where v3 was built, ADR-016) is retired, left level with `main` at `7e0855d`.
`version2_donor_recipient` and tag `v2.0-donor-recipient` stay as history; v2 is no longer deployed over v3 now that
real users and v3-only data exist.
**Why.** After the launch the changes are not chapter-specific; one branch for work and production keeps what is live
obvious and avoids deploying from the wrong line.

### ADR-034 New role names: Opportunity provider and Job seeker
**Date.** 2026-12-23 (owner, from the group's website review; plan V3.F F2).
**Decision.** In everything people read (web, mobile, Help, API messages, FEATURES): "Donor" becomes **Opportunity
provider** and "Recipient" becomes **Job seeker** ("job seeker or learner" where there is room). The landing and
onboarding choices read **"I can help"** and **"I need help"**. Facilitator tabs: "Provider offers", "Match job
seekers". This amends ADR-015 (flowchart names). Role codes (`provider`, `seeker`), routes (`/donor`, `/recipient`),
flow actors, database values and query parameters (`?as=donor`) stay, so links, data and v2 compatibility are
unchanged. Past changelog entries and ADRs keep the old words (history). Listing guidance-givers as **Mentors** belongs
to the mentor directory (F3) and is not done yet.
**Why.** The group found "donor" and "recipient" unclear and uncomfortable; the new names say what people do.

### ADR-035 Simple public site structure
**Date.** 2026-12-23 (owner, from the group's website review; plan V3.F F3).
**Decision.** Everyone sees one simple top menu: Home, About, Services, Opportunities, Mentors, Chapters (signed in:
also My page and Facilitate). The left "space" sidebar (U1) is shown only to signed-in people, as their workspace;
visitors get none, and small screens get the menu in a drawer. A footer carries About, Register or contact, Privacy and
Terms. Home keeps one headline and three choices: "I need help", "I can help", "Find a mentor"; the track grid,
flowchart diagram and engineering strip are removed from it. Services lists offerings; Careers and Opportunities lists
listings (both are the same catalogue with a `family` filter). The mentor directory is derived from published mentoring,
counselling and mock-interview services, so it exposes nothing that was not already public. No new service types:
internships are "Job or internship" and counselling is "Counselling and career coaching" (labels only; ADR-016 forbids
new values in a v2 enum column). The contact form saves a message only with explicit consent and never stores the IP.
**Why.** The group asked for a simple, user-friendly site with a clear structure, privacy by default, and three plain
entry points.

### ADR-036 Services stay open; batches carry the lifecycle
**Date.** 2026-12-24 (owner: "the Training service itself is always open and should accept new learners, and
facilitator or provider should create new batches with queued enrollments").
**Decision.** A published service stays open and keeps accepting job seekers. Accepted people wait in the service's
queue until a facilitator of its industry or one of its providers forms a batch (offering) or project (listing) from
it, or adds them to one that is planned or running; a service runs many batches over time. In progress and completed
belong to the batch (FL5): starting a batch starts its accepted members, completing it completes those in progress, and
cancelling it returns members who had not started to the queue. FL2 drops `published → in_delivery` and
`enrollment_closed → in_delivery`, and adds reopen (`enrollment_closed → published`) and retire (`published` or
`enrollment_closed → archived`); services already `in_delivery` can reopen or finish. An offering's seats are its batch
size (enforced when placing people; it never "fills", so matching keeps suggesting it); a listing's seats remain its
positions. Providers get a queue on their page and the same batch form as facilitators (P16). No schema change.
**Why.** Trainings run again and again; tying in progress and completed to the service closed it to new learners and
made seats count every past graduate.

### ADR-037 Recurring or one-time services
**Date.** 2026-12-24 (owner).
**Decision.** Each service says how it runs, chosen in the service builder: **recurring** or **one-time** (column
`services.runs`, migration 0013, expand-only; NULL means the default for its type). Defaults: training, programme,
mentoring, counselling and mock interview are recurring; workshop and every listing (job or internship, freelance
project, franchise) are one-time. Recurring follows ADR-036 (always open, batches one after another, seats = batch
size). One-time: seats are the total places (accepting stops when they are taken, and matching stops suggesting it),
it takes one batch or project (a cancelled one does not count), starting that run moves the service to
`enrollment_closed` and completing it moves the service to `completed` (FL2 gains `enrollment_closed → completed`
for admin and provider; the automatic moves go through recordTransition with the person who moved the batch as actor).
**Why.** ADR-036 made every offering recurring; a one-off workshop or a single job would otherwise stay open forever.

