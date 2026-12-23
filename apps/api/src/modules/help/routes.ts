/**
 * Help module routes, mounted at /api/help (ADR-030). Open to everyone, signed in or not.
 *   GET  /index              the generated knowledge base (topics, guided questions)
 *   GET  /showcase/:kind     live sample-data examples (sample accounts only, ADR-031)
 *   GET  /search?q=          keyword search (no AI)
 *   POST /ask                free-text question: cache -> limits -> semantic search -> gpt-4o-mini -> cache
 *
 * @feature HL1 HL2 HL3 HL4 HL5 HL6
 */
import { Hono } from 'hono';
import { AskSchema, HELP_LIMITS, type HelpAnswer, type HelpIndex, type ShowcaseKind } from '@bridge/shared';
import type { AppEnv, Env } from '../../env';
import { HttpError, body } from '../../lib/http';
import { samplesHidden } from '../../lib/samples';
import { HELP_INDEX, HELP_SOURCE } from '../../generated/help-index';
import { OPENROUTER, embedQuestion, hasVectors, helpModel, keywordSearch, openrouterError, openrouterHeaders, openrouterKey, semanticSearch } from './search';
import { showcase, showcaseText } from './showcase';

export const help = new Hono<AppEnv>();

const KINDS: ShowcaseKind[] = ['chapters', 'posts', 'help', 'services', 'referrals', 'playbook', 'recognition'];
const aiOn = (env: Env) => !!openrouterKey(env);

// The index is static per deploy: build it once per isolate, without the vector hashes.
const publicIndex: (Omit<HelpIndex, 'aiEnabled'> | undefined)[] = [];
/** The index without vectors; with samples hidden (H7) also without links into sample records. */
function indexBody(hideSampleLinks: boolean) {
  const k = hideSampleLinks ? 1 : 0;
  if (!publicIndex[k]) {
    const topics = Object.fromEntries(Object.entries(HELP_INDEX.topics).map(([id, t]) => {
      const { vector: _vector, ...rest } = t;
      return [id, hideSampleLinks ? { ...rest, links: rest.links.filter((l) => !('sample' in l && l.sample)) } : rest];
    }));
    publicIndex[k] = { version: HELP_SOURCE.sourceHash, root: HELP_INDEX.root, starters: HELP_INDEX.starters, topics };
  }
  return publicIndex[k]!;
}

help.get('/index', (c) => {
  c.header('Cache-Control', 'public, max-age=300');
  return c.json({ ...indexBody(samplesHidden(c.env)), aiEnabled: aiOn(c.env) } satisfies HelpIndex);
});

help.get('/showcase/:kind', async (c) => {
  const kind = c.req.param('kind') as ShowcaseKind;
  if (!KINDS.includes(kind)) throw new HttpError(404, 'not_found', 'Unknown example');
  c.header('Cache-Control', 'public, max-age=120');
  const items = await showcase(c.env, kind);
  // H7: sample records are not open on live pages, so their examples carry no links.
  return c.json({ items: samplesHidden(c.env) ? items.map((i) => ({ ...i, link: null })) : items });
});

help.get('/search', (c) => {
  const q = (c.req.query('q') ?? '').slice(0, HELP_LIMITS.questionMax);
  const topics = keywordSearch(q, 10).map((r) => ({ id: r.id, title: HELP_INDEX.topics[r.id]!.title }));
  return c.json({ topics });
});

// ── Free-text answers (HL5) ─────────────────────────────────────────────────

const today = () => new Date().toISOString().slice(0, 10);
const normalise = (q: string) => q.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
async function sha(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Who is asking, for limits: the user id, or a salted hash of the IP (no raw IP stored). */
async function asker(c: { env: Env; req: { header: (k: string) => string | undefined } }, userId: string | null) {
  if (userId) return { who: `u:${userId}`, cap: HELP_LIMITS.perUserDay };
  const ip = c.req.header('CF-Connecting-IP') ?? c.req.header('X-Forwarded-For') ?? 'local';
  return { who: `ip:${(await sha(`${c.env.OTP_PEPPER ?? 'bridge'}:${ip}`)).slice(0, 16)}`, cap: HELP_LIMITS.perVisitorDay };
}

async function usage(env: Env, day: string, who: string): Promise<number> {
  const r = await env.DB.prepare('SELECT answers FROM help_usage WHERE day = ? AND who = ?').bind(day, who).first<{ answers: number }>();
  return r?.answers ?? 0;
}

function count(env: Env, day: string, who: string, field: 'answers' | 'cached', tokensIn = 0, tokensOut = 0) {
  return env.DB.prepare(
    `INSERT INTO help_usage (day, who, ${field}, tokens_in, tokens_out) VALUES (?, ?, 1, ?, ?)
     ON CONFLICT(day, who) DO UPDATE SET ${field} = ${field} + 1, tokens_in = tokens_in + excluded.tokens_in, tokens_out = tokens_out + excluded.tokens_out`,
  ).bind(day, who, tokensIn, tokensOut);
}

/** Keyword answer: no AI, just the best topics with their first lines. */
function keywordAnswer(question: string, note: string, remaining: number | null): HelpAnswer {
  const hits = keywordSearch(question, 4);
  if (hits.length === 0) {
    return { answer: `${note}I could not find that in the help topics. Try Browse, or one of the suggested questions.`, topics: [], source: 'keywords', remainingToday: remaining };
  }
  const lines = hits.map((h) => {
    const t = HELP_INDEX.topics[h.id]!;
    return `- ${t.title}: ${t.text.split('\n')[0]!.slice(0, 180)} [#${t.id}]`;
  });
  return {
    answer: `${note}These help topics match your question best:\n${lines.join('\n')}`,
    topics: hits.map((h) => ({ id: h.id, title: HELP_INDEX.topics[h.id]!.title })),
    source: 'keywords',
    remainingToday: remaining,
  };
}

const SYSTEM = `You are Bridge Help, a friendly guide to the Bridge platform (a marketplace where people affected by job loss get help from volunteers, organised in chapters).
Answer the question using ONLY the help topics and examples given. Write for someone new: plain words, short sentences, under 150 words, a short list when there are steps.
After each fact, cite the topic it came from like [#topic-id], using the ids given. Say "coming later" for features marked Coming later.
If the topics do not answer the question, say so briefly and suggest the closest topic. Never invent features, prices, people or links.`;

help.post('/ask', async (c) => {
  const { question } = await body(c, AskSchema);
  const user = c.get('user');
  const day = today();
  const { who, cap } = await asker(c, user?.id ?? null);
  const key = await sha(`${normalise(question)}|${HELP_SOURCE.sourceHash}`);
  const env = c.env;

  // 1. Cache: free, and does not count against the limit.
  const cached = await env.DB.prepare('SELECT answer, topics FROM help_answers WHERE key = ?').bind(key).first<{ answer: string; topics: string }>();
  if (cached) {
    await env.DB.batch([env.DB.prepare('UPDATE help_answers SET hits = hits + 1 WHERE key = ?').bind(key), count(env, day, 'all', 'cached')]);
    const ids = JSON.parse(cached.topics) as string[];
    const used = aiOn(env) ? await usage(env, day, who) : 0;
    return c.json({
      answer: cached.answer,
      topics: ids.filter((id) => HELP_INDEX.topics[id]).map((id) => ({ id, title: HELP_INDEX.topics[id]!.title })),
      source: 'cache',
      remainingToday: aiOn(env) ? Math.max(0, cap - used) : null,
    } satisfies HelpAnswer);
  }

  // 2. Limits (per person, then overall), or no key: keyword answer.
  if (!aiOn(env)) return c.json(keywordAnswer(question, '', null));
  const [mine, all] = await Promise.all([usage(env, day, who), usage(env, day, 'all')]);
  const globalCap = Number(env.HELP_DAILY_LIMIT ?? HELP_LIMITS.globalDay);
  if (mine >= cap) return c.json(keywordAnswer(question, `You have used today's ${cap} written answers. `, 0));
  if (all >= globalCap) return c.json(keywordAnswer(question, 'Written answers are paused for today. ', Math.max(0, cap - mine)));

  try {
    // 3. Retrieval: semantic when topic vectors exist, otherwise keywords.
    let tokensIn = 0;
    let ranked = keywordSearch(question, HELP_LIMITS.contextTopics);
    if (hasVectors()) {
      // A failed embedding is not fatal: the answer is still written, from the keyword matches.
      try {
        const q = await embedQuestion(env, question);
        tokensIn += q.tokens;
        ranked = semanticSearch(question, q.vector, HELP_LIMITS.contextTopics);
      } catch (e) {
        console.error('help embed failed', e instanceof Error ? e.message : e);
      }
    }
    if (ranked.length === 0) return c.json(keywordAnswer(question, '', Math.max(0, cap - mine)));
    const picked = ranked.map((r) => HELP_INDEX.topics[r.id]!);
    const kinds = [...new Set(picked.map((t) => t.showcase).filter((k): k is ShowcaseKind => !!k))].slice(0, 2);
    const examples = await Promise.all(kinds.map(async (k) => showcaseText(k, await showcase(env, k))));
    const context = [
      ...picked.map((t) => `[#${t.id}] ${t.title}${t.status === 'Planned' ? ' (Coming later)' : ''}\n${t.text.slice(0, 700)}`),
      ...examples,
    ].join('\n\n');

    // 4. Answer.
    const res = await fetch(`${OPENROUTER}/chat/completions`, {
      method: 'POST',
      headers: openrouterHeaders(env),
      body: JSON.stringify({
        model: helpModel(env),
        temperature: 0.2,
        max_tokens: 350,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `Help topics:\n${context}\n\nQuestion: ${question}` },
        ],
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) throw await openrouterError('chat', res, env);
    const json = (await res.json()) as { choices: { message: { content: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    const answer = (json.choices[0]?.message.content ?? '').trim();
    if (!answer) throw new Error('empty answer');
    tokensIn += json.usage?.prompt_tokens ?? 0;
    const tokensOut = json.usage?.completion_tokens ?? 0;
    const cited = [...answer.matchAll(/\[#([a-z0-9-]+)\]/g)].map((m) => m[1]!).filter((id) => HELP_INDEX.topics[id]);
    const ids = [...new Set(cited.length ? cited : picked.slice(0, 3).map((t) => t.id))];

    // 5. Cache and count.
    await env.DB.batch([
      env.DB.prepare('INSERT OR IGNORE INTO help_answers (key, question, answer, topics) VALUES (?, ?, ?, ?)').bind(key, normalise(question).slice(0, 300), answer, JSON.stringify(ids)),
      count(env, day, who, 'answers'),
      count(env, day, 'all', 'answers', tokensIn, tokensOut),
    ]);
    return c.json({
      answer,
      topics: ids.map((id) => ({ id, title: HELP_INDEX.topics[id]!.title })),
      source: 'ai',
      remainingToday: Math.max(0, cap - mine - 1),
    } satisfies HelpAnswer);
  } catch (e) {
    console.error('help ask failed', e instanceof Error ? e.message : e);
    return c.json(keywordAnswer(question, '', Math.max(0, cap - mine)));
  }
});
