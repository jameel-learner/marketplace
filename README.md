# Bridge

A coordinated marketplace that pairs people affected by industry disruption (job seekers, upskillers, domain switchers,
freelancers) with volunteers who already adapted (trainers, mentors, hiring managers, companies with project work).
Coordinators curate every service and align every seeker. IT is the launch industry; Civil and Manufacturing are pilots
configured as data.

| Part | Stack | Runs on |
| --- | --- | --- |
| `apps/api` | Hono on Cloudflare Workers, D1 | Cloudflare Workers (free tier) |
| `apps/web` | React 19, React Router 7, TanStack Query, Tailwind 4 | Same Worker, as static assets |
| `apps/mobile` | Expo SDK 58, expo-router | iOS / Android via EAS |
| `packages/shared` | Types, zod schemas, flows, matching, API client | Imported by all three |

## Quick start

```bash
pnpm install
pnpm db:reset:local   # local D1 + sample data
pnpm dev              # http://127.0.0.1:8787
```

Sign in as `admin@bridge.example` (coordinator) or `rizwan.khan@example.com` (seeker). In development the 6-digit code
is shown on screen. More sample accounts are listed in [docs/FEATURES.md](docs/FEATURES.md#sample-data).

## Versions

| Version | Branch | What it adds |
| --- | --- | --- |
| v2 | `version2_donor_recipient` (tag `v2.0-donor-recipient`) | Donor / recipient / facilitator marketplace |
| v3 | `version3_chapters` | Chapters, forum and help requests, referrals, recognition, as switchable modules (`MODULES` in `apps/api/wrangler.jsonc`) |

Both deploy to the same Worker and database (ADR-016, docs/DEPLOYMENT.md B12). `GET /api/health` shows which branch
and commit are live; `GET /api/meta` lists the modules that are on.

## Docs

- [FEATURES.md](docs/FEATURES.md): what Bridge does (source of truth).
- [ARCHITECTURE.md](docs/ARCHITECTURE.md): how it is built, route maps.
- [DEPLOYMENT.md](docs/DEPLOYMENT.md): step-by-step local run and Cloudflare production deploy.
- [IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md): phases, progress, where to resume.
- [DECISIONS.md](docs/DECISIONS.md): why.

Help: the **Help** button on every page explains every feature and workflow, generated from `docs/FEATURES.md` by
`pnpm help:build` (run by `pnpm build` and `pnpm deploy`; `pnpm verify` fails if it is stale).

`pnpm verify` runs typecheck, tests and the docs↔code traceability check. With `pnpm dev` running, `pnpm smoke` runs
the v3 API smoke suites against the local database (it reloads the sample data).
