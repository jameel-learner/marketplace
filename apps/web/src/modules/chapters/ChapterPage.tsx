/**
 * One chapter (/chapters/:slug): what it covers, who to go to (lead, co-leads, panel),
 * lead contact, curated services listed here, chapters inside it, join / leave, and for
 * leads and facilitators: member roles and the contact settings. The forum (CH6) sits on top.
 * @feature CH1 CH2 CH3 CH4 CH6 CH10 CH11 CH12 CH13 FL6 RC2
 */
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  CHAPTER_ROLES,
  CHAPTER_ROLE_LABELS,
  LEAD_ASSIGNABLE_ROLES,
  type ChapterDetail,
  type ChapterPerson,
  type ChapterRole,
} from '@bridge/shared';
import { api, useMe, useModule, useSkillNames, useTaxonomy } from '../../api';
import { Empty, ErrorNote, ICONS, Icon, Loading, PageHeader, Panel, SectionHeading, ServiceCard, StatusBadge, initials } from '../../components/ui';
import { ChapterActions, ChapterCard, JoinButton, RolePill, useIndustryName, useInvalidateChapters } from './common';
import { ChapterForum, SuspendButton } from './forum';
import { TopHelpers } from '../recognition/RecognitionPage';
import { PlaybookCard } from './Playbook';
import { DigestCard } from './Digest';

export function ChapterPage() {
  const { slug = '' } = useParams();
  const [params] = useSearchParams();
  const { data: me } = useMe();
  const q = useQuery({ queryKey: ['chapters', 'one', slug, me?.id ?? null], queryFn: () => api.chapter(slug).then((r) => r.chapter) });
  const industryName = useIndustryName();
  const c = q.data;
  const taxonomy = useTaxonomy(c?.industryId ?? 'it');
  const recognitionOn = useModule('recognition');
  const skillNames = useSkillNames(c?.industryId ?? 'it');

  if (q.isLoading) return <Loading />;
  if (!c) return <div className="space-y-4"><ErrorNote error={q.error} /><Link className="text-brand-700" to="/chapters">All chapters</Link></div>;

  const domainNames = c.domainIds.map((d) => taxonomy.data?.domains.find((x) => x.id === d)?.name ?? d);
  const crumbs = [{ label: 'Chapters', to: '/chapters' }, ...(c.parent ? [{ label: c.parent.name, to: `/chapters/${c.parent.slug}` }] : []), { label: c.name }];

  return (
    <div className="space-y-2">
      <PageHeader
        crumbs={crumbs}
        title={<span className="flex flex-wrap items-center gap-3">{c.name}{c.status !== 'active' && <StatusBadge status={c.status} />}{c.myRole && <RolePill role={c.myRole} />}</span>}
        byline={<>{industryName(c.industryId)} · {c.memberCount} {c.memberCount === 1 ? 'member' : 'members'}</>}
        actions={<JoinButton chapter={c} signedIn={!!me} />}
      />

      {params.get('welcome') && c.myRole && (
        <Panel tone="success">
          Welcome to the <strong>{c.name}</strong> chapter. Its lead and members are here to help you. Your own page is still
          where you keep your needs and see your matches: <Link className="font-semibold text-brand-700" to={me?.roles.includes('seeker') ? '/recipient' : '/donor'}>open it</Link>.
        </Panel>
      )}
      {c.status === 'proposed' && c.proposal && (
        <Panel tone="note">
          <strong>Proposed by {c.proposal.by}.</strong> {c.proposal.note} A facilitator reviews it before it opens.
        </Panel>
      )}
      <ChapterActions chapter={c} />

      <div className="grid gap-6 pt-2 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-2">
          <div className="card space-y-3">
            <p className="text-[15px] text-ink">{c.description}</p>
            {domainNames.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-subtle">Domains:</span>
                {domainNames.map((n) => <span key={n} className="chip">{n}</span>)}
              </div>
            )}
          </div>

          {c.status !== 'proposed' && c.status !== 'declined' && c.status !== 'withdrawn' && <ChapterForum chapter={c} />}

          <SectionHeading aside={<Link to={`/services?industry=${c.industryId ?? 'it'}&chapter=${c.slug}`} className="text-sm text-brand-700">Browse in the catalogue</Link>}>Services in this chapter</SectionHeading>
          {c.services.length ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {c.services.map((s, i) => <ServiceCard key={s.id} service={s} skillNames={skillNames} index={i} />)}
            </div>
          ) : (
            <Empty>No services are listed in this chapter yet.</Empty>
          )}

          {c.children.length > 0 && (
            <>
              <SectionHeading>Chapters inside {c.name}</SectionHeading>
              <div className="grid gap-4 sm:grid-cols-2">
                {c.children.map((ch, i) => <ChapterCard key={ch.id} chapter={ch} parentName={c.name} index={i} />)}
              </div>
            </>
          )}
        </div>

        <aside className="space-y-4">
          <div className="card space-y-3">
            <h2 className="flex items-center gap-2 font-semibold text-ink"><Icon d={ICONS.users} className="h-4 w-4 text-brand-700" />Who to go to</h2>
            {c.team.length ? (
              <ul className="space-y-2.5">
                {c.team.map((p) => <PersonRow key={p.userId} person={p} />)}
              </ul>
            ) : (
              <p className="text-sm text-subtle">This chapter is looking for a lead.</p>
            )}
          </div>
          <ContactCard chapter={c} signedIn={!!me} />
          {c.status !== 'proposed' && c.status !== 'declined' && c.status !== 'withdrawn' && <PlaybookCard slug={c.slug} />}
          {recognitionOn && c.forum.canRead && <TopHelpers slug={c.slug} />}
          {(c.myRole === 'lead' || c.myRole === 'co_lead') && <DigestCard />}
        </aside>
      </div>

      {c.canManage && c.members && <ManageMembers chapter={c} />}
      {c.canManage && (c.myRole === 'lead' || c.canReview) && <ContactSettings chapter={c} />}
    </div>
  );
}

function PersonRow({ person: p }: { person: ChapterPerson }) {
  return (
    <li className="flex items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-800">{initials(p.name)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink">{p.name}</span>
        <span className="block truncate text-xs text-subtle">{CHAPTER_ROLE_LABELS[p.role]}{p.focus ? ` · ${p.focus}` : ''}</span>
      </span>
    </li>
  );
}

function ContactCard({ chapter: c, signedIn }: { chapter: ChapterDetail; signedIn: boolean }) {
  return (
    <div className="card space-y-2">
      <h2 className="flex items-center gap-2 font-semibold text-ink"><Icon d={ICONS.chat} className="h-4 w-4 text-brand-700" />Contact the lead</h2>
      {c.contact ? (
        <div className="space-y-1.5 text-sm">
          {c.contact.email && <a className="flex items-center gap-2 text-brand-700 hover:underline" href={`mailto:${c.contact.email}`}><Icon d={ICONS.mail} />{c.contact.email}</a>}
          {c.contact.whatsapp && (
            <a className="flex items-center gap-2 text-brand-700 hover:underline" href={`https://wa.me/${c.contact.whatsapp.replace(/[^0-9]/g, '')}`} target="_blank" rel="noreferrer">
              <Icon d={ICONS.chat} />WhatsApp {c.contact.whatsapp}
            </a>
          )}
          {!c.contactPublic && <p className="text-xs text-subtle">Shown to chapter members only.</p>}
        </div>
      ) : (
        <p className="text-sm text-subtle">{signedIn ? 'Join the chapter to see how to reach the lead.' : 'Sign in and join to see how to reach the lead.'}</p>
      )}
    </div>
  );
}

/** CH3: leads assign co-leads, panel and members; only facilitators appoint a lead. */
function ManageMembers({ chapter: c }: { chapter: ChapterDetail }) {
  const refresh = useInvalidateChapters();
  const save = useMutation({
    mutationFn: (v: { userId: string; role: ChapterRole; focus: string | null }) => api.updateChapterMember(c.slug, v.userId, { role: v.role, focus: v.focus }),
    onSuccess: refresh,
  });
  const roles: readonly ChapterRole[] = c.canReview ? CHAPTER_ROLES : LEAD_ASSIGNABLE_ROLES;
  return (
    <section>
      <SectionHeading aside={<span className="text-sm text-subtle">Visible to leads and facilitators only</span>}>Members and roles</SectionHeading>
      <div className="card divide-y divide-line p-0">
        {c.members!.map((m) => (
          <MemberRow key={m.userId} member={m} roles={roles} locked={!c.canReview && m.role === 'lead'} onSave={(role, focus) => save.mutate({ userId: m.userId, role, focus })} busy={save.isPending}>
            {c.forum.canSuspend && <SuspendButton slug={c.slug} userId={m.userId} name={m.name} />}
          </MemberRow>
        ))}
      </div>
      <div className="mt-2"><ErrorNote error={save.error} /></div>
    </section>
  );
}

function MemberRow({ member: m, roles, locked, onSave, busy, children }: {
  member: ChapterPerson; roles: readonly ChapterRole[]; locked: boolean; onSave: (role: ChapterRole, focus: string | null) => void; busy: boolean;
  children?: React.ReactNode;
}) {
  const [role, setRole] = useState<ChapterRole>(m.role);
  const [focus, setFocus] = useState(m.focus ?? '');
  const dirty = role !== m.role || focus !== (m.focus ?? '');
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-800">{initials(m.name)}</span>
      <span className="min-w-36 flex-1 text-sm font-medium text-ink">{m.name}</span>
      {locked ? <RolePill role={m.role} /> : (
        <>
          <select aria-label={`Role of ${m.name}`} className="input w-auto" value={role} onChange={(e) => setRole(e.target.value as ChapterRole)}>
            {roles.map((r) => <option key={r} value={r}>{CHAPTER_ROLE_LABELS[r]}</option>)}
          </select>
          <input aria-label={`Focus of ${m.name}`} className="input w-44" placeholder="Focus, e.g. Freshers" maxLength={60} value={focus} onChange={(e) => setFocus(e.target.value)} />
          <button className="btn-subtle btn-sm" disabled={!dirty || busy} onClick={() => onSave(role, focus.trim() || null)}>Save</button>
        </>
      )}
      {children}
    </div>
  );
}

/** CH3: the lead's contact; members always see it, the public only when published (ADR-020). */
function ContactSettings({ chapter: c }: { chapter: ChapterDetail }) {
  const refresh = useInvalidateChapters();
  const [email, setEmail] = useState(c.contact?.email ?? '');
  const [whatsapp, setWhatsapp] = useState(c.contact?.whatsapp ?? '');
  const [isPublic, setIsPublic] = useState(c.contactPublic);
  const save = useMutation({
    mutationFn: () => api.updateChapterContact(c.slug, { email: email.trim() || null, whatsapp: whatsapp.trim() || null, isPublic }),
    onSuccess: refresh,
  });
  return (
    <section>
      <SectionHeading>Lead contact settings</SectionHeading>
      <form className="card grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <div>
          <label className="label" htmlFor="ct-email">Email</label>
          <input id="ct-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="ct-wa">WhatsApp number</label>
          <input id="ct-wa" className="input" placeholder="+91 …" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
          <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
          Show this contact to everyone, not only chapter members
        </label>
        <div className="flex items-center gap-3 sm:col-span-2">
          <button className="btn-primary" disabled={save.isPending}>Save contact</button>
          {save.isSuccess && <span className="text-sm text-subtle">Saved</span>}
        </div>
        <div className="sm:col-span-2"><ErrorNote error={save.error} /></div>
      </form>
    </section>
  );
}
