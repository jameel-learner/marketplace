# API smoke suites (v3)

End-to-end checks of the v3 modules against a **local** Worker with the fictional sample data. They are the evidence
behind the "N checks passed" lines in `docs/IMPLEMENTATION_PLAN.md` (session log).

```bash
pnpm dev          # terminal 1: Worker + web on http://127.0.0.1:8787
pnpm smoke        # terminal 2: every suite, reloading sample data before each
pnpm smoke forum  # one suite
SMOKE_PORT=8790 pnpm smoke   # against a Worker on another port
```

`pnpm smoke` **wipes the local database** before each suite and reseeds packs 1–9 at the end. Never run it against
production.

| Suite | Checks | Covers |
| --- | --- | --- |
| `chapters.mjs` | 59 | CH1–CH5, CH10, FL6: privacy of contact and member lists, roles, principles gate, join / leave, auto-join, proposals, review scoping, FL6 moves, service tags and the catalogue filter |
| `forum.mjs` | 86 | CH6, CH7, CH9, CH13: members-only access, anonymity per viewer, paging, limits, suggested services and apply, reports, moderation, paused chapters, suspensions |
| `help.mjs` | 49 | CH8, CH11, CH12, FL8: help desk, actors, triage and re-assign, resolve / reopen / close, playbook read / edit / reset and links from triage |
| `referrals.mjs` | 68 | RF1–RF6, FL7: suggested referrers and asks, workplace privacy, who sees what, routing, limits, claim to hire (outcome), decline, volunteer, connector, invite links |
| `recognition.mjs` | 35 | RC1–RC3: ledger, members-only and public boards, helpful replies, awards on flow moves, pay it forward |
| `digest.mjs` | 13 | CH11: settings, preview numbers and text, opt-out, test email (not sent locally), not-a-lead (the scheduled run is checked by hand: DEPLOYMENT.md / ARCHITECTURE scheduled work) |
| `assistant.mjs` | 34 | HL1–HL5: knowledge base served, every feature and workflow step reachable, links, journeys, every example kind, anonymity and no names in examples, a real account's post never shown, keyword search, free-text answers (cache when AI is on) |
| `team.mjs` | 20 | A20: who may manage the team, grant by email (any case), unknown email, sample accounts refused, facilitator per industry, grants and removals work on the next request, no self-removal, the last real super admin stays |
| `people.mjs` | 13 | A21, A7: who sees the directory, not-onboarded people, a donor-only account that still has needs, submitted offerings counted as waiting, chapters, industry scope for facilitators, triage includes anyone with needs, their matches open |
| `site.mjs` | 12 | U7–U9, S18–S19: Services lists offerings and Opportunities listings (together everything), mentors without contact details and with the industry filter, contact needs consent and length, daily limit per sender |
| `match.mjs` | 50 | The whole path as three people: provider offering (draft, submit), facilitator review and Build service (a bare "converted" is refused), approval and publishing, learner need and matches, recommend, apply, accept; the provider forms the batch; starting and completing the batch moves its learners; the service stays published; more learners join, batch size enforced, a second batch, cancelling returns people to the queue; pause and reopen applications (ADR-036); a one-time workshop: fills at its places, one batch only, closes when it starts and completes with it (ADR-037) |
| `samples.mjs` | 22 | H7 (manual): live lists, pages, counts, queues, the facilitator report, the People tab, the mentor directory, boards and company suggestions without sample data; Help examples without links; a hidden chapter's name stays taken. Needs a Worker with `SAMPLE_DATA=help-only` (DEPLOYMENT.md B7b) |
| `v2-on-v3.mjs` | 12 | PL1: a v2 Worker on the v3 database (manual; needs a v2 checkout on :8788, see DEPLOYMENT.md B12) |

Expected counts assume the sample data as committed. `recognition.mjs` compares points with the value before each
action, so it passes in any month.
