// Runs the v3 API smoke suites against a running local Worker (`pnpm dev`, http://127.0.0.1:8787),
// reloading the sample data (wipe + seed packs 1-9) before each suite, because every suite writes.
// Usage: pnpm smoke            (all suites)
//        pnpm smoke forum help (only these)
//        SMOKE_PORT=8790 pnpm smoke  (a Worker on another port)
// LOCAL ONLY: it wipes the local D1 database. Never point it at production.
// v2-on-v3.mjs is not run here: it needs a v2 Worker on :8788 (see docs/DEPLOYMENT.md B12).
//
// @feature PL1 CH1 CH6 CH8 RF2 RC1
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const api = join(here, '..', '..', 'apps', 'api');
const ALL = ['chapters', 'forum', 'help', 'referrals', 'recognition', 'digest', 'assistant', 'team', 'people', 'site', 'match'];
const asked = process.argv.slice(2);
const suites = asked.length ? asked : ALL;
const unknown = suites.filter((s) => !ALL.includes(s));
if (unknown.length) {
  console.error(`Unknown suite(s): ${unknown.join(', ')}. Choose from: ${ALL.join(', ')}`);
  process.exit(2);
}

const base = `http://127.0.0.1:${process.env.SMOKE_PORT ?? '8787'}/api`;
const health = await fetch(`${base}/health`).catch(() => null);
if (!health?.ok) {
  console.error(`No local Worker on ${base}. Start it with \`pnpm dev\` first (or set SMOKE_PORT).`);
  process.exit(2);
}

const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'pipe'], shell: true }).toString();

/** Wipe + reseed. A failure here (for example a new table missing from seed/wipe.sql) stops the run loudly. */
function reload(attempt = 1) {
  try {
    run('pnpm exec wrangler d1 execute bridge-db --local --file seed/wipe.sql', api);
    run('pnpm db:seed:local', api);
  } catch (e) {
    // A busy local database (the Worker writing at the same moment) can fail once; try again before giving up.
    if (attempt < 2) return reload(attempt + 1);
    const out = `${e.stdout ?? ''}${e.stderr ?? ''}`.split('\n').map((l) => l.trim()).filter(Boolean);
    console.error('\nCould not reload the sample data. Is every new table in apps/api/seed/wipe.sql (children first)?');
    console.error((out.filter((l) => /ERROR|failed|constraint|locked/i.test(l)).slice(0, 3).join('\n') || out.slice(-3).join('\n') || e.message).slice(0, 600));
    process.exit(1);
  }
}

const results = [];
for (const suite of suites) {
  process.stdout.write(`\n== ${suite}: reloading sample data… `);
  reload();
  console.log('done');
  let out = '';
  let ok = true;
  try {
    out = run(`node ${join(here, `${suite}.mjs`)} ${base}`, here);
  } catch (e) {
    ok = false;
    out = `${e.stdout ?? ''}${e.stderr ?? ''}`;
  }
  for (const line of out.split('\n')) if (/FAIL|passed/.test(line)) console.log(line);
  results.push({ suite, ok });
}

// Leave clean sample data behind.
reload();
console.log(`\n${results.map((r) => `${r.ok ? 'PASS' : 'FAIL'} ${r.suite}`).join('\n')}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
