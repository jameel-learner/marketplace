// The whole marketplace path, from an offering to a running batch (FL1, FL2, FL3, FL5; A1-A3, A9, A19, P3, P5, S6-S7,
// S17), as the three people do it. Run via `pnpm smoke match`. It is the evidence behind the step-by-step guide.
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
const signUp = async (tag, roles) => {
  const email = `${tag}.${Date.now()}@realmail.dev`;
  const token = await otp(email);
  await call('PUT', '/me/onboarding', token, { name: `Real ${tag}`, industryId: 'it', roles });
  return { token, id: (await call('GET', '/me', token)).data.me.id };
};
const move = (token, flow, id, to) => call('POST', `/flows/${flow}/${id}/transition`, token, { to });

const provider = await signUp('provider', ['provider']);
const learner = await signUp('learner', ['seeker']);
const fac = await otp('admin@bridge.example'); // IT facilitator

console.log('1. Opportunity provider: offering');
const offer = (await call('POST', '/offers', provider.token, { serviceType: 'training', title: 'AI Accelerator: build with LLMs', description: 'Eight weeks building LLM apps: prompts, RAG and agents, with a project at the end.', skillIds: ['genai-llm', 'rag'], mode: 'online', costModel: 'free' })).data.offer;
ok(offer?.status === 'draft', 'the offering starts as a draft', offer);
ok((await move(provider.token, 'offer', offer.id, 'submitted')).status === 200, 'the provider submits it');

console.log('2. Facilitator: review and build the service');
ok((await move(fac, 'offer', offer.id, 'under_review')).status === 200, 'facilitator starts the review');
ok((await move(fac, 'offer', offer.id, 'in_design')).status === 200, 'and moves it to in design');
const bare = await move(fac, 'offer', offer.id, 'converted');
ok(bare.status === 409 && /Build service/.test(JSON.stringify(bare.data)), 'a bare "converted" is refused: only Build service converts', bare.data);
const built = await call('POST', '/admin/services', fac, { industryId: 'it', serviceType: 'training', title: 'AI Accelerator: build with LLMs', summary: 'Eight weeks building LLM apps with prompts, RAG and agents.', description: 'A hands-on programme: prompts, retrieval-augmented generation and agents, ending in a project.', skillIds: ['genai-llm', 'rag', 'python'], level: 'intermediate', mode: 'online', schedule: 'weekends', seats: 20, costModel: 'free', offerIds: [offer.id], providerIds: [provider.id] });
const service = built.data?.service;
ok(built.status === 201 && service?.status === 'draft', 'Build service creates a draft service', built.data);
ok((await call('GET', '/offers/mine', provider.token)).data.offers.find((o) => o.id === offer.id)?.status === 'converted', 'and converts the offering');
ok((await move(fac, 'service', service.id, 'pending_approval')).status === 200, 'facilitator sends it to the provider for approval');

console.log('3. Opportunity provider: approve');
ok((await move(provider.token, 'service', service.id, 'approved')).status === 200, 'the provider approves the service');

console.log('4. Facilitator: publish');
ok((await move(fac, 'service', service.id, 'published')).status === 200, 'facilitator publishes it');
ok((await call('GET', '/services?industry=it&family=offering')).data.services.some((s) => s.id === service.id), 'it is on the Services page');

console.log('5. Job seeker: need, then the match');
ok((await call('POST', '/me/needs', learner.token, { horizon: 'short', goalType: 'upskill', urgency: 'high', availability: ['weekends'], targetSkillIds: ['python', 'genai-llm', 'rag'] })).status === 201, 'the learner shares an upskill need');
const mine = (await call('GET', '/me/recommendations', learner.token)).data.matches;
ok(mine.some((m) => m.serviceId === service.id), 'the learner sees the service among their matches', mine.map((m) => m.serviceId));
const theirs = (await call('GET', `/admin/seekers/${learner.id}/matches`, fac)).data.matches;
ok(theirs.some((m) => m.serviceId === service.id), 'the facilitator sees it in Match job seekers');
const rec = await call('POST', '/admin/recommendations', fac, { seekerId: learner.id, serviceId: service.id, note: 'A good fit for your RAG goal.' });
ok(rec.status === 201 && rec.data.enrollment.status === 'recommended', 'facilitator recommends it', rec.data);
const en = rec.data.enrollment.id;
ok((await move(learner.token, 'enrollment', en, 'applied')).status === 200, 'the learner applies from their page');

console.log('6. Facilitator (or provider): accept, then finalize a batch');
ok((await move(fac, 'enrollment', en, 'accepted')).status === 200, 'the application is accepted');
const queue = (await call('GET', '/admin/enrollments?unassigned=1', fac)).data.enrollments;
ok(queue.some((e) => e.id === en), 'the learner is in the "ready to finalize" queue');
const batch = await call('POST', '/admin/deliveries', fac, { serviceId: service.id, title: 'AI Accelerator: January batch', startsOn: '2027-01-09', endsOn: '2027-03-06', milestones: [{ title: 'Kick-off', dueOn: '2027-01-09' }, { title: 'Project demo', dueOn: '2027-03-06' }], enrollmentIds: [en] });
ok(batch.status === 201 && batch.data.delivery?.status === 'planned', 'facilitator creates the training batch with the learner', batch.data);
const d = batch.data.delivery.id;
ok((await call('GET', '/deliveries/mine', learner.token)).data.deliveries.some((x) => x.id === d), 'the learner sees the batch on their page');
ok((await call('GET', '/deliveries/mine', provider.token)).data.deliveries.some((x) => x.id === d), 'and so does the provider');

console.log('7. Run it');
ok((await move(provider.token, 'delivery', d, 'in_progress')).status === 200, 'the provider (or facilitator) starts the batch');
ok((await move(fac, 'enrollment', en, 'in_progress')).status === 200, 'the learner is marked as started');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
