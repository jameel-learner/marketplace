# Bridge: Deployment guide (local and production)

A step-by-step guide to running Bridge on your machine and deploying it to the **Cloudflare free tier**, plus mobile
builds. It assumes Windows (Git Bash or PowerShell) but works the same on macOS and Linux.

| | Local | Production |
| --- | --- | --- |
| API + web | `wrangler dev` on http://127.0.0.1:8787 | Cloudflare Worker `bridge` → `https://bridge.<your-subdomain>.workers.dev` |
| Database | Local D1 (SQLite file under `apps/api/.wrangler/`) | Cloudflare D1 `bridge-db` |
| Sign-in email | Not sent; the 6-digit code is shown on screen | Sent through Resend |
| Mobile | Expo Go / simulator against your machine | EAS build against the Worker URL |

---

## Part A: Local run

### A1. Prerequisites (once)

1. **Node.js 22 or newer**: `node -v`.
2. **pnpm**: `corepack enable` then `corepack prepare pnpm@latest --activate`, or `npm i -g pnpm`. Check with `pnpm -v`.
3. **Git**: `git --version`.
4. Mobile only: the **Expo Go** app on your phone, or Android Studio / Xcode simulators.

### A2. Get the code and install

```bash
git clone https://github.com/jameel-learner/marketplace.git
cd marketplace
pnpm install
```

`pnpm-workspace.yaml` already allows the two packages that need install scripts (`esbuild`, `workerd`).
If pnpm still says *"Ignored build scripts"*, run `pnpm approve-builds` and approve them.

### A3. Create the local database with sample data

```bash
pnpm db:reset:local
```

This does four things:
- creates `apps/api/.dev.vars` from `.dev.vars.example` (development mode, allowed origins);
- deletes any old local D1 data;
- applies `apps/api/migrations/*.sql`;
- loads `apps/api/seed/seed.sql`.

Run it again any time you want a clean slate.

### A4. Start the app

```bash
pnpm dev
```

This builds the web app, then starts the Worker. Open **http://127.0.0.1:8787**.

Sign in with a sample account. The code appears on screen in a yellow "Development mode" box.

| Email | Try this |
| --- | --- |
| `admin@bridge.example` | Coordinator console: offer inbox, seekers and matches, enrollments |
| `rizwan.khan@example.com` | Seeker journey with recommendations |
| `adil.rahman@example.com` | Seeker with a pending recommendation to apply to |
| `kashif.raza@example.com` | Provider with a service awaiting approval |

### A5. Optional: live-reload web development

In a second terminal, with `pnpm dev` still running:

```bash
pnpm dev:web          # http://localhost:5173, hot reload; /api is proxied to :8787
```

### A6. Optional: mobile app locally

```bash
cp apps/mobile/.env.example apps/mobile/.env
# edit EXPO_PUBLIC_API_URL:
#   iOS simulator / web:   http://localhost:8787
#   Android emulator:      http://10.0.2.2:8787
#   Physical phone:        http://<your PC's LAN IP>:8787  (run the API with: pnpm --filter @bridge/api dev -- --ip 0.0.0.0)
pnpm dev:mobile       # scan the QR code with Expo Go, or press a / i / w
```

### A7. Before committing

```bash
pnpm verify           # typecheck + tests + docs/code traceability check
```

---

### A-smoke. API smoke suites (v3, local only)

With `pnpm dev` running, `pnpm smoke` runs the chapters, forum, help, referrals and recognition suites
(`scripts/smoke/`, 439 checks, including the platform team, people directory, public site and the whole offering-to-batch path), reloading the sample data before each and leaving clean sample data behind. It wipes
the **local** database only. `pnpm smoke forum help` runs some; `SMOKE_PORT=8790 pnpm smoke` targets a Worker on
another port (for example when `pnpm dev` is busy or stuck: `cd apps/api && npx wrangler dev --port 8790`). Details: `scripts/smoke/README.md`.

## Part B: Production on Cloudflare (free tier)

You need:
- a Cloudflare account (free);
- a Resend account (free, 3,000 emails/month), for sign-in emails;
- optionally, a domain of your own to send email from.

### B1. Log in to Cloudflare from the CLI

```bash
cd apps/api
npx wrangler login        # opens the browser; sign in to Cloudflare and click "Allow"
npx wrangler whoami       # confirm the account email and note the Account ID
```

### B2. Create the production database

```bash
npx wrangler d1 create bridge-db
```

Copy the printed `database_id` into `apps/api/wrangler.jsonc`, replacing `00000000-0000-0000-0000-000000000000`.
Then commit that change. The id is not a secret.

### B3. Create the schema (and, optionally, the sample data)

```bash
pnpm db:migrate:remote    # applies migrations/*.sql to the Cloudflare D1
pnpm db:seed:remote       # OPTIONAL: loads the fictional sample marketplace (seed.sql + seed-2-scenarios.sql)
# Later, to replace sample data with a fresh copy (ONLY while prod has no real users):
# pnpm db:reseed:remote
```

Skip the seed for a real launch. If you do load it, nobody can sign in as the sample accounts, because their
`example.com` addresses cannot receive email. They exist only to populate the catalogue.

### B4. Set up email: Option B, Resend (alternative to Gmail)

1. Sign up at https://resend.com and create an **API key** with "Sending access".
2. To send to anyone, verify a domain in Resend (Domains → Add, then add the DNS records it shows).
   Without a verified domain, Resend only delivers to your own Resend account address. That is enough for a first test.
3. In `apps/api/wrangler.jsonc`, set `EMAIL_FROM`:
   - with your domain: `"Bridge <no-reply@yourdomain.com>"`;
   - for the first test: `"Bridge <onboarding@resend.dev>"`.

### B4a. Set up email: Option A, Gmail (recommended for now)

Sign-in codes are sent **from your Gmail address**. Gmail needs an *App Password*, which only you can create:

1. Open https://myaccount.google.com/security with the Gmail account that will send the emails.
2. Turn on **2-Step Verification** if it is off. App Passwords require it.
3. Open https://myaccount.google.com/apppasswords, type the name `Bridge` and click **Create**.
4. Copy the 16-character password (spaces don't matter). You won't see it again.
5. From `apps/api`, store the three Gmail secrets:

```bash
npx wrangler secret put SMTP_USER     # your Gmail address (the sender)
npx wrangler secret put SMTP_PASS     # the 16-character App Password from step 4
npx wrangler secret put DEMO_INBOX    # inbox that receives codes for sample accounts (usually the same Gmail)
```

Secrets apply immediately; no redeploy is needed. Gmail allows about 500 emails a day, which is fine for a pilot.
Use a Gmail account made for Bridge (not a personal one): every sign-in email shows it as the sender ("Bridge
<address>"). Keep the address out of the repository (it is public).

**Check it works:** on the live site, sign in with a real address you can read. The 6-digit code should arrive from the
Bridge Gmail within a minute (look in Spam the first time and mark it "Not spam"). Sample-account codes go to
`DEMO_INBOX`. If no code arrives: `npx wrangler tail` while you sign in shows the SMTP error; a wrong App Password
shows as an authentication failure. **Before inviting real users,** turn demo login off (B7a).

### B5. Store the secrets in Cloudflare

```bash
npx wrangler secret put RESEND_API_KEY     # paste the Resend key when prompted
npx wrangler secret put OTP_PEPPER         # paste any long random string, e.g. the output of:
                                           #   node -e "console.log(crypto.randomUUID()+crypto.randomUUID())"
```

Secrets are never stored in the repo. `.dev.vars` is git-ignored.

### B6. Deploy

```bash
cd ../..                  # repo root
pnpm deploy               # builds apps/web, then deploys the Worker with the web assets
```

Wrangler prints the URL, e.g. `https://bridge.<your-subdomain>.workers.dev`. Check it:

```bash
curl https://bridge.<your-subdomain>.workers.dev/api/health    # {"ok":true,"env":"production"}
```

### B7. Make yourself the first admin

Sign in once on the live site with your own email so your user exists. Then grant yourself the Super Admin role:

```bash
cd apps/api
npx wrangler d1 execute bridge-db --remote --command \
  "INSERT INTO user_roles (user_id, role, industry_id) SELECT id, 'super_admin', '*' FROM users WHERE email = 'YOUR-EMAIL'"
```

Sign out and in again. "Coordinate" now appears in the navigation. Grant other coordinators per industry the same way,
with `'admin'` and `'it'` (or `'civil'`, `'manufacturing'`).

### B7a. Demo login (off in production since the launch, 2026-12-23)

`DEMO_LOGIN` is `"off"` in `apps/api/wrangler.jsonc` and `on` locally (`.dev.vars`). When it was on, While it is on, clicking any sample account on the Sign in
page signs you straight in (no code), so every dashboard can be explored. Real email addresses still get a code.
`super@bridge.example` is excluded.

Turned off at the launch together with removing the `DEMO_INBOX` secret (`npx wrangler secret delete DEMO_INBOX`), so
nobody can sign in as a sample account. Never turn it on again in production while real users are there.

### B7b. Sample data only inside Help (H7, launch 2026-12-23)

`SAMPLE_DATA` in `wrangler.jsonc` is `"help-only"`: live lists, pages, counts, queues, matches and referral routes
leave out rows owned by sample accounts; Help still shows them as examples. Nothing is deleted; `"visible"` and a
deploy show them again. Locally `.dev.vars` sets `SAMPLE_DATA=visible` (added by `pnpm dev` if missing). To see the
launch view locally: `cd apps/api && pnpm exec wrangler dev --port 8791 --var SAMPLE_DATA:help-only`, and
`node scripts/smoke/samples.mjs http://127.0.0.1:8791/api` checks it.

### B7d. Contact page inbox (U9)

Messages from `/contact` are saved in `contact_messages` (migration 0012) and emailed to `CONTACT_INBOX` if that
secret is set, otherwise to the sending Gmail account (`SMTP_USER`). To use another inbox:
`npx wrangler secret put CONTACT_INBOX`. Locally (no mail driver) messages are only saved.

### B7c. Platform team (A20)

Super admins manage the team in the Facilitator console → **Team**: add someone who has signed up, by email, as a super
admin or a facilitator (all industries or one); remove them. The first real super admin was granted once on the
production database (owner's account; the address is not recorded in this public repo):
`npx wrangler d1 execute bridge-db --remote --command "INSERT OR IGNORE INTO user_roles (user_id, role, industry_id) SELECT id, 'super_admin', '*' FROM users WHERE lower(email) = '<owner email>'"`.
Use that command only to recover if no real super admin is left.

### B8. Optional: custom domain

Cloudflare dashboard → Workers & Pages → `bridge` → Settings → Domains & Routes → Add a custom domain on a zone you
own. Also add that origin to `ALLOWED_ORIGINS` in `wrangler.jsonc` only if a *different* origin (such as Expo web)
must call the API.

### B9. Recommended before public launch

- Cloudflare dashboard → Security → WAF → **Rate limiting rule**: path starts with `/api/auth/`, about 10 requests per minute per IP (free tier allows one rule).
- Turn on **Workers Logs** (already set by `observability.enabled`) and look at the Worker's Logs tab after deploys.

### B10. Updating production later

```bash
git pull
pnpm verify
# if you added a migration file:
pnpm --filter @bridge/api db:migrate:remote
pnpm deploy
```

Rollback: Cloudflare dashboard → Workers & Pages → `bridge` → Deployments → pick the previous version → Rollback.
D1 has Time Travel (point-in-time restore; 7 days of history on the free plan, 30 on paid):
`npx wrangler d1 time-travel restore bridge-db --timestamp <ISO time>`.

---

### B11. Upgrade an existing database (2026-11-25 flowchart release)

The flowchart release adds migration `0002_flowchart.sql` and the additive sample pack `seed-3-flowchart.sql`.
On a production database that already has packs 1 and 2, run once:

```bash
pnpm --filter @bridge/api db:migrate:remote   # applies 0002 (new columns and tables only)
pnpm --filter @bridge/api db:seed3:remote     # costs, companies, franchises, needs, portfolios, batches and projects
pnpm deploy
```

Run `db:seed3:remote` once. A second run stops at the first duplicate id. To start the sample data over, use
`db:reseed:remote` (it wipes and reloads every sample pack, 1–8 on v3; never on a database with real users).

### B12. Deploy from a version branch (v2 or v3), same Worker

Both lines deploy to the same Worker (`bridge`) and the same database (`bridge-db`); see ADR-016 and
ARCHITECTURE.md §14.

| You want live | Branch | Notes |
| --- | --- | --- |
| v2 (donor / recipient / facilitator) | `version2_donor_recipient` (or tag `v2.0-donor-recipient`) | Never run migrations or reseeds from here once v3 has run |
| v3 (live, **always**) | `main` | Production always runs `main` (ADR-033). Applies the v3 migrations; they are additive |

```bash
git checkout main                     # production always runs main (ADR-033)
pnpm install
pnpm verify
# v3 only, and only when the branch added a migration file:
pnpm --filter @bridge/api db:migrate:remote
pnpm deploy
curl https://bridge.<subdomain>.workers.dev/api/health   # shows the branch and commit that are live
```

**First v3 deploy on the existing database** (once): from `version3_chapters`,
`pnpm --filter @bridge/api db:migrate:remote` (applies `0003_chapters.sql` to `0007_recognition.sql`), then
optionally `pnpm --filter @bridge/api db:seed4:remote` (sample chapters; needs packs 1–3 loaded), `db:seed5:remote`
(sample forum posts), `db:seed6:remote` (help requests), `db:seed7:remote` (companies, workplaces, referral
requests) and `db:seed8:remote` (points), in that order, then `pnpm deploy`. `wrangler.jsonc` has
`MODULES: "chapters,referrals,recognition"`.
The flowchart release (B11) must be applied first if it has not been.

**Switch a module off without changing branch:** set `MODULES` in `wrangler.jsonc` to `"none"` (everything off), or
list only the modules you want (for example `"chapters,referrals"` turns recognition off) and deploy. The
switched-off routes answer 404 and the nav hides them; the data stays. Referrals and recognition need chapters.

**Fast rollback** without checking anything out: Cloudflare dashboard → Workers & Pages → `bridge` → Deployments →
pick the deployment whose message names the branch you want → Rollback. Code only; the database is unchanged, which
is safe because migrations are expand-only.

**Rules**
- Run `db:migrate:remote` and `db:reseed:remote` only from the newest branch (`version3_chapters`).
- Do not put a destructive migration (drop, rename) on any branch while v2 must stay deployable.
- After switching back to v2, v3 data (chapters, posts, referrals) stays in the database unused and reappears when v3
  is deployed again.
- If a v3 deploy wrote bad data, restore with D1 Time Travel (B10) before redeploying.

### B13. First v3 release to production (checklist)

**Done 2026-11-28** from `version3_chapters` at `b4ca341` (owner approved, with sample packs). Restore bookmark taken
before the migrations: `00000059-00000000-00005131-89df9708823ad0c0a786e210fbdc8e3f`. Migrations 0003–0007 applied;
packs 4–8 loaded (9 chapters, 39 memberships, 12 posts, 5 referral requests, 15 point entries); Worker version
`969376b3-19f2-4163-a353-95af32074897`. Live checks passed (below). Use the same steps for later v3 releases, skipping
what is already applied (`db:migrate:remote` only applies new files; never reload a sample pack).

**Later releases:** 2026-12-24 `0901338` from `main` (open services and batches, ADR-036; recurring or one-time, ADR-037):
bookmark `00000133-00000000-0000514b-204426c98d968dce3a7809debf0328d0`, migration 0013 (`services.runs`), Worker version
`2bf95cad-424d-4978-a32b-b1c567b80c57`.
2026-12-24 `26e578e` from `main` (offers convert only through Build service): bookmark
`0000012e-00000000-0000514b-e69f16875667210e39b31df8bd9710af`, no migration, Worker version
`d39d473c-b8f8-4002-8f67-aff4d216d732`. Offering `of-031df34b-8e61` put back to "in design" on the owner's request.
2026-12-23 `16fe007` from `main` (simple site structure, ADR-035): bookmark
`00000120-00000000-0000514a-636aab5fd90592b8ca49e0eeafb89b2e`, migration 0012 (`contact_messages`), Worker version
`ce76744a-293e-44f5-a239-e91b2dffe14e`.
2026-12-23 `9e4af4a` from `main` (terminology, ADR-034): bookmark
`0000011e-00000000-0000514a-ea560523ed2a955a578eaeb81cb5de5c`, no migration, Worker version
`77b516dd-d3b2-4929-99a8-8e346e31c6c4`.
2026-12-23 `a59907f` from `main` (A21 People, A7 triage fix): bookmark
`0000011c-00000000-0000514a-b04f3ee966fe555e7409b7d6ce660921`, no migration, Worker version
`0422cc6e-0a90-4b80-8188-d59bba7b290a`. One application to a hidden sample training declined on the owner's decision
(Session 23).
2026-12-23 `c5d15f3` (docs and Help text after the launch, sign-in page without sample
accounts): bookmark `00000114-00000000-0000514a-496446ad583e655fb06120f38c2c6b37`, no migration, Worker version
`8c3401a3-7541-4926-a123-0686580cd7c5`; `main` level with `version3_chapters`.
2026-12-23 **launch** (H7, A20; ADR-032): bookmark
`00000110-00000000-0000514a-946bba13ce5c64f1316076cace6a6ff8`, no migration, `DEMO_LOGIN` off, `SAMPLE_DATA` help-only,
`DEMO_INBOX` deleted, first real super admin granted (B7c). From now on **never** load seed packs or run `wipe.sql`
on production.
2026-11-28 `7e57538` (CH13 suspensions): bookmark
`0000005c-00000000-00005131-58147f038f55801c1bb55f59d5b9e1f9`, migration 0008, Worker version
`0ede8199-6f70-408b-b636-d9c8a575d339`. Releases that add a sample pack (for example `db:seed9:remote`) list it in the
plan's session log; load only the new pack.
2026-11-28 `7b9b9ea` (HL help assistant): bookmark `00000064-00000000-00005131-50589a86e11e854d4be7df78e9bc12d7`,
migration 0011, Worker version `0ab43c2b-caba-4c14-bb3c-c1637d425739`.
2026-11-28 `e623ca3` (CH11 weekly digest): bookmark `00000063-00000000-00005131-203952475a7784c12b777a40bf07f034`, migration
0010, Cron Trigger `30 3-12 * * 1` registered by the deploy, Worker version `1aa6e7af-a9b8-4619-9756-0f73bd08a6cc`.
2026-11-28 `e6cf585` (RF6 suggested referrers): bookmark `00000062-00000000-00005131-df818b52e4ebe18a9f8da223f3ffc5cb`, no
migration, Worker version `830fdd9b-fc4e-4b87-86ee-20ba3b9b3398`.
2026-11-28 `b931026` (CH12 playbook): bookmark `0000005f-00000000-00005131-c06ee24df6fb6174949900a5ace05c9b`, migration
0009, `db:seed9:remote`, Worker version `1ddb3659-6bf2-4179-97f2-44970bffc902`.

**Help assistant (HL, ADR-030).** The release with `0011_help.sql` adds the `help` module (`MODULES` lists it) and needs
the `OPENROUTER_API_KEY` secret (set by the owner on 2026-11-28; without it Help answers with keyword search). Set a
spending limit on the OpenRouter key; `HELP_DAILY_LIMIT` in `wrangler.jsonc` caps written answers per day for everyone.
`pnpm deploy` runs `pnpm help:build` first: with the key in `apps/api/.dev.vars` it also embeds new or changed topics
(fractions of a cent) for semantic search; commit the regenerated `apps/api/src/generated/*` before releasing, so the
stamp is not `-dirty`.
Setting the key without pasting (Ctrl+V in the Windows prompt can store a control character instead of the key), from
`apps/api` in PowerShell, using the key already in `.dev.vars`:
`(Select-String -Path .dev.vars -Pattern '^OPENROUTER_API_KEY=(.+)

**Weekly digest (CH11).** The first release with `0010_digest.sql` also registers the Cron Trigger (Mondays 03:30–12:30
UTC). Check it in the dashboard (Workers & Pages → `bridge` → Settings → Triggers). To see what a lead receives without
waiting for Monday, sign in as a lead and use "Email me a test" on a chapter page. Sample accounts never get the
weekly digest in production (`DIGEST_SAMPLES` is `"off"`); real leads do, once real users lead chapters.

**Scripting a release:** never pipe a step whose failure must stop the chain (`git push … | tail` hides the failure
from `&&`). Run each step on its own, or use `set -o pipefail`. `git push` can wait on a Git Credential Manager
sign-in window; if it hangs, sign in to GitHub in your own terminal (`git push`) and retry. Since 2026-11-28 the
repository pushes over SSH (`git@github.com:jameel-learner/marketplace.git`, key added by the owner), which needs no
prompt.

State checked on 2026-11-28 (read-only): production has migrations 0001–0002 applied and 0003–0007 pending; 41 users,
all sample accounts (no real users); secrets `DEMO_INBOX`, `OTP_PEPPER`, `SMTP_USER` set, `SMTP_PASS` not set (email
still off, N1); last deploy 2026-11-25 (v2). `pnpm deploy -- --dry-run` from `version3_chapters` bundles about 1 MB
with `MODULES: "chapters,referrals,recognition"`.

Run from a clean `version3_chapters` checkout (the stamp must not say `-dirty`):

```bash
git status                                   # nothing to commit
pnpm install && pnpm verify                  # green
pnpm dev   # then, in a second terminal:  pnpm smoke   (all suites PASS), then stop pnpm dev

cd apps/api
npx wrangler d1 time-travel info bridge-db   # 1. note the bookmark: the database as it is now
pnpm db:migrate:remote                       # 2. applies 0003_chapters … 0007_recognition (new tables / nullable columns only)
pnpm db:seed4:remote                         # 3. optional sample data, in this order, once each:
pnpm db:seed5:remote                         #    forum posts
pnpm db:seed6:remote                         #    help requests
pnpm db:seed7:remote                         #    companies, workplaces, referral requests
pnpm db:seed8:remote                         #    points
cd ../..
pnpm deploy                                  # 4. builds the web app and deploys the Worker with the stamp
```

Then check the live site:

1. `curl https://bridge.<subdomain>.workers.dev/api/health` shows `"branch": "version3_chapters"` and the commit.
2. `/api/meta` lists `chapters`, `referrals` and `recognition`.
3. In a browser: the new logo in the header and on Sign in; Chapters, a chapter page with its forum (sign in as a
   member, for example `zainab.hashmi@example.com`), Referrals and Recognition.
4. The v2 pages still work: catalogue, a service page, the recipient and donor pages, `/facilitate`.

**If something is wrong:**

- Code only: Cloudflare dashboard → Workers & Pages → `bridge` → Deployments → roll back to the 2026-11-25 deployment,
  or deploy `version2_donor_recipient` (B12). The v3 tables stay and are ignored by v2.
- Data: `npx wrangler d1 time-travel restore bridge-db --bookmark=<bookmark from step 1>` returns the database to
  before the migrations (free plan keeps 7 days). Only needed if a migration or seed went wrong; it also undoes
  anything written since.
- A sample pack run twice stops at the first duplicate id and changes nothing more.

## Part C: Mobile app builds (Expo EAS)

1. `npm i -g eas-cli` (or use `npx eas-cli@latest`), then `eas login` with your Expo account (free).
2. `apps/mobile/eas.json` sets `EXPO_PUBLIC_API_URL` to the production Worker for the `preview` and `production`
   profiles. If your Worker URL changes, update it there (it is baked into the app at build time).
3. `cd apps/mobile && eas init` (links the project and writes the project id into `app.json`; commit that change).
4. APK for sideloading: `eas build --profile preview --platform android`. The `preview` profile has
   `android.buildType: "apk"`, so the result is an installable `.apk`. The build runs on Expo's free cloud
   (queue of a few minutes up to about an hour). Open the link or QR code it prints on the phone, download, and allow
   "install unknown apps" for the browser when Android asks.
5. Store builds: `eas build --profile production`, then `eas submit`. This needs Google Play / Apple developer accounts.

The mobile app talks to the same Worker. No extra Cloudflare setup is needed: native apps don't use CORS, and sign-in
returns a token that is stored in the device keychain.

---

## Part D: Optional: deploy automatically from GitHub

Add `.github/workflows/deploy.yml` (a template is below) and two repository secrets:
- `CLOUDFLARE_API_TOKEN`: Cloudflare dashboard → My Profile → API Tokens → template **"Edit Cloudflare Workers"**, plus *D1: Edit*.
- `CLOUDFLARE_ACCOUNT_ID`: from `wrangler whoami`.

```yaml
name: deploy
on: { push: { branches: [main] } }
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm verify
      - run: pnpm --filter @bridge/api db:migrate:remote
        env: { CLOUDFLARE_API_TOKEN: '${{ secrets.CLOUDFLARE_API_TOKEN }}', CLOUDFLARE_ACCOUNT_ID: '${{ secrets.CLOUDFLARE_ACCOUNT_ID }}' }
      - run: pnpm deploy
        env: { CLOUDFLARE_API_TOKEN: '${{ secrets.CLOUDFLARE_API_TOKEN }}', CLOUDFLARE_ACCOUNT_ID: '${{ secrets.CLOUDFLARE_ACCOUNT_ID }}' }
```

---

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `Ignored build scripts: esbuild, workerd` | Run `pnpm approve-builds` and approve both. |
| `wrangler dev` says the assets directory is missing | Run `pnpm dev` from the root (it builds the web first), or `pnpm --filter @bridge/web build`. |
| Sign-in in production returns "Email is not configured" | No email driver: set `SMTP_PASS` (Gmail, B4a; `SMTP_USER` alone is not enough) or `RESEND_API_KEY` (B4). Check with `npx wrangler secret list`. |
| "Could not send email" with Gmail | Wrong App Password, 2-Step Verification off, or `SMTP_USER` is not the account that created the App Password. Run `npx wrangler tail` while signing in to see the SMTP error. |
| A sample account says the code went to the demo inbox | By design: sample addresses cannot receive mail, so their codes go to `DEMO_INBOX`. |
| The code email never arrives | The Resend domain is not verified, or `EMAIL_FROM` is not on a verified domain (B4). Check Resend → Logs. |
| `no such table` in production | Migrations were not applied: `pnpm --filter @bridge/api db:migrate:remote`. |
| EAS says "SDK < 41", asks for a new application id, or fails in "Install dependencies" | You ran `eas` from the repo root. Always run it from `apps/mobile`, and delete any `eas.json`/`app.json` it generated at the root. |
| The mobile app can't reach the API | Check `EXPO_PUBLIC_API_URL`. Android emulator → `10.0.2.2`. A phone needs your LAN IP and `--ip 0.0.0.0`. |
| "Please wait a minute before requesting another code" | The OTP resend limit is 60 s per email, by design. |
).Matches[0].Groups[1].Value.Trim() | pnpm exec wrangler secret put OPENROUTER_API_KEY`.
It takes effect without a redeploy. Check: `wrangler tail bridge` while asking a question; a rejected call logs
`help ask failed … (key length N, …)` (the shape only, never the key). A working key gives answers with `"source":"ai"`.

**Weekly digest (CH11).** The first release with `0010_digest.sql` also registers the Cron Trigger (Mondays 03:30–12:30
UTC). Check it in the dashboard (Workers & Pages → `bridge` → Settings → Triggers). To see what a lead receives without
waiting for Monday, sign in as a lead and use "Email me a test" on a chapter page. Sample accounts never get the
weekly digest in production (`DIGEST_SAMPLES` is `"off"`); real leads do, once real users lead chapters.

**Scripting a release:** never pipe a step whose failure must stop the chain (`git push … | tail` hides the failure
from `&&`). Run each step on its own, or use `set -o pipefail`. `git push` can wait on a Git Credential Manager
sign-in window; if it hangs, sign in to GitHub in your own terminal (`git push`) and retry. Since 2026-11-28 the
repository pushes over SSH (`git@github.com:jameel-learner/marketplace.git`, key added by the owner), which needs no
prompt.

State checked on 2026-11-28 (read-only): production has migrations 0001–0002 applied and 0003–0007 pending; 41 users,
all sample accounts (no real users); secrets `DEMO_INBOX`, `OTP_PEPPER`, `SMTP_USER` set, `SMTP_PASS` not set (email
still off, N1); last deploy 2026-11-25 (v2). `pnpm deploy -- --dry-run` from `version3_chapters` bundles about 1 MB
with `MODULES: "chapters,referrals,recognition"`.

Run from a clean `version3_chapters` checkout (the stamp must not say `-dirty`):

```bash
git status                                   # nothing to commit
pnpm install && pnpm verify                  # green
pnpm dev   # then, in a second terminal:  pnpm smoke   (all suites PASS), then stop pnpm dev

cd apps/api
npx wrangler d1 time-travel info bridge-db   # 1. note the bookmark: the database as it is now
pnpm db:migrate:remote                       # 2. applies 0003_chapters … 0007_recognition (new tables / nullable columns only)
pnpm db:seed4:remote                         # 3. optional sample data, in this order, once each:
pnpm db:seed5:remote                         #    forum posts
pnpm db:seed6:remote                         #    help requests
pnpm db:seed7:remote                         #    companies, workplaces, referral requests
pnpm db:seed8:remote                         #    points
cd ../..
pnpm deploy                                  # 4. builds the web app and deploys the Worker with the stamp
```

Then check the live site:

1. `curl https://bridge.<subdomain>.workers.dev/api/health` shows `"branch": "version3_chapters"` and the commit.
2. `/api/meta` lists `chapters`, `referrals` and `recognition`.
3. In a browser: the new logo in the header and on Sign in; Chapters, a chapter page with its forum (sign in as a
   member, for example `zainab.hashmi@example.com`), Referrals and Recognition.
4. The v2 pages still work: catalogue, a service page, the recipient and donor pages, `/facilitate`.

**If something is wrong:**

- Code only: Cloudflare dashboard → Workers & Pages → `bridge` → Deployments → roll back to the 2026-11-25 deployment,
  or deploy `version2_donor_recipient` (B12). The v3 tables stay and are ignored by v2.
- Data: `npx wrangler d1 time-travel restore bridge-db --bookmark=<bookmark from step 1>` returns the database to
  before the migrations (free plan keeps 7 days). Only needed if a migration or seed went wrong; it also undoes
  anything written since.
- A sample pack run twice stops at the first duplicate id and changes nothing more.

## Part C: Mobile app builds (Expo EAS)

1. `npm i -g eas-cli` (or use `npx eas-cli@latest`), then `eas login` with your Expo account (free).
2. `apps/mobile/eas.json` sets `EXPO_PUBLIC_API_URL` to the production Worker for the `preview` and `production`
   profiles. If your Worker URL changes, update it there (it is baked into the app at build time).
3. `cd apps/mobile && eas init` (links the project and writes the project id into `app.json`; commit that change).
4. APK for sideloading: `eas build --profile preview --platform android`. The `preview` profile has
   `android.buildType: "apk"`, so the result is an installable `.apk`. The build runs on Expo's free cloud
   (queue of a few minutes up to about an hour). Open the link or QR code it prints on the phone, download, and allow
   "install unknown apps" for the browser when Android asks.
5. Store builds: `eas build --profile production`, then `eas submit`. This needs Google Play / Apple developer accounts.

The mobile app talks to the same Worker. No extra Cloudflare setup is needed: native apps don't use CORS, and sign-in
returns a token that is stored in the device keychain.

---

## Part D: Optional: deploy automatically from GitHub

Add `.github/workflows/deploy.yml` (a template is below) and two repository secrets:
- `CLOUDFLARE_API_TOKEN`: Cloudflare dashboard → My Profile → API Tokens → template **"Edit Cloudflare Workers"**, plus *D1: Edit*.
- `CLOUDFLARE_ACCOUNT_ID`: from `wrangler whoami`.

```yaml
name: deploy
on: { push: { branches: [main] } }
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm verify
      - run: pnpm --filter @bridge/api db:migrate:remote
        env: { CLOUDFLARE_API_TOKEN: '${{ secrets.CLOUDFLARE_API_TOKEN }}', CLOUDFLARE_ACCOUNT_ID: '${{ secrets.CLOUDFLARE_ACCOUNT_ID }}' }
      - run: pnpm deploy
        env: { CLOUDFLARE_API_TOKEN: '${{ secrets.CLOUDFLARE_API_TOKEN }}', CLOUDFLARE_ACCOUNT_ID: '${{ secrets.CLOUDFLARE_ACCOUNT_ID }}' }
```

---

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `Ignored build scripts: esbuild, workerd` | Run `pnpm approve-builds` and approve both. |
| `wrangler dev` says the assets directory is missing | Run `pnpm dev` from the root (it builds the web first), or `pnpm --filter @bridge/web build`. |
| Sign-in in production returns "Email is not configured" | No email driver: set `SMTP_PASS` (Gmail, B4a; `SMTP_USER` alone is not enough) or `RESEND_API_KEY` (B4). Check with `npx wrangler secret list`. |
| "Could not send email" with Gmail | Wrong App Password, 2-Step Verification off, or `SMTP_USER` is not the account that created the App Password. Run `npx wrangler tail` while signing in to see the SMTP error. |
| A sample account says the code went to the demo inbox | By design: sample addresses cannot receive mail, so their codes go to `DEMO_INBOX`. |
| The code email never arrives | The Resend domain is not verified, or `EMAIL_FROM` is not on a verified domain (B4). Check Resend → Logs. |
| `no such table` in production | Migrations were not applied: `pnpm --filter @bridge/api db:migrate:remote`. |
| EAS says "SDK < 41", asks for a new application id, or fails in "Install dependencies" | You ran `eas` from the repo root. Always run it from `apps/mobile`, and delete any `eas.json`/`app.json` it generated at the root. |
| The mobile app can't reach the API | Check `EXPO_PUBLIC_API_URL`. Android emulator → `10.0.2.2`. A phone needs your LAN IP and `--ip 0.0.0.0`. |
| "Please wait a minute before requesting another code" | The OTP resend limit is 60 s per email, by design. |
