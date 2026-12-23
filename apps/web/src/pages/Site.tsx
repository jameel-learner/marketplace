/**
 * Public site pages (U8, U9): About, Contact, Privacy and Terms. Plain language; Privacy describes what the app
 * actually does (keep it true when behaviour changes). Bridge branding only.
 * @feature U8 U9
 */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { CONTACT_TOPICS, CONTACT_TOPIC_LABELS, type ContactTopic } from '@bridge/shared';
import { api, useMe } from '../api';
import { ErrorNote, PageHeader, Panel } from '../components/ui';

const UPDATED = '23 December 2026';

function Prose({ children }: { children: ReactNode }) {
  return <div className="max-w-3xl space-y-4 text-[15px] leading-7 text-ink [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_a]:font-semibold [&_a]:text-brand-700">{children}</div>;
}

export function AboutPage() {
  return (
    <div>
      <PageHeader crumbs={[{ label: 'About' }]} title="About Bridge" byline="Disruption took the job. People who adapted help you take the next one." />
      <Prose>
        <p>
          Bridge is a free community platform for people whose work has been changed by automation and layoffs. It connects
          them with people who have already made the move, and who want to help others do the same.
        </p>
        <h2>Three ways to use Bridge</h2>
        <ul>
          <li><b>I need help.</b> Job seekers and learners say what they need: a job or internship, new skills, freelance work, or their own business. Bridge suggests matches and a facilitator follows up.</li>
          <li><b>I can help.</b> Opportunity providers offer what they can: training, counselling, mentoring, jobs, internships, freelance work or a franchise.</li>
          <li><b>Find a mentor.</b> Browse mentors by domain and ask for a place on their mentoring, counselling or mock-interview sessions.</li>
        </ul>
        <h2>How it works</h2>
        <ul>
          <li><b>Facilitators check everything.</b> Every service and opportunity is reviewed by a facilitator before it is published.</li>
          <li><b>Matching you can understand.</b> Suggestions come with plain reasons, and a person makes the final match.</li>
          <li><b>Chapters.</b> Domain communities (for example AI, or HR and career transitions) where members ask for help, share referrals and support each other, led by volunteers.</li>
        </ul>
        <h2>What we care about</h2>
        <ul>
          <li><b>Dignity.</b> People in a batch or project do not see each other's names. Chapter posts can be anonymous to other members.</li>
          <li><b>Privacy.</b> We ask only for what is needed, never sell data, and show no ads. Read the <Link to="/privacy">Privacy page</Link>.</li>
          <li><b>Free.</b> Bridge costs nothing to use.</li>
        </ul>
        <p>Questions or ideas? <Link to="/contact">Contact us</Link>. You can also open <b>Help</b> (top right) for a guided tour with examples.</p>
      </Prose>
    </div>
  );
}

export function ContactPage() {
  const { data: me } = useMe();
  const [form, setForm] = useState({ name: me?.name ?? '', email: me?.email ?? '', topic: 'general' as ContactTopic, message: '', consent: false });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const send = useMutation({ mutationFn: () => api.contact({ ...form, consent: true }) });

  return (
    <div className="max-w-2xl">
      <PageHeader crumbs={[{ label: 'Contact' }]} title="Register or contact us" byline="New here? Register in a minute with just your email. Or send us a message and a facilitator will reply." />
      <div className="mb-6 flex flex-wrap gap-2">
        {me ? <Link className="btn-secondary" to="/onboarding">Update my details</Link> : <Link className="btn-primary" to="/login">Register or sign in</Link>}
        <Link className="btn-subtle" to="/about">What is Bridge?</Link>
      </div>
      {send.isSuccess ? (
        <Panel tone="note">Thank you, your message has reached us. A facilitator will reply to <b>{form.email}</b>.</Panel>
      ) : (
        <form
          className="card space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            send.mutate();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="c-name">Your name</label>
              <input id="c-name" className="input" required minLength={2} maxLength={80} value={form.name} onChange={(e) => set('name', e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="c-email">Email, so we can reply</label>
              <input id="c-email" className="input" type="email" required value={form.email} onChange={(e) => set('email', e.target.value)} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="c-topic">About</label>
            <select id="c-topic" className="input" value={form.topic} onChange={(e) => set('topic', e.target.value as ContactTopic)}>
              {CONTACT_TOPICS.map((t) => <option key={t} value={t}>{CONTACT_TOPIC_LABELS[t]}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="c-message">Message</label>
            <textarea id="c-message" className="input min-h-32" required minLength={10} maxLength={2000} value={form.message} onChange={(e) => set('message', e.target.value)} />
            <p className="mt-1 text-xs text-subtle">Please do not include passwords, ID numbers or bank details.</p>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={form.consent} onChange={(e) => set('consent', e.target.checked)} required />
            <span>I agree that Bridge keeps my name, email and this message so a facilitator can reply. (<Link className="text-brand-700 hover:underline" to="/privacy">Privacy</Link>)</span>
          </label>
          <button className="btn-primary" disabled={send.isPending || !form.consent}>{send.isPending ? 'Sending…' : 'Send message'}</button>
          <ErrorNote error={send.error} />
        </form>
      )}
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div>
      <PageHeader crumbs={[{ label: 'Privacy' }]} title="Privacy" byline={`How Bridge handles your information, in plain language. Last updated ${UPDATED}.`} />
      <Prose>
        <h2>The short version</h2>
        <ul>
          <li>We ask only for what we need to help you, and we ask before we save anything you send us.</li>
          <li>Your personal details are seen by facilitators, not by the public.</li>
          <li>We do not sell data, show ads, or use tracking or analytics tools.</li>
          <li>You can ask us to show, correct or delete your data at any time.</li>
        </ul>
        <h2>What we collect</h2>
        <ul>
          <li><b>To sign in:</b> your email address. We email you a one-time code; there are no passwords.</li>
          <li><b>When you register:</b> your name, your industry, and whether you need help, can help, or both.</li>
          <li><b>Only if you add it:</b> profile details (for example your experience and portfolio), what you need, what you offer, applications, and posts or replies in chapters.</li>
          <li><b>If you contact us:</b> your name, email and message, with your consent.</li>
        </ul>
        <h2>Who can see it</h2>
        <ul>
          <li><b>Facilitators</b> of your industry see your details, needs and applications so they can match you and follow up.</li>
          <li><b>Opportunity providers</b> see the portfolio of job seekers on their shortlist, and the names of the people in batches and projects they run.</li>
          <li><b>People in a batch or project</b> see how many others are in it, never their names.</li>
          <li><b>Chapters:</b> members see posts and replies. Posts marked anonymous show the author only to that chapter's lead, co-leads and triage panel, and to facilitators. A chapter lead's contact details are shown to members, and to everyone only if the lead chooses.</li>
          <li><b>Mentor directory:</b> shows a mentor's name and their published sessions, nothing else.</li>
        </ul>
        <h2>Emails we send</h2>
        <p>Sign-in codes, and, for chapter leads, a weekly summary they can switch off. Messages you send through the Contact page go to the Bridge inbox.</p>
        <h2>Help assistant</h2>
        <p>
          When you type your own question in Help, the question (not your account details) may be sent to an AI service
          (OpenRouter) to write the answer. Please do not type personal details there. The examples in Help come from
          fictional sample data, never from real people.
        </p>
        <h2>Cookies and storage</h2>
        <p>One cookie keeps you signed in. Your light or dark theme choice is saved in your browser. Nothing else.</p>
        <h2>Where it is kept</h2>
        <p>On Cloudflare, which runs the Bridge website and its database. We keep your information while your account is open, and contact messages only as long as needed to reply.</p>
        <h2>Your choices</h2>
        <p>
          To see, correct or delete your information, or to close your account, <Link to="/contact">contact us</Link> and choose
          "My data and privacy". A facilitator will do it and confirm by email.
        </p>
      </Prose>
    </div>
  );
}

export function TermsPage() {
  return (
    <div>
      <PageHeader crumbs={[{ label: 'Terms' }]} title="Terms of use" byline={`The simple rules for using Bridge. Last updated ${UPDATED}.`} />
      <Prose>
        <ul>
          <li><b>Bridge is free.</b> It is a community service; using it costs nothing.</li>
          <li><b>Be honest.</b> Give true details about yourself and what you offer or need.</li>
          <li><b>Be respectful.</b> Chapters follow shared principles that you accept when you join. No harassment, no spam, and promotion only within each chapter's rules.</li>
          <li><b>Keep others' information private.</b> Do not share what you learn about other people outside Bridge without their permission.</li>
          <li><b>Facilitators keep Bridge safe.</b> They review services and opportunities before publishing, and may hide posts or pause someone's posting when the rules are broken.</li>
          <li><b>No guarantees.</b> Facilitators check every listing, but Bridge cannot promise a job or an outcome. Opportunity providers are responsible for what they offer.</li>
          <li><b>Changes.</b> If these terms change, we update this page and the date above.</li>
        </ul>
        <p>Questions? <Link to="/contact">Contact us</Link>. See also <Link to="/privacy">Privacy</Link>.</p>
      </Prose>
    </div>
  );
}
