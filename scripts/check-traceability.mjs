#!/usr/bin/env node
/**
 * Keeps docs and code connected (run: pnpm check:trace, part of pnpm verify).
 *
 *  1. Every `@feature <ID>` tag in code names an ID that exists in docs/FEATURES.md.
 *  2. Every feature marked Built or Partial in FEATURES.md has at least one code tag.
 *  3. Every flow table in FEATURES.md (<!-- flow:<id> --> marker) matches
 *     packages/shared/src/flows.ts transition for transition, actor for actor.
 *  4. Every task ID cited in docs/IMPLEMENTATION_PLAN.md feature lists exists.
 *
 * Exits 1 with a readable list of problems; prints a coverage summary on success.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const features = readFileSync(join(root, 'docs', 'FEATURES.md'), 'utf8');
const plan = readFileSync(join(root, 'docs', 'IMPLEMENTATION_PLAN.md'), 'utf8');
const problems = [];

// ── 1+2: feature IDs and statuses ────────────────────────────────────────────
// Prefixes: v2 core (P S A M C T N CM K U), v3 platform and modules (PL CH RF RC), flows (FL).
// A new module prefix is added here and in FEATURES.md in the same change (ADR-017).
const ID = /^(?:P|S|A|M|C|T|N|CM|K|U|PL|CH|RF|RC|HL|FL)\d+$/;
const status = new Map();
for (const line of features.split('\n')) {
  const cells = line.split('|').map((c) => c.trim());
  if (cells.length < 4 || !ID.test(cells[1] ?? '')) continue;
  status.set(cells[1], cells[cells.length - 2]);
}
// Every flow defined in flows.ts is built by definition; planned flows (tables without a
// <!-- flow:id --> marker) are listed in FEATURES.md but not checked until they exist in code.
const { FLOWS } = await import(pathToFileURL(join(root, 'packages', 'shared', 'src', 'flows.ts')).href);
for (const flow of Object.values(FLOWS)) status.set(flow.featureId, 'Built');

const tags = new Map(); // id -> [files]
const SKIP = new Set(['node_modules', 'dist', '.wrangler', '.expo', 'ios', 'android']);
const EXT = new Set(['.ts', '.tsx', '.js', '.mjs', '.sql', '.css']);
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (EXT.has(extname(name)) && !p.endsWith('check-traceability.mjs')) {
      const text = readFileSync(p, 'utf8');
      for (const m of text.matchAll(/@feature\s+([A-Z0-9 ]+)/g)) {
        for (const id of m[1].trim().split(/\s+/)) {
          if (!ID.test(id)) continue;
          if (!tags.has(id)) tags.set(id, []);
          tags.get(id).push(relative(root, p).replace(/\\/g, '/'));
        }
      }
    }
  }
}
walk(join(root, 'apps'));
walk(join(root, 'packages'));

for (const [id, files] of tags) {
  if (!status.has(id)) problems.push(`Unknown feature ${id} tagged in ${[...new Set(files)].join(', ')} (add it to FEATURES.md or fix the tag)`);
  else if (status.get(id) === 'Planned' || status.get(id) === 'Dropped') {
    problems.push(`${id} is "${status.get(id)}" in FEATURES.md but code is tagged with it (${[...new Set(files)][0]}): update its status`);
  }
}
for (const [id, st] of status) {
  if ((st === 'Built' || st === 'Partial') && !tags.has(id)) {
    problems.push(`${id} is "${st}" in FEATURES.md but no code carries @feature ${id}`);
  }
}

// ── 3: flow tables vs flows.ts ───────────────────────────────────────────────
const key = (t) => `${t.from} -> ${t.to} [${[...t.actors].sort().join(', ')}]`;
for (const [flowId, flow] of Object.entries(FLOWS)) {
  const marker = `<!-- flow:${flowId} -->`;
  const at = features.indexOf(marker);
  if (at < 0) {
    problems.push(`FEATURES.md has no ${marker} table for flow "${flowId}"`);
    continue;
  }
  const rows = [];
  for (const line of features.slice(at + marker.length).split('\n').slice(1)) {
    if (!line.trim().startsWith('|')) break;
    const [, from, to, actors] = line.split('|').map((c) => c.trim());
    if (!from || from === 'From' || from.startsWith('---')) continue;
    rows.push({ from, to, actors: actors.split(',').map((a) => a.trim()) });
  }
  const docSet = new Set(rows.map(key));
  const codeSet = new Set(flow.transitions.map(key));
  for (const k of codeSet) if (!docSet.has(k)) problems.push(`Flow ${flowId}: code has "${k}" but FEATURES.md does not`);
  for (const k of docSet) if (!codeSet.has(k)) problems.push(`Flow ${flowId}: FEATURES.md has "${k}" but flows.ts does not`);
}

// ── 4: plan references ───────────────────────────────────────────────────────
for (const m of plan.matchAll(/Features:\s*([^\n]+)/g)) {
  for (const id of m[1].split(/[\s,]+/).filter((x) => ID.test(x))) {
    if (!status.has(id)) problems.push(`IMPLEMENTATION_PLAN.md cites unknown feature ${id}`);
  }
}

if (problems.length) {
  console.error(`Traceability check FAILED (${problems.length}):\n  - ${problems.join('\n  - ')}`);
  process.exit(1);
}
const count = (s) => [...status.values()].filter((v) => v === s).length;
console.log(
  `Traceability OK: ${status.size} features (${count('Built')} built, ${count('Partial')} partial, ${count('Planned')} planned), ` +
    `${tags.size} tagged in code, ${Object.keys(FLOWS).length} flows match docs.`,
);
