/**
 * Batches and projects (A19, P16, FL5; ADR-036). A service stays open; accepted job seekers wait in its queue, and a
 * facilitator of its industry or one of its providers forms batches from that queue, one after another. An
 * offering's seats are the batch size; a listing's seats are its positions.
 *
 * @feature A19 P16 FL5
 */
import { DELIVERY_FLOW, deliveryKindFor, runsOf, type ServiceRuns, type ServiceType } from '@bridge/shared';
import type { Env, SessionUser } from '../env';
import { HttpError, hasRole, newId } from './http';
import { isServiceProvider } from './repo';

interface ServiceRow {
  id: string;
  industry_id: string;
  service_type: ServiceType;
  status: string;
  seats: number | null;
  runs: ServiceRuns | null;
}

/** A facilitator of the service's industry, or one of its providers. */
export async function canRunBatches(env: Env, user: SessionUser, service: { id: string; industry_id: string }): Promise<boolean> {
  return hasRole(user, 'admin', service.industry_id) || (await isServiceProvider(env, service.id, user.id));
}

async function serviceRow(env: Env, id: string): Promise<ServiceRow> {
  const s = await env.DB.prepare('SELECT id, industry_id, service_type, status, seats, runs FROM services WHERE id = ?').bind(id).first<ServiceRow>();
  if (!s) throw new HttpError(404, 'not_found', 'Service not found');
  return s;
}

/** The delivery, checked: the caller may run it and it is still open. */
export async function deliveryForRun(env: Env, user: SessionUser, id: string) {
  const d = await env.DB.prepare('SELECT id, service_id, industry_id, status FROM deliveries WHERE id = ?')
    .bind(id)
    .first<{ id: string; service_id: string; industry_id: string; status: string }>();
  if (!d) throw new HttpError(404, 'not_found', 'Batch or project not found');
  if (!(await canRunBatches(env, user, { id: d.service_id, industry_id: d.industry_id }))) {
    throw new HttpError(403, 'forbidden', "Only the service's facilitators and providers can change this batch or project");
  }
  if (d.status === 'completed' || d.status === 'cancelled') throw new HttpError(409, 'closed', `This batch or project is ${d.status}`);
  return d;
}

/**
 * Places accepted (or started), unplaced enrollments of the service into the delivery. An offering's batch holds at
 * most `seats` people (its batch size); the rest wait for the next batch.
 */
export async function placeEnrollments(env: Env, deliveryId: string, service: ServiceRow, enrollmentIds: string[]) {
  if (enrollmentIds.length === 0) return;
  // ADR-036/037: a recurring service's seats are the batch size. (A one-time service's seats are its total places,
  // already enforced when people are accepted.)
  if (service.seats !== null && runsOf({ serviceType: service.service_type, runs: service.runs }) === 'recurring') {
    const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM enrollments WHERE delivery_id = ?').bind(deliveryId).first<{ n: number }>();
    const room = service.seats - (r?.n ?? 0);
    if (enrollmentIds.length > room) {
      throw new HttpError(409, 'batch_full', `A batch holds up to ${service.seats} people (${Math.max(0, room)} places left). Form another batch for the others.`);
    }
  }
  const marks = enrollmentIds.map(() => '?').join(',');
  const res = await env.DB.prepare(
    `UPDATE enrollments SET delivery_id = ?, updated_at = datetime('now')
      WHERE id IN (${marks}) AND service_id = ? AND delivery_id IS NULL AND status IN ('accepted','in_progress')`,
  )
    .bind(deliveryId, ...enrollmentIds, service.id)
    .run();
  if (res.meta.changes !== enrollmentIds.length) {
    throw new HttpError(409, 'not_placeable', 'Some job seekers are not accepted for this service, or are already in a batch or project');
  }
}

/** A19/P16: a new batch (offering) or project (listing) with its timeline and first members. */
export interface NewDelivery {
  serviceId: string;
  title: string;
  startsOn: string;
  endsOn: string;
  notes?: string | null;
  milestones: { title: string; dueOn: string }[];
  enrollmentIds: string[];
}

export async function createDelivery(env: Env, user: SessionUser, input: NewDelivery) {
  const sv = await serviceRow(env, input.serviceId);
  if (!(await canRunBatches(env, user, sv))) throw new HttpError(403, 'forbidden', "Only the service's facilitators and providers can form a batch or project");
  if (!['published', 'enrollment_closed', 'in_delivery'].includes(sv.status)) {
    throw new HttpError(409, 'not_live', 'Only a published service can run a batch or project');
  }
  // ADR-037: a one-time service runs once: one batch or project (a cancelled one does not count).
  if (runsOf({ serviceType: sv.service_type, runs: sv.runs }) === 'one_time') {
    const other = await env.DB.prepare("SELECT 1 FROM deliveries WHERE service_id = ? AND status != 'cancelled'").bind(sv.id).first();
    if (other) throw new HttpError(409, 'one_time', 'This is a one-time service: it already has its batch or project. Add people to that one.');
  }
  const id = newId('dl');
  const db = env.DB;
  await db.batch([
    db.prepare(
      `INSERT INTO deliveries (id, service_id, industry_id, kind, title, starts_on, ends_on, notes, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, sv.id, sv.industry_id, deliveryKindFor(sv.service_type), input.title, input.startsOn, input.endsOn,
      input.notes ?? null, DELIVERY_FLOW.initial, user.id),
    ...input.milestones.map((m, i) =>
      db.prepare('INSERT INTO delivery_milestones (id, delivery_id, title, due_on, position) VALUES (?, ?, ?, ?, ?)').bind(newId('ms'), id, m.title, m.dueOn, i),
    ),
    db.prepare('INSERT INTO audit_log (actor_id, flow, entity_id, from_state, to_state) VALUES (?, ?, ?, NULL, ?)').bind(user.id, DELIVERY_FLOW.id, id, DELIVERY_FLOW.initial),
  ]);
  try {
    await placeEnrollments(env, id, sv, input.enrollmentIds);
  } catch (err) {
    // Keep the create atomic from the caller's point of view: no empty batch left behind.
    await db.batch([
      db.prepare('DELETE FROM delivery_milestones WHERE delivery_id = ?').bind(id),
      db.prepare('UPDATE enrollments SET delivery_id = NULL WHERE delivery_id = ?').bind(id),
      db.prepare('DELETE FROM deliveries WHERE id = ?').bind(id),
      db.prepare("DELETE FROM audit_log WHERE flow = 'delivery' AND entity_id = ?").bind(id),
    ]);
    throw err;
  }
  return id;
}

/** A19/P16: add more people from the queue to a planned or running batch. */
export async function addMembers(env: Env, user: SessionUser, deliveryId: string, enrollmentIds: string[]) {
  const d = await deliveryForRun(env, user, deliveryId);
  await placeEnrollments(env, deliveryId, await serviceRow(env, d.service_id), enrollmentIds);
}
