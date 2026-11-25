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

- **Donors** (service providers, volunteers): give **offerings** (training modules, mentoring, workshops, with their
  cost) and **company listings** (job opportunities, paid gigs, franchises).
- **Recipients** (service seekers): job seekers, upskillers, cross-domain switchers, freelancers and would-be business
  owners. Each keeps personal details, a portfolio, and short-term and long-term needs.
- **Facilitators** (admins, coordinators): shape donor offers into published services, match donors and recipients, and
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
| Donor | `provider` | `/donor` |
| Recipient | `seeker` | `/recipient` |
| Facilitator | `admin` (scoped per industry) | `/facilitate` |

Role codes keep their original names so flows, audit history and sessions stay valid (ADR-015). Old URLs
(`/provider`, `/journey`, `/admin`) redirect.

**Principles:**
1. Curated, not open listing.
2. Outcome-first: placements, completed upskilling and gig income count, sign-ups do not.
3. Pay it forward.
4. Industry-agnostic core: IT launches first, and the rest is configuration.
5. Dignity and privacy.

## 2. Roles

| Role | Sub-types | Notes |
| --- | --- | --- |
| Donor (Service Provider) | Trainer / Mentor, Job Provider, Freelance Work Provider, Franchisor, Career Coach | Self-serve role ("I am a donor") |
| Recipient (Service Seeker) | Job Seeker, Upskiller, Cross-domain Switcher, Freelancer, Would-be business owner | Self-serve role ("I am a recipient"); a user may be both |
| Facilitator (Admin) | Coordinator (scoped to one or more industries) | Granted by a Super Admin |
| Super Admin | Platform owner | Configures industries, manages admins |

## 3. Features

### Donor / Service Provider (P)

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
| P14 | Offerings with cost | Donor page "Offerings" box: training modules, mentoring, workshops, programmes, coaching and mock interviews, each with a cost model (free, fee, stipend) and the amount or terms. | MVP | Built |
| P15 | Company listings | Donor page "Company listings" box: job opportunities, paid gigs and **franchises**, with the company (defaults to the donor's organisation) and pay or investment (salaried, paid gig, franchise investment). | MVP | Built |

### Recipient / Service Seeker (S)

| ID | Feature | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| S1 | Registration | Email OTP sign-in, onboarding (name, industry, roles). | MVP | Built |
| S2 | Situation intake | Goal (job, upskill, switch, freelance, start a business), target role, skill gaps, urgency, mode, availability, level. One intake per horizon (S17). Web built; mobile intake pending. | MVP | Built |
| S3 | Skill self-assessment | Rate skills against the taxonomy; optional quizzes. | Phase 2 | Planned |
| S4 | Gap analysis | Profile vs target role profile, missing skills ranked by demand. | Phase 2 | Planned |
| S5 | Browse and search services | Filter by industry, type, skill, mode and text. Web and mobile. | MVP | Built |
| S6 | Personalised recommendations | Ranked matches with reasons (M1/M3), plus Admin recommendations. | MVP | Built |
| S7 | Enroll or apply | One action to enroll or apply; accepting an Admin recommendation moves it to "applied". | MVP | Built |
| S8 | Recipient page | Personal details, portfolio (S16), needs (S17), matches, my batches and projects with timelines (A19), my services with status, outcomes. Web; mobile shows needs, matches, batches, services and outcomes. | MVP | Built |
| S9 | Learning participation | Join sessions, materials, assignments, attendance. | MVP | Planned |
| S10 | Portfolio and certificates | Auto-collected certificates, projects and gigs into a shareable profile. | Phase 2 | Planned |
| S11 | Talk to a Coordinator | Request a 1:1; chat thread with the Admin. | MVP | Planned |
| S12 | Peer circles | Cohort groups for accountability. | Phase 2 | Planned |
| S13 | Outcome reporting | "I got hired / completed a gig / got certified" (FL4). | MVP | Built |
| S14 | Become a provider | Placed seekers invited to give back (pay-it-forward). | Phase 2 | Planned |
| S15 | Privacy controls | Hide layoff status, anonymous browsing, data export and delete. | MVP | Planned |
| S16 | Portfolio | Recipient page "Portfolio": projects, certificates, work samples, publications and links (up to 30). Donors will see it on shortlists (A10). Auto-collection stays in S10. | MVP | Built |
| S17 | Short-term and long-term needs | One active need per horizon. Matching ranks against both; each match says which need it serves best. Triage uses the short-term need. | MVP | Built |

### Facilitator / Admin (A)

| ID | Feature | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| A1 | Offer inbox | Submitted offers scoped to the admin's industries, filter by state. | MVP | Built |
| A2 | Provider vetting | Move offers through review (FL1). Later: identity checks, intro call, trust score. | MVP | Partial |
| A3 | Service builder | Turn an in-design offer into a draft service; the offer becomes "converted". | MVP | Built |
| A4 | Bundle into programs | Combine services into a learning track. | Phase 2 | Planned |
| A5 | Demand-informed design | Show unmet needs while designing services. | Phase 2 | Planned |
| A6 | Approval and publish | Send for provider approval, publish (FL2). Later: scheduled publish, featuring. | MVP | Partial |
| A7 | Seeker triage queue | Seekers sorted by urgency, then active enrollments. | MVP | Built |
| A8 | Seeker 360 view | Need, matches and history in one place. Later: notes, communication log. | MVP | Partial |
| A9 | Matching board | Ranked services per seeker with reasons; one-click recommend with a note. | MVP | Built |
| A10 | Shortlisting for providers | Send a curated shortlist to job and gig providers. | MVP | Planned |
| A11 | Enrollment management | Accept, waitlist, reject, start, complete (FL3); seat limits enforced on accept. | MVP | Built |
| A12 | Journey plans | Multi-step plan per seeker with target dates. | Phase 2 | Planned |
| A13 | Delivery tracker | Live services, attendance, drop-off and no-show alerts. | MVP | Planned |
| A14 | Outcome verification | Verify or reject reported outcomes (FL4). | MVP | Built |
| A15 | Communications | Templated email; later SMS and WhatsApp, bulk by segment. | MVP | Planned |
| A16 | Moderation | Reports, suspensions, rating review. | MVP | Planned |
| A17 | Reports | KPI tiles plus a live workflow-pipeline view (count per state for FL1–FL4, drawn from `flows.ts`). Later: funnel over time, time-to-outcome, unmet demand. | MVP | Partial |
| A18 | Configuration (Super Admin) | Industries, domains, skills, role profiles, service types, weights. Seeded as data now; admin UI later. | MVP | Partial |
| A19 | Finalize into training batches and projects | "Ready to finalize" queue of accepted recipients not yet placed, grouped by service. Offerings become **training batches**, company listings become **projects to execute**; each has start and end dates and a milestone timeline (FL5). Facilitators and the delivering donors tick milestones; recipients see their own batch without other members' names. | MVP | Built |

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
| T6 | Demo login for sample accounts (temporary) | While `DEMO_LOGIN = "on"`, clicking a sample account (`SEED_EMAIL_DOMAINS`) signs in with no code, so each dashboard can be explored. Refused for real addresses and super admins; every use is written to `audit_log`. Remove when the sign-in module is reworked with final SMTP details. | MVP | Built |
| N1 | Transactional email | Driver abstraction: Gmail SMTP (App Password, sent over Cloudflare TCP sockets) or Resend. OTP emails today. Sample-account codes are routed to a demo inbox (`DEMO_INBOX`) so the owner can sign in as any seed account. | MVP | Partial |
| N2 | Notification matrix | Status changes, recommendations, reminders, nudges, outcome check-ins. | Phase 2 | Planned |
| CM1 | Survival Stories feed | Stories from providers and placed seekers. | Phase 2 | Planned |
| CM2 | Ask-a-Practitioner forum | Moderated Q&A by domain. | Phase 2 | Planned |
| CM3 | Events | Webinars, AMAs, job fairs. | Phase 3 | Planned |
| CM4 | Cohort circles | Private groups per cohort. | Phase 2 | Planned |
| K1 | Outcome KPIs | Placement rate, time to outcome, completion, freelance earnings, supply health, pay-it-forward rate, NPS. | Phase 2 | Planned |

### UI / UX (U)

| ID | Feature | Description | Phase | Status |
| --- | --- | --- | --- | --- |
| U1 | Confluence-style design language | Web: top bar, collapsible left "space" sidebar with page tree, breadcrumbs, page title with byline, uppercase status lozenges, info panels, blue brand on neutral surfaces. Mobile: same tokens, breadcrumb overlines, lozenges. Bridge keeps its own name and logo, with no Atlassian marks. | MVP | Built |
| U2 | Partner colour flavour | Theme colours come from the partner (MFIRD) palette: ocean blue `#0273BE` brand, sun gold `#E8BD51` and sunset `#C58540` accents, cream `#FDF6CC` highlight. The partner logo itself is **not** used anywhere. | MVP | Built |
| U3 | Light / dark mode | Every colour is a light/dark token pair; toggle in the top bar; follows the OS until the user picks, then remembers it; no flash on load. Dark values are their own validated steps, not an inversion. | MVP | Built |
| U4 | Showcase motion and interactive UI | Animated gradient hero with live count-up stats (public `/api/stats`); track tiles; cards that lift with a cursor-following spotlight; per-type identity hue and icon (validated categorical palette, always shown with its label); seat progress bars; animated fit-score rings; staggered entrances, page transitions and shimmer skeletons. All motion is off under "reduce motion". | MVP | Built |
| U5 | Command palette | Ctrl/⌘+K: role-aware pages, tracks and live service search, fully keyboard-driven. | MVP | Built |
| U6 | Flowchart-led navigation | Landing page asks "Who are you?" (donor or recipient) and carries the choice through sign-in and onboarding; "How Bridge works" draws the flowchart with live counts; Donor, Recipient and Facilitator pages replace Provide, My journey and Coordinate. | MVP | Built |

---

## Flows (FL1–FL5)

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

Initial state: `draft`. Publishing requires the provider's approval first (P5 → A6).

<!-- flow:service -->
| From | To | Actors |
| --- | --- | --- |
| draft | pending_approval | admin |
| pending_approval | draft | provider, admin |
| pending_approval | approved | provider |
| approved | published | admin |
| published | enrollment_closed | admin |
| published | in_delivery | admin, provider |
| enrollment_closed | in_delivery | admin, provider |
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

Initial state: `planned`, created when a facilitator finalizes matches (A19). Offerings run as batches, company
listings as projects. Donors delivering the service can start and complete it; only facilitators cancel.

<!-- flow:delivery -->
| From | To | Actors |
| --- | --- | --- |
| planned | in_progress | admin, provider |
| planned | cancelled | admin |
| in_progress | completed | admin, provider |
| in_progress | cancelled | admin |

---

## Sample data

Three seed files, loaded in order, hold the sample marketplace. All people and companies are fictional; person names
are Muslim names.
- `apps/api/seed/seed.sql`: core marketplace (classic IT, Civil and Manufacturing pilots).
- `apps/api/seed/seed-2-scenarios.sql`: GenAI training and app builds, Embedded / IoT, Cybersecurity, and QA
  Guardrails (testing LLM apps).
- `apps/api/seed/seed-3-flowchart.sql`: the flowchart structure: costs on offerings, companies on listings, two
  franchises, long-term needs, portfolios, 13 training batches and projects with milestone timelines. Additive, so it
  can be loaded on top of packs 1 and 2 (`pnpm --filter @bridge/api db:seed3:remote`).

| What | Count |
| --- | --- |
| Industries / domains / skills / role profiles | 3 / 18 / 64 / 22 |
| Users (providers / seekers / admins) | 41 (18 / 20 / 3; two providers are also seekers) |
| Offers (every FL1 state; 26 offerings, 16 company listings incl. 3 franchises) | 42 |
| Services (published, pending approval) | 29 (27, 2) |
| Enrollments (every FL3 state) | 32 |
| Training batches / projects (every FL5 state except cancelled) | 13 (10 batches, 3 projects), 46 milestones |
| Recipient needs (short term, long term) / portfolio items | 22, 7 / 11 |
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
| `rizwan.khan@example.com` | Classic QA-to-SDET recipient, in a running batch, with a portfolio and both needs |
| `junaid.malik@example.com` | Recipient launching a GenAI training-centre franchise (planned project) |
| `hamza.siddiqui@example.com` | Donor with company listings: jobs, a paid gig and a franchise (Qalam AI Labs) |

## Changelog

| Date | Change |
| --- | --- |
| 2026-11-25 | Aligned to the agreed marketplace flowchart (ADR-015): Donor / Recipient / Facilitator naming; added P14 (offerings with cost), P15 (company listings incl. franchises), S16 (portfolio), S17 (short- and long-term needs, new "start a business" goal), A19 (finalize into training batches and projects), U6 (flowchart-led navigation), flow FL5. S2 and S8 updated. |
| 2026-11-20 | Added U3 (dark mode), U4 (showcase motion, interactive cards, live stats, tracks), U5 (command palette); A17 gains the workflow-pipeline view. |
| 2026-11-20 | Added T6: temporary one-click demo login for sample accounts, on locally and in production. |
| 2026-11-20 | Sample data pack 2 (GenAI, Embedded, Cybersecurity, QA guardrails); all sample person names changed to Muslim names; N1 gains a Gmail SMTP driver and demo-inbox routing for sample accounts. |
| 2026-11-20 | Added U2: theme colours from the partner palette (logo not used). |
| 2026-11-20 | Created from the Claude Doc. Added stable IDs, flow tables (FL1–FL4, with `draft` offers and an explicit `approved` service state), U1 Confluence-style design, and statuses after the first build. |
