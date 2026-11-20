/** First-run onboarding: name, industry, roles. */
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { Onboarding } from '@bridge/shared';
import { api, useIndustries, useMe } from '../api';
import { ErrorNote, Loading, PageHeader } from '../components/ui';

export function OnboardingPage() {
  const { data: me, isLoading } = useMe();
  const industries = useIndustries();
  const [name, setName] = useState('');
  const [industryId, setIndustryId] = useState('it');
  const [roles, setRoles] = useState<Onboarding['roles']>(['seeker']);
  const [error, setError] = useState<unknown>(null);
  const qc = useQueryClient();
  const navigate = useNavigate();

  if (isLoading) return <Loading />;
  if (!me) return <p>Please sign in first.</p>;

  const toggle = (r: 'seeker' | 'provider') =>
    setRoles((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await api.onboard({ name, industryId, roles });
      qc.setQueryData(['me'], r.me);
      navigate(roles.includes('seeker') ? '/journey' : '/provider');
    } catch (err) {
      setError(err);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-lg space-y-6">
      <PageHeader crumbs={[{ label: 'Onboarding' }]} title="Welcome to Bridge" byline="Two quick questions and you are in" />
      <div className="card space-y-4">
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
        <fieldset className="space-y-2">
          <legend className="label">I am here to…</legend>
          <label className="flex items-start gap-3 rounded-[3px] border border-line p-3">
            <input type="checkbox" checked={roles.includes('seeker')} onChange={() => toggle('seeker')} className="mt-1" />
            <span><span className="font-medium">Get help</span><br /><span className="text-sm text-muted">Find a job, upskill, switch domain or find freelance work.</span></span>
          </label>
          <label className="flex items-start gap-3 rounded-[3px] border border-line p-3">
            <input type="checkbox" checked={roles.includes('provider')} onChange={() => toggle('provider')} className="mt-1" />
            <span><span className="font-medium">Give help</span><br /><span className="text-sm text-muted">Train, mentor, share job openings or freelance work.</span></span>
          </label>
        </fieldset>
        <button className="btn-primary w-full" disabled={roles.length === 0}>Continue</button>
        <ErrorNote error={error} />
      </div>
    </form>
  );
}
