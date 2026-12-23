/**
 * Recognition (v3 module, ADR-021, ADR-025): my points and where they came from, the pay-it-forward
 * prompt, a chapter's top helpers (members only) and the public chapter ranking for a month.
 * @feature RC1 RC2 RC3 S14
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { POINT_RULES, POINT_RULE_IDS, monthOf } from '@bridge/shared';
import { api, useMe, useModule } from '../../api';
import { Empty, ErrorNote, ICONS, Icon, Loading, PageHeader, Panel, SectionHeading, StatTile, initials } from '../../components/ui';
import { timeAgo } from '../chapters/forum';

/** This month and the five before it, newest first. */
function recentMonths(): string[] {
  const now = new Date();
  return Array.from({ length: 6 }, (_, i) => monthOf(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))));
}
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function RecognitionPage() {
  const { data: me, isLoading } = useMe();
  const on = useModule('recognition');
  const [month, setMonth] = useState(monthOf());
  const mine = useQuery({ queryKey: ['recognition', 'me'], queryFn: () => api.myRecognition().then((r) => r.recognition), enabled: !!me && on });
  const chapters = useQuery({ queryKey: ['recognition', 'chapters', month], queryFn: () => api.chapterBoard(month), enabled: on });
  const myChapters = useQuery({ queryKey: ['chapters', 'mine'], queryFn: () => api.myChapters().then((r) => r.chapters), enabled: !!me && on });

  if (isLoading) return <Loading />;
  if (!on) return <Empty>Recognition is not switched on here.</Empty>;
  if (!me) return <Panel tone="note">Please <Link className="font-semibold text-brand-700" to="/login?next=/recognition">sign in</Link> to see your points.</Panel>;
  const r = mine.data;

  return (
    <div className="space-y-2">
      <PageHeader
        title="Recognition"
        byline="Points thank the people who help. They are recognition only, with no money value."
        actions={
          <select className="input w-auto" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)}>
            {recentMonths().map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        }
      />
      {r?.payItForward && <PayItForward data={r.payItForward} />}

      <div className="grid grid-cols-2 gap-3 pt-2 lg:grid-cols-4">
        <StatTile label="Your points" value={r?.total} icon={ICONS.spark} index={0} />
        <StatTile label="This month" value={r?.thisMonth} icon={ICONS.calendar} index={1} />
        <StatTile label="Helpful replies" value={r ? r.byRule.helpful_reply / POINT_RULES.helpful_reply.points : undefined} icon={ICONS.chat} index={2} />
        <StatTile label="Referrals made" value={r ? r.byRule.referral_made / POINT_RULES.referral_made.points : undefined} icon={ICONS.route} index={3} />
      </div>

      <div className="grid gap-6 pt-2 lg:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0 space-y-2">
          <SectionHeading>Top helpers in your chapters · {monthLabel(month)}</SectionHeading>
          {myChapters.data?.length ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {myChapters.data.map((c) => <TopHelpers key={c.id} slug={c.slug} month={month} title={c.name} />)}
            </div>
          ) : (
            <Empty>Join a chapter to see its top helpers.</Empty>
          )}

          <SectionHeading aside={<span className="text-sm text-subtle">Public</span>}>Chapters · {monthLabel(month)}</SectionHeading>
          {chapters.isLoading ? <Loading count={1} /> : (
            <div className="card overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-subtle">
                  <tr className="border-b border-line">
                    <th className="px-4 py-2 font-medium">Chapter</th>
                    <th className="px-3 py-2 text-right font-medium">Verified outcomes</th>
                    <th className="px-3 py-2 text-right font-medium">Referrals</th>
                    <th className="px-3 py-2 text-right font-medium">Help resolved</th>
                    <th className="px-4 py-2 text-right font-medium">Hours to triage</th>
                  </tr>
                </thead>
                <tbody>
                  {(chapters.data?.chapters ?? []).map((c, i) => (
                    <tr key={c.slug} className="border-b border-line last:border-0">
                      <td className="px-4 py-2"><span className="mr-2 text-subtle tabular-nums">{i + 1}</span><Link className="font-medium text-ink hover:text-brand-700" to={`/chapters/${c.slug}`}>{c.name}</Link></td>
                      <td className="px-3 py-2 text-right tabular-nums">{c.verifiedOutcomes}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{c.referralsMade}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{c.helpResolved}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{c.avgHoursToTriage ?? '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <ErrorNote error={chapters.error} />
        </div>

        <aside className="space-y-4">
          <div className="card space-y-3">
            <h2 className="flex items-center gap-2 font-semibold text-ink"><Icon d={ICONS.spark} className="h-4 w-4 text-brand-700" />Your recent points</h2>
            {mine.isLoading ? <Loading count={1} /> : r?.recent.length ? (
              <ul className="divide-y divide-line text-sm">
                {r.recent.map((e, i) => (
                  <li key={i} className="flex items-center gap-2 py-2">
                    <span className="w-10 shrink-0 font-semibold text-[var(--lz-success-fg)] tabular-nums">+{e.points}</span>
                    <span className="min-w-0 flex-1">
                      {e.link ? <Link className="text-ink hover:text-brand-700" to={e.link}>{e.label}</Link> : <span className="text-ink">{e.label}</span>}
                      <span className="block text-xs text-subtle">{e.chapter ? `${e.chapter.name} · ` : ''}{timeAgo(e.createdAt)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-subtle">No points yet. Reply helpfully, take on a referral or a help request, or deliver a service.</p>
            )}
          </div>
          <div className="card space-y-2 text-sm">
            <h2 className="font-semibold text-ink">How points are earned</h2>
            <ul className="space-y-1 text-muted">
              {POINT_RULE_IDS.map((id) => <li key={id} className="flex justify-between gap-3"><span>{POINT_RULES[id].label}</span><span className="tabular-nums">+{POINT_RULES[id].points}</span></li>)}
            </ul>
            <p className="text-xs text-subtle">Each thing earns once. Replies posted anonymously count in your total but never appear on a chapter board.</p>
          </div>
          <ErrorNote error={mine.error} />
        </aside>
      </div>
    </div>
  );
}

/** RC2: a chapter's top helpers for a month (members and facilitators only). */
export function TopHelpers({ slug, month, title }: { slug: string; month?: string; title?: string }) {
  const q = useQuery({ queryKey: ['recognition', 'board', slug, month ?? 'now'], queryFn: () => api.peopleBoard(slug, month).then((r) => r.board), retry: false });
  if (q.isLoading) return <Loading count={1} />;
  if (!q.data) return null;
  return (
    <div className="card space-y-2">
      <h3 className="flex items-center gap-2 font-semibold text-ink"><Icon d={ICONS.spark} className="h-4 w-4 text-brand-700" />{title ?? 'Top helpers this month'}</h3>
      {q.data.people.length ? (
        <ol className="space-y-2">
          {q.data.people.map((p) => (
            <li key={p.userId} className="flex items-center gap-2.5 text-sm">
              <span className="w-4 text-right text-xs text-subtle tabular-nums">{p.rank}</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-800">{initials(p.name)}</span>
              <span className={`min-w-0 flex-1 truncate ${p.isMe ? 'font-semibold text-ink' : 'text-ink'}`}>{p.name}{p.isMe ? ' (you)' : ''}</span>
              <span className="font-semibold tabular-nums text-muted">{p.points}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-subtle">No points yet this month.</p>
      )}
    </div>
  );
}

/** RC3 / S14: after a verified outcome, invite the person to help others. */
function PayItForward({ data }: { data: NonNullable<import('@bridge/shared').MyRecognition['payItForward']> }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const referralsOn = useModule('referrals');
  const dismiss = useMutation({ mutationFn: () => api.dismissPayItForward(data.outcomeId), onSuccess: () => qc.invalidateQueries({ queryKey: ['recognition'] }) });
  const donor = useMutation({
    mutationFn: () => api.becomeDonor(),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['me'] });
      navigate('/donor');
    },
  });
  return (
    <Panel tone="success">
      <div className="space-y-2">
        <p>
          <strong>Congratulations!</strong> Your outcome was verified{data.detail ? <>: “{data.detail}”</> : ''}. Would you help the next person?
        </p>
        <div className="flex flex-wrap gap-2">
          {data.chapters[0] && <Link className="btn-primary btn-sm" to={`/chapters/${data.chapters[0].slug}`}>Help in {data.chapters[0].name}</Link>}
          {referralsOn && !data.hasWorkplace && <Link className="btn-subtle btn-sm" to="/referrals">Add where you work, to refer others</Link>}
          {!data.isDonor && <button className="btn-subtle btn-sm" disabled={donor.isPending} onClick={() => donor.mutate()}>Become an opportunity provider</button>}
          <button className="btn-subtle btn-sm" disabled={dismiss.isPending} onClick={() => dismiss.mutate()}>Not now</button>
        </div>
        <ErrorNote error={dismiss.error ?? donor.error} />
      </div>
    </Panel>
  );
}
