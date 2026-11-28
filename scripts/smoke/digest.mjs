// Weekly lead digest (CH11; ADR-029) smoke test against a local Worker. Run via `pnpm smoke digest` (reseeds first).
// Local dev has no mail secrets, so nothing is really sent: the API reports sent=false.
const B = process.argv[2] ?? 'http://127.0.0.1:8787/api';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, x === undefined ? '' : JSON.stringify(x).slice(0, 400)); } };
async function call(method, path, token, body) {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  let data = null; try { data = t ? JSON.parse(t) : null; } catch { data = t; }
  return { status: r.status, data };
}
const demo = async (email) => (await call('POST', '/auth/demo-login', null, { email, client: 'mobile' })).data.token;
const zainab = await demo('zainab.hashmi@example.com'); // AI lead
const rukhsar = await demo('rukhsar.begum@example.com'); // AI co-lead
const bilal = await demo('bilal.chaudhry@example.com'); // member, leads nothing

console.log('Settings and preview (CH11)');
ok((await call('GET', '/chapters/digest')).status === 401, 'signed out: 401');
const z = (await call('GET', '/chapters/digest', zainab)).data.settings;
ok(z.isLead && z.enabled && z.preview && !z.preview.isEmpty, 'lead: on by default, with a preview', z);
const ai = z.preview.chapters.find((c) => c.slug === 'ai');
ok(ai && ai.helpWaiting === 2 && ai.openReports === 2 && ai.needsConnector === 0 && ai.unanswered >= 1, 'AI chapter numbers (2 waiting for triage, 2 open reports)', ai);
ok(/^Hi Zainab,/.test(z.preview.text) && z.preview.text.includes('== AI ==') && z.preview.text.includes('/chapters/ai/posts/') && z.preview.subject.startsWith('Bridge:'), 'plain text with greeting, chapter heading and links', z.preview.text.slice(0, 200));
ok(/^\d{4}-\d{2}-\d{2}$/.test(z.preview.week) && new Date(`${z.preview.week}T00:00:00Z`).getUTCDay() === 1, 'week key is a Monday', z.preview.week);
const r = (await call('GET', '/chapters/digest', rukhsar)).data.settings.preview;
ok(r.chapters.find((c) => c.slug === 'ai')?.helpAssignedToMe.some((p) => p.id === 'po-ai-07'), 'co-lead sees the request assigned to them');
const b = (await call('GET', '/chapters/digest', bilal)).data.settings;
ok(b.isLead === false && b.preview === null, 'a member who leads nothing gets no digest');

console.log('Opt-out and test email');
ok((await call('PUT', '/chapters/digest', zainab, { enabled: false })).data.settings.enabled === false, 'lead switches it off');
ok((await call('PUT', '/chapters/digest', zainab, { enabled: true })).data.settings.enabled === true, '... and on again');
ok((await call('PUT', '/chapters/digest', zainab, { enabled: 'yes' })).status === 422, 'bad input: 422');
const t1 = await call('POST', '/chapters/digest/test', zainab);
ok(t1.status === 200 && t1.data.sent === false, 'test email accepted (not sent locally: no mail secrets)', t1.data);
ok((await call('POST', '/chapters/digest/test', zainab)).status === 429, 'one test every 10 minutes');
ok((await call('POST', '/chapters/digest/test', bilal)).status === 409, 'not a lead: 409');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
