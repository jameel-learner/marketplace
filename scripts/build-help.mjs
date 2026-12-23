#!/usr/bin/env node
/**
 * Builds the Help knowledge base (HL2, ADR-030) from the source of truth, so every feature, flow and screen is in Help
 * without extra writing:
 *   docs/FEATURES.md       areas, features (ID, description, status), roles, flow intros
 *   flows.ts               every flow, state and move (the leaves)
 *   docs/ARCHITECTURE.md   §7 web routes: which screen shows which feature
 * Writes apps/api/src/generated/help-index.ts (committed). With OPENROUTER_API_KEY (env or apps/api/.dev.vars) it also
 * embeds changed topics for semantic search into apps/api/src/generated/help-vectors.ts; without it, Help still works
 * with keyword search.
 *
 *   node scripts/build-help.mjs           rebuild (pnpm help:build; also run by pnpm build and pnpm deploy)
 *   node scripts/build-help.mjs --check   exit 1 when the index is older than the docs (part of pnpm verify)
 *
 * @feature HL2 HL3
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const read = (...p) => readFileSync(join(root, ...p), 'utf8');
const featuresMd = read('docs', 'FEATURES.md');
const architectureMd = read('docs', 'ARCHITECTURE.md');
const flowsTs = read('packages', 'shared', 'src', 'flows.ts');
const outDir = join(root, 'apps', 'api', 'src', 'generated');
const INDEX_FILE = join(outDir, 'help-index.ts');
const VECTORS_FILE = join(outDir, 'help-vectors.ts');
const EMBED_MODEL = 'openai/text-embedding-3-small';
const DIMS = 256;

const sha = (s) => createHash('sha256').update(s).digest('hex');
/** Bump when the generator's output format or wording rules change, so --check asks for a rebuild. */
const GENERATOR_VERSION = 4;
const sourceHash = sha([GENERATOR_VERSION, featuresMd, architectureMd, flowsTs].join('\u0000')).slice(0, 16);

if (process.argv.includes('--check')) {
  const current = existsSync(INDEX_FILE) ? (readFileSync(INDEX_FILE, 'utf8').match(/sourceHash: '([0-9a-f]+)'/) ?? [])[1] : null;
  if (current !== sourceHash) {
    console.error('Help knowledge base is out of date with the docs. Run: pnpm help:build (and commit the generated files).');
    process.exit(1);
  }
  console.log(`Help index OK (${sourceHash}).`);
  process.exit(0);
}

// ── Plain language ───────────────────────────────────────────────────────────

const ACTOR = {
  provider: 'the opportunity provider',
  seeker: 'the job seeker',
  admin: 'a facilitator',
  author: 'the person who created it',
  lead: 'a chapter lead or co-lead',
  panel: "the chapter's triage panel",
  referrer: 'the referrer',
};
const human = (s) => s.replace(/_/g, ' ');
/** Removes doc-only noise: ADR and feature references, backticks, bold, links. */
function plain(text) {
  return text
    .replace(/\s*\((?:see )?ADR-\d+(?:[^)]*)\)/g, '')
    .replace(/\bADR-\d+\b/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+\./g, '.')
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ── Parse FEATURES.md ───────────────────────────────────────────────────────

const ID = /^(?:P|S|A|M|C|T|N|CM|K|U|PL|CH|RF|RC|HL|FL)\d+$/;
const lines = featuresMd.split('\n');
const areas = []; // { title, intro, features: [] }
let inFeatures = false;
let area = null;
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  if (line.startsWith('## ')) {
    inFeatures = line.startsWith('## 3. Features');
    area = null;
    continue;
  }
  if (!inFeatures) continue;
  if (line.startsWith('### ')) {
    area = { title: line.slice(4).trim(), intro: '', features: [] };
    areas.push(area);
    continue;
  }
  if (!area) continue;
  const cells = line.split('|').map((c) => c.trim());
  if (cells.length >= 6 && ID.test(cells[1])) {
    const [, id, name, description, phase, status] = cells;
    area.features.push({ id, name, description, phase, status });
  } else if (line.trim() && !line.startsWith('|') && !area.features.length) {
    area.intro += (area.intro ? ' ' : '') + line.trim();
  }
}

// Roles table (## 2. Roles)
const roles = [];
{
  const start = featuresMd.indexOf('## 2. Roles');
  const end = featuresMd.indexOf('## 3. Features');
  for (const line of featuresMd.slice(start, end).split('\n')) {
    const c = line.split('|').map((x) => x.trim());
    if (c.length >= 5 && c[1] && c[1] !== 'Role' && !c[1].startsWith('---')) roles.push({ role: c[1], kinds: c[2], notes: c[3] });
  }
}

// Vision (## 1. Vision) first paragraph
const vision = (() => {
  const start = featuresMd.indexOf('## 1. Vision');
  const body = featuresMd.slice(start).split('\n').slice(1);
  const para = [];
  for (const l of body) {
    if (l.startsWith('#') || (para.length && !l.trim())) break;
    if (l.trim()) para.push(l.trim());
  }
  return plain(para.join(' '));
})();

// Flow intros: text between "### FLn ..." and its <!-- flow:id --> marker
const flowIntro = new Map();
for (const m of featuresMd.matchAll(/^### (FL\d+) ([^\n]+)\n([\s\S]*?)<!-- flow:([a-z]+) -->/gm)) {
  flowIntro.set(m[4], { id: m[1], heading: m[2].trim(), intro: plain(m[3].replace(/\n/g, ' ').trim()) });
}

// ── Parse ARCHITECTURE §7 web routes ────────────────────────────────────────

const EXAMPLE_PARAMS = { slug: 'ai', id: 'po-ai-01' };
const routes = [];
{
  const start = architectureMd.indexOf('## 7. Web routes');
  const end = architectureMd.indexOf('\n## 8.', start);
  for (const line of architectureMd.slice(start, end).split('\n')) {
    const c = line.split('|').map((x) => x.trim());
    if (c.length < 4 || !c[1].startsWith('`/')) continue;
    const paths = [...c[1].matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    const ids = c[c.length - 2].split(/[\s,]+/).filter((x) => ID.test(x) || /^[A-Z]+\d+$/.test(x));
    for (const p of paths) {
      if (p.includes(':token')) continue;
      // Concrete link for paths with parameters (sample data): /chapters/:slug -> /chapters/ai.
      const link = p.replace(/\?.*$/, '').replace(/:([a-z]+)/gi, (_, k) => (k === 'id' && p.startsWith('/services') ? 'sv-212' : EXAMPLE_PARAMS[k] ?? k));
      routes.push({ path: p, link, description: plain(c[2]), ids });
    }
  }
}

// ── Flows (import the real definitions) ─────────────────────────────────────

const { FLOWS } = await import(pathToFileURL(join(root, 'packages', 'shared', 'src', 'flows.ts')).href);

// ── Build topics ────────────────────────────────────────────────────────────

const topics = {};
const add = (t) => {
  topics[t.id] = { children: [], links: [], questions: [], keywords: [], ...t };
  return topics[t.id];
};

add({
  id: 'start',
  kind: 'overview',
  title: 'What is Bridge?',
  text: `${vision} Use the questions below, or Browse to see everything Bridge offers, step by step.`,
  questions: ['What is Bridge and who is it for?'],
});

// Roles
const rolesTopic = add({
  id: 'roles',
  kind: 'overview',
  title: 'Who uses Bridge',
  text: roles.map((r) => `${plain(r.role)}: ${plain(r.notes)}`).join('\n'),
  questions: ['Who uses Bridge, and what can each person do?'],
});
topics.start.children.push(rolesTopic.id);

// Areas and features
const featureTopic = new Map();
const statusNote = (st) =>
  st === 'Built' ? 'Available now.' : st === 'Partial' ? 'Available now, with more to come.' : st === 'Planned' ? 'Coming later.' : st;
for (const a of areas) {
  const visible = a.features.filter((f) => f.status !== 'Dropped');
  if (!visible.length) continue;
  const areaTopic = add({
    id: `area-${slug(a.title)}`,
    kind: 'area',
    title: plain(a.title.replace(/\s*\([A-Z, ]+\)/g, '').replace(/,?\s*version 3/i, '')),
    text: plain(a.intro) || `Everything about ${plain(a.title.replace(/\s*\([A-Z, ]+\)/g, ''))}.`,
    questions: [`What can I do in ${plain(a.title.replace(/\s*\([A-Z, ]+\)/g, '').replace(/,?\s*version 3/i, ''))}?`],
  });
  for (const f of visible) {
    const t = add({
      id: f.id.toLowerCase(),
      kind: 'feature',
      featureId: f.id,
      status: f.status,
      title: plain(f.name),
      text: `${plain(f.description)}\n${statusNote(f.status)}`,
      keywords: [f.id],
      questions: f.status === 'Planned' ? [] : [`What is "${plain(f.name)}" and how do I use it?`],
    });
    t.links = routes.filter((r) => r.ids.includes(f.id)).map((r) => ({ label: r.description.split(/[.:;]/)[0].slice(0, 60), to: r.link, ...(r.path.includes(':') ? { sample: true } : {}) }));
    featureTopic.set(f.id, t);
    areaTopic.children.push(t.id);
  }
  topics.start.children.push(areaTopic.id);
}

// Flows and their states (leaves)
const flowsTopic = add({
  id: 'workflows',
  kind: 'overview',
  title: 'How things move: workflows',
  text: 'Each kind of item (an offer, a service, an application, an outcome, a batch, a chapter, a help request, a referral request) moves through clear steps. Who may move it is decided by the platform, so buttons only appear for the people allowed to press them.',
  questions: ['What are the workflows in Bridge?'],
});
topics.start.children.push(flowsTopic.id);
for (const [flowId, flow] of Object.entries(FLOWS)) {
  const intro = flowIntro.get(flowId);
  const name = intro ? plain(intro.heading.split(':')[0]) : human(flowId);
  const ft = add({
    id: `flow-${flowId}`,
    kind: 'flow',
    featureId: flow.featureId,
    title: `${name} workflow`,
    text: `${intro ? `${plain(intro.heading.split(':').slice(1).join(':')) || name}. ${intro.intro}` : ''}\nSteps: ${flow.states.map(human).join(', ')}. It starts at "${human(flow.initial)}".`,
    keywords: [flow.featureId, flowId],
    questions: [`What are the steps of a ${name.toLowerCase()}?`],
  });
  flowsTopic.children.push(ft.id);
  for (const st of flow.states) {
    const out = flow.transitions.filter((x) => x.from === st);
    const inn = flow.transitions.filter((x) => x.to === st);
    const who = (actors) => actors.map((a) => ACTOR[a] ?? a).join(' or ');
    const text = [
      st === flow.initial ? `Every ${name.toLowerCase()} starts here.` : inn.length ? `It gets here from ${inn.map((x) => `"${human(x.from)}" (moved by ${who(x.actors)})`).join(', ')}.` : '',
      out.length ? `From here: ${out.map((x) => `"${human(x.to)}", by ${who(x.actors)}`).join('; ')}.` : 'This is a final step: nothing moves it further.',
    ]
      .filter(Boolean)
      .join(' ');
    const stt = add({ id: `flow-${flowId}-${st}`, kind: 'state', title: `${name}: ${human(st)}`, text, keywords: [st, flowId] });
    ft.children.push(stt.id);
  }
  // Link the flow to features that mention it.
  for (const [fid, t] of featureTopic) if (t.text.includes(flow.featureId) || fid === flow.featureId) t.children.push(ft.id);
}

// Journeys: grouped by ID prefix and by who a feature's description mentions, so new features join automatically.
const usable = [...featureTopic.values()].filter((t) => t.status !== 'Planned');
const byPrefix = (...p) => usable.filter((t) => p.some((x) => new RegExp(`^${x}\\d+$`).test(t.featureId)));
const mentions = (re, ...prefixes) => usable.filter((t) => prefixes.some((x) => new RegExp(`^${x}\\d+$`).test(t.featureId)) && re.test(t.text));
const uniq = (arr) => [...new Map(arr.map((t) => [t.id, t])).values()];
/** Features where the role is mentioned most come first (ties keep their order), so a journey starts with what is specific to it. */
const byFocus = (arr, re) => arr.map((t, i) => ({ t, i, n: (t.text.match(re) ?? []).length })).sort((a, b) => b.n - a.n || a.i - b.i).map((x) => x.t);
const journeys = [
  { id: 'journey-recipient', title: 'I need help: a job, training or work', who: 'a job seeker or learner', items: uniq([...byPrefix('S'), ...mentions(/member|job seeker|recipient|help request|referral/i, 'CH', 'RF', 'RC')]) },
  { id: 'journey-donor', title: 'I can help: train, mentor, hire or offer work', who: 'an opportunity provider', items: uniq([...byPrefix('P'), ...mentions(/opportunity provider|donor|referr/i, 'CH', 'RF', 'RC')]) },
  { id: 'journey-member', title: 'I am in a chapter', who: 'a chapter member', items: uniq(byPrefix('CH', 'RF', 'RC')).filter((t) => !/only (?:facilitators|leads)/i.test(t.text)) },
  { id: 'journey-lead', title: 'I lead a chapter', who: 'a chapter lead', items: byFocus(uniq(mentions(/\blead/i, 'CH', 'RF', 'RC')), /\b(?:leads?|co-leads?)\b/gi) },
  { id: 'journey-facilitator', title: 'I am a facilitator', who: 'a facilitator', items: uniq([...byPrefix('A', 'M', 'C'), ...byFocus(mentions(/facilitator/i, 'CH', 'RF', 'RC', 'PL'), /facilitators?/gi)]) },
];
const journeysTopic = add({
  id: 'journeys',
  kind: 'overview',
  title: 'Start here: what do you want to do?',
  text: 'Pick the one that fits you best. Each journey lists, in order, what you can do and links to each feature.',
  questions: [],
});
topics.start.children.unshift(journeysTopic.id);
for (const j of journeys) {
  const t = add({
    id: j.id,
    kind: 'journey',
    title: j.title,
    text: `As ${j.who}, you can:\n${j.items.map((x) => `- ${x.title}`).join('\n')}`,
    questions: [`I am ${j.who}: where do I start?`, ...j.items.slice(0, 6).map((x) => x.questions[0]).filter(Boolean)],
  });
  t.children = j.items.map((x) => x.id);
  journeysTopic.children.push(t.id);
}

// Sample-data showcases (HL4): the API fills them with live sample rows.
const SHOWCASES = [
  { kind: 'chapters', title: 'Example chapters', text: 'Real examples from the sample data: chapters with their leads, members and what they cover.', features: ['CH1', 'CH3'] },
  { kind: 'posts', title: 'Example forum posts', text: 'Sample posts from chapter forums: discussions, help requests, referral requests, stories and promotions.', features: ['CH6', 'CH7'] },
  { kind: 'help', title: 'Example help requests', text: 'Sample help requests and where each one is: waiting for triage, being helped, or resolved.', features: ['CH8', 'FL8'] },
  { kind: 'services', title: 'Example services', text: 'Sample services from the catalogue: trainings, mentoring, jobs and gigs, with their cost.', features: ['S5', 'P14', 'CH10'] },
  { kind: 'referrals', title: 'Example referral requests', text: 'Sample referral requests and their progress, from asking to being hired.', features: ['RF2', 'FL7'] },
  { kind: 'playbook', title: 'Example job-search playbook', text: "A chapter's step-by-step guidance from the sample data.", features: ['CH12'] },
  { kind: 'recognition', title: 'Example recognition', text: 'Sample top helpers and how chapters compare this month.', features: ['RC1', 'RC2'] },
];
const showTopic = add({ id: 'examples', kind: 'overview', title: 'See it in action: examples', text: 'Live examples from the fictional sample data, so you can see how Bridge works without signing in.', questions: [] });
topics.start.children.push(showTopic.id);
for (const s of SHOWCASES) {
  const t = add({ id: `example-${s.kind}`, kind: 'showcase', showcase: s.kind, title: s.title, text: s.text, questions: [`Show me ${s.title.toLowerCase()}`] });
  showTopic.children.push(t.id);
  for (const fid of s.features) featureTopic.get(fid)?.children.push(t.id);
}

// Questions shown first in the drawer.
const starters = ['start', 'journey-recipient', 'journey-donor', 'journey-member', 'journey-lead', 'journey-facilitator', 'workflows', 'examples']
  .map((id) => topics[id]?.questions[0] ? { q: topics[id].questions[0], topic: id } : null)
  .filter(Boolean);

// Keywords for the keyword search: words of the title.
for (const t of Object.values(topics)) {
  t.keywords = [...new Set([...t.keywords, ...t.title.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2)])];
  t.children = [...new Set(t.children)];
}

// ── Embeddings (optional) ───────────────────────────────────────────────────

function apiKey() {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY;
  const vars = join(root, 'apps', 'api', '.dev.vars');
  if (!existsSync(vars)) return null;
  const m = readFileSync(vars, 'utf8').match(/^\s*OPENROUTER_API_KEY\s*=\s*"?([^"\r\n]+)"?\s*$/m);
  return m ? m[1].trim() : null;
}
const embedText = (t) => `${t.title}\n${t.text}`.slice(0, 1500);
const previous = existsSync(VECTORS_FILE) ? JSON.parse((readFileSync(VECTORS_FILE, 'utf8').match(/= (\{[\s\S]*\});\s*$/) ?? [, '{}'])[1]) : {};
const vectors = previous.model === EMBED_MODEL && previous.dims === DIMS ? previous.items ?? {} : {};
const wanted = new Map(Object.values(topics).map((t) => [sha(`${EMBED_MODEL}:${DIMS}:${embedText(t)}`).slice(0, 20), t]));
for (const [h, t] of wanted) t.vector = h;
const missing = [...wanted.keys()].filter((h) => !vectors[h]);
const key = apiKey();
let embedded = 0;
if (missing.length && key) {
  for (let i = 0; i < missing.length; i += 64) {
    const batch = missing.slice(i, i + 64);
    const res = await fetch('https://openrouter.ai/api/v1/embeddings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'X-Title': 'Bridge Help (build)' },
      body: JSON.stringify({ model: EMBED_MODEL, input: batch.map((h) => embedText(wanted.get(h))), dimensions: DIMS }),
    });
    if (!res.ok) {
      console.warn(`Embeddings skipped (${res.status}): ${(await res.text()).slice(0, 200)}. Help will use keyword search for new topics.`);
      break;
    }
    const json = await res.json();
    json.data.forEach((d, k) => {
      // Normalise, then store as int8 (-127..127) in base64: about 344 bytes per topic.
      const v = d.embedding;
      const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
      const q = Int8Array.from(v.map((x) => Math.max(-127, Math.min(127, Math.round((x / norm) * 127)))));
      vectors[batch[k]] = Buffer.from(q.buffer).toString('base64');
      embedded++;
    });
  }
} else if (missing.length) {
  console.warn(`No OPENROUTER_API_KEY: ${missing.length} topics have no vector yet (keyword search covers them).`);
}
// Keep only vectors still in use.
const kept = Object.fromEntries([...wanted.keys()].filter((h) => vectors[h]).map((h) => [h, vectors[h]]));

// ── Write ───────────────────────────────────────────────────────────────────

mkdirSync(outDir, { recursive: true });
const header = (what) =>
  `// GENERATED by scripts/build-help.mjs from docs/FEATURES.md, flows.ts and docs/ARCHITECTURE.md. Do not edit:\n// change the docs and run \`pnpm help:build\`. ${what}\n// @feature HL2\n`;
const index = { sourceHash: '', topics, starters, root: 'start' };
writeFileSync(
  INDEX_FILE,
  `${header('Help knowledge base (ADR-030).')}import type { HelpTopic } from '@bridge/shared';\n\nexport const HELP_INDEX: { root: string; starters: { q: string; topic: string }[]; topics: Record<string, HelpTopic & { vector?: string }> } = ${JSON.stringify({ ...index, sourceHash: undefined })};\nexport const HELP_SOURCE = { sourceHash: '${sourceHash}', topics: ${Object.keys(topics).length} } as const;\n`,
);
writeFileSync(VECTORS_FILE, `${header('Topic vectors for semantic search (int8, base64).')}export const HELP_VECTORS: { model: string; dims: number; items: Record<string, string> } = ${JSON.stringify({ model: EMBED_MODEL, dims: DIMS, items: kept })};\n`);
console.log(
  `Help index: ${Object.keys(topics).length} topics (${featureTopic.size} features, ${Object.keys(FLOWS).length} workflows), ${starters.length} starter questions; vectors ${Object.keys(kept).length}/${wanted.size}${embedded ? ` (${embedded} new)` : ''}. Source ${sourceHash}.`,
);
