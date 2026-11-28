// Referrals (RF1-RF5, FL7; ADR-024) smoke test against a local Worker. Run via `pnpm smoke referrals` (reseeds first) (packs 1-7).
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
const otp = async (email) => {
  const r = await call('POST', '/auth/otp/request', null, { email });
  return (await call('POST', '/auth/otp/verify', null, { email, code: r.data.devCode, client: 'mobile' })).data.token;
};
const T = {
  ibrahim: await demo('ibrahim.lodhi@example.com'), // requester rr-001
  rukhsar: await demo('rukhsar.begum@example.com'), // Crescent employee + AI co-lead
  kashif: await demo('kashif.raza@example.com'), // Crescent employee
  zainab: await demo('zainab.hashmi@example.com'), // AI lead
  sana: await demo('sana.mirza@example.com'), // requester rr-002
  danish: await demo('danish.khan@example.com'), // Zephyr employee, claimed rr-002
  bilal: await demo('bilal.chaudhry@example.com'), // AI member, requester rr-003
  hamza: await demo('hamza.siddiqui@example.com'), // Qalam employee, referrer rr-003
  faisal: await demo('faisal.nadeem@example.com'), // requester rr-004 (Volta: nobody there)
  yusuf: await demo('yusuf.patel@example.com'), // Embedded lead
  sohail: await demo('sohail.ahmed@example.com'), // Zephyr, requests switched off
  rizwan: await demo('rizwan.khan@example.com'), // outsider
  zoya: await demo('zoya.kazmi@example.com'), // AI member
};
const get = async (id, t) => call('GET', `/referrals/${id}`, t);
const move = (id, t, to) => call('POST', `/flows/referral/${id}/transition`, t, { to });

console.log('Module and workplace (RF1)');
ok((await call('GET', '/meta')).data.modules.includes('referrals'), 'meta lists referrals');
ok((await call('GET', '/referrals/workplace')).status === 401, 'signed out: 401');
ok((await call('GET', '/referrals/workplace', T.hamza)).data.workplace.company.name === 'Qalam AI Labs', 'own workplace');
ok((await call('GET', '/referrals/workplace', T.rizwan)).data.workplace === null, 'no workplace yet');
const wp = await call('PUT', '/referrals/workplace', T.rizwan, { companyName: 'Crescent Fintech Pvt. Ltd.', department: 'Support', acceptsRequests: false });
ok(wp.status === 200 && wp.data.workplace.company.id === 'co-crescent', 'normalised name matches the existing company', wp.data);
ok((await call('PUT', '/referrals/workplace', T.rizwan, { companyName: null })).data.workplace === null, 'clear workplace');
const cos = (await call('GET', '/referrals/companies?q=cres', T.rizwan)).data.companies;
ok(cos.length === 1 && Object.keys(cos[0]).sort().join() === 'id,name', 'company search returns names only', cos);

console.log('Visibility and privacy (ADR-020, ADR-024)');
ok((await get('rr-001', T.rizwan)).status === 404, 'outsider: 404');
const asReq = (await get('rr-001', T.ibrahim)).data.referral;
ok(asReq.reach.employees === 2 && asReq.reach.leads === 1 && asReq.myActors.join() === 'author', 'requester sees reach counts, not names', asReq.reach);
ok(!JSON.stringify(asReq).includes('Kashif') && !JSON.stringify(asReq).includes('pr-005'), 'requester cannot see who it was routed to');
const asKashif = (await get('rr-001', T.kashif)).data.referral;
ok(asKashif.myRoute.reason === 'employee' && asKashif.myActors.join() === 'referrer' && asKashif.reach === null, 'employee: route, referrer actor, no reach', asKashif);
ok(asKashif.requester.name === 'Ibrahim Lodhi' && Array.isArray(asKashif.requester.portfolio), 'employee sees the requester profile (consented)');
const asRukhsar = (await get('rr-001', T.rukhsar)).data.referral;
ok(asRukhsar.myActors.includes('referrer') && asRukhsar.myActors.includes('lead') && asRukhsar.reach !== null, 'co-lead employee: lead + referrer, sees reach', asRukhsar.myActors);
ok((await call('GET', '/referrals/inbox', T.kashif)).data.referrals.some((r) => r.id === 'rr-001'), 'employee inbox');

console.log('Suggested referrers (RF6, ADR-028)');
const asmaTok = await demo('asma.javed@example.com'); // AI member, not reached by rr-001
const itAdmin = await demo('admin@bridge.example'); // IT facilitator
ok((await call('GET', '/referrals/rr-004/suggestions', T.faisal)).status === 403, 'the requester never sees suggestions');
ok((await call('GET', '/referrals/rr-004/suggestions', T.rizwan)).status === 403, 'outsider: 403');
const sg = await call('GET', '/referrals/rr-004/suggestions', T.yusuf);
const sgIds = sg.data.suggestions?.map((s) => s.userId) ?? [];
ok(sg.status === 200 && sgIds.includes('sk-118') && !sgIds.includes('sk-113') && !sgIds.includes('pr-013') && !sgIds.includes('pr-018'), 'lead gets members, without the requester or people already reached', sgIds);
ok(sg.data.suggestions.every((s, i, all) => s.reasons.length > 0 && (i === 0 || all[i - 1].score >= s.score)), 'every suggestion has reasons, best first');
ok(!JSON.stringify(sg.data).toLowerCase().includes('volta') && !JSON.stringify(sg.data).includes('company'), 'suggestions never mention workplaces');
ok((await call('GET', '/referrals/rr-004/suggestions', itAdmin)).status === 200, 'facilitator of the chapter may see them');
const aiSg = (await call('GET', '/referrals/rr-001/suggestions', T.zainab)).data.suggestions.map((s) => s.userId);
ok(aiSg.includes('sk-116') && aiSg.includes('sk-111') && !aiSg.includes('sk-115'), 'AI lead: members suggested for rr-001, not the requester', aiSg);
ok((await call('POST', '/referrals/rr-001/ask', T.ibrahim, { userId: 'sk-116' })).status === 403, 'requester cannot ask');
ok((await call('POST', '/referrals/rr-001/ask', T.zainab, { userId: 'sk-101' })).status === 409, 'cannot ask someone outside the related chapters');
ok((await call('POST', '/referrals/rr-001/ask', T.zainab, { userId: 'sk-116' })).status === 200, 'lead asks a suggested member');
const asmaView = (await call('GET', '/referrals/rr-001', asmaTok)).data.referral;
ok(asmaView?.myRoute?.reason === 'invited' && asmaView.myActors.includes('referrer'), 'the request reaches them as invited, and they can take it on', asmaView?.myRoute);
ok((await call('POST', '/referrals/rr-001/ask', T.zainab, { userId: 'sk-116' })).status === 409, 'asking twice: 409');
ok(!(await call('GET', '/referrals/rr-001/suggestions', T.zainab)).data.suggestions.some((s) => s.userId === 'sk-116'), 'once asked, they leave the suggestions');
await call('PUT', '/referrals/workplace', T.bilal, { companyName: 'Crescent Fintech', acceptsRequests: false });
ok(!(await call('GET', '/referrals/rr-001/suggestions', T.zainab)).data.suggestions.some((s) => s.userId === 'sk-111'), 'a member who works there with requests switched off is not suggested');
await call('PUT', '/referrals/workplace', T.bilal, { companyName: null });

console.log('Asking and routing (RF2, RF3)');
const base = { roleTitle: 'GenAI Developer', jobUrl: null, note: 'One RAG project shipped, evals with a golden dataset, looking for my first GenAI role.', shareProfile: true };
ok((await call('POST', '/referrals', T.zoya, { ...base, companyName: 'Crescent Fintech', shareProfile: false })).status === 422, 'consent to share the profile is required');
ok((await call('POST', '/referrals', T.zoya, { ...base, companyName: 'Crescent Fintech', chapterId: 'ch-java' })).status === 422, 'chapter must be one of mine');
const z1 = await call('POST', '/referrals', T.zoya, { ...base, companyName: 'crescent fintech ltd', chapterId: 'ch-ai', postInChapter: true });
ok(z1.status === 201 && z1.data.referral.company.id === 'co-crescent' && z1.data.referral.reach.employees === 2 && z1.data.referral.reach.leads === 1, 'routed to 2 employees + the AI lead (co-lead counted once)', z1.data.referral?.reach);
const z1post = (await call('GET', `/posts/${z1.data.referral.postId}`, T.bilal)).data.post;
ok(z1post?.kind === 'referral' && z1post.title.includes('Crescent Fintech'), 'referral post created in the chapter');
const z2 = await call('POST', '/referrals', T.zoya, { ...base, companyName: 'Zephyr Systems', roleTitle: 'ML Engineer' });
ok(z2.status === 201 && z2.data.referral.reach.employees === 1, 'a person who switched requests off is not routed', z2.data.referral?.reach);
ok(z2.data.referral.reach.leads === 1, 'no chapter: routed to the leads of my chapters');
const z3 = await call('POST', '/referrals', T.zoya, { ...base, companyName: 'Indus Motors', roleTitle: 'ML Engineer' });
ok(z3.status === 201, 'third request today');
ok((await call('POST', '/referrals', T.zoya, { ...base, companyName: 'Qalam AI Labs' })).status === 429, 'fourth request today: 429');

console.log('Claim, refer, hire (FL7, RF5)');
const c1 = await move('rr-001', T.kashif, 'claimed');
ok(c1.status === 200, 'employee claims');
ok((await get('rr-001', T.ibrahim)).data.referral.referrer?.name === 'Kashif Raza', 'requester now sees who took it on');
ok((await move('rr-001', T.rukhsar, 'referred')).status === 403, 'another routed person cannot act on a claimed request');
ok(!(await call('GET', '/referrals/inbox', T.rukhsar)).data.referrals.some((r) => r.id === 'rr-001'), 'claimed request leaves the others\' inbox');
ok((await move('rr-001', T.kashif, 'open')).status === 200 && (await get('rr-001', T.ibrahim)).data.referral.referrer === null, 'release clears the referrer');
await move('rr-001', T.kashif, 'claimed');
ok((await move('rr-001', T.kashif, 'referred')).status === 200, 'referrer refers');
ok((await move('rr-001', T.ibrahim, 'interviewing')).status === 200, 'requester records the interview');
ok((await move('rr-001', T.kashif, 'hired')).status === 403, 'only the requester records a hire');
ok((await move('rr-001', T.ibrahim, 'hired')).status === 200, 'requester records the hire');
const hired = (await get('rr-001', T.ibrahim)).data.referral;
ok(hired.status === 'hired' && hired.outcomeId, 'hire creates an FL4 outcome', hired);
const outcomes = (await call('GET', '/me/journey', T.ibrahim)).data;
const adminQ = (await call('GET', '/admin/outcomes', await demo('admin@bridge.example'))).data;
ok((adminQ?.outcomes ?? []).some((o) => o.id === hired.outcomeId), 'facilitator sees it in the outcomes to verify');
const oc = (outcomes?.outcomes ?? []).find((o) => o.id === hired.outcomeId);
ok(oc && oc.status === 'reported' && oc.kind === 'hired' && String(oc.detail).includes('Kashif Raza'), 'outcome is reported, kind hired, credits the referrer', oc ?? outcomes);

console.log('Decline and volunteer');
const zid = z1.data.referral.id;
ok((await call('POST', `/referrals/${zid}/decline`, T.zainab)).data.referral.myRoute.response === 'declined', 'lead declines');
ok((await call('POST', `/referrals/${zid}/decline`, T.zainab)).status === 409, 'declining twice: 409');
ok((await get(zid, T.zoya)).data.referral.reach.declined === 1, 'requester sees one declined');
const bp = (await call('GET', `/referrals/by-post/${z1.data.referral.postId}`, T.bilal)).data;
ok(bp.canVolunteer === true && bp.referral === null, 'member sees "I can refer" but not the request');
const vol = await call('POST', `/referrals/${zid}/volunteer`, T.bilal);
ok(vol.status === 200 && vol.data.referral.myRoute.reason === 'volunteer' && vol.data.referral.myActors.includes('referrer'), 'volunteer becomes a referrer');
ok((await call('POST', `/referrals/${zid}/volunteer`, T.rizwan)).status === 403, 'non-member cannot volunteer');

console.log('Connector and invite links (RF4)');
const conn = (await call('GET', '/referrals/connector', T.yusuf)).data.referrals.map((r) => r.id);
ok(conn.includes('rr-004'), 'Embedded lead sees rr-004 needs a connector', conn);
ok(!(await call('GET', '/referrals/connector', T.zainab)).data.referrals.some((r) => r.id === zid), 'requests that reached employees do not need a connector');
ok((await call('POST', '/referrals/rr-004/invites', T.faisal)).status === 403, 'requester cannot create invites');
const inv = await call('POST', '/referrals/rr-004/invites', T.yusuf);
ok(inv.status === 201 && inv.data.token.length >= 40, 'lead creates a one-time link');
const prev = await call('GET', `/referrals/invites/${inv.data.token}`);
ok(prev.status === 200 && prev.data.invite.usable && prev.data.invite.company === 'Volta Drives' && prev.data.invite.invitedBy === 'Yusuf', 'preview without sign-in shows only company, role, chapter and first name', prev.data);
const acc = await call('POST', `/referrals/invites/${inv.data.token}/accept`, T.rizwan, {});
ok(acc.status === 200 && acc.data.referral.myRoute.reason === 'invited', 'outsider accepts: routed as invited', acc.data);
ok((await call('GET', '/chapters/embedded-iot', T.rizwan)).data.chapter.myRole === 'member', '... and joins the chapter');
ok((await call('POST', `/referrals/invites/${inv.data.token}/accept`, T.sohail, {})).status === 409, 'link works only once');
ok((await move('rr-004', T.rizwan, 'claimed')).status === 200, 'invited person takes it on');
ok(!(await call('GET', '/referrals/connector', T.yusuf)).data.referrals.some((r) => r.id === 'rr-004'), 'no longer needs a connector');
const inv2 = await call('POST', '/referrals/rr-004/invites', T.yusuf);
const newbie = await otp(`newbie.${Date.now()}@example.com`);
const nb = await call('POST', `/referrals/invites/${inv2.data.token}/accept`, newbie, {});
ok(nb.status === 409 && JSON.stringify(nb.data).includes('principles_required'), 'new user must accept the principles first', nb.data);
ok((await call('POST', `/referrals/invites/${inv2.data.token}/accept`, newbie, { acceptPrinciplesVersion: 1 })).status === 200, '... then can accept');
const fwd = await call('POST', `/referrals/${z2.data.referral.id}/invites`, T.danish);
const fa = await call('POST', `/referrals/invites/${fwd.data.token}/accept`, T.sohail, {});
ok(fa.status === 200 && fa.data.referral.myRoute.reason === 'forwarded', 'employee forwards to a colleague', fa.data);
ok((await move('rr-004', T.faisal, 'closed')).status === 200, 'requester closes a claimed request');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
