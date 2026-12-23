// H7 (ADR-031) smoke test: sample data only inside Help. Needs a local Worker with the switch on, for example:
//   cd apps/api && pnpm exec wrangler dev --port 8791 --var SAMPLE_DATA:help-only
//   node scripts/smoke/samples.mjs http://127.0.0.1:8791/api
// Not part of `pnpm smoke` (that Worker shows sample data). Read-only apart from one rejected chapter proposal.
const B = process.argv[2] ?? 'http://127.0.0.1:8791/api';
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

console.log('Live pages leave sample data out');
const chapters = (await call('GET', '/chapters')).data.chapters;
ok(Array.isArray(chapters) && !chapters.some((c) => c.slug === 'ai'), 'chapter directory has no sample chapters', chapters?.map((c) => c.slug));
ok((await call('GET', '/chapters/ai')).status === 404, 'a sample chapter page is not found');
ok((await call('GET', '/chapters/ai/playbook')).status === 404, 'nor its playbook');
const services = (await call('GET', '/services')).data.services;
ok(Array.isArray(services) && !services.some((s) => s.id === 'sv-212'), 'catalogue has no sample services', services?.length);
ok((await call('GET', '/services/sv-212')).status === 404, 'a sample service page is not found');
const stats = (await call('GET', '/stats')).data;
ok(stats && !JSON.stringify(stats).includes('"services":29'), 'public counts leave out sample rows', stats);
const board = (await call('GET', '/recognition/chapters')).data;
ok(!JSON.stringify(board).includes('"slug":"ai"'), 'chapter recognition board has no sample chapters');
const sup = await otp('super@bridge.example');
const offers = (await call('GET', '/admin/offers', sup)).data.offers;
ok(Array.isArray(offers) && offers.length === 0, 'facilitator offer queue has no sample offers', offers?.length);
const seekers = (await call('GET', '/admin/seekers', sup)).data.seekers;
ok(Array.isArray(seekers) && !seekers.some((s) => /example/.test(JSON.stringify(s)) || s.id?.startsWith('sk-')), 'seeker triage has no sample seekers', seekers?.slice(0, 2));

const rep = (await call('GET', '/admin/reports/summary', sup)).data;
ok(rep.publishedServices === 0 && rep.offersAwaitingReview === 0 && Object.keys(rep.pipeline.service).length === 0 && Object.keys(rep.pipeline.offer).length === 0 && Object.keys(rep.pipeline.delivery).length === 0, 'facilitator report and pipeline badges leave out sample rows', rep);
ok(rep.providers === 0, 'facilitator report counts no sample donors', rep.providers);
const mentors = (await call('GET', '/mentors?industry=it')).data.mentors;
ok(Array.isArray(mentors) && mentors.length === 0, 'mentor directory lists no sample mentors', mentors?.slice(0, 2));
const ppl = (await call('GET', '/admin/people', sup)).data.people;
ok(Array.isArray(ppl) && !ppl.some((p) => /@(example\.com|bridge\.example)$/.test(p.email)), 'People tab lists no sample accounts', ppl?.slice(0, 2));

console.log('Help still shows the samples, without links into hidden pages');
for (const k of ['chapters', 'posts', 'services', 'referrals', 'playbook']) {
  const r = (await call('GET', `/help/showcase/${k}`)).data;
  ok(r.items.length > 0 && r.items.every((i) => i.link === null), `examples: ${k} (no links)`, r.items[0]);
}
const idx = (await call('GET', '/help/index')).data;
ok(!JSON.stringify(idx).includes('"sample":true') && !JSON.stringify(idx).includes('/chapters/ai'), 'Help index has no links to sample records');
ok(idx.topics.ch1.links.some((l) => l.to === '/chapters'), 'general links stay', idx.topics.ch1.links);

console.log('Real users are not blocked by hidden samples');
const realEmail = `launch.${Date.now()}@realmail.dev`;
const real = await otp(realEmail);
await call('PUT', '/me/onboarding', real, { name: 'Launch Tester', industryId: 'it', roles: ['seeker'] });
const p = await call('POST', '/chapters/proposals', real, { name: 'HR & Career Transitions', description: 'A real chapter with the same name as a hidden sample one.', reason: 'Testing that the name is still reserved.', acceptPrinciplesVersion: 1 });
ok(p.status === 409 && /already exists/.test(JSON.stringify(p.data)), "a hidden sample chapter's name is still taken (409, not a crash)", p);

const comp = (await call('GET', '/referrals/companies?q=qalam', real)).data;
ok(Array.isArray(comp.companies) && comp.companies.length === 0, 'company suggestions leave out sample companies', comp);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
