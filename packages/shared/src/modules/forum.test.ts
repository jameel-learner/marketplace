/** Chapter forum: cursor encoding, input schemas (ADR-022) and FL8 help rules (ADR-023). @feature CH6 CH7 CH8 CH9 CH13 FL8 */
import { describe, expect, it } from 'vitest';
import { HELP_FLOW, canTransition, nextStates } from '../flows';
import { RESERVED_CHAPTER_SLUGS } from './chapters';
import { MODULE_REGISTRY } from './index';
import {
  ModerateSchema,
  NewPostSchema,
  NewReplySchema,
  POST_KINDS,
  PROBLEM_TYPES,
  ReportSchema,
  SuspendSchema,
  TriageSchema,
  decodeCursor,
  encodeCursor,
} from './forum';

describe('help requests (CH8, FL8)', () => {
  it('triage is for the panel, leads and facilitators; the author resolves and reopens', () => {
    expect(nextStates(HELP_FLOW, 'open', 'panel')).toEqual(['triaged']);
    expect(nextStates(HELP_FLOW, 'open', 'author')).toEqual(['resolved', 'closed']);
    expect(canTransition(HELP_FLOW, 'triaged', 'resolved', 'panel')).toBe(false);
    expect(canTransition(HELP_FLOW, 'triaged', 'resolved', 'lead')).toBe(true);
    expect(nextStates(HELP_FLOW, 'resolved', 'author')).toEqual(['open']);
    expect(nextStates(HELP_FLOW, 'closed', 'admin')).toEqual([]);
  });
  it('triage input needs a known problem type and an assignee', () => {
    expect(TriageSchema.parse({ problemType: 'skill_gap', assigneeId: 'pr-011' }).note).toBeNull();
    expect(TriageSchema.safeParse({ problemType: 'feelings', assigneeId: 'pr-011' }).success).toBe(false);
    expect(TriageSchema.safeParse({ problemType: 'other' }).success).toBe(false);
    expect(PROBLEM_TYPES).toHaveLength(5);
  });
});

describe('forum suspensions (CH13, ADR-026)', () => {
  it('needs a known reason; days are 1-365 or null (until lifted); one chapter by default', () => {
    const s = SuspendSchema.parse({ userId: 'sk-102', reason: 'spam' });
    expect(s).toMatchObject({ days: null, allChapters: false, hideContent: false, note: null });
    expect(SuspendSchema.safeParse({ userId: 'sk-102', reason: 'rude' }).success).toBe(false);
    expect(SuspendSchema.safeParse({ userId: 'sk-102', reason: 'spam', days: 0 }).success).toBe(false);
    expect(SuspendSchema.safeParse({ userId: 'sk-102', reason: 'spam', days: 366 }).success).toBe(false);
  });
});

describe('feed cursor (CH6)', () => {
  it('round-trips (last_activity_at, id)', () => {
    const c = encodeCursor('2026-11-28 08:20:00', 'po-ai-03');
    expect(c).not.toMatch(/[=]/);
    expect(decodeCursor(c)).toEqual(['2026-11-28 08:20:00', 'po-ai-03']);
  });
  it('rejects junk instead of throwing', () => {
    expect(decodeCursor(null)).toBeNull();
    expect(decodeCursor('%%%')).toBeNull();
    expect(decodeCursor(btoa('{"a":1}'))).toBeNull();
    expect(decodeCursor(btoa('[1,2]'))).toBeNull();
  });
});

describe('forum schemas', () => {
  it('posts: known kinds, trimmed lengths, anonymous off by default', () => {
    const p = NewPostSchema.parse({ kind: 'help', title: '  Where do I start?  ', body: 'Two years out of work, need a plan.' });
    expect(p.title).toBe('Where do I start?');
    expect(p.anonymous).toBe(false);
    expect(NewPostSchema.safeParse({ kind: 'ad', title: 'Hello there', body: 'Some long enough body' }).success).toBe(false);
    expect(NewPostSchema.safeParse({ kind: 'story', title: 'Hi', body: 'Some long enough body' }).success).toBe(false);
    expect(POST_KINDS).toContain('promotion');
  });
  it('replies: optional suggested service (CH9)', () => {
    expect(NewReplySchema.parse({ body: 'Try this' }).serviceId).toBeNull();
    expect(NewReplySchema.parse({ body: 'Try this', serviceId: 'sv-212', anonymous: true })).toMatchObject({ serviceId: 'sv-212', anonymous: true });
  });
  it('reports and moderation take only known values (CH13)', () => {
    expect(ReportSchema.safeParse({ reason: 'exploitation' }).success).toBe(true);
    expect(ReportSchema.safeParse({ reason: 'dislike' }).success).toBe(false);
    expect(ModerateSchema.safeParse({ action: 'delete' }).success).toBe(false);
  });
  it('the forum path word cannot be a chapter slug, and the module lists forum features', () => {
    expect(RESERVED_CHAPTER_SLUGS).toContain('posts');
    expect(MODULE_REGISTRY.find((m) => m.id === 'chapters')?.features).toEqual(expect.arrayContaining(['CH6', 'CH7', 'CH9', 'CH13']));
  });
});
