// Simple site structure (U7–U9, S18–S19) smoke test against a local Worker. Run via `pnpm smoke site`.
const B = process.argv[2] ?? 'http://127.0.0.1:8787/api';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, x === undefined ? '' : JSON.stringify(x).slice(0, 400)); } };
async function call(method, path, token, body) {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  let data = null; try { data = t ? JSON.parse(t) : null; } catch { data = t; }
  return { status: r.status, data };
}
const OFFERING = ['training', 'workshop', 'program', 'mentoring', 'career_coaching', 'mock_interview'];
const LISTING = ['job_opening', 'freelance_project', 'franchise'];
const MENTOR = ['mentoring', 'career_coaching', 'mock_interview'];

console.log('Services and Careers and Opportunities (U7, S18)');
const off = (await call('GET', '/services?industry=it&family=offering')).data.services;
const lis = (await call('GET', '/services?industry=it&family=listing')).data.services;
const all = (await call('GET', '/services?industry=it')).data.services;
ok(off.length > 0 && off.every((s) => OFFERING.includes(s.serviceType)), 'Services lists offerings only', off.map((s) => s.serviceType));
ok(lis.length > 0 && lis.every((s) => LISTING.includes(s.serviceType)), 'Opportunities lists listings only', lis.map((s) => s.serviceType));
ok(off.length + lis.length === all.length, 'together they cover everything published');

console.log('Mentor directory (S19)');
const m = await call('GET', '/mentors?industry=it');
ok(m.status === 200 && m.data.mentors.length > 0, 'mentors are listed without signing in', m.data);
ok(m.data.mentors.every((x) => x.name && x.services.length > 0 && x.services.every((s) => MENTOR.includes(s.serviceType))), 'each mentor has mentoring, counselling or mock-interview services');
ok(!/@|email|phone|whatsapp/i.test(JSON.stringify(m.data)), 'no contact details are exposed');
const civil = (await call('GET', '/mentors?industry=civil')).data.mentors;
ok(civil.every((x) => !m.data.mentors.some((y) => y.userId === x.userId && y.services.some((s) => x.services.some((t) => t.id === s.id)))), 'the industry filter applies');

console.log('Contact (U9)');
const msg = { name: 'Real Visitor', email: `visitor.${Date.now()}@realmail.dev`, topic: 'need_help', message: 'I lost my QA job and want to move into AI testing. Where do I start?' };
ok((await call('POST', '/contact', null, { ...msg })).status === 422, 'no consent: nothing saved (422)');
ok((await call('POST', '/contact', null, { ...msg, consent: false })).status === 422, 'consent must be given (422)');
ok((await call('POST', '/contact', null, { ...msg, message: 'hi', consent: true })).status === 422, 'too short: 422');
const sent = await call('POST', '/contact', null, { ...msg, consent: true });
ok(sent.status === 201 && sent.data.ok === true, 'a message with consent is accepted', sent.data);
await call('POST', '/contact', null, { ...msg, consent: true });
await call('POST', '/contact', null, { ...msg, consent: true });
ok((await call('POST', '/contact', null, { ...msg, consent: true })).status === 429, 'a fourth message from the same sender in a day: 429');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
