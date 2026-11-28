/**
 * Module registry (ADR-017). Each v3 capability is a module that the Worker can switch on
 * with the comma-separated `MODULES` var; `GET /api/meta` tells clients which are on, and
 * web and mobile build their navigation from that answer.
 *
 * Adding a module: add an entry here, a `<id>.ts` next to this file, a migration, an API
 * folder `apps/api/src/modules/<id>/`, web pages under `apps/web/src/modules/<id>/`, and its
 * feature-ID prefix in docs/FEATURES.md and scripts/check-traceability.mjs.
 *
 * @feature PL2
 */

/** Product version reported by /api/meta. v2 = donor / recipient / facilitator; v3 = chapters. */
export const APP_VERSION = '3.0.0-alpha';

export interface ModuleDef {
  id: string;
  title: string;
  /** Feature IDs delivered by this module (docs/FEATURES.md). */
  features: readonly string[];
  /** Other modules that must also be on. */
  dependsOn: readonly string[];
  /** Web navigation entries shown when the module is on. */
  nav: readonly { to: string; label: string }[];
}

export const MODULE_REGISTRY = [
  {
    id: 'chapters',
    title: 'Chapters',
    features: ['CH1', 'CH2', 'CH3', 'CH4', 'CH5', 'CH6', 'CH7', 'CH8', 'CH9', 'CH10', 'CH11', 'CH12', 'CH13'],
    dependsOn: [],
    nav: [{ to: '/chapters', label: 'Chapters' }],
  },
  {
    id: 'referrals',
    title: 'Referrals',
    features: ['RF1', 'RF2', 'RF3', 'RF4', 'RF5', 'RF6'],
    dependsOn: ['chapters'],
    nav: [{ to: '/referrals', label: 'Referrals' }],
  },
  {
    id: 'recognition',
    title: 'Recognition',
    features: ['RC1', 'RC2', 'RC3'],
    dependsOn: ['chapters'],
    nav: [{ to: '/recognition', label: 'Recognition' }],
  },
  {
    id: 'help',
    title: 'Help',
    features: ['HL1', 'HL2', 'HL3', 'HL4', 'HL5'],
    dependsOn: [],
    nav: [],
  },
] as const satisfies readonly ModuleDef[];

export type ModuleId = (typeof MODULE_REGISTRY)[number]['id'];

/**
 * Parses the `MODULES` var ("chapters,referrals") into known, enabled module ids.
 * Unknown ids are ignored; a module whose dependency is off is treated as off.
 */
export function parseModules(value: string | undefined | null): ModuleId[] {
  const asked = new Set((value ?? '').split(',').map((s) => s.trim()).filter(Boolean));
  const known = MODULE_REGISTRY.filter((m) => asked.has(m.id));
  const on = new Set<string>(known.map((m) => m.id));
  return known.filter((m) => m.dependsOn.every((d) => on.has(d))).map((m) => m.id);
}

/** GET /api/meta response. */
export interface AppMeta {
  version: string;
  env: string;
  /** Git branch and commit stamped at deploy time (PL1); null in local dev. */
  branch: string | null;
  commit: string | null;
  modules: ModuleId[];
}

export * from './chapters';
export * from './forum';
export * from './playbook';
export * from './digest';
export * from './help';
export * from './referrals';
export * from './recognition';
