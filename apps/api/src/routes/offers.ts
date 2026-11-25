/** Donor offerings and company listings, and the co-design thread. @feature P3 P4 P14 P15 */
import { Hono } from 'hono';
import { COST_MODELS_BY_FAMILY, COST_MODEL_LABELS, CommentSchema, OFFER_FLOW, OfferSchema, familyOf } from '@bridge/shared';
import type { AppEnv, Env, SessionUser } from '../env';
import { HttpError, body, hasRole, newId, requireRole, requireUser } from '../lib/http';
import { OFFER_SELECT, mapOffer } from '../lib/repo';

export const offers = new Hono<AppEnv>();

offers.get('/mine', async (c) => {
  const user = requireRole(c, 'provider');
  const { results } = await c.env.DB.prepare(`${OFFER_SELECT} WHERE o.provider_id = ? ORDER BY o.updated_at DESC`)
    .bind(user.id)
    .all();
  return c.json({ offers: results.map(mapOffer) });
});

/** P3: creates a draft (FL1 initial). Submit via POST /api/flows/offer/:id/transition {to:"submitted"}. */
offers.post('/', async (c) => {
  const user = requireRole(c, 'provider');
  const input = await body(c, OfferSchema);
  const profile = await c.env.DB.prepare('SELECT industry_id, organisation FROM profiles WHERE user_id = ?')
    .bind(user.id)
    .first<{ industry_id: string | null; organisation: string | null }>();
  if (!profile?.industry_id) throw new HttpError(409, 'onboarding_required', 'Finish onboarding first');
  // P14/P15: offerings are free, fee-based or pay a stipend; listings pay a salary or a gig fee, or need an investment.
  const family = familyOf(input.serviceType);
  if (!COST_MODELS_BY_FAMILY[family].includes(input.costModel)) {
    throw new HttpError(422, 'invalid', `costModel: "${COST_MODEL_LABELS[input.costModel]}" does not apply to this type`);
  }
  const company = family === 'listing' ? input.company || profile.organisation || null : null;
  const id = newId('of');
  await c.env.DB.prepare(
    `INSERT INTO offers (id, provider_id, industry_id, service_type, title, description, skills, capacity, mode, availability, cost_model, cost_note, company, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      user.id,
      profile.industry_id,
      input.serviceType,
      input.title,
      input.description,
      JSON.stringify(input.skillIds),
      input.capacity ?? null,
      input.mode,
      input.availability ?? null,
      input.costModel,
      input.costNote ?? null,
      company,
      OFFER_FLOW.initial,
    )
    .run();
  const row = await c.env.DB.prepare(`${OFFER_SELECT} WHERE o.id = ?`).bind(id).first();
  return c.json({ offer: mapOffer(row!) }, 201);
});

async function assertThreadAccess(env: Env, offerId: string, user: SessionUser) {
  const o = await env.DB.prepare('SELECT provider_id, industry_id FROM offers WHERE id = ?')
    .bind(offerId)
    .first<{ provider_id: string; industry_id: string }>();
  if (!o) throw new HttpError(404, 'not_found', 'Offer not found');
  if (o.provider_id !== user.id && !hasRole(user, 'admin', o.industry_id)) {
    throw new HttpError(403, 'forbidden', 'Only the provider and coordinators can see this thread');
  }
}

offers.get('/:id/comments', async (c) => {
  const user = requireUser(c);
  const offerId = c.req.param('id');
  await assertThreadAccess(c.env, offerId, user);
  const { results } = await c.env.DB.prepare(
    `SELECT oc.*, u.name AS author_name FROM offer_comments oc JOIN users u ON u.id = oc.author_id
      WHERE oc.offer_id = ? ORDER BY oc.created_at`,
  )
    .bind(offerId)
    .all<Record<string, string>>();
  return c.json({
    comments: results.map((r) => ({
      id: r.id,
      offerId: r.offer_id,
      authorId: r.author_id,
      authorName: r.author_name ?? null,
      body: r.body,
      createdAt: r.created_at,
    })),
  });
});

offers.post('/:id/comments', async (c) => {
  const user = requireUser(c);
  const offerId = c.req.param('id');
  await assertThreadAccess(c.env, offerId, user);
  const { body: text } = await body(c, CommentSchema);
  const id = newId('cm');
  await c.env.DB.prepare('INSERT INTO offer_comments (id, offer_id, author_id, body) VALUES (?, ?, ?, ?)')
    .bind(id, offerId, user.id, text)
    .run();
  return c.json(
    { comment: { id, offerId, authorId: user.id, authorName: user.name, body: text, createdAt: new Date().toISOString() } },
    201,
  );
});
