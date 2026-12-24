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
const built = await call('POST', '/admin/services', fac, { industryId: 'it', serviceType: 'training', title: 'AI Accelerator: build with LLMs', summary: 'Eight weeks building LLM apps with prompts, RAG and agents.', description: 'A hands-on programme: prompts, retrieval-augmented generation and agents, ending in a project.', skillIds: ['genai-llm', 'rag', 'python'], level: 'intermediate', mode: 'online', schedule: 'weekends', seats: 2, costModel: 'free', offerIds: [offer.id], providerIds: [provider.id] });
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

console.log('6. Accept, then form a batch (ADR-036: the service stays open; seats = batch size, here 2)');
ok((await move(fac, 'enrollment', en, 'accepted')).status === 200, 'the application is accepted');
const queue = (await call('GET', '/admin/enrollments?unassigned=1', fac)).data.enrollments;
ok(queue.some((e) => e.id === en), 'the learner is in the "ready to finalize" queue');
const pq = (await call('GET', '/deliveries/queue', provider.token)).data.enrollments;
ok(pq.some((e) => e.id === en && e.status === 'accepted'), 'the provider sees them waiting for a batch on their own page');
const batch = await call('POST', '/deliveries', provider.token, { serviceId: service.id, title: 'AI Accelerator: January batch', startsOn: '2027-01-09', endsOn: '2027-03-06', milestones: [{ title: 'Kick-off', dueOn: '2027-01-09' }, { title: 'Project demo', dueOn: '2027-03-06' }], enrollmentIds: [en] });
ok(batch.status === 201 && batch.data.delivery?.status === 'planned', 'the provider forms the training batch with the learner', batch.data);
const d = batch.data.delivery.id;
ok((await call('GET', '/deliveries/mine', learner.token)).data.deliveries.some((x) => x.id === d), 'the learner sees the batch on their page');
const other = await signUp('outsider', ['provider']);
ok((await call('POST', '/deliveries', other.token, { serviceId: service.id, title: 'Not mine', startsOn: '2027-01-09', endsOn: '2027-01-10' })).status === 403, 'someone else cannot form batches for this service');

console.log('7. Run it: the batch carries its learners');
ok((await move(provider.token, 'delivery', d, 'in_progress')).status === 200, 'the provider starts the batch');
const enState = async (tok, id) => (await call('GET', '/me/journey', tok)).data.enrollments.find((e) => e.id === id)?.status;
ok((await enState(learner.token, en)) === 'in_progress', 'starting the batch starts its learners (no manual step)');
ok((await call('GET', `/services/${service.id}`)).data.service.status === 'published', 'the service is still published and open');

console.log('8. More learners keep joining; batch size is enforced');
const l2 = await signUp('learner2', ['seeker']);
const l3 = await signUp('learner3', ['seeker']);
const e2 = (await call('POST', `/services/${service.id}/enroll`, l2.token)).data.enrollment?.id;
const e3 = (await call('POST', `/services/${service.id}/enroll`, l3.token)).data.enrollment?.id;
ok(e2 && e3, 'new learners enroll while a batch is running');
ok((await move(provider.token, 'enrollment', e2, 'accepted')).status === 200 && (await move(fac, 'enrollment', e3, 'accepted')).status === 200, 'both are accepted, beyond the batch size (the service never fills)');
ok((await call('GET', `/services/${service.id}`)).data.service.queued === 2, 'the service shows 2 waiting for a batch');
ok((await call('POST', `/deliveries/${d}/members`, provider.token, { enrollmentIds: [e2] })).status === 200, 'one joins the running batch');
const over = await call('POST', `/deliveries/${d}/members`, provider.token, { enrollmentIds: [e3] });
ok(over.status === 409 && /up to 2/.test(JSON.stringify(over.data)), 'the batch is full at 2: the next person waits', over.data);
const b2 = await call('POST', '/deliveries', fac, { serviceId: service.id, title: 'AI Accelerator: March batch', startsOn: '2027-03-13', endsOn: '2027-05-08', enrollmentIds: [e3] });
ok(b2.status === 201, 'a second batch is formed for them');
ok((await move(fac, 'delivery', b2.data.delivery.id, 'cancelled')).status === 200, 'cancelling it...');
ok((await call('GET', '/deliveries/queue', provider.token)).data.enrollments.some((e) => e.id === e3 && e.status === 'accepted'), '...returns its people to the queue for the next batch');

console.log('9. Finish the batch');
await move(fac, 'enrollment', e2, 'in_progress');
ok((await move(provider.token, 'delivery', d, 'completed')).status === 200, 'the provider completes the batch');
ok((await enState(learner.token, en)) === 'completed', 'completing the batch completes its learners');
ok((await call('GET', `/services/${service.id}`)).data.service.status === 'published', 'and the service stays open for the next batch');
ok((await move(fac, 'service', service.id, 'in_delivery')).status === 403, 'a service can no longer be put "in delivery"');
ok((await move(fac, 'service', service.id, 'enrollment_closed')).status === 200 && (await move(fac, 'service', service.id, 'published')).status === 200, 'a facilitator can pause and reopen new applications');

console.log('10. A one-time service (ADR-037): a workshop that runs once');
const wsOffer = (await call('POST', '/offers', provider.token, { serviceType: 'workshop', title: 'One-day RAG workshop', description: 'A single hands-on day building a retrieval-augmented chatbot.', skillIds: ['rag'], mode: 'online', costModel: 'free' })).data.offer;
await move(provider.token, 'offer', wsOffer.id, 'submitted');
await move(fac, 'offer', wsOffer.id, 'under_review');
await move(fac, 'offer', wsOffer.id, 'in_design');
const ws = (await call('POST', '/admin/services', fac, { industryId: 'it', serviceType: 'workshop', title: 'One-day RAG workshop', summary: 'A single hands-on day building a RAG chatbot.', description: 'One day, online: build and evaluate a retrieval-augmented chatbot end to end.', skillIds: ['rag'], level: 'intermediate', mode: 'online', schedule: 'weekends', seats: 2, costModel: 'free', offerIds: [wsOffer.id], providerIds: [provider.id] })).data.service;
ok(ws?.runs === 'one_time', 'a workshop defaults to one-time', ws?.runs);
await move(fac, 'service', ws.id, 'pending_approval');
await move(provider.token, 'service', ws.id, 'approved');
await move(fac, 'service', ws.id, 'published');
const w1 = (await call('POST', `/services/${ws.id}/enroll`, l2.token)).data.enrollment.id;
const w2 = (await call('POST', `/services/${ws.id}/enroll`, l3.token)).data.enrollment.id;
const w3 = (await call('POST', `/services/${ws.id}/enroll`, learner.token)).data.enrollment.id;
ok((await move(provider.token, 'enrollment', w1, 'accepted')).status === 200 && (await move(provider.token, 'enrollment', w2, 'accepted')).status === 200, 'two people are accepted (2 places)');
const full = await move(provider.token, 'enrollment', w3, 'accepted');
ok(full.status === 409 && /No places left/.test(JSON.stringify(full.data)), 'a third is refused: one-time places run out', full.data);
ok((await call('GET', `/services/${ws.id}`)).data.service.status === 'published', 'it is published until its run starts');
const run = await call('POST', '/deliveries', provider.token, { serviceId: ws.id, title: 'RAG workshop day', startsOn: '2027-02-06', endsOn: '2027-02-06', enrollmentIds: [w1, w2] });
ok(run.status === 201, 'the provider forms its batch');
const again = await call('POST', '/deliveries', provider.token, { serviceId: ws.id, title: 'A second run', startsOn: '2027-03-06', endsOn: '2027-03-06' });
ok(again.status === 409 && /one-time/.test(JSON.stringify(again.data)), 'a second batch is refused for a one-time service', again.data);
ok((await move(provider.token, 'delivery', run.data.delivery.id, 'in_progress')).status === 200, 'its batch starts');
ok((await call('GET', `/services/${ws.id}`, provider.token)).data.service.status === 'enrollment_closed', '... which closes applications automatically');
ok((await call('POST', `/services/${ws.id}/enroll`, (await signUp('late', ['seeker'])).token)).status === 404, 'nobody new can apply');
ok((await move(provider.token, 'delivery', run.data.delivery.id, 'completed')).status === 200, 'its batch completes');
const done = (await call('GET', `/services/${ws.id}`, provider.token)).data.service;
ok(done.status === 'completed', '... and the one-time service completes with it', done.status);
ok(!(await call('GET', '/services?industry=it&family=offering')).data.services.some((x) => x.id === ws.id), 'it leaves the Services page');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
