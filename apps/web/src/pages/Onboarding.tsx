/**
 * First-run onboarding: name, industry and "Who are you?" (flowchart): donor, recipient or both.
 * The landing page's choice arrives as ?as=donor|recipient and is preselected.
 * @feature S1 P1 U6
 */
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { Onboarding } from '@bridge/shared';
import { api, useIndustries, useMe } from '../api';
import { ErrorNote, ICONS, Icon, Loading, PageHeader } from '../components/ui';

const CHOICES = [
  { role: 'provider', title: 'I am a donor', sub: 'Give something', body: 'Training modules, mentoring, job opportunities, paid gigs or franchises.', icon: ICONS.gift, tone: 'lz-success' },
  { role: 'seeker', title: 'I am a recipient', sub: 'Need something', body: 'A job, new skills, a domain switch, freelance work or your own business.', icon: ICONS.hand, tone: 'lz-removed' },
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

  if (isLoading) return <Loading />;
  if (!me) return <p>Please sign in first.</p>;

  const toggle = (r: 'seeker' | 'provider') => setRoles((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await api.onboard({ name, industryId, roles });
      qc.setQueryData(['me'], r.me);
      navigate(as === 'donor' && roles.includes('provider') ? '/donor' : roles.includes('seeker') ? '/recipient' : '/donor');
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
            <select id="industry" className="input" value={industryId} onChange={(e) => setIndustryId(e.target.value)}>
              {industries.data?.map((i) => <option key={i.id} value={i.id}>{i.name}{i.status === 'pilot' ? ' (pilot)' : ''}</option>)}
            </select>
          </div>
        </div>
        <button className="btn-primary w-full" disabled={roles.length === 0}>Continue</button>
        <ErrorNote error={error} />
      </div>
    </form>
  );
}
