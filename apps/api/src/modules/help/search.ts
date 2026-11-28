/**
 * Help retrieval (HL5, ADR-030): keyword search over the generated topics, and semantic search with the topic vectors
 * built at build time plus a query embedding from OpenRouter. Both return topic ids, best first.
 *
 * @feature HL5
 */
import type { HelpTopic } from '@bridge/shared';
import type { Env } from '../../env';
import { HELP_INDEX } from '../../generated/help-index';
import { HELP_VECTORS } from '../../generated/help-vectors';

export const OPENROUTER = 'https://openrouter.ai/api/v1';
export const helpModel = (env: Env) => env.HELP_MODEL ?? 'openai/gpt-4o-mini';
export const embedModel = (env: Env) => env.HELP_EMBED_MODEL ?? HELP_VECTORS.model;
/** The OpenRouter key without the stray spaces, newlines or quotes a pasted secret can carry. */
export const openrouterKey = (env: Env) => (env.OPENROUTER_API_KEY ?? '').trim().replace(/^["']|["']$/g, '').trim();
/** Headers for every OpenRouter call. */
export const openrouterHeaders = (env: Env) => ({
  Authorization: `Bearer ${openrouterKey(env)}`,
  'Content-Type': 'application/json',
  'X-Title': 'Bridge Help',
  ...(env.APP_URL ? { 'HTTP-Referer': env.APP_URL } : {}),
});
/** An error that carries the start of OpenRouter's reply (never the key) so the Worker log says why. */
export const openrouterError = async (what: string, res: Response, env?: Env) => {
  const body = (await res.text().catch(() => '')).replace(/s+/g, ' ').slice(0, 200);
  return new Error(`${what} ${res.status}: ${body}${env && res.status < 500 ? ` (key ${keyShape(env)})` : ''}`);
};
/** Describes the key without revealing it, to diagnose a mis-pasted secret. */
export const keyShape = (env: Env) => {
  const k = openrouterKey(env);
  return `length ${k.length}, ${k.startsWith('sk-or-') ? 'starts sk-or-' : 'does NOT start sk-or-'}${/s/.test(k) ? ', has spaces or line breaks' : ''}${/[^!-~]/.test(k) ? ', has unusual characters' : ''}`;
};

type Topic = HelpTopic & { vector?: string };
const topics = Object.values(HELP_INDEX.topics) as Topic[];

const STOP = new Set('a an the and or of to in on for is are be i me my how what when where who why do does can with it this that you your about which there from'.split(' '));
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w));
const KIND_WEIGHT: Record<string, number> = { journey: 1.2, feature: 1.1, flow: 1.1, area: 1, overview: 1, showcase: 1, state: 0.8 };

/** Simple scored keyword search (title 3, keyword 2, text 1 per matching word), with a light boost for usable features. */
export function keywordSearch(query: string, limit = 6): { id: string; score: number }[] {
  const q = [...new Set(words(query))];
  if (q.length === 0) return [];
  const scored = topics.map((t) => {
    const title = new Set(words(t.title));
    const keys = new Set(t.keywords.map((k) => k.toLowerCase()));
    const text = words(t.text);
    let score = 0;
    for (const w of q) {
      if (title.has(w)) score += 3;
      if (keys.has(w)) score += 2;
      score += Math.min(text.filter((x) => x === w || (w.length > 4 && x.startsWith(w.slice(0, -1)))).length, 3);
    }
    score *= KIND_WEIGHT[t.kind] ?? 1;
    if (t.status === 'Planned') score *= 0.6;
    return { id: t.id, score };
  });
  return scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
}

let decoded: Map<string, Int8Array> | null = null;
function vectors(): Map<string, Int8Array> {
  if (decoded) return decoded;
  decoded = new Map();
  for (const t of topics) {
    const b64 = t.vector ? HELP_VECTORS.items[t.vector] : undefined;
    if (!b64) continue;
    const bin = atob(b64);
    const v = new Int8Array(bin.length);
    for (let i = 0; i < bin.length; i++) v[i] = (bin.charCodeAt(i) << 24) >> 24;
    decoded.set(t.id, v);
  }
  return decoded;
}

export const hasVectors = () => vectors().size > 0;

/** Embeds the question with OpenRouter (same model and size as the topic vectors), normalised. */
export async function embedQuestion(env: Env, question: string): Promise<{ vector: number[]; tokens: number }> {
  const res = await fetch(`${OPENROUTER}/embeddings`, {
    method: 'POST',
    headers: openrouterHeaders(env),
    body: JSON.stringify({ model: embedModel(env), input: question, dimensions: HELP_VECTORS.dims }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw await openrouterError('embeddings', res, env);
  const json = (await res.json()) as { data: { embedding: number[] }[]; usage?: { prompt_tokens?: number } };
  const v = json.data[0]!.embedding;
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return { vector: v.map((x) => x / norm), tokens: json.usage?.prompt_tokens ?? 0 };
}

/** Hybrid ranking: cosine similarity (int8 topic vectors) blended with the keyword score. */
export function semanticSearch(question: string, qv: number[], limit = 6): { id: string; score: number }[] {
  const kw = new Map(keywordSearch(question, 40).map((k) => [k.id, k.score]));
  const maxKw = Math.max(1, ...kw.values());
  const out: { id: string; score: number }[] = [];
  for (const [id, v] of vectors()) {
    let dot = 0;
    for (let i = 0; i < v.length; i++) dot += v[i]! * (qv[i] ?? 0);
    const cos = dot / 127;
    const t = HELP_INDEX.topics[id]!;
    const score = (0.75 * cos + 0.25 * ((kw.get(id) ?? 0) / maxKw)) * (t.status === 'Planned' ? 0.85 : 1);
    out.push({ id, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}
