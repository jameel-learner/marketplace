// Chapters module smoke suite (CH1-CH5, CH10, FL6) against a local Worker. Run via `pnpm smoke chapters`.
const B = process.argv[2] ?? 'http://127.0.0.1:8787/api';
let pass = 0, fail = 0;
const ok = (cond, msg, extra) => { if (cond) { pass++; console.log('  ok  ', msg); } else { fail++; console.log('  FAIL', msg, extra ?? ''); } };

async function call(method, path, token, body) {
  const res = await fetch(B + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}
async function demo(email) {
  const r = await call('POST', '/auth/demo-login', null, { email, client: 'mobile' });
  if (!r.data?.token) throw new Error(`demo login failed for ${email}: ${JSON.stringify(r.data)}`);
  return r.data.token;
}
async function otp(email) {
  const r = await call('POST', '/auth/otp/request', null, { email });
  const v = await call('POST', '/auth/otp/verify', null, { email, code: r.data.devCode, client: 'mobile' });
  return v.data.token;
}

const anonJava = await call('GET', '/chapters/java');
ok(anonJava.status === 200 && anonJava.data.chapter.contact === null, 'anonymous: private lead contact hidden');
ok(anonJava.data.chapter.members === null && anonJava.data.chapter.team.length >= 2, 'anonymous: team matrix shown, member list hidden');
ok(anonJava.data.chapter.services.length === 3, 'java lists its 3 published services', anonJava.data.chapter.services.length);
const anonEmb = await call('GET', '/chapters/embedded-iot');
ok(anonEmb.data.chapter.contact?.whatsapp === '+91 90000 00113', 'anonymous: public lead contact shown');
ok((await call('GET', '/chapters/software-sales')).status === 404, 'anonymous: proposed chapter is not visible');
ok((await call('GET', '/chapters/all-it')).data.chapter.children.length === 4, 'all-it shows its 4 active child chapters');

const bilal = await demo('bilal.chaudhry@example.com');
const bj = (await call('GET', '/chapters/java', bilal)).data.chapter;
ok(bj.myRole === 'member' && bj.contact?.email === 'hina.farooqui@example.com', 'member sees private lead contact');
ok(bj.members === null && bj.canManage === false, 'member cannot see member list or manage');
ok((await call('GET', '/chapters/mine', bilal)).data.chapters.map((c) => c.slug).sort().join() === 'ai,java', 'my chapters: ai, java');

const hina = await demo('hina.farooqui@example.com');
const hj = (await call('GET', '/chapters/java', hina)).data.chapter;
ok(hj.canManage && hj.members.length === 5, 'lead sees all 5 members', hj.members?.length);
let r = await call('PUT', '/chapters/java/members/sk-111', hina, { role: 'panel', focus: 'Spring interviews' });
ok(r.status === 200 && r.data.chapter.team.some((p) => p.userId === 'sk-111' && p.role === 'panel'), 'lead makes a member triage panel');
ok((await call('PUT', '/chapters/java/members/sk-102', hina, { role: 'lead' })).status === 403, 'lead cannot appoint a lead');
ok((await call('PUT', '/chapters/java/members/sk-102', bilal, { role: 'panel' })).status === 403, 'member cannot change roles');
ok((await call('PUT', '/chapters/java/members/pr-001', hina, { role: 'panel' })).status === 404, 'cannot set role of a non-member');
r = await call('PUT', '/chapters/java/contact', hina, { email: 'hina.farooqui@example.com', whatsapp: '+91 90000 00107', isPublic: true });
ok(r.status === 200 && (await call('GET', '/chapters/java')).data.chapter.contact?.whatsapp === '+91 90000 00107', 'lead publishes contact; public sees it');
ok((await call('PUT', '/chapters/java/contact', hina, { whatsapp: 'call me' })).status === 422, 'bad WhatsApp number refused');
ok((await call('POST', '/chapters/java/leave', hina)).status === 409, 'lead cannot leave');

// Principles + join + leave + auto-join, for someone in no chapter
const shabana = await demo('shabana.yusuf@example.com');
const pr = (await call('GET', '/chapters/principles', shabana)).data.principles;
ok(pr.version === 1 && pr.acceptedVersion === null, 'principles v1, not yet accepted');
ok((await call('POST', '/chapters/java/join', shabana, {})).data?.error?.code === 'principles_required', 'join without principles: 409 principles_required');
ok((await call('POST', '/chapters/java/join', shabana, { acceptPrinciplesVersion: 99 })).status === 409, 'join with wrong version refused');
r = await call('POST', '/chapters/java/join', shabana, { acceptPrinciplesVersion: 1 });
ok(r.status === 200 && r.data.chapter.myRole === 'member', 'join with acceptance: member');
r = await call('POST', '/chapters/java/leave', shabana);
ok(r.status === 200 && r.data.chapter.myRole === null, 'leave');
ok((await call('POST', '/chapters/java/join', shabana, {})).status === 200, 'rejoin needs no new acceptance');
r = await call('POST', '/chapters/auto-join', shabana, { industryId: 'it', domainId: 'it-qa', acceptPrinciplesVersion: 1 });
ok(r.status === 200 && r.data.chapters.map((c) => c.slug).join() === 'qa-testing', 'auto-join by domain: qa-testing', JSON.stringify(r.data));
r = await call('POST', '/chapters/auto-join', shabana, { industryId: 'it', domainId: null, acceptPrinciplesVersion: 1 });
ok(r.data.chapters.map((c) => c.slug).join() === 'all-it', 'auto-join without domain: industry top chapter all-it');
r = await call('POST', '/chapters/auto-join', shabana, { industryId: 'civil', domainId: 'civil-bim', acceptPrinciplesVersion: 1 });
ok(r.status === 200 && r.data.chapters.length === 0, 'auto-join where no active chapter exists: none');

// Proposals + FL6
r = await call('POST', '/chapters/proposals', shabana, { name: 'Pharma Professionals', description: 'Pharma and life-sciences people finding their next role.', industryId: null, reason: 'I worked 12 years in pharma QA and know many people affected.', acceptPrinciplesVersion: 1 });
ok(r.status === 201 && r.data.chapter.status === 'proposed' && r.data.chapter.proposal, 'member proposes a cross-industry chapter', JSON.stringify(r.data));
const pharmaId = r.data.chapter.id;
ok((await call('POST', '/chapters/proposals', shabana, { name: 'Pharma Professionals', description: 'Duplicate name test here.', reason: 'Duplicate name test here.', acceptPrinciplesVersion: 1 })).status === 409, 'duplicate chapter name refused');
ok((await call('POST', '/chapters/proposals', shabana, { name: 'Mine', description: 'Reserved slug test here.', reason: 'Reserved slug test here.', acceptPrinciplesVersion: 1 })).status === 422, 'reserved slug refused');
ok((await call('GET', `/chapters/${pharmaId}`, shabana)).status === 200, 'proposer can see own proposal');
ok((await call('GET', `/chapters/${pharmaId}`, bilal)).status === 404, 'others cannot see a proposal');

const admin = await demo('admin@bridge.example');
const queue = (await call('GET', '/chapters/review', admin)).data.chapters.map((c) => c.slug);
ok(queue.includes('software-sales') && !queue.includes('pharma-professionals') && !queue.includes('civil-site-engineers'), 'IT facilitator queue: IT proposals only', queue.join());
ok((await call('GET', '/chapters/review', bilal)).status === 403, 'non-facilitator cannot see the queue');
ok((await call('POST', `/flows/chapter/${pharmaId}/transition`, admin, { to: 'active' })).status === 403, 'IT facilitator cannot approve a cross-industry chapter');
r = await call('POST', '/flows/chapter/ch-sw-sales/transition', admin, { to: 'active', note: 'Talked to Hamza; approved.' });
ok(r.status === 200 && r.data.status === 'active', 'facilitator approves software-sales (FL6)');
const hamza = await demo('hamza.siddiqui@example.com');
ok((await call('GET', '/chapters/software-sales', hamza)).data.chapter.myRole === 'lead', 'proposer became the lead');
ok((await call('POST', '/flows/chapter/ch-sw-sales/transition', admin, { to: 'active' })).status === 403, 'approve twice: refused');

const sup = await otp('super@bridge.example');
ok((await call('GET', '/chapters/review', sup)).data.chapters.some((c) => c.id === pharmaId), 'super admin sees the cross-industry proposal');
ok((await call('POST', `/flows/chapter/${pharmaId}/transition`, shabana, { to: 'withdrawn' })).data?.status === 'withdrawn', 'author withdraws own proposal');
ok((await call('POST', `/flows/chapter/${pharmaId}/transition`, sup, { to: 'active' })).status === 403, 'withdrawn cannot be approved');

ok((await call('POST', '/flows/chapter/ch-java/transition', hina, { to: 'paused' })).data?.status === 'paused', 'lead pauses own chapter');
ok((await call('POST', '/chapters/java/join', bilal, {})).status === 404, 'cannot join a paused chapter');
ok((await call('POST', '/flows/chapter/ch-java/transition', hina, { to: 'active' })).status === 403, 'lead cannot reopen');
ok((await call('POST', '/flows/chapter/ch-java/transition', admin, { to: 'active' })).data?.status === 'active', 'facilitator reopens');
ok((await call('POST', '/flows/chapter/ch-ai/transition', bilal, { to: 'paused' })).status === 403, 'member cannot pause');

console.log('Services in chapters (CH10)');
const pub = (await call('GET', '/chapters/service-tags/sv-202')).data.tags;
ok(pub.chapters.some((c) => c.slug === 'java') && pub.canEdit === false && pub.options === null, 'signed out: tagged chapters only', pub);
const adm = (await call('GET', '/chapters/service-tags/sv-201', admin)).data.tags;
ok(adm.canEdit && adm.options.some((o) => o.id === 'ch-ai' && o.industryId === null) && !adm.options.some((o) => o.id === 'ch-civil-site'), 'facilitator: options are active IT and cross-industry chapters', adm.options?.map((o) => o.id));
ok((await call('PUT', '/chapters/service-tags/sv-201', bilal, { chapterIds: ['ch-java'] })).status === 403, 'member cannot tag');
ok((await call('PUT', '/chapters/service-tags/sv-201', hina, { chapterIds: ['ch-java'] })).status === 403, 'chapter lead cannot tag (facilitators curate services)');
ok((await call('PUT', '/chapters/service-tags/sv-201', admin, { chapterIds: ['ch-civil-site'] })).status === 422, 'a proposed chapter cannot be chosen');
ok((await call('PUT', '/chapters/service-tags/sv-209', admin, { chapterIds: ['ch-ai'] })).status === 403, 'IT facilitator cannot tag a Civil service');
const tagged = await call('PUT', '/chapters/service-tags/sv-201', admin, { chapterIds: ['ch-java', 'ch-ai', 'ch-java'] });
ok(tagged.status === 200 && tagged.data.tags.chapters.map((c) => c.slug).sort().join() === 'ai,java', 'facilitator lists a service in two chapters (duplicates ignored)', tagged.data);
const javaIds = (await call('GET', '/services?industry=it&chapter=java')).data.services.map((s) => s.id);
ok(javaIds.includes('sv-201') && javaIds.includes('sv-202') && !javaIds.includes('sv-212'), 'catalogue filters by chapter', javaIds);
ok((await call('GET', '/chapters/ai', bilal)).data.chapter.services.some((s) => s.id === 'sv-201'), 'the chapter page lists it');
ok((await call('PUT', '/chapters/service-tags/sv-201', admin, { chapterIds: [] })).data.tags.chapters.length === 0, 'untag all');
ok(!(await call('GET', '/services?industry=it&chapter=java')).data.services.some((s) => s.id === 'sv-201'), '... and it leaves the filter');
ok((await call('GET', '/services?industry=it&chapter=no-such-chapter')).data.services.length === 0, 'unknown chapter: no services');
ok((await call('GET', '/chapters/service-tags/sv-211')).status === 404, 'unpublished service: hidden from the public');
ok((await call('GET', '/chapters/service-tags/sv-211', admin)).status === 200, '... visible to its facilitator');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
