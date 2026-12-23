// Recognition (RC1-RC3; ADR-021, ADR-025) smoke test against a local Worker. Run via `pnpm smoke recognition` (reseeds first) (packs 1-8).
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
const T = {
  zainab: await demo('zainab.hashmi@example.com'), // pr-011 AI lead
  rukhsar: await demo('rukhsar.begum@example.com'), // pr-015 AI co-lead
  omar: await demo('omar.abdullah@example.com'), // AI panel
  hamza: await demo('hamza.siddiqui@example.com'), // pr-016
  asma: await demo('asma.javed@example.com'), // sk-116, verified oc-7
  ibrahim: await demo('ibrahim.lodhi@example.com'), // sk-115, dismissed oc-6
  zoya: await demo('zoya.kazmi@example.com'),
  bilal: await demo('bilal.chaudhry@example.com'),
  kashif: await demo('kashif.raza@example.com'),
  danish: await demo('danish.khan@example.com'), // pr-002, donor of sv-201
  rizwan: await demo('rizwan.khan@example.com'),
  admin: await demo('admin@bridge.example'), // IT facilitator
};
const me = async (t) => (await call('GET', '/recognition/me', t)).data.recognition;
const board = async (slug, t, month = '') => call('GET', `/recognition/chapters/${slug}${month ? `?month=${month}` : ''}`, t);
const pts = (b, userId) => b.people.find((p) => p.userId === userId)?.points ?? 0;
const month = new Date().toISOString().slice(0, 7);

console.log('My points (RC1)');
ok((await call('GET', '/meta')).data.modules.includes('recognition'), 'meta lists recognition');
ok((await call('GET', '/recognition/me')).status === 401, 'signed out: 401');
const z = await me(T.zainab);
ok(z.total === 35 && z.byRule.helpful_reply === 10 && z.byRule.help_resolved === 10 && z.byRule.service_delivered === 15, 'lead: 2 helpful replies, 1 resolved help request, 3 services delivered', z.byRule);
ok(z.recent.some((e) => e.link === '/chapters/ai/posts/po-ai-01'), 'entries link to the post', z.recent.map((e) => e.link));
const h = await me(T.hamza);
ok(h.recent.some((e) => e.rule === 'helpful_reply' && e.chapter === null), 'anonymous helpful reply carries no chapter', h.recent);

console.log('Chapter people boards (RC2, members only)');
ok((await board('ai', T.rizwan)).status === 403, 'non-member: 403');
ok((await board('ai', T.admin)).status === 403, 'IT facilitator on a cross-industry chapter: 403');
const ai = (await board('ai', T.bilal, '2026-11')).data.board;
ok(ai.people[0].userId === 'pr-011' && pts(ai, 'pr-011') === 20 && pts(ai, 'pr-016') === 10 && pts(ai, 'pr-015') === 5, 'AI board order and totals', ai.people);
const java = (await board('java', T.bilal, '2026-11')).data.board;
ok(pts(java, 'pr-007') === 5 && !java.people.some((p) => p.userId === 'pr-016'), 'anonymous points stay off the Java board', java.people);
ok((await board('ai', T.bilal, '2026-13')).status === 422, 'bad month: 422');

console.log('Public chapter ranking (RC2)');
const cb = await call('GET', '/recognition/chapters?month=2026-11');
const row = (slug) => cb.data.chapters.find((c) => c.slug === slug);
ok(cb.status === 200 && cb.data.chapters[0].slug === 'ai', 'AI ranks first', cb.data.chapters.map((c) => c.slug));
ok(row('ai').verifiedOutcomes === 2 && row('ai').referralsMade === 1 && row('ai').helpResolved === 1, 'AI aggregates', row('ai'));
ok(row('ai').avgHoursToTriage === 1.4 && row('java').avgHoursToTriage === 7, 'average hours to triage', { ai: row('ai').avgHoursToTriage, java: row('java').avgHoursToTriage });
ok(row('hr-career-transitions').referralsMade === 1 && row('cybersecurity').verifiedOutcomes === 1, 'other chapters', [row('hr-career-transitions'), row('cybersecurity')]);
ok(!JSON.stringify(cb.data).includes('userId'), 'public ranking has no people');
const oct = (await call('GET', '/recognition/chapters?month=2026-10')).data.chapters;
ok(oct.every((c) => c.verifiedOutcomes + c.referralsMade + c.helpResolved === 0), 'an empty month is all zeros');

console.log('Helpful replies (CH6, RC1)');
ok((await call('POST', '/posts/po-ai-01/replies/re-ai-01b/helpful', T.bilal)).status === 403, 'only the post author marks helpful');
const hp = await call('POST', '/posts/po-ai-01/replies/re-ai-01b/helpful', T.asma);
ok(hp.status === 200 && hp.data.post.replies.find((r) => r.id === 're-ai-01b').helpful && hp.data.post.canMarkHelpful, 'author marks a reply helpful');
await call('POST', '/posts/po-ai-01/replies/re-ai-01b/helpful', T.asma);
ok(pts((await board('ai', T.bilal)).data.board, 'sk-120') === 5, 'marking twice earns once');
const own = await call('POST', '/posts/po-ai-01/replies', T.asma, { body: 'Thank you all, this helps a lot.' });
const ownId = own.data.post.replies.at(-1).id;
ok((await call('POST', `/posts/po-ai-01/replies/${ownId}/helpful`, T.asma)).status === 409, 'own reply cannot be marked helpful');
const np = (await call('POST', '/chapters/ai/posts', T.bilal, { kind: 'discussion', title: 'Best free GPU options?', body: 'Where do people run small fine-tunes for free?' })).data.post;
const anon = (await call('POST', `/posts/${np.id}/replies`, T.zoya, { body: 'Try the free notebook tiers first.', anonymous: true })).data.post.replies.at(-1);
await call('POST', `/posts/${np.id}/replies/${anon.id}/helpful`, T.bilal);
ok(pts((await board('ai', T.bilal)).data.board, 'sk-120') === 5, 'anonymous helpful reply does not move the board');
ok((await me(T.zoya)).total === 10, '... but counts in the private total');

console.log('Awards on flow moves (RC1)');
// The board is per month and the sample points are dated, so compare with the value before (any month).
const before015 = pts((await board('ai', T.bilal)).data.board, 'pr-015') ?? 0;
await call('POST', '/posts/po-ai-08/triage', T.omar, { problemType: 'skill_gap', assigneeId: 'pr-015' });
ok((await call('POST', '/flows/help/po-ai-08/transition', T.zoya, { to: 'resolved' })).status === 200, 'author resolves a help request');
ok(pts((await board('ai', T.bilal)).data.board, 'pr-015') === before015 + 10, 'assignee earns help_resolved (+10)', before015);
await call('POST', '/flows/help/po-ai-08/transition', T.zoya, { to: 'open' });
await call('POST', '/posts/po-ai-08/triage', T.omar, { problemType: 'skill_gap', assigneeId: 'pr-015' });
await call('POST', '/flows/help/po-ai-08/transition', T.zoya, { to: 'resolved' });
ok(pts((await board('ai', T.bilal)).data.board, 'pr-015') === before015 + 10, 'resolving again earns nothing more');
for (const [t, to] of [[T.kashif, 'claimed'], [T.kashif, 'referred'], [T.ibrahim, 'interviewing'], [T.ibrahim, 'hired']]) {
  const r = await call('POST', '/flows/referral/rr-001/transition', t, { to });
  if (r.status !== 200) ok(false, `referral move ${to}`, r.data);
}
const k = await me(T.kashif);
ok(k.byRule.referral_made === 10 && k.byRule.referral_hired === 25, 'referrer earns for the referral and the hire', k.byRule);
ok((await me(T.ibrahim)).byRule.referral_hired === 0, 'the requester earns nothing for their own request');
const before = (await me(T.danish)).byRule.service_delivered;
ok((await call('POST', '/flows/enrollment/en-01/transition', T.admin, { to: 'completed' })).status === 200, 'facilitator completes an enrolment (v2 flow)');
const d = await me(T.danish);
ok(d.byRule.service_delivered === before + 5 && d.recent[0].link === '/services/sv-201', 'donor earns service_delivered', { before, after: d.byRule.service_delivered, link: d.recent[0]?.link });

console.log('Pay it forward (RC3)');
const a = await me(T.asma);
ok(a.payItForward?.outcomeId === 'oc-7' && a.payItForward.chapters.some((c) => c.slug === 'ai') && a.payItForward.hasWorkplace === false, 'verified outcome shows the prompt', a.payItForward);
ok((await me(T.ibrahim)).payItForward === null, 'dismissed prompt stays hidden');
ok((await call('POST', '/recognition/pay-it-forward/dismiss', T.asma, { outcomeId: 'oc-6' })).status === 404, 'cannot dismiss someone else\'s outcome');
ok((await call('POST', '/recognition/pay-it-forward/dismiss', T.asma, { outcomeId: 'oc-7' })).status === 200 && (await me(T.asma)).payItForward === null, '"Not now" hides it');
ok((await call('POST', '/recognition/pay-it-forward/donor', T.bilal)).status === 200, 'become a donor');
const bm = (await call('GET', '/me', T.bilal)).data.me;
ok(bm.roles.includes('provider') && bm.roles.includes('seeker'), 'recipient keeps the role and gains donor', bm.roles);

console.log(`\n${pass} passed, ${fail} failed (month ${month})`);
process.exit(fail ? 1 : 0);
