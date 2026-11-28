// Help requests (CH8, CH11, FL8; ADR-023) smoke test against a local Worker. Run via `pnpm smoke help` (reseeds first) (packs 1-6).
const B = process.argv[2] ?? 'http://127.0.0.1:8787/api';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
async function call(method, path, token, body) {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  let data = null; try { data = t ? JSON.parse(t) : null; } catch { data = t; }
  return { status: r.status, data };
}
const demo = async (email) => (await call('POST', '/auth/demo-login', null, { email, client: 'mobile' })).data.token;
const otp = async (email) => {
  const r = await call('POST', '/auth/otp/request', null, { email });
  return (await call('POST', '/auth/otp/verify', null, { email, code: r.data.devCode, client: 'mobile' })).data.token;
};
const T = {
  zainab: await demo('zainab.hashmi@example.com'), // AI lead (pr-011)
  rukhsar: await demo('rukhsar.begum@example.com'), // AI co-lead (pr-015)
  omar: await demo('omar.abdullah@example.com'), // AI panel
  asma: await demo('asma.javed@example.com'), // author of po-ai-01 (anonymous)
  sana: await demo('sana.mirza@example.com'), // author of po-ai-07
  bilal: await demo('bilal.chaudhry@example.com'), // member, author of resolved po-ai-09
  rizwan: await demo('rizwan.khan@example.com'), // not in AI
  super: await otp('super@bridge.example'),
};
const post = async (id, t) => (await call('GET', `/posts/${id}`, t)).data.post;
const move = (id, t, to) => call('POST', `/flows/help/${id}/transition`, t, { to });

console.log('Dashboard (CH11)');
ok((await call('GET', '/chapters/ai/dashboard', T.bilal)).status === 403, 'member: 403');
const d = (await call('GET', '/chapters/ai/dashboard', T.omar)).data.dashboard;
ok(d.help.byStatus.open === 2 && d.help.byStatus.triaged === 1 && d.help.byStatus.resolved === 1 && d.help.byStatus.closed === 0, 'status counts', d.help.byStatus);
ok(d.help.activeByProblem.untriaged === 2 && d.help.activeByProblem.job_search === 1, 'active by problem', d.help.activeByProblem);
ok(d.queue.map((p) => p.id).join() === 'po-ai-01,po-ai-08,po-ai-07', 'queue oldest first', d.queue.map((p) => p.id));
ok(d.queue[0].author.name === 'Asma Javed', 'panel sees the anonymous author in the queue');
ok(d.memberCount === 9 && d.unanswered.some((p) => p.id === 'po-ai-04'), 'members and unanswered posts', { m: d.memberCount, u: d.unanswered.map((p) => p.id) });
const dr = (await call('GET', '/chapters/ai/dashboard', T.rukhsar)).data.dashboard;
ok(dr.assignedToMe.map((p) => p.id).join() === 'po-ai-07', 'co-lead: assigned to me', dr.assignedToMe.map((p) => p.id));
ok((await call('GET', '/chapters/ai', T.omar)).data.chapter.forum.isTeam === true, 'chapter page flags the panel as team');
ok((await call('GET', '/chapters/ai', T.bilal)).data.chapter.forum.isTeam === false, '... and not a member');

console.log('Help info and actors');
const p1a = await post('po-ai-01', T.asma);
ok(p1a.help.status === 'open' && p1a.help.myActors.join() === 'author', 'author is the author actor', p1a.help);
ok((await post('po-ai-01', T.omar)).help.myActors.join() === 'panel', 'panel actor');
ok((await post('po-ai-01', T.zainab)).help.myActors.join() === 'lead', 'lead actor');
ok((await post('po-ai-01', T.bilal)).help.myActors.length === 0, 'member has no FL8 actor');
ok((await post('po-ai-05', T.bilal)).help === null, 'non-help post has no help info');

console.log('Triage (FL8 open -> triaged)');
ok((await call('POST', '/posts/po-ai-01/triage', T.bilal, { problemType: 'motivation', assigneeId: 'pr-015' })).status === 403, 'member cannot triage');
ok((await call('POST', '/posts/po-ai-01/triage', T.omar, { problemType: 'motivation', assigneeId: 'sk-111' })).status === 422, 'assignee must be a lead or co-lead');
ok((await call('POST', '/posts/po-ai-01/triage', T.omar, { problemType: 'feelings', assigneeId: 'pr-015' })).status === 422, 'unknown problem type: 422');
const tri = await call('POST', '/posts/po-ai-01/triage', T.omar, { problemType: 'motivation', assigneeId: 'pr-015', note: 'Confidence first' });
ok(tri.status === 200 && tri.data.post.help.status === 'triaged' && tri.data.post.help.problemType === 'motivation' && tri.data.post.help.assignee.name === 'Rukhsar Begum', 'panel triages to the co-lead', tri.data.post?.help);
const re = await call('POST', '/posts/po-ai-01/triage', T.zainab, { problemType: 'skill_gap', assigneeId: 'pr-011' });
ok(re.status === 200 && re.data.post.help.status === 'triaged' && re.data.post.help.assignee.userId === 'pr-011', 'lead re-assigns while triaged (no state change)', re.data.post?.help);
const g = await move('po-ai-08', T.zainab, 'triaged');
ok(g.status === 422 && JSON.stringify(g.data).includes('use_triage'), 'generic endpoint refuses triaged (needs data)', g.data);
ok((await call('POST', '/posts/po-ai-05/triage', T.omar, { problemType: 'other', assigneeId: 'pr-011' })).status === 409, 'non-help post cannot be triaged');
ok((await move('po-ai-05', T.zainab, 'closed')).status === 404, 'non-help post has no FL8');
const sup = await call('POST', '/posts/po-ai-08/triage', T.super, { problemType: 'skill_gap', assigneeId: 'pr-011' });
ok(sup.status === 200 && sup.data.post.help.myActors.includes('admin'), 'facilitator (all industries) triages', sup.data);

console.log('Resolve, reopen, close');
ok((await move('po-ai-01', T.omar, 'resolved')).status === 403, 'panel cannot resolve');
ok((await move('po-ai-01', T.bilal, 'resolved')).status === 403, 'other member cannot resolve');
ok((await move('po-ai-01', T.asma, 'resolved')).status === 200, 'author resolves');
ok((await call('POST', '/posts/po-ai-01/triage', T.omar, { problemType: 'other', assigneeId: 'pr-011' })).status === 409, 'resolved request cannot be triaged');
ok((await move('po-ai-01', T.asma, 'open')).status === 200, 'author reopens');
ok((await move('po-ai-01', T.zainab, 'closed')).status === 200, 'lead closes');
ok((await move('po-ai-01', T.asma, 'open')).status === 403, 'closed is final');
ok((await move('po-ai-07', T.rizwan, 'closed')).status === 403, 'non-member: 403');
ok((await move('po-ai-07', T.rukhsar, 'resolved')).status === 200, 'assigned co-lead resolves (lead actor)');

console.log('New help requests start open');
const np = await call('POST', '/chapters/ai/posts', T.bilal, { kind: 'help', title: 'How do I ask for a referral politely?', body: 'I never know what to write when asking a stranger for a referral.' });
ok(np.status === 201 && np.data.post.help?.status === 'open', 'help post starts open', np.data.post?.help);
const nd = await call('POST', '/chapters/ai/posts', T.bilal, { kind: 'story', title: 'A small win this week', body: 'Got my first interview call after fixing my CV.' });
ok(nd.status === 201 && nd.data.post.help === null, 'other kinds have no help state');
const d2 = (await call('GET', '/chapters/ai/dashboard', T.zainab)).data.dashboard;
ok(d2.queue.some((p) => p.id === np.data.post.id) && d2.help.byStatus.closed === 1 && d2.help.byStatus.resolved === 2, 'dashboard follows the moves', d2.help.byStatus);

console.log('Job-search playbook (CH12, ADR-027)');
const hina = await demo('hina.farooqui@example.com'); // Java lead
const pbJava = (await call('GET', '/chapters/java/playbook')).data.playbook;
ok(pbJava && !pbJava.isDefault && pbJava.steps.length === 4 && pbJava.steps[1].service?.id === 'sv-202' && pbJava.canEdit === false, 'public: Java has its own playbook with a service on step 2', pbJava);
const pbAi = (await call('GET', '/chapters/ai/playbook', T.bilal)).data.playbook;
ok(pbAi.isDefault && pbAi.steps.length === 5 && pbAi.steps[0].id === 'default-1' && pbAi.canEdit === false, 'AI shows the default playbook; a member cannot edit');
ok((await call('GET', '/chapters/ch-sw-sales/playbook')).status === 404, 'a proposed chapter has no playbook');
const mine = [
  { id: 'default-1', title: 'Get a referral first', body: 'Ask for a referral in this chapter before applying anywhere cold.' },
  { title: 'Ship one small GenAI project', body: 'Build one RAG app end to end and put it in your portfolio.', serviceId: 'sv-213' },
];
ok((await call('PUT', '/chapters/ai/playbook', T.bilal, { steps: mine })).status === 403, 'member cannot edit');
ok((await call('PUT', '/chapters/ai/playbook', T.omar, { steps: mine })).status === 403, 'panel cannot edit');
ok((await call('PUT', '/chapters/ai/playbook', T.zainab, { steps: [{ ...mine[1], serviceId: 'sv-211' }] })).status === 422, 'an unpublished service is refused');
ok((await call('PUT', '/chapters/ai/playbook', T.zainab, { steps: Array.from({ length: 13 }, (_, i) => ({ title: `Step ${i + 1}`, body: 'Ten or more characters.' })) })).status === 422, 'more than 12 steps is refused');
const saved = await call('PUT', '/chapters/ai/playbook', T.zainab, { steps: mine });
ok(saved.status === 200 && !saved.data.playbook.isDefault && saved.data.playbook.steps[0].id === 'default-1' && /^ps-/.test(saved.data.playbook.steps[1].id) && saved.data.playbook.updatedBy === 'Zainab Hashmi', 'lead writes the playbook (kept and new step ids)', saved.data.playbook);
ok((await call('POST', '/posts/po-ai-08/triage', T.omar, { problemType: 'skill_gap', assigneeId: 'pr-015', playbookStepId: 'java-modern' })).status === 422, 'triage refuses a step from another chapter');
const tp = await call('POST', '/posts/po-ai-08/triage', T.omar, { problemType: 'skill_gap', assigneeId: 'pr-015', playbookStepId: saved.data.playbook.steps[1].id });
ok(tp.status === 200 && tp.data.post.help.playbookStep?.number === 2 && tp.data.post.help.playbookStep.title === 'Ship one small GenAI project', 'triage points the request at step 2', tp.data.post?.help);
const jp = (await call('GET', '/posts/po-java-01', hina)).data.post.help.playbookStep;
ok(jp?.id === 'java-modern' && jp.number === 2, 'seeded Java request points at its step', jp);
const javaSteps = pbJava.steps.filter((s) => s.id !== 'java-modern').map(({ id, title, body, serviceId }) => ({ id, title, body, serviceId }));
ok((await call('PUT', '/chapters/java/playbook', hina, { steps: javaSteps })).status === 200, 'Java lead removes a step');
ok((await call('GET', '/posts/po-java-01', hina)).data.post.help.playbookStep === null, 'a link to a removed step is not shown');
const reset = await call('PUT', '/chapters/ai/playbook', T.zainab, { steps: [] });
ok(reset.data.playbook.isDefault && reset.data.playbook.steps.length === 5, 'an empty list returns to the default');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
