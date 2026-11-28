/** Chapter forum: cursor encoding and input schemas (ADR-022). @feature CH6 CH7 CH9 CH13 */
import { describe, expect, it } from 'vitest';
import { RESERVED_CHAPTER_SLUGS } from './chapters';
import { MODULE_REGISTRY } from './index';
import { ModerateSchema, NewPostSchema, NewReplySchema, POST_KINDS, ReportSchema, decodeCursor, encodeCursor } from './forum';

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
