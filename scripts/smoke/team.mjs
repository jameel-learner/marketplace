// Platform team (A20) smoke test against a local Worker. Run via `pnpm smoke team`.
// Super admins appoint super admins and facilitators; nobody removes themselves or the last real super admin.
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
const real = async (tag) => {
  const email = `${tag}.${Date.now()}@realmail.dev`;
  const token = await otp(email);
  await call('PUT', '/me/onboarding', token, { name: `Real ${tag}`, industryId: 'it', roles: ['seeker'] });
  const id = (await call('GET', '/me', token)).data.me.id;
  return { email, token, id };
};
const has = (team, id, role) => team.some((m) => m.userId === id && m.role === role);

console.log('Who may manage the team');
const sampleSuper = await otp('super@bridge.example');
const facilitator = await otp('admin@bridge.example');
ok((await call('GET', '/admin/team', facilitator)).status === 403, 'a facilitator cannot see the team');
ok((await call('GET', '/admin/team')).status === 401, 'signed out: 401');
const t0 = await call('GET', '/admin/team', sampleSuper);
ok(t0.status === 200 && Array.isArray(t0.data.team), 'a super admin sees the team', t0.data);

console.log('Granting');
const a = await real('owner');
ok((await call('GET', '/admin/team', a.token)).status === 403, 'a new real account is not on the team');
const g = await call('POST', '/admin/team', sampleSuper, { email: a.email.toUpperCase(), role: 'super_admin' });
ok(g.status === 201 && has(g.data.team, a.id, 'super_admin'), 'super admin granted by email (any case)', g.data);
ok((await call('GET', '/admin/team', a.token)).status === 200, 'the grant works on the next request');
ok((await call('GET', '/admin/offers', a.token)).status === 200, 'a super admin can open the facilitator queues');
ok((await call('POST', '/admin/team', a.token, { email: `nobody.${Date.now()}@realmail.dev`, role: 'admin' })).status === 404, 'unknown email: 404 (sign up first)');
ok((await call('POST', '/admin/team', a.token, { email: 'pilots@bridge.example', role: 'admin' })).status === 422, 'sample accounts cannot join the team');
const f = await real('facilitator');
ok((await call('POST', '/admin/team', a.token, { email: f.email, role: 'admin', industryId: 'nowhere' })).status === 422, 'unknown industry: 422');
const gf = await call('POST', '/admin/team', a.token, { email: f.email, role: 'admin', industryId: 'it' });
ok(gf.status === 201 && gf.data.team.some((m) => m.userId === f.id && m.role === 'admin' && m.industryId === 'it'), 'a real super admin appoints an IT facilitator', gf.data);
ok((await call('GET', '/admin/offers', f.token)).status === 200, 'the new facilitator can open their queue');
ok((await call('GET', '/admin/team', f.token)).status === 403, 'a facilitator still cannot manage the team');

console.log('Removing');
ok((await call('POST', '/admin/team/revoke', a.token, { userId: a.id, role: 'super_admin', industryId: '*' })).status === 409, 'nobody removes their own super admin role');
const last = await call('POST', '/admin/team/revoke', sampleSuper, { userId: a.id, role: 'super_admin', industryId: '*' });
ok(last.status === 409 && /at least one/.test(JSON.stringify(last.data)), 'the last real super admin cannot be removed (sample super admins do not count)', last.data);
const b = await real('second');
ok((await call('POST', '/admin/team', a.token, { email: b.email, role: 'super_admin' })).status === 201, 'a super admin adds another super admin');
const rb = await call('POST', '/admin/team/revoke', a.token, { userId: b.id, role: 'super_admin', industryId: '*' });
ok(rb.status === 200 && !has(rb.data.team, b.id, 'super_admin'), 'and can remove them again', rb.data);
ok((await call('GET', '/admin/team', b.token)).status === 403, 'the removal works on the next request');
const rf = await call('POST', '/admin/team/revoke', a.token, { userId: f.id, role: 'admin', industryId: 'it' });
ok(rf.status === 200 && (await call('GET', '/admin/offers', f.token)).status === 403, 'a facilitator role is removed');
ok((await call('POST', '/admin/team/revoke', a.token, { userId: f.id, role: 'admin', industryId: 'it' })).status === 404, 'removing a role nobody has: 404');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
