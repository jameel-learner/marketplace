/** Space overview page (Confluence-style space home). */
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api, useMe, useSkillNames } from '../api';
import { Loading, PageHeader, Panel, SectionHeading, ServiceCard } from '../components/ui';

const STEPS = [
  { title: 'Tell us where you stand', body: 'Laid off, at risk, switching domain or freelancing: a short intake captures your goal and skill gaps.' },
  { title: 'A coordinator lines up your path', body: 'A Bridge coordinator recommends training, mentoring, jobs and gigs, with the reasons each one fits.' },
  { title: 'Learn from people who made it', body: 'Every service is run by a practitioner who survived the same disruption and wants to pass it on.' },
];

export function HomePage() {
  const { data: me } = useMe();
  const services = useQuery({ queryKey: ['services', 'home'], queryFn: () => api.services({ industry: 'it' }) });
  const skillNames = useSkillNames('it');

  return (
    <article>
      <PageHeader
        title="Bridge for IT: overview"
        byline="Practitioners who adapted, helping people affected by industry disruption"
        actions={
          me ? (
            <Link to={me.roles.includes('seeker') ? '/journey' : '/services'} className="btn-primary">Continue your journey</Link>
          ) : (
            <>
              <Link to="/services" className="btn-secondary">Browse services</Link>
              <Link to="/login" className="btn-primary">Get started</Link>
            </>
          )
        }
      />

      <div className="max-w-[760px] space-y-4 text-[15px] leading-6">
        <p>
          Automation and restructuring are removing roles faster than people can retrain. Bridge pairs the people affected with
          volunteers who already made the leap. They connect through curated <strong>training</strong>, <strong>mentoring</strong>,{' '}
          <strong>job openings</strong> and paid <strong>freelance work</strong>.
        </p>
        <Panel tone="note">
          <strong>Two sides, one coordinator.</strong> Seekers are job seekers, upskillers, domain switchers and freelancers. Providers
          are trainers, mentors, hiring managers and companies with project work. Coordinators shape every offer into a tailored
          service, then align each seeker with the right ones.
        </Panel>
      </div>

      <SectionHeading>How it works</SectionHeading>
      <ol className="grid gap-3 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="card">
            <p className="overline">Step {i + 1}</p>
            <h3 className="mt-1 font-semibold">{s.title}</h3>
            <p className="mt-1 text-sm text-muted">{s.body}</p>
          </li>
        ))}
      </ol>

      <SectionHeading aside={<Link to="/services" className="page-link text-sm">View all services</Link>}>Open now</SectionHeading>
      {services.isLoading ? (
        <Loading />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {services.data?.services.slice(0, 6).map((s) => <ServiceCard key={s.id} service={s} skillNames={skillNames} />)}
        </div>
      )}
    </article>
  );
}
