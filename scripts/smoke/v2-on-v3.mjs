// v2 Worker (branch version2_donor_recipient) against a database already migrated to v3 (ADR-016).
const B = process.argv[2] ?? 'http://127.0.0.1:8788/api';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, x ?? ''); } };
async function call(method, path, token, body) {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  return { status: r.status, data: t ? JSON.parse(t) : null };
}
const demo = async (email) => (await call('POST', '/auth/demo-login', null, { email, client: 'mobile' })).data.token;

let h = await fetch(B + '/health', { signal: AbortSignal.timeout(60000) }).catch(() => null);
for (let i = 0; !h && i < 40; i++) { await new Promise((r) => setTimeout(r, 1000)); h = await fetch(B + '/health').catch(() => null); }
const health = await h.json();
ok(health.ok && health.branch === undefined, 'v2 health answers (no build stamp: v2 code)', JSON.stringify(health));
ok((await call('GET', '/meta')).status === 404, 'v2 has no /meta');
ok((await call('GET', '/chapters')).status === 404, 'v2 has no /chapters: chapter data is dormant');
ok((await call('GET', '/stats')).status === 200, 'public stats');
const services = await call('GET', '/services');
ok(services.status === 200 && services.data.services.length >= 25, 'catalogue lists services', services.data?.services?.length);

const bilal = await demo('bilal.chaudhry@example.com');
ok((await call('GET', '/me/journey', bilal)).status === 200, 'recipient journey (user is a chapter member)');
ok((await call('GET', '/me/recommendations', bilal)).data.matches.length > 0, 'recommendations');
const enr = await call('POST', '/services/sv-204/enroll', bilal);
ok(enr.status === 200 || enr.status === 201, 'write path: chapter member enrolls (FL3)', JSON.stringify(enr.data));
const admin = await demo('admin@bridge.example');
const acc = await call('POST', `/flows/enrollment/${enr.data.enrollment.id}/transition`, admin, { to: 'accepted' });
ok(acc.status === 200, 'write path: facilitator accepts (audit_log row)', JSON.stringify(acc.data));
ok((await call('GET', '/admin/reports/summary', admin)).status === 200, 'facilitator report with pipelines');
ok((await call('POST', '/flows/chapter/ch-ai/transition', admin, { to: 'paused' })).status === 404, 'v2 refuses the unknown chapter flow');

const hina = await demo('hina.farooqui@example.com');
const prof = await call('PUT', '/me/profile', hina, { name: 'Hina Farooqui', headline: 'ML Engineer', organisation: null });
ok(prof.status === 200, 'write path: chapter lead edits profile');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
