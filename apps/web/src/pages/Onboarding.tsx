/**
 * First-run onboarding: name, industry and "Who are you?" (flowchart): donor, recipient or both.
 * The landing page's choice arrives as ?as=donor|recipient and is preselected.
 * v3 (chapters module on): the person also picks a domain and accepts the chapter principles,
 * and is placed in the matching chapter straight away (CH2, CH5).
 * @feature S1 P1 U6 CH2 CH5
 */
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { Onboarding } from '@bridge/shared';
import { api, useIndustries, useMe, useModule, useTaxonomy } from '../api';
import { usePrinciples } from '../modules/chapters/common';
import { ErrorNote, ICONS, Icon, Loading, PageHeader } from '../components/ui';

const CHOICES = [
  { role: 'provider', title: 'I can help', sub: 'Opportunity provider', body: 'Training modules, mentoring, job opportunities, paid gigs or franchises.', icon: ICONS.gift, tone: 'lz-success' },
  { role: 'seeker', title: 'I need help', sub: 'Job seeker or learner', body: 'A job, new skills, a domain switch, freelance work or your own business.', icon: ICONS.hand, tone: 'lz-removed' },
] as const;

export function OnboardingPage() {
  const { data: me, isLoading } = useMe();
  const industries = useIndustries();
  const [params] = useSearchParams();
  const as = params.get('as');
  const [name, setName] = useState('');
  const [industryId, setIndustryId] = useState('it');
  const [roles, setRoles] = useState<Onboarding['roles']>(as === 'donor' ? ['provider'] : ['seeker']);
  const [error, setError] = useState<unknown>(null);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const chaptersOn = useModule('chapters');
  const taxonomy = useTaxonomy(chaptersOn ? industryId : null);
  const principles = usePrinciples(chaptersOn);
  const [domainId, setDomainId] = useState('');
  const [joinChapter, setJoinChapter] = useState(true);
  const [accepted, setAccepted] = useState(false);
  const [showPrinciples, setShowPrinciples] = useState(false);

  if (isLoading) return <Loading />;
  if (!me) return <p>Please sign in first.</p>;

  const toggle = (r: 'seeker' | 'provider') => setRoles((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await api.onboard({ name, industryId, roles });
      qc.setQueryData(['me'], r.me);
      const home = as === 'donor' && roles.includes('provider') ? '/donor' : roles.includes('seeker') ? '/recipient' : '/donor';
      if (chaptersOn && joinChapter && accepted && principles.data) {
        const joined = await api.autoJoinChapters({ industryId, domainId: domainId || null, acceptPrinciplesVersion: principles.data.version });
        qc.invalidateQueries({ queryKey: ['chapters'] });
        if (joined.chapters[0]) return navigate(`/chapters/${joined.chapters[0].slug}?welcome=1`);
      }
      navigate(home);
    } catch (err) {
      setError(err);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-6">
      <PageHeader crumbs={[{ label: 'Onboarding' }]} title="Welcome to Bridge" byline="Who are you? Pick one, or both if you give and need." />
      <div className="card space-y-5">
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="label mb-2">Who are you?</legend>
          {CHOICES.map((c) => {
            const on = roles.includes(c.role);
            return (
              <label key={c.role} className={`group flex cursor-pointer gap-3 rounded-xl border-2 p-4 transition-all ${on ? 'border-brand-600 bg-brand-50 shadow-md' : 'border-line hover:border-brand-600/50'}`}>
                <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(c.role)} />
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${c.tone}`}><Icon d={c.icon} className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between font-semibold text-ink">{c.title}<span className={`h-5 w-5 rounded-full border-2 text-center text-[11px] leading-4 ${on ? 'border-brand-700 bg-brand-700 text-white' : 'border-line text-transparent'}`}>✓</span></span>
                  <span className="block text-sm font-medium text-brand-700">{c.sub}</span>
                  <span className="mt-1 block text-xs text-muted">{c.body}</span>
                </span>
              </label>
            );
          })}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="name">Your name</label>
            <input id="name" className="input" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="industry">Industry</label>
            <select id="industry" className="input" value={industryId} onChange={(e) => { setIndustryId(e.target.value); setDomainId(''); }}>
              {industries.data?.map((i) => <option key={i.id} value={i.id}>{i.name}{i.status === 'pilot' ? ' (pilot)' : ''}</option>)}
            </select>
          </div>
        </div>
        {chaptersOn && (
          <fieldset className="space-y-3 rounded-xl border border-line bg-raised p-4">
            <legend className="label px-1">Your chapter</legend>
            <label className="flex items-start gap-2 text-sm text-ink">
              <input type="checkbox" className="mt-1" checked={joinChapter} onChange={(e) => setJoinChapter(e.target.checked)} />
              <span>Join the chapter for my domain. Its lead and members are people from your field who help each other find work, skills and referrals.</span>
            </label>
            {joinChapter && (
              <>
                <div>
                  <label className="label" htmlFor="domain">Your domain</label>
                  <select id="domain" className="input" value={domainId} onChange={(e) => setDomainId(e.target.value)}>
                    <option value="">Not sure yet (join the main chapter)</option>
                    {taxonomy.data?.domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <label className="flex items-start gap-2 text-sm text-ink">
                  <input type="checkbox" className="mt-1" checked={accepted} required={joinChapter} onChange={(e) => setAccepted(e.target.checked)} />
                  <span>
                    I accept the chapter principles.{' '}
                    <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => setShowPrinciples((v) => !v)}>{showPrinciples ? 'Hide' : 'Read them'}</button>
                  </span>
                </label>
                {showPrinciples && principles.data && (
                  <ol className="space-y-1.5 rounded-lg border border-line bg-card p-3 text-xs text-muted">
                    {principles.data.body.split('\n').filter(Boolean).map((line) => <li key={line}>{line}</li>)}
                  </ol>
                )}
              </>
            )}
          </fieldset>
        )}
        <button className="btn-primary w-full" disabled={roles.length === 0}>Continue</button>
        <ErrorNote error={error} />
      </div>
    </form>
  );
}
