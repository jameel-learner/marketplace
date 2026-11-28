/**
 * Module switches (ADR-017) and the build stamp (ADR-016).
 * Module routers are always registered, but answer 404 unless the `MODULES` var lists them,
 * so switching a module off is a one-line change in wrangler.jsonc.
 *
 * @feature PL1 PL2
 */
import type { MiddlewareHandler } from 'hono';
import { APP_VERSION, parseModules, type AppMeta, type ModuleId } from '@bridge/shared';
import type { AppEnv, Env } from '../env';
import { HttpError } from './http';

export const enabledModules = (env: Env): ModuleId[] => parseModules(env.MODULES);

export function isModuleOn(env: Env, id: ModuleId): boolean {
  return enabledModules(env).includes(id);
}

/** Guards every route of a module: off means "no such route", exactly like a v2 Worker. */
export function requireModule(id: ModuleId): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (!isModuleOn(c.env, id)) throw new HttpError(404, 'not_found', 'No such API route');
    await next();
  };
}

export function buildStamp(env: Env): Pick<AppMeta, 'branch' | 'commit'> {
  return { branch: env.BUILD_BRANCH || null, commit: env.BUILD_COMMIT || null };
}

export function appMeta(env: Env): AppMeta {
  return { version: APP_VERSION, env: env.APP_ENV, ...buildStamp(env), modules: enabledModules(env) };
}
