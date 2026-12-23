# Bridge: working rules

Bridge is a two-sided marketplace (seekers ↔ volunteer providers, curated by coordinators) on the Cloudflare free tier.

## Start of every session
1. Read `docs/IMPLEMENTATION_PLAN.md` → "Resume here" and the latest Session log entry.
2. Run `pnpm verify` (typecheck + tests + traceability). Fix anything red before new work.

## The three living docs (keep them true)
- `docs/FEATURES.md` is the **source of truth**: feature IDs, statuses (`Built`/`Partial`/`Planned`), flow tables FL1–FL8, changelog.
- `docs/ARCHITECTURE.md`: route maps (API, web, mobile) with feature IDs, data model, design tokens, deploy.
- `docs/IMPLEMENTATION_PLAN.md`: phases and tasks (checkboxes), decisions summary, open questions, session log.
- `docs/DECISIONS.md`: ADRs. Append; never rewrite history.
- `docs/DEPLOYMENT.md`: local and production runbook. Update it when commands, secrets or bindings change.

## Rules
- Tag code with `@feature <ID>` (file header or function). New behaviour needs a FEATURES.md ID first.
- Help is generated from the docs: after changing FEATURES.md, flows.ts or ARCHITECTURE §7, run `pnpm help:build` and
  commit `apps/api/src/generated/*` (`pnpm verify` fails otherwise). Never edit the generated files by hand.
- Flows live ONLY in `packages/shared/src/flows.ts`. Change a flow: FEATURES.md table and flows.ts in the same change
  (see ARCHITECTURE.md §5). Never `UPDATE … SET status` outside `apps/api/src/lib/transitions.ts`.
- UIs render actions from `nextStates()`; never hard-code which status buttons exist.
- New schema = new migration file `apps/api/migrations/000N_*.sql`; never edit an applied one. Update the seed if needed.
- Migrations are **expand-only** (ADR-016): add tables or nullable/defaulted columns; never drop, rename or repurpose
  anything, and never add values to a v2 enum column. v2 (`version2_donor_recipient`) must keep running on the newest schema.
- Branches: all work goes on `main`, and **production always runs `main`** (owner, 2026-12-23): commit, push and
  `pnpm deploy` from `main`. `version3_chapters` is retired (level with `main` at `7e0855d`). v2 is
  `version2_donor_recipient` / tag `v2.0-donor-recipient` (fixes only, never deployed over v3 now that real users exist).
- New capabilities are modules (ADR-017): `packages/shared/src/modules/<id>.ts`, `apps/api/src/modules/<id>/`,
  `apps/web/src/modules/<id>/`, own migration, own feature-ID prefix (add it to `scripts/check-traceability.mjs`).
- Stay inside the free tier: no per-request heavy CPU (no password hashing), cap list queries, static assets via Workers Assets.
- Mobile (Expo SDK 58): read `apps/mobile/AGENTS.md`; add native packages with `npx expo install`. `Stack` is from `expo-router/stack`.
- Design: Confluence-inspired tokens (U1) in `apps/web/src/index.css` and `apps/mobile/src/constants/theme.ts`; Bridge branding only.
- Seed and sample data are fictional. Never put real personal data in seeds.

## End of every session
Tick tasks, move "Resume here", append a Session log entry (what changed, decisions, what was and was not verified),
update FEATURES statuses and ARCHITECTURE routes, then `pnpm verify` (and `pnpm smoke` when v3 modules changed).

## Commands
`pnpm db:reset:local` · `pnpm dev` (Worker + web on :8787) · `pnpm dev:web` (Vite HMR :5173) · `pnpm dev:mobile` ·
`pnpm verify` · `pnpm smoke` (v3 API suites; needs `pnpm dev`; reloads local sample data) · `pnpm deploy`
