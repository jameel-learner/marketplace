// Chapter forum smoke test (CH6 CH7 CH9 CH13, ADR-022) against a local Worker. Run via `pnpm smoke forum` (reseeds first).
const B = process.argv[2] ?? 'http://127.0.0.1:8787/api';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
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
const demo = async (email) => (await call('POST', '/auth/demo-login', null, { email, client: 'mobile' })).data.token;

const meta = await call('GET', '/meta');
ok(meta.data.modules.includes('chapters'), 'chapters module on');
const all = (await call('GET', '/chapters')).data.chapters;
const ai = all.find((c) => c.id === 'ch-ai').slug;
const emb = all.find((c) => c.id === 'ch-embedded').slug;

const T = {
  zainab: await demo('zainab.hashmi@example.com'), // AI lead
  omar: await demo('omar.abdullah@example.com'), // AI panel
  bilal: await demo('bilal.chaudhry@example.com'), // AI member
  asma: await demo('asma.javed@example.com'), // AI member, anonymous author of po-ai-01
  ibrahim: await demo('ibrahim.lodhi@example.com'), // AI member
  mehwish: await demo('mehwish.akhtar@example.com'), // AI member, author of reported po-ai-06
  zoya: await demo('zoya.kazmi@example.com'), // AI member, author of re-ai-01b
  rizwan: await demo('rizwan.khan@example.com'), // not in AI
  admin: await demo('admin@bridge.example'), // IT facilitator
  super: await otp('super@bridge.example'), // all industries (cross-industry chapters)
  yusuf: await demo('yusuf.patel@example.com'), // Embedded lead
  faisal: await demo('faisal.nadeem@example.com'), // Embedded member
};

console.log('Access (members-only)');
ok((await call('GET', `/chapters/${ai}/posts`)).status === 401, 'signed out: 401');
const nm = await call('GET', `/chapters/${ai}/posts`, T.rizwan);
ok(nm.status === 403 && nm.data.error?.code === 'members_only' || nm.data.code === 'members_only', 'non-member: 403 members_only', nm.data);
const det = (await call('GET', `/chapters/${ai}`, T.rizwan)).data.chapter;
ok(det.forum.canRead === false && det.forum.postCount === 9 && det.forum.openReports === null, 'chapter page: non-member sees count only', det.forum);
const detLead = (await call('GET', `/chapters/${ai}`, T.zainab)).data.chapter;
ok(detLead.forum.canModerate && detLead.forum.openReports === 2, 'chapter page: lead sees 2 open reports', detLead.forum);
ok((await call('GET', '/chapters/ch-sw-sales/posts', T.admin)).status === 404, 'proposed chapter has no forum');

console.log('Anonymity (ADR-020)');
const feedB = (await call('GET', `/chapters/${ai}/posts`, T.bilal)).data;
ok(feedB.posts.length === 9, 'member sees 9 posts (packs 5 and 6)', feedB.posts.length);
const anonB = feedB.posts.find((p) => p.id === 'po-ai-01');
ok(anonB.author.name === 'Anonymous member' && anonB.author.userId === null && anonB.author.chapterRole === null, 'member sees Anonymous member, no id', anonB.author);
ok(feedB.posts.every((p) => p.openReports === null), 'member sees no report counts');
const anonO = (await call('GET', `/chapters/${ai}/posts`, T.omar)).data.posts.find((p) => p.id === 'po-ai-01');
ok(anonO.author.name === 'Asma Javed' && anonO.author.revealed === true, 'panel sees the author (revealed)', anonO.author);
const anonA = (await call('GET', `/chapters/${ai}/posts`, T.asma)).data.posts.find((p) => p.id === 'po-ai-01');
ok(anonA.author.isMe && anonA.author.revealed, 'author sees self', anonA.author);
ok((await call('GET', `/chapters/${ai}/posts`, T.admin)).status === 403, 'IT facilitator cannot read a cross-industry forum');
const anonAdmin = (await call('GET', `/chapters/${ai}/posts`, T.super)).data.posts.find((p) => p.id === 'po-ai-01');
ok(anonAdmin.author.name === 'Asma Javed', 'facilitator (non-member) reads and sees author');
const java01 = (await call('GET', '/posts/po-java-01', T.admin)).data.post;
ok(java01.replies.find((r) => r.id === 're-java-01b').author.name === 'Hamza Siddiqui', 'facilitator sees anonymous reply author');
const faisalJava = await call('GET', '/posts/po-java-01', T.faisal);
ok(faisalJava.status === 403, 'post in another chapter: 403 for non-member', faisalJava.status);

console.log('Feed paging and filters');
const seen = [];
let cursor = null, pages = 0;
do {
  const r = await call('GET', `/chapters/${ai}/posts?limit=2${cursor ? `&cursor=${cursor}` : ''}`, T.bilal);
  seen.push(...r.data.posts.map((p) => p.lastActivityAt + '|' + p.id));
  cursor = r.data.nextCursor; pages++;
} while (cursor && pages < 10);
ok(pages === 5 && new Set(seen).size === 9, 'limit=2 gives 5 pages, 9 distinct posts', { pages, n: seen.length });
ok(seen.every((v, i) => i === 0 || seen[i - 1] >= v), 'ordered by latest activity');
ok((await call('GET', `/chapters/${ai}/posts?kind=help`, T.bilal)).data.posts.map((p) => p.id).sort().join() === 'po-ai-01,po-ai-07,po-ai-08,po-ai-09', 'kind=help filter');
ok((await call('GET', `/chapters/${ai}/posts?kind=nope`, T.bilal)).status === 422, 'unknown kind: 422');
ok((await call('GET', `/chapters/${ai}/posts?cursor=%%%`, T.bilal)).status === 422, 'bad cursor: 422');

console.log('Posting');
ok((await call('POST', `/chapters/${ai}/posts`, T.bilal, { kind: 'discussion', title: 'Hi', body: 'too short title here' })).status === 422, 'short title: 422');
ok((await call('POST', `/chapters/${ai}/posts`, T.rizwan, { kind: 'discussion', title: 'Hello there', body: 'I am not a member of this chapter.' })).status === 403, 'non-member cannot post');
const np = await call('POST', `/chapters/${ai}/posts`, T.bilal, { kind: 'discussion', title: 'Anyone preparing for system design?', body: 'Looking for a study partner for system design rounds.', anonymous: true });
ok(np.status === 201 && np.data.post.anonymous && np.data.post.author.isMe, 'member posts anonymously (201)', np.data);
const npI = (await call('GET', `/posts/${np.data.post.id}`, T.ibrahim)).data.post;
ok(npI.author.name === 'Anonymous member' && npI.author.userId === null, 'other member sees new post as anonymous');
const promo1 = await call('POST', `/chapters/${ai}/posts`, T.bilal, { kind: 'promotion', title: 'Mock interviews, 300 per hour', body: 'Paid mock interviews for RAG roles. 300 rupees an hour.' });
ok(promo1.status === 201, 'first promotion allowed');
const promo2 = await call('POST', `/chapters/${ai}/posts`, T.bilal, { kind: 'promotion', title: 'Another paid offer', body: 'A second promotion in the same week.' });
ok(promo2.status === 429, 'second promotion within 7 days: 429', promo2.status);

console.log('Replies and suggested services (CH9)');
const rp = await call('POST', '/posts/po-ai-05/replies', T.bilal, { body: 'I am learning with this course, it covers evals.', serviceId: 'sv-212' });
ok(rp.status === 201 && rp.data.post.replyCount === 2 && rp.data.post.replies.at(-1).service?.id === 'sv-212', 'reply with service: count 2, service attached', rp.data.post?.replyCount);
const feedTop = (await call('GET', `/chapters/${ai}/posts?limit=5`, T.bilal)).data.posts;
const newest = feedTop[0].lastActivityAt;
ok(feedTop.some((p) => p.id === 'po-ai-05' && p.lastActivityAt === newest), 'replied post moves to the top of the feed (ties by id)', feedTop.map((p) => p.id));
ok((await call('POST', '/posts/po-ai-05/replies', T.bilal, { body: 'Bad service', serviceId: 'sv-nope' })).status === 422, 'unknown service: 422');
const done = (await call('GET', '/posts/po-ai-01', T.asma)).data.post.replies.find((r) => r.id === 're-ai-01a');
ok(done.service?.id === 'sv-212' && done.myEnrollmentStatus === 'completed', 'suggested service shows the reader status (completed)', done.myEnrollmentStatus);
const before = (await call('GET', '/posts/po-ai-02', T.ibrahim)).data.post.replies.find((r) => r.id === 're-ai-02a');
ok(before.service?.id === 'sv-216' && before.myEnrollmentStatus === null, 'suggested job shown, not yet applied', before.myEnrollmentStatus);
const en = await call('POST', '/services/sv-216/enroll', T.ibrahim);
ok(en.status === 200 || en.status === 201, 'one-click apply via the existing enrol endpoint (FL3)', en.data);
const after = (await call('GET', '/posts/po-ai-02', T.ibrahim)).data.post.replies.find((r) => r.id === 're-ai-02a');
ok(after.myEnrollmentStatus === 'applied', 'reply now shows applied', after.myEnrollmentStatus);
const adminReply = await call('POST', '/posts/po-ai-01/replies', T.super, { body: 'A facilitator will follow up with you this week.' });
ok(adminReply.status === 409 && JSON.stringify(adminReply.data).includes('principles_required'), 'facilitator reply asks for principles first', adminReply.data);
const adminReply2 = await call('POST', '/posts/po-ai-01/replies', T.super, { body: 'A facilitator will follow up with you this week.', acceptPrinciplesVersion: 1 });
ok(adminReply2.status === 201, 'facilitator replies after accepting principles');

console.log('Reports (CH13)');
ok((await call('POST', `/posts/${np.data.post.id}/report`, T.bilal, { reason: 'spam' })).status === 409, 'cannot report own post');
const r1 = await call('POST', `/posts/${np.data.post.id}/report`, T.ibrahim, { reason: 'spam', note: 'test' });
ok(r1.status === 200 && r1.data.post.reportedByMe === true, 'member reports a post');
await call('POST', `/posts/${np.data.post.id}/report`, T.ibrahim, { reason: 'other' });
const q1 = (await call('GET', `/chapters/${ai}/reports`, T.zainab)).data.reports;
ok(q1.length === 2 && q1.find((x) => x.entityId === np.data.post.id).reportCount === 1, 'queue: 2 items, duplicate report ignored', q1);
const q6 = q1.find((x) => x.entityId === 'po-ai-06');
ok(q6.reasons.includes('exploitation') && q6.reasons.includes('spam') && q6.notes.length === 1, 'queue shows reasons and notes', q6);
ok((await call('GET', `/chapters/${ai}/reports`, T.omar)).status === 403, 'panel cannot open the reports queue');
const rr = await call('POST', '/posts/po-ai-01/replies/re-ai-01b/report', T.ibrahim, { reason: 'other' });
ok(rr.status === 200 && rr.data.post.replies.find((x) => x.id === 're-ai-01b').reportedByMe, 'member reports a reply');

console.log('Moderation');
ok((await call('POST', '/posts/po-ai-06/moderate', T.bilal, { action: 'hide' })).status === 403, 'member cannot moderate');
ok((await call('POST', '/posts/po-ai-06/moderate', T.omar, { action: 'hide' })).status === 403, 'panel cannot moderate');
const hide = await call('POST', '/posts/po-ai-06/moderate', T.zainab, { action: 'hide' });
ok(hide.status === 200 && hide.data.post.hidden && hide.data.post.openReports === 0, 'lead hides: reports actioned', hide.data.post);
ok(!(await call('GET', `/chapters/${ai}/posts?limit=50`, T.bilal)).data.posts.some((p) => p.id === 'po-ai-06'), 'hidden post gone from member feed');
ok((await call('GET', '/posts/po-ai-06', T.bilal)).status === 404, 'hidden post: 404 for members');
const own = await call('GET', '/posts/po-ai-06', T.mehwish);
ok(own.status === 200 && own.data.post.hidden, 'author still sees own hidden post');
ok((await call('POST', '/posts/po-ai-06/replies', T.zainab, { body: 'Replying to a hidden post' })).status === 409, 'hidden post takes no replies');
ok((await call('GET', `/chapters/${ai}`, T.rizwan)).data.chapter.forum.postCount === 10, 'post count excludes hidden (9 + 2 new - 1)');
const restore = await call('POST', '/posts/po-ai-06/moderate', T.zainab, { action: 'restore' });
ok(restore.status === 200 && !restore.data.post.hidden, 'lead restores the post');
const dismiss = await call('POST', `/posts/${np.data.post.id}/moderate`, T.zainab, { action: 'dismiss' });
ok(dismiss.status === 200 && dismiss.data.post.openReports === 0 && !dismiss.data.post.hidden, 'dismiss resolves reports, keeps the post');
const hr = await call('POST', '/posts/po-ai-01/replies/re-ai-01b/moderate', T.zainab, { action: 'hide' });
ok(hr.status === 200 && hr.data.post.replyCount === 2, 'hiding a reply lowers the visible count (3 -> 2)', hr.data.post?.replyCount);
const bilalView = (await call('GET', '/posts/po-ai-01', T.bilal)).data.post;
ok(!bilalView.replies.some((r) => r.id === 're-ai-01b'), 'hidden reply gone for members');
const zoyaView = (await call('GET', '/posts/po-ai-01', T.zoya)).data.post;
ok(zoyaView.replies.find((r) => r.id === 're-ai-01b')?.hidden === true, 'reply author still sees it, marked hidden');
const rh = await call('POST', '/posts/po-ai-01/replies/re-ai-01b/moderate', T.zainab, { action: 'restore' });
ok(rh.data.post.replyCount === 3, 'restore brings the count back');
ok((await call('GET', `/chapters/${ai}/reports`, T.zainab)).data.reports.length === 0, 'queue empty after moderation');

console.log('Paused chapter is read-only');
const pause = await call('POST', '/flows/chapter/ch-embedded/transition', T.yusuf, { to: 'paused' });
ok(pause.status === 200, 'lead pauses Embedded (FL6)');
ok((await call('GET', `/chapters/${emb}/posts`, T.faisal)).status === 200, 'members still read a paused forum');
const pp = await call('POST', `/chapters/${emb}/posts`, T.faisal, { kind: 'discussion', title: 'Is anyone around?', body: 'Posting into a paused chapter.' });
ok(pp.status === 409, 'posting in a paused chapter: 409', pp.data);
ok((await call('GET', '/posts/po-emb-01', T.faisal)).data.post.canReply === false, 'canReply false while paused');
ok((await call('POST', '/flows/chapter/ch-embedded/transition', T.admin, { to: 'active' })).status === 200, 'facilitator reopens');

console.log('Forum suspensions (CH13, ADR-026)');
const sana = await demo('sana.mirza@example.com'); // Java and AI member, author of po-java-02
const hina = await demo('hina.farooqui@example.com'); // Java lead
const susp = { userId: 'sk-102', reason: 'spam', note: 'Repeated paid promotions', days: 7, hideContent: true };
ok((await call('POST', '/chapters/java/suspensions', hina, susp)).status === 403, 'a chapter lead cannot suspend');
ok((await call('POST', '/chapters/java/suspensions', T.admin, { ...susp, userId: 'adm-it' })).status === 409, 'a facilitator cannot suspend themselves');
ok((await call('POST', '/chapters/java/suspensions', T.admin, { ...susp, userId: 'adm-super' })).status === 409, 'facilitators cannot be suspended');
ok((await call('POST', '/chapters/java/suspensions', T.admin, { ...susp, allChapters: true })).status === 403, 'all chapters needs an all-industry facilitator');
const s1 = await call('POST', '/chapters/java/suspensions', T.admin, susp);
ok(s1.status === 201 && s1.data.suspension.endsAt && s1.data.suspension.chapter?.slug === 'java', 'IT facilitator suspends a member from the Java forum for 7 days', s1.data);
ok((await call('POST', '/chapters/java/suspensions', T.admin, susp)).status === 409, 'already suspended: 409');
ok(!(await call('GET', '/chapters/java/posts?limit=50', T.bilal)).data.posts.some((p) => p.id === 'po-java-02'), 'their posts are hidden (clean-up)');
const sp = await call('POST', '/chapters/java/posts', sana, { kind: 'discussion', title: 'Am I still able to post?', body: 'Checking whether posting works.' });
ok(sp.status === 403 && JSON.stringify(sp.data).includes('suspended'), 'suspended member cannot post', sp.data);
ok((await call('POST', '/posts/po-java-01/replies', sana, { body: 'Trying to reply here.' })).status === 403, '... nor reply');
ok((await call('POST', '/posts/po-java-01/report', sana, { reason: 'spam' })).status === 403, '... nor report');
ok((await call('GET', '/chapters/java/posts', sana)).status === 200, '... but can still read');
const sd = (await call('GET', '/chapters/java', sana)).data.chapter.forum;
ok(sd.canPost === false && sd.mySuspension?.reason === 'spam' && sd.mySuspension.allChapters === false, 'chapter page tells them why', sd);
ok((await call('POST', '/chapters/ai/posts', sana, { kind: 'discussion', title: 'Hello from the AI chapter', body: 'This chapter is not covered by the suspension.' })).status === 201, 'other chapters are unaffected');
const list = await call('GET', '/chapters/java/suspensions', T.admin);
ok(list.status === 200 && list.data.suspensions.length === 1 && list.data.suspensions[0].user.name === 'Sana Mirza', 'facilitator sees the suspension list');
ok((await call('GET', '/chapters/java/suspensions', hina)).status === 403, 'leads do not see it');
ok((await call('GET', '/chapters/java', T.admin)).data.chapter.forum.canSuspend === true && (await call('GET', '/chapters/java', hina)).data.chapter.forum.canSuspend === false, 'canSuspend for facilitators only');
ok((await call('POST', `/chapters/suspensions/${s1.data.suspension.id}/lift`, hina)).status === 403, 'a lead cannot lift');
ok((await call('POST', `/chapters/suspensions/${s1.data.suspension.id}/lift`, T.admin)).status === 200, 'facilitator lifts');
ok((await call('POST', '/chapters/java/posts', sana, { kind: 'discussion', title: 'Back after the suspension', body: 'Thanks for lifting it, I will follow the principles.' })).status === 201, 'can post again after lifting');
ok(!(await call('GET', '/chapters/java/posts?limit=50', T.bilal)).data.posts.some((p) => p.id === 'po-java-02'), 'lifting does not restore hidden posts');
const allSusp = await call('POST', '/chapters/ai/suspensions', T.super, { userId: 'sk-120', reason: 'harassment', allChapters: true });
ok(allSusp.status === 201 && allSusp.data.suspension.chapter === null && allSusp.data.suspension.endsAt === null, 'all-industry facilitator suspends from all chapters, until lifted', allSusp.data);
ok((await call('POST', '/chapters/ai/posts', T.zoya, { kind: 'discussion', title: 'Is posting blocked?', body: 'Checking an all-chapter suspension.' })).status === 403, 'blocked in every chapter');
const rq = await call('POST', '/referrals', T.zoya, { companyName: 'Zephyr Systems', roleTitle: 'ML Engineer', note: 'One RAG project shipped, evals with a golden dataset, looking for a role.', chapterId: 'ch-ai', postInChapter: true, shareProfile: true });
ok(rq.status === 403, 'nor via a referral post', rq.data);
ok((await call('POST', `/chapters/suspensions/${allSusp.data.suspension.id}/lift`, T.admin)).status === 403, 'IT facilitator cannot lift an all-chapter suspension');
ok((await call('POST', `/chapters/suspensions/${allSusp.data.suspension.id}/lift`, T.super)).status === 200, 'all-industry facilitator lifts it');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
