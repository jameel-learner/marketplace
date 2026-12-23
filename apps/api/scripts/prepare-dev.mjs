// Prepares local dev: creates .dev.vars from the example and an empty web build
// folder so `wrangler dev` can start before the web app is built.
// With --reset-db it also deletes the local D1 state.
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
if (!existsSync(join(root, '.dev.vars'))) {
  copyFileSync(join(root, '.dev.vars.example'), join(root, '.dev.vars'));
  console.log('Created apps/api/.dev.vars from .dev.vars.example');
}
// H7: production hides sample data (SAMPLE_DATA = "help-only"); local dev and the smoke tests need it visible.
const vars = readFileSync(join(root, '.dev.vars'), 'utf8');
if (!/^SAMPLE_DATA=/m.test(vars)) {
  appendFileSync(join(root, '.dev.vars'), `${vars.endsWith('\n') ? '' : '\n'}SAMPLE_DATA=visible\n`);
  console.log('Added SAMPLE_DATA=visible to apps/api/.dev.vars');
}
mkdirSync(join(root, '..', 'web', 'dist'), { recursive: true });
if (process.argv.includes('--reset-db')) {
  rmSync(join(root, '.wrangler', 'state', 'v3', 'd1'), { recursive: true, force: true });
  console.log('Deleted local D1 state');
}
