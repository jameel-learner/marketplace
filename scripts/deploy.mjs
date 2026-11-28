#!/usr/bin/env node
/**
 * `pnpm deploy` (via @bridge/api's deploy script): deploys the Worker with the git branch
 * and commit stamped in, so `GET /api/health` and `/api/meta` show which version is live
 * (ADR-016, DEPLOYMENT.md B12). Extra arguments pass through, e.g. `-- --dry-run`.
 *
 * @feature PL1
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

let branch = 'unknown';
let commit = 'unknown';
try {
  branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  commit = git('rev-parse', '--short', 'HEAD');
  if (git('status', '--porcelain', '--untracked-files=no')) commit += '-dirty';
} catch {
  console.warn('deploy: git not available; deploying without a branch stamp');
}

console.log(`\n  Deploying Bridge from branch "${branch}" at ${commit}\n`);
if (commit.endsWith('-dirty')) console.warn('  Warning: uncommitted changes are included in this deploy.\n');

const args = [
  'exec', 'wrangler', 'deploy',
  '--var', `BUILD_BRANCH:${branch}`,
  '--var', `BUILD_COMMIT:${commit}`,
  '--message', `${branch}@${commit}`,
  ...process.argv.slice(2),
];
const res = spawnSync('pnpm', args, { cwd: join(root, 'apps', 'api'), stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(res.status ?? 1);
