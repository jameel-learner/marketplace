/** v3 platform and chapters: module switches, slugs, schemas and the FL6 rules. @feature PL2 CH4 CH5 CH10 FL6 */
import { describe, expect, it } from 'vitest';
import { CHAPTER_FLOW, canTransition, nextStates } from '../flows';
import { MODULE_REGISTRY, parseModules } from './index';
import { ChapterContactSchema, ChapterProposalSchema, RESERVED_CHAPTER_SLUGS, ServiceChapterTagsSchema, chapterSlug } from './chapters';

describe('module registry (PL2)', () => {
  it('parses the MODULES var, ignoring unknown ids and blanks', () => {
    expect(parseModules('chapters')).toEqual(['chapters']);
    expect(parseModules(' chapters , nope,,')).toEqual(['chapters']);
    expect(parseModules('')).toEqual([]);
    expect(parseModules(undefined)).toEqual([]);
  });

  it('every module dependency names a registered module', () => {
    const ids = new Set<string>(MODULE_REGISTRY.map((m) => m.id));
    for (const m of MODULE_REGISTRY) for (const d of m.dependsOn) expect(ids.has(d), `${m.id} -> ${d}`).toBe(true);
  });
});

describe('chapters (CH4, CH5)', () => {
  it('makes URL-safe slugs', () => {
    expect(chapterSlug('Embedded & IoT')).toBe('embedded-iot');
    expect(chapterSlug('  .NET  ')).toBe('net');
    expect(chapterSlug('HR & Career Transitions')).toBe('hr-career-transitions');
  });

  it('reserved path words are not valid slugs of real names', () => {
    for (const w of RESERVED_CHAPTER_SLUGS) expect(chapterSlug(w)).toBe(w);
  });

  it('a proposal needs the principles version and sensible text', () => {
    const base = { name: 'Radiology', description: 'Radiographers affected by automation.', reason: 'Twelve years in radiology.' };
    expect(ChapterProposalSchema.safeParse(base).success).toBe(false);
    const ok = ChapterProposalSchema.safeParse({ ...base, acceptPrinciplesVersion: 1 });
    expect(ok.success).toBe(true);
    expect(ok.data?.industryId).toBeNull();
    expect(ok.data?.domainIds).toEqual([]);
  });

  it('accepts real WhatsApp numbers only', () => {
    expect(ChapterContactSchema.safeParse({ whatsapp: '+91 90000 00113' }).success).toBe(true);
    expect(ChapterContactSchema.safeParse({ whatsapp: 'call me' }).success).toBe(false);
    expect(ChapterContactSchema.parse({}).isPublic).toBe(false);
  });
});

describe('FL6 chapter flow', () => {
  it('only facilitators approve, decline, reopen and archive', () => {
    expect(canTransition(CHAPTER_FLOW, 'proposed', 'active', 'admin')).toBe(true);
    expect(canTransition(CHAPTER_FLOW, 'proposed', 'active', 'author')).toBe(false);
    expect(canTransition(CHAPTER_FLOW, 'proposed', 'active', 'lead')).toBe(false);
    expect(canTransition(CHAPTER_FLOW, 'paused', 'active', 'lead')).toBe(false);
    expect(canTransition(CHAPTER_FLOW, 'active', 'archived', 'lead')).toBe(false);
  });

  it('the proposer can withdraw; the lead can pause', () => {
    expect(nextStates(CHAPTER_FLOW, 'proposed', 'author')).toEqual(['withdrawn']);
    expect(nextStates(CHAPTER_FLOW, 'active', 'lead')).toEqual(['paused']);
    expect(nextStates(CHAPTER_FLOW, 'declined', 'admin')).toEqual([]);
  });
});

describe('services in chapters (CH10)', () => {
  it('takes up to 20 chapter ids, and the path word cannot be a chapter slug', () => {
    expect(ServiceChapterTagsSchema.parse({ chapterIds: [] }).chapterIds).toEqual([]);
    expect(ServiceChapterTagsSchema.safeParse({ chapterIds: Array.from({ length: 21 }, (_, i) => `ch-${i}`) }).success).toBe(false);
    expect(RESERVED_CHAPTER_SLUGS).toContain('service-tags');
  });
});
