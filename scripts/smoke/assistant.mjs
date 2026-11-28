// Help assistant (HL1-HL5; ADR-030, ADR-031) smoke test against a local Worker. Run via `pnpm smoke assistant`.
// Works with or without OPENROUTER_API_KEY (keyword answers without it).
const B = process.argv[2] ?? 'http://127.0.0.1:8787/api';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, x === undefined ? '' : JSON.stringify(x).slice(0, 400)); } };
async function call(method, path, token, body) {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  let data = null; try { data = t ? JSON.parse(t) : null; } catch { data = t; }
  return { status: r.status, data };
}
const otp = async (email) => {
  const r = await call('POST', '/auth/otp/request', null, { email });
  return (await call('POST', '/auth/otp/verify', null, { email, code: r.data.devCode, client: 'mobile' })).data.token;
};

console.log('Knowledge base (HL2, HL3)');
ok((await call('GET', '/meta')).data.modules.includes('help'), 'meta lists help');
const idx = (await call('GET', '/help/index')).data;
const T = idx.topics;
ok(idx.version && Object.keys(T).length >= 150 && idx.starters.length >= 5, 'index served without signing in', { n: Object.keys(T).length, starters: idx.starters.length });
ok(!JSON.stringify(idx).includes('"vector"'), 'internal vector ids are not exposed');
for (const id of ['ch12', 'rf6', 'ch13', 'hl1', 'flow-help', 'flow-referral-hired', 'journey-lead', 'example-playbook']) ok(!!T[id], `topic ${id} exists`);
const missingChildren = Object.values(T).flatMap((t) => t.children.filter((c) => !T[c]).map((c) => `${t.id}>${c}`));
ok(missingChildren.length === 0, 'every child topic exists', missingChildren.slice(0, 5));
const seen = new Set();
const walk = (id) => { if (seen.has(id)) return; seen.add(id); for (const c of T[id].children) walk(c); };
walk(idx.root);
const states = Object.values(T).filter((t) => t.kind === 'state');
ok(states.length >= 40 && states.every((t) => seen.has(t.id)), 'every workflow step is reachable from the top (leaf level)', { states: states.length, unreachable: states.filter((t) => !seen.has(t.id)).map((t) => t.id).slice(0, 5) });
ok(Object.values(T).filter((t) => t.kind === 'feature').every((t) => seen.has(t.id)), 'every feature is reachable');
ok(T.ch12.status === 'Built' && T.ch12.links.some((l) => l.to === '/chapters/ai/playbook'), 'a feature carries its status and a real link to its screen', T.ch12.links);
ok(T['flow-referral'].children.length === 7 && /hired/.test(T['flow-referral-interviewing'].text), 'workflow steps describe the moves in plain words', T['flow-referral-interviewing'].text);
ok(T['journey-lead'].children[0] === 'ch3', 'the lead journey starts with what is specific to leads', T['journey-lead'].children.slice(0, 3));

console.log('Sample-data showcase (HL4, ADR-031)');
for (const k of ['chapters', 'posts', 'help', 'services', 'referrals', 'playbook', 'recognition']) {
  const r = await call('GET', `/help/showcase/${k}`);
  ok(r.status === 200 && r.data.items.length > 0 && r.data.items.every((i) => i.title), `examples: ${k}`, r.data);
}
ok((await call('GET', '/help/showcase/users')).status === 404, 'unknown example kind: 404');
const posts = (await call('GET', '/help/showcase/posts')).data.items;
ok(posts.every((p) => !/Asma Javed/.test(p.subtitle ?? '')), 'anonymous sample posts stay anonymous', posts.map((p) => p.subtitle));
ok(!JSON.stringify((await call('GET', '/help/showcase/referrals')).data).match(/Ibrahim|Sana|Faisal/), 'referral examples carry no names');
// A real (non-sample) person posts: it must never show up in Help.
const real = await otp(`real.person.${Date.now()}@realmail.dev`);
await call('PUT', '/me/onboarding', real, { name: 'Real Person', industryId: 'it', roles: ['seeker'] });
await call('POST', '/chapters/ai/join', real, { acceptPrinciplesVersion: 1 });
const title = `Real member post ${Date.now()}`;
const rp = await call('POST', '/chapters/ai/posts', real, { kind: 'discussion', title, body: 'A post by a real, non-sample account.' });
ok(rp.status === 201, 'a real account posts in a chapter', rp.data);
ok(!JSON.stringify((await call('GET', '/help/showcase/posts')).data).includes(title), "a real account's post is never shown in Help");

console.log('Search and answers (HL5)');
const s = (await call('GET', '/help/search?q=referral%20at%20a%20company')).data.topics;
ok(s.length > 0 && s.some((t) => t.id.startsWith('rf')), 'keyword search finds referral topics', s);
ok((await call('POST', '/help/ask', null, { question: 'hi' })).status === 422, 'too short: 422');
const a = await call('POST', '/help/ask', null, { question: 'How do I ask for a referral at a company?' });
ok(a.status === 200 && a.data.answer.length > 20 && a.data.topics.length > 0 && ['ai', 'cache', 'keywords'].includes(a.data.source), 'free-text question answered', a.data);
ok(/\[#[a-z0-9-]+\]/.test(a.data.answer) || a.data.source !== 'keywords', 'keyword answers cite topics');
if (idx.aiEnabled) {
  const again = await call('POST', '/help/ask', null, { question: 'how do i ask for a referral at a company' });
  ok(again.data.source === 'cache', 'the same question again comes from the cache (no cost)', again.data.source);
} else {
  ok(a.data.source === 'keywords' && a.data.remainingToday === null, 'without a key: keyword answer, no AI count');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
