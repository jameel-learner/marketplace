# Bridge: Features (source of truth)

> **This file is the source of truth for what Bridge does.** Code, [ARCHITECTURE.md](ARCHITECTURE.md) and
> [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) follow it, not the other way round.
> The original Claude Doc ("Bridge: Industry Resilience Marketplace, Features Document") is a historical snapshot.
> Edit this file, not the doc.

## How this file is kept in sync

| Rule | What it means |
| --- | --- |
| Stable IDs | Every feature has an ID (`P3`, `S7`, `A9`, `FL2`…). IDs are never reused or renumbered. A dropped feature becomes `Status: Dropped`. |
| Code tags | Code that implements a feature carries `@feature <ID>` in a comment (file header or the function). |
| Status column | `Built` / `Partial` / `Planned` / `Dropped`. `Built` and `Partial` features **must** have at least one code tag. |
| Flows | The transition tables under [Flows](#flows-fl1fl5) must match `packages/shared/src/flows.ts` exactly. |
| Enforcement | `pnpm check:trace` (in `pnpm verify`) fails on an unknown tag, a Built/Partial feature without code, or a flow table that differs from `flows.ts`. |
| Changes | Any change to behaviour updates this file in the same commit and adds a line to the [Changelog](#changelog). |

---

## 1. Vision

Bridge is a coordinated marketplace. It pairs professionals displaced or threatened by industry disruption with
volunteers who have already adapted. The goal is that every seeker leaves with a job, a new skill or paid freelance work.

- **Opportunity providers** (formerly donors; service providers, volunteers, mentors): give **offerings** (training modules, mentoring, workshops, with their
  cost) and **company listings** (job opportunities, paid gigs, franchises).
- **Job seekers and learners** (formerly recipients; service seekers): people looking for work, upskillers, cross-domain switchers, freelancers and would-be business
  owners. Each keeps personal details, a portfolio, and short-term and long-term needs.
- **Facilitators** (admins, coordinators): shape provider offers into published services, match opportunity providers and job seekers, and
  **finalize** each match into a **training batch** or a **project to execute**, each with its own timeline.

### Marketplace flowchart (agreed 2026-11-25, ADR-015)

```
Landing page: "Who are you?"
 ├── I am a donor (give something) ──> Donor page: details and profile
 │                                     ├── Offerings: training modules, cost, …            (P14)
 │                                     └── Company listings: jobs, franchises, …           (P15)
 └── I am a recipient (need something) ──> Recipient page: personal details, portfolio (S16),
                                            needs short term, needs long term (S17)
          both ──> Facilitators: match donors and recipients, finalize (A9, A19)
                     ├── Training batches: timeline per batch                               (FL5)
                     └── Projects to execute: timeline per project                          (FL5)
```

| In the UI | Role code (API, flows, database) | Web page |
| --- | --- | --- |
| Opportunity provider | `provider` | `/donor` |
| Job seeker | `seeker` | `/recipient` |
| Facilitator | `admin` (scoped per industry) | `/facilitate` |

Role codes keep their original names so flows, audit history and sessions stay valid (ADR-015). Old URLs
(`/provider`, `/journey`, `/admin`) redirect.

**Principles:**
1. Curated, not open listing.
2. Outcome-first: placements, completed upskilling and gig income count, sign-ups do not.
3. Pay it forward.
4. Industry-agnostic core: IT launches first, and the rest is configuration.
5. Dignity and privacy.
6. Economic upliftment without exploitation: paid services and selling are welcome when they are honest; everyone in
   a chapter accepts the core principles (CH5). *(Added 2026-11-28; wording to be agreed by the group.)*

### Version 3: Chapters (discussed 2026-11-28, branch `version3_chapters`, ADR-016 to ADR-021)

"Not everybody can help everybody." v3 adds **chapters**: domain communities (Embedded, Java, .NET, AI, HR, software
sales, radiology…) that a person joins when they register. Each chapter has a **lead** who looks after its members,
a **forum** where people ask for help (anonymously if they want), a **referral** mechanism that reaches members who
work at the target company, and **recognition** points for the people who help. Chapters sit on top of the v2
marketplace, not beside it: help in a chapter points people to the same curated services (FL3), and referral hires
become the same verified outcomes (FL4).

```
Register ──> picks industry / domain ──> auto-joined to a chapter (CH2)
Chapter (lead, co-leads, triage panel; CH3)
 ├── Forum: discussion · help request (FL8) · referral request (FL7) · story · promotion   (CH6)
 │     help request ──> triage panel tags the problem ──> lead or co-lead takes it on          (CH8)
 │     replies can suggest a curated service ──> one-click apply (FL3)                          (CH9)
 ├── Referral request ──> members at that company, in any chapter ──> refer / forward ──> hired (RF1–RF5)
 └── Points and leaderboards for helpers and chapters (RC1–RC2); placed recipients pay it forward (RC3)
New chapter: member proposes ──> facilitator approves (FL6) ──> proposer becomes lead (CH4)
```

v2 stays deployable from `version2_donor_recipient` (tag `v2.0-donor-recipient`) on the same Worker (PL1).

## 2. Roles

| Role | Sub-types | Notes |
| --- | --- | --- |
| Opportunity provider (Service Provider) | Trainer / Mentor, Job Provider, Freelance Work Provider, Franchisor, Career Coach | Self-serve role ("I can help"; formerly Donor) |
| Job seeker (Service Seeker) | Job Seeker, Upskiller, Cross-domain Switcher, Freelancer, Would-be business owner | Self-serve role ("I need help"; job seeker or learner; formerly Recipient); a user may be both |
| Facilitator (Admin) | Coordinator (scoped to one or more industries) | Granted by a Super Admin |
| Super Admin | Platform owner | Configures industries, manages admins |
| Chapter lead (v3) | Lead, co-lead with a focus (HR, freshers, interview prep…) | Proposes or is given a chapter; looks after its members (CH3, CH4). A membership role, not a platform role (ADR-018) |
| Triage panel (v3) | About three experienced members per chapter | Finds the real problem in a help request before the lead takes it on (CH8) |
| Chapter member (v3) | Any user: job seeker, opportunity provider or both | Joins one or more chapters; posts, replies, refers (CH2) |

## 3. Features

### Opportunity provider / Service Provider (P)

| ID | Feature | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| P1 | Registration and verification | Passwordless email sign-in. Later: LinkedIn / work-email verification and a "Verified Practitioner" badge. | MVP | Partial |
| P2 | Provider profile | Industry, headline, years of experience, "My survival story", weekly hours. Later: skills with years, languages, time zone. | MVP | Partial |
| P3 | Submit an offer | Guided form per service type; saved as draft (FL1), then submitted. | MVP | Built |
| P4 | Co-design with Admin | Threaded discussion per offer between provider and coordinators. | MVP | Built |
| P5 | Approve the final service | Provider approves (or sends back) the Admin-built service before publishing (FL2). | MVP | Built |
| P6 | Availability calendar | Recurring slots; Google / Outlook sync. | Phase 2 | Planned |
| P7 | Applicant review | For jobs and gigs: view the shortlist, accept, reject or interview, add notes. | MVP | Planned |
| P8 | Delivery tools | Services I deliver; later sessions, attendance, materials, meeting links. | MVP | Partial |
| P9 | Seeker progress view | Per-enrollee progress; flag at-risk learners. | Phase 2 | Planned |
| P10 | Record outcomes | Provider marks hired, gig completed and paid, or certificate issued. | MVP | Planned |
| P11 | Impact dashboard | People helped, hours, placements, rating, testimonials. | Phase 2 | Planned |
| P12 | Recognition | Badges, public impact profile, shareable certificate of contribution. | Phase 2 | Planned |
| P13 | Organisation accounts | One company, many recruiters or trainers. | Phase 3 | Planned |
| P14 | Offerings with cost | Opportunity provider page "Offerings" box: training modules, mentoring, workshops, programmes, coaching and mock interviews, each with a cost model (free, fee, stipend) and the amount or terms. | MVP | Built |
| P16 | Run my own batches | Opportunity provider page "Applications and next batch" (ADR-036): for the services I deliver, accept or decline applications, see who is waiting for the next batch, and form a batch (or project) or add people to one that is planned or running, with the same form facilitators use. | V3 | Built |
| P15 | Company listings | Opportunity provider page "Company listings" box: job opportunities, paid gigs and **franchises**, with the company (defaults to the opportunity provider's organisation) and pay or investment (salaried, paid gig, franchise investment). | MVP | Built |

### Job seeker / Service Seeker (S)

| ID | Feature | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| S1 | Registration | Email OTP sign-in, onboarding (name, industry, roles). | MVP | Built |
| S2 | Situation intake | Goal (job, upskill, switch, freelance, start a business), target role, skill gaps, urgency, mode, availability, level. One intake per horizon (S17). Web built; mobile intake pending. | MVP | Built |
| S3 | Skill self-assessment | Rate skills against the taxonomy; optional quizzes. | Phase 2 | Planned |
| S4 | Gap analysis | Profile vs target role profile, missing skills ranked by demand. | Phase 2 | Planned |
| S5 | Browse and search services | Filter by industry, type, skill, mode and text. Web and mobile. | MVP | Built |
| S6 | Personalised recommendations | Ranked matches with reasons (M1/M3), plus Admin recommendations. | MVP | Built |
| S7 | Enroll or apply | One action to enroll or apply; accepting an Admin recommendation moves it to "applied". | MVP | Built |
| S8 | Job seeker page | Personal details, portfolio (S16), needs (S17), matches, my batches and projects with timelines (A19), my services with status, outcomes. Web; mobile shows needs, matches, batches, services and outcomes. | MVP | Built |
| S9 | Learning participation | Join sessions, materials, assignments, attendance. | MVP | Planned |
| S10 | Portfolio and certificates | Auto-collected certificates, projects and gigs into a shareable profile. | Phase 2 | Planned |
| S11 | Talk to a Coordinator | Request a 1:1; chat thread with the Admin. | MVP | Planned |
| S12 | Peer circles | Cohort groups for accountability. | Phase 2 | Planned |
| S13 | Outcome reporting | "I got hired / completed a gig / got certified" (FL4). | MVP | Built |
| S14 | Become a provider | Placed seekers invited to give back (pay-it-forward). v3: delivered by RC3 (prompt after a verified outcome; one click adds the opportunity provider role). | Phase 2 | Partial |
| S15 | Privacy controls | Hide layoff status, anonymous browsing, data export and delete. | MVP | Planned |
| S16 | Portfolio | Job seeker page "Portfolio": projects, certificates, work samples, publications and links (up to 30). Opportunity providers will see it on shortlists (A10). Auto-collection stays in S10. | MVP | Built |
| S18 | Careers and Opportunities page | `/opportunities`: verified listings only (jobs and internships, freelance work, franchises), with the catalogue's filters; every listing is checked by a facilitator before it is published. `/services` now lists offerings only (counselling, training, workshops, programmes, mentoring). | V3 | Built |
| S19 | Mentor directory | `/mentors`: people delivering published mentoring, counselling or mock-interview services, grouped by domain (from their services' skills), per industry. Shows only what service pages already show (name and services), never contact details; people ask for a place through the service. | V3 | Built |
| S17 | Short-term and long-term needs | One active need per horizon. Matching ranks against both; each match says which need it serves best. Triage uses the short-term need. | MVP | Built |

### Facilitator / Admin (A)

| ID | Feature | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| A1 | Offer inbox | Submitted offers scoped to the admin's industries, filter by state. | MVP | Built |
| A2 | Provider vetting | Move offers through review (FL1). Later: identity checks, intro call, trust score. | MVP | Partial |
| A3 | Service builder | Turn an in-design offer into a draft service; the offer becomes "converted" (only here: the bare status move is refused). Choose how it **runs** (ADR-037): **recurring** (always open, batches one after another, seats = batch size; default for training, programmes, mentoring, counselling, mock interviews) or **one-time** (seats = total places, one batch or project, applications close when it starts and the service completes with it; default for workshops and listings). | MVP | Built |
| A4 | Bundle into programs | Combine services into a learning track. | Phase 2 | Planned |
| A5 | Demand-informed design | Show unmet needs while designing services. | Phase 2 | Planned |
| A6 | Approval and publish | Send for provider approval, publish (FL2). Later: scheduled publish, featuring. | MVP | Partial |
| A7 | Seeker triage queue | Seekers sorted by urgency, then active enrollments. A job seeker is anyone acting as one: the role, active needs or an open application, whatever role they hold now (2026-12-23). | MVP | Built |
| A8 | Seeker 360 view | Need, matches and history in one place. Later: notes, communication log. | MVP | Partial |
| A9 | Matching board | Ranked services per seeker with reasons; one-click recommend with a note. | MVP | Built |
| A10 | Shortlisting for providers | Send a curated shortlist to job and gig providers. | MVP | Planned |
| A11 | Enrollment management | Accept, waitlist, reject, start, complete (FL3); seat limits enforced on accept. | MVP | Built |
| A12 | Journey plans | Multi-step plan per seeker with target dates. | Phase 2 | Planned |
| A13 | Delivery tracker | Live services, attendance, drop-off and no-show alerts. | MVP | Planned |
| A14 | Outcome verification | Verify or reject reported outcomes (FL4). | MVP | Built |
| A15 | Communications | Templated email; later SMS and WhatsApp, bulk by segment. | MVP | Planned |
| A16 | Moderation | Reports, suspensions, rating review. v3: chapter forum reports and suspensions are built as CH13 (ADR-026); account-wide suspension (`users.status`) and rating review are still planned. | MVP | Planned |
| A17 | Reports | KPI tiles plus a live workflow-pipeline view (count per state for FL1–FL5, drawn from `flows.ts`). Later: funnel over time, time-to-outcome, unmet demand. | MVP | Partial |
| A21 | People directory | Facilitator console → People: every real account a facilitator serves (super admins: everyone; facilitators: their industries plus people with no industry yet), newest first, with roles, industry, join date, whether they finished signing up, offerings by status, active needs, applications by status, chapters (sample chapters flagged as hidden), and a "waiting on you" count (offerings to review plus applications to decide). Filters (waiting, opportunity providers, job seekers, not onboarded, in a hidden chapter), search, and links to the offer inbox, their needs and matches, applications, and email. Personal details are shown to facilitators only. | MVP | Built |
| A20 | Platform team (Super Admin) | Facilitator console → Team (super admins only): add a person who has signed up as a **super admin** or a **facilitator** (all industries or one) by email, and remove them. Nobody removes their own super admin role or the last real super admin; sample accounts can never be appointed. Every change is written to `audit_log`; it works on the person's next page load. | MVP | Built |
| A18 | Configuration (Super Admin) | Industries, domains, skills, role profiles, service types, weights. Seeded as data now; admin UI later. | MVP | Partial |
| A19 | Finalize into training batches and projects | "Ready to finalize" queue of accepted job seekers not yet placed, grouped by service. Offerings become **training batches**, company listings become **projects to execute**; each has start and end dates and a milestone timeline (FL5). Facilitators and the delivering opportunity providers tick milestones; job seekers see their own batch without other members' names. | MVP | Built |

### Matching (M)

| ID | Feature | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| M1 | Rules-based matching | Hard filters (seats, mode) plus weighted score: skill gap 35%, goal fit 20%, level 15%, urgency 10%, schedule 10%, provider quality 10%. Weights overridable per industry. | MVP | Built |
| M2 | Learned ranking | Tune weights from outcomes; skill embeddings. | Phase 2 | Planned |
| M3 | Explainability | Every match lists its top reasons. | MVP | Built |
| M4 | Reverse matching | Rank seekers for a job or gig to build a shortlist. | Phase 2 | Planned |
| M5 | Demand signals | Needs with no good match feed an unmet-demand report. | Phase 2 | Planned |

### Multi-industry configurability (C)

| ID | Feature | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| C1 | Industry partition | Every business record carries `industry_id`; admins are scoped per industry. | MVP | Built |
| C2 | Taxonomy as data | Domains, skills, role profiles in D1 tables, served by the taxonomy API. | MVP | Built |
| C3 | Dynamic forms | Industry-specific intake and offer fields rendered at runtime (`config.intakeFields`). | Phase 2 | Planned |
| C4 | Cross-industry skills | Skills with no industry (project management, data literacy) appear in every taxonomy. | MVP | Built |
| C5 | New-industry checklist | Create industry → import taxonomy → enable types → tune forms and weights → assign admins → launch. | Phase 3 | Planned |

### Trust, notifications, community, KPIs (T, N, CM, K)

| ID | Feature | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| T1 | Verified Practitioner badge | `profiles.verified` exists; verification flow and badge UI to come. | Phase 2 | Planned |
| T2 | Two-way blind ratings | Ratings hidden until both sides submit (`ratings` table exists). | Phase 2 | Planned |
| T3 | Anti-exploitation rules | No placement fees; gigs must state a budget; unpaid-gig reports trigger review. | MVP | Planned |
| T4 | Conduct, report and block | Code of conduct, report/block, moderation queue. | MVP | Planned |
| T5 | Data protection | Consent log, field-level privacy, export and delete (GDPR / DPDP). | MVP | Planned |
| T6 | Demo login for sample accounts (temporary) | While `DEMO_LOGIN = "on"`, clicking a sample account (`SEED_EMAIL_DOMAINS`) signs in with no code, so each dashboard can be explored. Refused for real addresses and super admins; every use is written to `audit_log`. **Off in production since the launch (2026-12-23)**; still on locally through `.dev.vars`. The Sign in page lists the sample accounts only while it is on; otherwise it points to Help for examples. | MVP | Built |
| N1 | Transactional email | Driver abstraction: Gmail SMTP (App Password, sent over Cloudflare TCP sockets) or Resend. OTP emails today. Sample-account codes are routed to a demo inbox (`DEMO_INBOX`) so the owner can sign in as any seed account. Production sending through the dedicated Bridge Gmail confirmed by the owner on 2026-11-28. | MVP | Partial |
| N2 | Notification matrix | Status changes, recommendations, reminders, nudges, outcome check-ins. | Phase 2 | Planned |
| CM1 | Survival Stories feed | Stories from providers and placed seekers. | Phase 2 | Planned |
| CM2 | Ask-a-Practitioner forum | Moderated Q&A by domain. Superseded by the chapter forum (CH6) on 2026-11-28. | Phase 2 | Dropped |
| CM3 | Events | Webinars, AMAs, job fairs. | Phase 3 | Planned |
| CM4 | Cohort circles | Private groups per cohort. | Phase 2 | Planned |
| K1 | Outcome KPIs | Placement rate, time to outcome, completion, freelance earnings, supply health, pay-it-forward rate, NPS. | Phase 2 | Planned |

### UI / UX (U)

| ID | Feature | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| U1 | Confluence-style design language | Web: top bar, collapsible left "space" sidebar with page tree, breadcrumbs, page title with byline, uppercase status lozenges, info panels, blue brand on neutral surfaces. Mobile: same tokens, breadcrumb overlines, lozenges. Bridge keeps its own name and logo, with no Atlassian marks. Logo (2026-11-28, from the owner): `apps/web/public/logo.svg` (full, on Sign in), `logo-dark.svg` (same, light wordmark for dark mode), `logo-mark.svg` (card only: header and favicon). | MVP | Built |
| U2 | Partner colour flavour | Theme colours come from the partner (MFIRD) palette: ocean blue `#0273BE` brand, sun gold `#E8BD51` and sunset `#C58540` accents, cream `#FDF6CC` highlight. The partner logo itself is **not** used anywhere. | MVP | Built |
| U3 | Light / dark mode | Every colour is a light/dark token pair; toggle in the top bar; follows the OS until the user picks, then remembers it; no flash on load. Dark values are their own validated steps, not an inversion. | MVP | Built |
| U4 | Showcase motion and interactive UI | Animated gradient hero with live count-up stats (public `/api/stats`); track tiles; cards that lift with a cursor-following spotlight; per-type identity hue and icon (validated categorical palette, always shown with its label); seat progress bars; animated fit-score rings; staggered entrances, page transitions and shimmer skeletons. All motion is off under "reduce motion". | MVP | Built |
| U7 | Simple site structure | From the group's review (ADR-035): top menu Home · About · Services · Opportunities · Mentors · Chapters (plus My page and Facilitate when signed in); footer About · Register or contact · Privacy · Terms; the left sidebar only for signed-in people; small screens get the same links in a drawer. Home: one headline, three choices ("I need help", "I can help", "Find a mentor"), three steps, live numbers, what is open now. Labels: "Job or internship", "Counselling and career coaching". | V3 | Built |
| U8 | About, Privacy and Terms pages | Plain-language public pages. Privacy describes what the app actually does (data collected, who sees what, emails, the Help AI, one cookie, hosting, how to ask for access or deletion) and must be kept true when behaviour changes. | V3 | Built |
| U9 | Register or contact | `/contact` (and `/register`): register with email, or send a message (name, email, topic, message) with explicit consent; nothing is saved without it. Stored in `contact_messages` and emailed to the platform inbox (`CONTACT_INBOX` secret, else the sending account); the IP is never stored (salted hash for the limit of 3 a day per sender, 100 a day overall). | V3 | Built |
| U5 | Command palette | Ctrl/⌘+K: role-aware pages, tracks and live service search, fully keyboard-driven. | MVP | Built |
| U6 | Flowchart-led navigation | Landing page asks "Who are you?" (opportunity provider or job seeker) and carries the choice through sign-in and onboarding; "How Bridge works" draws the flowchart with live counts; Opportunity provider, Job seeker and Facilitator pages replace Provide, My journey and Coordinate. | MVP | Built |

### Platform (PL), version 3

| ID | Feature | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| PL1 | Version branches on one Worker | `version2_donor_recipient` and `version3_chapters` both deploy to the Worker `bridge` and D1 `bridge-db`. Migrations from `0003` are expand-only, so v2 code runs on the v3 schema (ADR-016). Each deploy stamps branch and commit; `GET /api/health` reports them. `pnpm deploy` prints which branch it is deploying. Verified locally: v2 code runs on a v3-migrated database. | V3 | Built |
| PL2 | Module registry and `/api/meta` | Each new capability is a module with its own migration, routes, shared file and pages, switched on by the `MODULES` var. `GET /api/meta` returns version, branch, commit and enabled modules; web navigation is built from it (ADR-017); mobile tabs follow in V3.7. | V3 | Partial |

### Chapters (CH), version 3

Source: the 2026-11-28 chapters discussion. IDs are stable from here on; scope may change after the group reviews it.

| ID | Feature | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| CH1 | Chapters directory and page | Domain chapters (Embedded, Java, .NET, AI, HR, software sales, pharma, radiology…), optionally inside an industry and nested under a parent ("All IT" → "Java"). Cross-industry chapters have no industry. Each chapter page shows what it covers, its lead and contact, members count, services and the chapters inside it (the forum arrives with CH6). | V3 | Built |
| CH2 | Membership and auto-join | Onboarding asks for industry and domain; the matching chapter is joined automatically and others are suggested. A person can be in several chapters and can leave any (leads hand over first). Web; mobile in CH14. | V3 | Built |
| CH3 | Chapter roles and contact matrix | Lead, co-leads with a focus (HR, freshers, interview prep…), triage panel and members. The chapter page shows who to go to for what. Lead contact (email or WhatsApp) is always shown to members, and to everyone only if the lead opts in (ADR-020). Leads assign co-leads and panel; only facilitators appoint leads. | V3 | Built |
| CH4 | Propose a chapter | A member proposes a chapter (name, scope, who it serves, why they will lead it). A facilitator talks to them, then approves or declines (FL6). The proposer must accept the core principles (CH5) and becomes the lead. Up to 3 open proposals per person. | V3 | Built |
| CH5 | Core principles | Versioned principles text (economic upliftment, no exploitation, honest selling). Accepted on first chapter join and by leads before approval; re-accepted when the version changes; every acceptance is logged. Version 1 is a draft for the group to agree. | V3 | Built |
| CH6 | Chapter forum | Reddit-style feed per chapter, for members and the chapter's facilitators (ADR-022). Post kinds: discussion, help request, referral request, story, promotion (labelled, one per person per chapter every 7 days). Replies; ordered by latest activity; cursor-paged (20 a page). Daily caps: 10 posts, 60 replies. A paused chapter is read-only. Supersedes CM2. Web; mobile in CH14. The author of a post can mark other people's replies helpful (once; RC1 points). | V3 | Built |
| CH7 | Anonymous posting | A checkbox on each post and reply. Other members see "Anonymous member"; the author, the chapter's leads and panel, and facilitators see who it is (ADR-020). | V3 | Built |
| CH8 | Help requests and triage | A help-request post enters FL8 as `open`. The chapter's triage panel (or a lead, or a facilitator) tags the problem (motivation, job-search approach, skill gap, outdated skills, other) and assigns a lead or co-lead, and may re-assign later. The author resolves it and can reopen; author, leads and facilitators close it (ADR-023). | V3 | Built |
| CH9 | Suggest a service in a reply | A reply can attach a published service (training, mentoring, job, gig). The reader sees their own status on it and applies with one click (FL3 `applied`, job seekers only). Paid offerings show their cost (P14). | V3 | Built |
| CH10 | Services in chapters | A service can be listed in several chapters: its industry's chapters and cross-industry ones. Facilitators of the service's industry choose them in the service builder and change them on the service page ("Listed in chapters"); chapter pages list their published services; the catalogue filters by chapter (`?chapter=`), and a chapter page links to its filtered catalogue. Chapter leads do not tag services: facilitators curate them. | V3 | Built |
| CH11 | Lead dashboard and weekly digest | For the chapter team (leads, co-leads, panel) and facilitators: a help desk with help requests by status and problem type, requests assigned to me, the triage queue, unanswered posts and new members. Leads also see referral requests needing a connector (RF4) and suggested people to ask (RF6). A weekly email digest for leads and co-leads every Monday morning (Cron Trigger): new members, help requests waiting / assigned / resolved, posts unanswered after a day, open reports, referral requests needing a connector; no email in a quiet week; on by default, switched off on any chapter page they lead, with a preview and a test email (ADR-029). | V3 | Built |
| CH12 | Job-search playbook | Step-by-step guidance per chapter, up to 12 steps, each optionally pointing to a published service. Every chapter shows the Bridge default (get a referral first, prepare for the role, practise interviews, apply and follow up, pay it forward) until its lead, co-leads or a facilitator rewrite it; anyone who can see the chapter can read it. Triage can point a help request at a step, and the help request links to it; the help composer points to the playbook (ADR-027). | V3 later | Built |
| CH13 | Chapter moderation | Report a post or reply (reason and note, once per person). Leads, co-leads and facilitators see a reports queue and hide, restore or dismiss; hidden items stay visible to moderators and their author (ADR-022). Facilitators suspend a member from writing in one chapter's forum, or in all chapters (all-industry facilitators), for 1–365 days or until lifted, optionally hiding their posts; suspended members still read and see why (ADR-026). | V3 | Built |
| CH14 | Chapters on mobile | Chapter feed, post, help request and referral request on the mobile app. | V3 | Planned |

### Referrals (RF), version 3

| ID | Feature | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| RF1 | Workplace on profile | Current company (picked from or added to a shared company list, matched on a normalised name) and department. Private: returned only to its owner and used only for referral routing; members can switch off receiving requests (ADR-020, ADR-024). | V3 | Built |
| RF2 | Request a referral | A member asks for a referral: company, role, job link, why they fit; optionally linked to one of their chapters and posted in its forum. Consent to share the headline and portfolio (S16) with the people it reaches is required (FL7). Up to 5 open requests, 3 new a day. | V3 | Built |
| RF3 | Route to people at that company | At creation the request reaches members whose workplace is that company and who accept requests (any chapter), plus the chapter's lead and co-leads (or, with no chapter, the leads of the requester's chapters). The requester sees how many it reached, not who. Each person can take it on ("I'll refer"), say they cannot help, or forward it with a one-time invite link they send themselves; chapter members can also offer from the forum post ("I can refer"). | V3 | Built |
| RF4 | Lead finds a connector | When a request in their chapter reached nobody at the company, leads see it under "Needs a connector" and can create a one-time invite link (14 days). Whoever accepts it (signed in, principles accepted) is routed the request and joins the chapter. Bridge does not email non-members (ADR-024). | V3 | Built |
| RF5 | Referral outcome | Referred → interviewing → hired or not selected. A hire creates an outcome report (FL4) credited to the referrer. | V3 | Built |
| RF6 | Suggested referrers | For an open request with a chapter, its leads (and the chapter's facilitators) see up to 10 suggested members to ask, from the chapter and chapters sharing its domains, ranked by chapter, shared skills, past referrals, opportunity provider role and recent forum activity, each with plain reasons; never from workplaces, and never shown to the requester. "Ask" routes the request to that member (ADR-028). | V3 later | Built |

### Recognition (RC), version 3

| ID | Feature | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| RC1 | Points | Points, as rules in data (ADR-021, ADR-025): reply marked helpful 5, help request resolved 10 (to its assignee), referral made 10, hire through a referral 25, service delivered 5 (per completed enrolment, to each opportunity provider). Each earns once and is never taken back; nobody earns for their own post or request. Points from anonymous replies carry no chapter. Recognition only, no money value. A person sees only their own ledger. | V3 | Built |
| RC2 | Leaderboards | Per calendar month: a chapter's top 10 helpers, shown to its members and facilitators; and a public ranking of active chapters by verified outcomes of their members, referrals made, help requests resolved and average hours from a help request to its triage. | V3 | Built |
| RC3 | Pay it forward from chapters | When a member's outcome is verified, their recognition page asks them to help in their chapter, add their workplace to become a referrer, or become an opportunity provider; "Not now" hides it for that outcome. Delivers S14. | V3 | Built |

---

### Help assistant (HL), version 3

A help manual that answers like a chat, for anyone (signed in or not), built from the platform's own documentation and
its fictional sample data (ADR-030, ADR-031).

| ID | Feature | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| HL1 | Help drawer | A "Help" button on every page opens an expandable drawer on the right (full screen on phones): Ask and Browse, plain language, keyboard accessible, deep links (`?help=<topic>`). | V3 | Built |
| HL2 | Help knowledge base, always current | Generated from the source of truth: every feature in this file (area → feature), every flow (states and moves as leaves), the modules, roles and screens (ARCHITECTURE §7). Rebuilt by `pnpm build` / `pnpm deploy`; `pnpm verify` fails when it is stale, so every new or changed feature appears in Help automatically. Browse it as a tree down to the leaf. | V3 | Built |
| HL3 | Guided questions | Ready-made questions for every journey (job seeker, opportunity provider, facilitator, chapter member, lead), every area and every flow ("What happens after I apply?"). Generated from the knowledge base and answered from it, with no AI cost. | V3 | Built |
| HL4 | Sample-data showcase | Answers show live, read-only examples from the fictional sample data (a chapter, a help request, a referral, a playbook) with links, so the app can be understood without signing in. Only sample accounts' data is ever shown, never a real user's; anonymity rules still apply. Works with demo login switched off. **Sample data only inside Help (H7, ADR-031):** with `SAMPLE_DATA = "help-only"` (production since the launch) every live list, page, count, queue, the facilitator report and its pipeline badges, matching, referral routing and company suggestions leave out rows owned by sample accounts; Help still shows them, without links into the hidden pages. Nothing is deleted; `"visible"` shows them again. | V3 | Built |
| HL5 | Ask in your own words | Natural-language questions: semantic search over the knowledge base and sample examples (OpenRouter embeddings), then a short, grounded answer by `openai/gpt-4o-mini` that cites the topics it used. Repeated questions come from a cache; daily limits per person and overall keep the cost to cents; without a key or over the budget it falls back to keyword search. | V3 | Built |
| HL6 | Help usage | Count questions, cache hits and tokens per day (no question text kept beyond the cache) so the owner can see what Help costs. Built: daily counts in the database. Not yet: a screen for the owner. | V3 later | Partial |

## Flows (FL1–FL8)

The single implementation is `packages/shared/src/flows.ts`. The API refuses any move not listed here, for any actor
not listed here (`POST /api/flows/:flow/:id/transition`). Both UIs show only the buttons `nextStates()` returns.

### FL1 Offer: a provider's raw offer, curated by an Admin

Initial state: `draft`. An Admin's service builder (A3) moves `in_design → converted`.

<!-- flow:offer -->
| From | To | Actors |
| --- | --- | --- |
| draft | submitted | provider |
| submitted | under_review | admin |
| under_review | in_design | admin |
| under_review | declined | admin |
| in_design | converted | admin |
| in_design | declined | admin |

### FL2 Service: a curated listing from draft to archive

Initial state: `draft`. Publishing requires the provider's approval first (P5 → A6). A published service stays open and
keeps taking job seekers; each batch (FL5) has its own in progress and completed (ADR-036). Facilitators can pause new
applications (`enrollment_closed`), reopen, or retire it (`archived`). `in_delivery` and `completed` remain only for
services that reached them before ADR-036. A **one-time** service (ADR-037) closes to new applications when its batch
or project starts and moves to `completed` when it completes (`enrollment_closed → completed`, done automatically).

<!-- flow:service -->
| From | To | Actors |
| --- | --- | --- |
| draft | pending_approval | admin |
| pending_approval | draft | provider, admin |
| pending_approval | approved | provider |
| approved | published | admin |
| published | enrollment_closed | admin |
| enrollment_closed | published | admin |
| published | archived | admin |
| enrollment_closed | archived | admin |
| enrollment_closed | completed | admin, provider |
| in_delivery | published | admin |
| in_delivery | completed | admin, provider |
| completed | archived | admin |

### FL3 Enrollment: a seeker's enrollment in, or application to, a service

Initial state: `applied` when the seeker enrolls. When an Admin recommends a service (A9), the enrollment starts at
`recommended`. Accepting is refused when seats are full; the Admin waitlists instead.

<!-- flow:enrollment -->
| From | To | Actors |
| --- | --- | --- |
| recommended | applied | seeker |
| applied | accepted | admin, provider |
| applied | waitlisted | admin |
| applied | rejected | admin, provider |
| waitlisted | accepted | admin |
| accepted | in_progress | admin, provider |
| accepted | dropped | seeker, admin |
| in_progress | completed | admin, provider |
| in_progress | dropped | seeker, admin |

### FL4 Outcome: a reported result, verified by an Admin

Initial state: `reported` (S13).

<!-- flow:outcome -->
| From | To | Actors |
| --- | --- | --- |
| reported | verified | admin |
| reported | rejected | admin |

### FL5 Delivery: a training batch or a project to execute

Initial state: `planned`, created when a facilitator or a provider of the service forms it from the people waiting
(A19, P16). Offerings run as batches, company listings as projects. A service runs many batches, one after another,
and stays open meanwhile (ADR-036). Starting a batch starts its accepted members (FL3 `accepted → in_progress`);
completing it completes those in progress; cancelling it returns members who had not started to the queue. An
offering's seats are its batch size (a batch holds at most that many); a listing's seats are its positions. Opportunity
providers delivering the service can start and complete it; only facilitators cancel.

<!-- flow:delivery -->
| From | To | Actors |
| --- | --- | --- |
| planned | in_progress | admin, provider |
| planned | cancelled | admin |
| in_progress | completed | admin, provider |
| in_progress | cancelled | admin |

### FL6 Chapter: a domain community, proposed by a member and approved by a facilitator (v3)

Initial state: `proposed` (CH4). Approval makes the proposer the chapter lead. Actors are entity-relative (ADR-019):
`author` = the proposer, `lead` = a lead or co-lead of the chapter, `admin` = a facilitator of its industry (an
all-industry grant for cross-industry chapters).

<!-- flow:chapter -->
| From | To | Actors |
| --- | --- | --- |
| proposed | active | admin |
| proposed | declined | admin |
| proposed | withdrawn | author |
| active | paused | admin, lead |
| paused | active | admin |
| active | archived | admin |
| paused | archived | admin |

### FL8 Help request: a `help` post, triaged by the chapter team (v3)

Initial state: `open`, when a member posts a help request (CH8). The move to `triaged` carries a problem type and a
lead or co-lead to take it on, so it uses `POST /api/posts/:id/triage`; every other move uses the generic transition
endpoint (ADR-023). Actors: `author` = who posted it, `lead` = a lead or co-lead of the chapter, `panel` = its triage
panel, `admin` = a facilitator of the chapter.

<!-- flow:help -->
| From | To | Actors |
| --- | --- | --- |
| open | triaged | lead, panel, admin |
| open | resolved | author |
| open | closed | author, lead, admin |
| triaged | resolved | author, lead |
| triaged | closed | author, lead, admin |
| resolved | open | author |

### FL7 Referral request: from an open request to hired or closed (v3)

Initial state: `open`, when a member asks (RF2). Actors (ADR-024): `author` = the requester, `lead` = a lead or
co-lead of the request's chapter, `referrer` = while `open`, anyone it reached who has not declined; from `claimed`
on, only the person who took it on. Claiming records the referrer; letting it go clears it. `hired` creates an FL4
outcome (`reported`) for the requester, crediting the referrer (RF5).

<!-- flow:referral -->
| From | To | Actors |
| --- | --- | --- |
| open | claimed | referrer |
| open | closed | author, lead |
| claimed | open | referrer |
| claimed | referred | referrer |
| claimed | closed | author |
| referred | interviewing | author, referrer |
| referred | not_selected | author, referrer |
| interviewing | hired | author |
| interviewing | not_selected | author, referrer |

### Planned flows (version 3, ADR-019)

All three are now in `flows.ts`, each with its `<!-- flow:… -->` marker above, so `check:trace` holds them to the code. New actors, worked out per entity: `author`, `lead` (lead or co-lead of
the entity's chapter), `panel` (its triage panel), `referrer` (a member the request was routed to, or who took it on).

| ID | Flow | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| FL6 | Chapter | A proposed chapter, approved by a facilitator, then active, paused or archived. Now in `flows.ts`: see the table above. | V3 | Built |
| FL7 | Referral request | From open request to hired or closed. Now in `flows.ts`: see the table above. | V3 | Built |
| FL8 | Help request | A help-request post from open to resolved. Now in `flows.ts`: see the table above. | V3 | Built |

---

## Sample data

Nine seed files, loaded in order by `pnpm db:seed:local`, hold the sample marketplace (packs 4–9 are v3). All people and companies are fictional; person names
are Muslim names.
- `apps/api/seed/seed.sql`: core marketplace (classic IT, Civil and Manufacturing pilots).
- `apps/api/seed/seed-2-scenarios.sql`: GenAI training and app builds, Embedded / IoT, Cybersecurity, and QA
  Guardrails (testing LLM apps).
- `apps/api/seed/seed-3-flowchart.sql`: the flowchart structure: costs on offerings, companies on listings, two
  franchises, long-term needs, portfolios, 13 training batches and projects with milestone timelines. Additive, so it
  can be loaded on top of packs 1 and 2 (`pnpm --filter @bridge/api db:seed3:remote`).
- `apps/api/seed/seed-4-chapters.sql` (v3): 7 active chapters (All IT, with Java, Embedded & IoT, QA & Testing and
  Cybersecurity inside it; AI and HR & Career Transitions across industries), 2 proposals waiting for review
  (Software Sales, Civil Site Engineers), 39 memberships with leads, co-leads and panel, services listed per chapter.
  Additive (`db:seed4:remote`).
- `apps/api/seed/seed-5-forum.sql` (v3): 9 forum posts in the AI, Java and Embedded chapters (one anonymous help
  request, referral requests, a story, honest and dishonest promotions), 8 replies, 6 of them suggesting a service,
  and 2 open reports on the "guaranteed placement" post. Additive (`db:seed5:remote`).
- `apps/api/seed/seed-6-help.sql` (v3): help requests in every FL8 state: the AI chapter has two open, one triaged to
  a co-lead and one resolved; the Java help request is triaged to its lead. Additive (`db:seed6:remote`).
- `apps/api/seed/seed-7-referrals.sql` (v3): 5 fictional companies, 6 private workplaces (one with requests switched
  off) and 5 referral requests: open with employees reached, claimed, interviewing, not selected, and one at a company
  where nobody is on Bridge (needs a connector). Additive (`db:seed7:remote`).
- `apps/api/seed/seed-8-recognition.sql` (v3): points for the events already in packs 1–7 (helpful replies, a
  resolved help request, referrals made, services delivered), verification records for this month's verified outcomes
  and one dismissed pay-it-forward prompt. Additive (`db:seed8:remote`).
- `apps/api/seed/seed-9-playbooks.sql` (v3): the Java chapter's own playbook (four steps, two with services) and two
  help requests pointed at playbook steps; other chapters show the default. Additive (`db:seed9:remote`).

| What | Count |
| --- | --- |
| Industries / domains / skills / role profiles | 3 / 18 / 64 / 22 |
| Users (providers / seekers / admins) | 41 (18 / 20 / 3; two providers are also seekers) |
| Offers (every FL1 state; 26 offerings, 16 company listings incl. 3 franchises) | 42 |
| Services (published, pending approval) | 29 (27, 2) |
| Enrollments (every FL3 state) | 32 |
| Training batches / projects (every FL5 state except cancelled) | 13 (10 batches, 3 projects), 46 milestones |
| Job seeker needs (short term, long term) / portfolio items | 22, 7 / 11 |
| Outcomes (reported, verified, rejected) | 10 |

**Scenarios covered**

| Scenario | Providers | Seekers | Services |
| --- | --- | --- | --- |
| GenAI training | Zainab Hashmi | Asma Javed, Zoya Kazmi, Sana Mirza | LLM Foundations and Prompt Engineering; RAG Apps in Python |
| GenAI app build | Omar Abdullah, Hamza Siddiqui (Qalam AI Labs) | Bilal Chaudhry, Ibrahim Lodhi | 8-week build programme, 1:1 code reviews, GenAI App Developer roles, RAG chatbot gig |
| QA guardrails | Rukhsar Begum | Mehwish Akhtar, Kamran Baig | Testing LLM Apps: Evals and Guardrails; AI Red-Teaming Lab; guardrail test-suite gig |
| Embedded / IoT | Yusuf Patel, Nadia Karim | Faisal Nadeem, Huda Saleem | Embedded C + RTOS; Embedded Linux (pending approval); IoT soil-sensor firmware gig |
| Cybersecurity | Salman Rizvi, Safeer Cyber Defense | Samina Qadri, Talha Usmani | Cloud Security Engineer Path; AppSec for Developers and Testers; AppSec/SOC roles; pentest gig |
| Classic IT, Civil, Manufacturing | Mariam Iqbal, Danish Khan, Sohail Ahmed, Lubna Haddad, Kashif Raza, Hina Farooqui, Tariq Hussain, Amina Shaikh | Rizwan Khan, Arif Mansuri, Fatima Sheikh, Junaid Malik, Nida Ansari, Waqar Ali, Rashid Pathan, Shabana Yusuf, Adil Rahman | QA to SDET Track, Data Analyst Switch, AWS bootcamp, BIM, automation technician roles |

**Signing in as a sample account:** click it on the Sign in page. While demo login (T6) is on, which is the current
setting locally and in production, you are signed in straight away with no code. With demo login off, the code is
shown on screen locally and emailed to the `DEMO_INBOX` secret in production. `super@bridge.example` always needs a code.

| Email | Who |
| --- | --- |
| `admin@bridge.example` | Ayesha Siddiqui, facilitator (IT) |
| `pilots@bridge.example` | Imran Qureshi, facilitator (Civil and Manufacturing) |
| `super@bridge.example` | Super Admin |
| `bilal.chaudhry@example.com` | GenAI app-build seeker |
| `mehwish.akhtar@example.com` | QA-guardrails seeker |
| `rukhsar.begum@example.com` | QA-guardrails provider (also a seeker) |
| `yusuf.patel@example.com` | Embedded provider with a service awaiting approval |
| `rizwan.khan@example.com` | Classic QA-to-SDET job seeker, in a running batch, with a portfolio and both needs |
| `junaid.malik@example.com` | Job seeker launching a GenAI training-centre franchise (planned project) |
| `hamza.siddiqui@example.com` | Opportunity provider with company listings: jobs, a paid gig and a franchise (Qalam AI Labs); co-lead of Java, proposer of Software Sales |
| `zainab.hashmi@example.com` | Lead of the AI chapter (sees members and roles) |

## Changelog

| Date | Change |
| --- | --- |
| 2026-12-24 | Recurring or one-time services (ADR-037, migration 0013 `services.runs`): one-time services fill, take one batch or project, close when it starts and complete with it (FL2 `enrollment_closed → completed`). |
| 2026-12-24 | Services stay open; batches carry in progress and completed (ADR-036): FL2 loses `published/enrollment_closed → in_delivery` and gains reopen and archive; FL5 moves its members; offering seats are the batch size; P16 Built (providers form batches). |
| 2026-12-24 | A3: an offer is converted only by Build service (which creates the service); the bare "Converted" status button is gone and the API refuses it. End-to-end smoke suite for the whole offering-to-batch path. |
| 2026-12-23 | Simple site structure (group review, ADR-035, V3.F F3): U7, U8, U9, S18, S19 Built; migration 0012 (`contact_messages`). |
| 2026-12-23 | Terminology (group review, ADR-034, V3.F F2): Donor → Opportunity provider, Recipient → Job seeker (or learner); landing and onboarding choices "I can help" / "I need help". Labels only: role codes, routes and data unchanged. |
| 2026-12-23 | A21 Built (People directory); A7 triage includes anyone with needs or an open application. Group website feedback recorded as plan phase V3.F (not built). |
| 2026-12-23 | **Launch.** H7 built: sample data only inside Help (`SAMPLE_DATA`, ADR-031, ADR-032); A20 Built (platform team: super admins appoint super admins and facilitators); T6 demo login off in production. |
| 2026-11-28 | Help assistant built: HL1–HL5 Built, HL6 Partial (ADR-030, ADR-031, migration 0011). Owner decision: once real users arrive, sample data is shown only inside Help (task H7). |
| 2026-11-28 | Planned the help assistant: HL1–HL6 (ADR-030, ADR-031). CH11 digest released to production (`e623ca3`). |
| 2026-11-28 | CH11 Built: weekly lead digest by Cron Trigger (ADR-029, migration 0010). RF6 released to production (`e6cf585`). GitHub pushes now over SSH. |
| 2026-11-28 | RF6 Built: suggested referrers for chapter leads with one-click ask (ADR-028). CH12 playbook released to production (`b931026`). Email (N1) live in production through the Bridge Gmail. |
| 2026-11-28 | CH12 Built: job-search playbook per chapter with a default, edited by the chapter team, linked from help requests (ADR-027, migration 0009). Sample pack 9. CH13 suspensions released to production (`7e57538`). |
| 2026-11-28 | CH13 Built: facilitators suspend members from writing in chapter forums (ADR-026, migration 0008). The smoke runner now stops loudly if the sample data cannot be reloaded. |
| 2026-11-28 | v3 released to production (`version3_chapters@b4ca341`, migrations 0003–0007, sample packs 4–8). |
| 2026-11-28 | New Bridge logo from the owner (U1): full logo on Sign in (with a dark-mode variant), the card as the header mark and favicon. Production release checklist for v3 (DEPLOYMENT.md B13). |
| 2026-11-28 | Version 3 build, part 6: CH10 Built (chapter tags in the service builder and on the service page for facilitators, catalogue filter by chapter). Completes V3.2. |
| 2026-11-28 | Version 3 build, part 5, recognition (ADR-025): new `recognition` module; RC1–RC3 Built, S14 Partial (via RC3); CH6 gains "mark helpful". Docs audited for drift (ARCHITECTURE layout, flow engine and §15 now describe what was built); API smoke suites committed under `scripts/smoke/` (`pnpm smoke`). Sample pack 8. |
| 2026-11-28 | Version 3 build, part 4, referrals (ADR-024): new `referrals` module; RF1–RF5 Built, FL7 in code with the `referrer` actor. Forwarding uses one-time links the member sends; Bridge emails no non-member. Sample pack 7. |
| 2026-11-28 | Version 3 build, part 3, help requests (ADR-023): FL8 in code with the new `panel` actor, CH8 Built (triage with problem type and assignee, resolve, reopen, close), CH11 Partial (help desk for the chapter team; digest and connector queue later). Sample pack 6. |
| 2026-11-28 | Version 3 build, part 2, the chapter forum (ADR-022): CH6, CH7 and CH9 Built, CH13 Partial (suspending users still to come). The forum is members-only; anonymous authors are visible to the chapter team and facilitators; promotions are limited to one a week. Sample pack 5. |
| 2026-11-28 | Version 3 build, part 1: PL1 Built (build stamp; v2 verified on a v3 database), PL2 Partial (registry, `/api/meta`, web nav), CH1–CH5 Built, CH10 Partial, FL6 in code with the new `author` and `lead` actors. CH3 refined from the meeting summary: lead contact always visible to members. Sample pack 4. |
| 2026-11-28 | Version 3 planning (chapters discussion; ADR-016 to ADR-021): added principle 6, chapter roles, PL1–PL2 (version branches on one Worker, module registry), CH1–CH14 (chapters, forum, anonymous posts, help triage, leads), RF1–RF6 (referrals), RC1–RC3 (recognition), planned flows FL6–FL8. CM2 dropped, superseded by CH6. v2 kept as branch `version2_donor_recipient` / tag `v2.0-donor-recipient`. |
| 2026-11-25 | Aligned to the agreed marketplace flowchart (ADR-015): Donor / Recipient / Facilitator naming; added P14 (offerings with cost), P15 (company listings incl. franchises), S16 (portfolio), S17 (short- and long-term needs, new "start a business" goal), A19 (finalize into training batches and projects), U6 (flowchart-led navigation), flow FL5. S2 and S8 updated. |
| 2026-11-20 | Added U3 (dark mode), U4 (showcase motion, interactive cards, live stats, tracks), U5 (command palette); A17 gains the workflow-pipeline view. |
| 2026-11-20 | Added T6: temporary one-click demo login for sample accounts, on locally and in production. |
| 2026-11-20 | Sample data pack 2 (GenAI, Embedded, Cybersecurity, QA guardrails); all sample person names changed to Muslim names; N1 gains a Gmail SMTP driver and demo-inbox routing for sample accounts. |
| 2026-11-20 | Added U2: theme colours from the partner palette (logo not used). |
| 2026-11-20 | Created from the Claude Doc. Added stable IDs, flow tables (FL1–FL4, with `draft` offers and an explicit `approved` service state), U1 Confluence-style design, and statuses after the first build. |
