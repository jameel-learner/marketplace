/**
 * Training batches and projects to execute, as seen by the people in them (A19, FL5):
 * recipients see the batches and projects they were finalized into; donors see the
 * ones for services they deliver (with member names) and can tick off milestones.
 * Status moves go through POST /api/flows/delivery/:id/transition.
 *
 * P16 (ADR-036): the providers of a service see its applications and the people waiting for a batch, and form
 * batches themselves (facilitators can too, here or in the console).
 *
 * @feature A19 FL5 S8 P8 P16
 */
import { Hono } from 'hono';
import { DeliveryMembersSchema, DeliverySchema } from '@bridge/shared';
import type { AppEnv } from '../env';
import { addMembers, createDelivery } from '../lib/batches';
import { HttpError, body, hasRole, requireUser } from '../lib/http';
import { ENROLLMENT_SELECT, getDelivery, isServiceProvider, loadDeliveries, mapEnrollment } from '../lib/repo';

export const deliveries = new Hono<AppEnv>();

deliveries.get('/mine', async (c) => {
  const user = requireUser(c);
  const { results } = await c.env.DB.prepare('SELECT service_id FROM service_providers WHERE user_id = ?')
    .bind(user.id)
    .all<{ service_id: string }>();
  const delivering = new Set(results.map((r) => r.service_id));
  const list = await loadDeliveries(
    c.env,
    `d.id IN (SELECT delivery_id FROM enrollments WHERE seeker_id = ? AND delivery_id IS NOT NULL)
      OR d.service_id IN (SELECT service_id FROM service_providers WHERE user_id = ?)`,
    [user.id, user.id],
    // Recipients see how many people share their batch, never their names (dignity and privacy).
    (r) => delivering.has(String(r.service_id)),
  );
  return c.json({ deliveries: list });
});

/** Tick a timeline step done (or undo it). Facilitators of the industry and the delivering donors only. */
deliveries.post('/:id/milestones/:mid/toggle', async (c) => {
  const user = requireUser(c);
  const id = c.req.param('id');
  const d = await c.env.DB.prepare('SELECT service_id, industry_id, status FROM deliveries WHERE id = ?')
    .bind(id)
    .first<{ service_id: string; industry_id: string; status: string }>();
  if (!d) throw new HttpError(404, 'not_found', 'Batch or project not found');
  const isAdmin = hasRole(user, 'admin', d.industry_id);
  if (!isAdmin && !(await isServiceProvider(c.env, d.service_id, user.id))) {
    throw new HttpError(403, 'forbidden', 'Only its facilitators and opportunity providers can update this timeline');
  }
  if (d.status === 'completed' || d.status === 'cancelled') {
    throw new HttpError(409, 'closed', `This ${d.status} timeline can no longer change`);
  }
  const res = await c.env.DB.prepare(
    `UPDATE delivery_milestones SET done_at = CASE WHEN done_at IS NULL THEN datetime('now') ELSE NULL END
      WHERE id = ? AND delivery_id = ?`,
  )
    .bind(c.req.param('mid'), id)
    .run();
  if (res.meta.changes !== 1) throw new HttpError(404, 'not_found', 'Milestone not found');
  return c.json({ delivery: await getDelivery(c.env, id, true) });
});

/**
 * P16: for the services I deliver, applications to decide (applied, waitlisted) and accepted people not yet in a
 * batch or project (the queue for the next one). Names are shown so the provider can accept and place people.
 */
deliveries.get('/queue', async (c) => {
  const user = requireUser(c);
  const { results } = await c.env.DB.prepare(
    `${ENROLLMENT_SELECT}
      WHERE e.service_id IN (SELECT service_id FROM service_providers WHERE user_id = ?)
        AND (e.status IN ('applied','waitlisted') OR (e.status = 'accepted' AND e.delivery_id IS NULL))
      ORDER BY e.updated_at LIMIT 200`,
  )
    .bind(user.id)
    .all<Record<string, unknown>>();
  return c.json({ enrollments: results.map(mapEnrollment) });
});

/** A19/P16: form a batch or project (a facilitator of the industry, or a provider of the service). */
deliveries.post('/', async (c) => {
  const id = await createDelivery(c.env, requireUser(c), await body(c, DeliverySchema));
  return c.json({ delivery: await getDelivery(c.env, id, true) }, 201);
});

/** A19/P16: add people from the queue to a planned or running batch or project. */
deliveries.post('/:id/members', async (c) => {
  const id = c.req.param('id');
  const { enrollmentIds } = await body(c, DeliveryMembersSchema);
  await addMembers(c.env, requireUser(c), id, enrollmentIds);
  return c.json({ delivery: await getDelivery(c.env, id, true) });
});
