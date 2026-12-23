// People directory (A21) and recipient triage (A7) smoke test against a local Worker. Run via `pnpm smoke people`.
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
const signUp = async (tag, industryId, roles) => {
  const email = `${tag}.${Date.now()}@realmail.dev`;
  const token = await otp(email);
  if (roles) await call('PUT', '/me/onboarding', token, { name: `Real ${tag}`, industryId, roles });
  const id = (await call('GET', '/me', token)).data.me.id;
  return { email, token, id };
};
const need = { horizon: 'short', goalType: 'upskill', urgency: 'high', availability: ['weekdays'] };

const sup = await otp('super@bridge.example');
const itFacilitator = await otp('admin@bridge.example'); // sample facilitator for IT only

console.log('Who sees the directory');
ok((await call('GET', '/admin/people')).status === 401, 'signed out: 401');
const donor = await signUp('donor', 'it', ['provider']);
ok((await call('GET', '/admin/people', donor.token)).status === 403, 'a donor cannot see it');

console.log('What it shows');
const fresh = await signUp('fresh', 'it', null);
const civil = await signUp('civil', 'civil', ['seeker']);
ok((await call('POST', '/me/needs', civil.token, need)).status === 201, 'a recipient shares a need');
// The production case: they later re-onboard as a donor only, which removes the recipient role.
await call('PUT', '/me/onboarding', civil.token, { name: 'Real civil', industryId: 'civil', roles: ['provider'] });
const offer = await call('POST', '/offers', donor.token, { industryId: 'it', serviceType: 'training', title: 'Weekend Python for testers', description: 'Six weekends of Python basics for manual testers moving to automation.', skillIds: [], mode: 'online', costModel: 'free' });
if (offer.data?.offer?.id) await call('POST', `/flows/offer/${offer.data.offer.id}/transition`, donor.token, { to: 'submitted' });
const people = (await call('GET', '/admin/people', sup)).data.people;
const find = (u) => people.find((p) => p.id === u.id);
ok(people.length > 0 && !people.some((p) => p.roles.includes('super_admin')), 'super admin sees people, not the team', people.length);
ok(find(fresh) && find(fresh).onboarded === false, 'someone who has not finished signing up is listed as not onboarded', find(fresh));
ok(find(civil) && find(civil).needs.includes('upskill') && find(civil).roles.join() === 'provider', 'a donor-only account still shows its needs', find(civil));
ok(find(donor) && (find(donor).offers.submitted ?? 0) === 1 && find(donor).waiting === 1, 'a submitted offering is counted as waiting on a facilitator', find(donor));
ok(people.some((p) => p.chapters.some((c) => c.slug === 'ai')), 'chapter memberships are listed');

console.log('Facilitators see their industries');
const itPeople = (await call('GET', '/admin/people', itFacilitator)).data.people;
ok(itPeople.some((p) => p.id === donor.id) && !itPeople.some((p) => p.id === civil.id), 'an IT facilitator sees IT people, not Civil ones');
ok(itPeople.some((p) => p.id === fresh.id), 'and people who have not picked an industry yet');

console.log('Recipient triage (A7)');
const seekers = (await call('GET', '/admin/seekers', sup)).data.seekers;
const civilRow = seekers.find((s) => s.userId === civil.id);
ok(civilRow && civilRow.goalType === 'upskill', 'anyone with active needs is in Match recipients, whatever role they hold now', civilRow);
ok(!seekers.some((s) => s.userId === donor.id), 'a donor with no needs is not');
const matches = await call('GET', `/admin/seekers/${civil.id}/matches`, sup);
ok(matches.status === 200 && matches.data.need?.goalType === 'upskill', 'their needs and matches open', matches.data?.need);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
