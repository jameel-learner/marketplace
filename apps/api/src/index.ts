/**
 * Bridge API Worker. Serves /api/* ; every other path is the web SPA, served
 * by Workers Static Assets without invoking this code (wrangler.jsonc).
 * Route map with feature IDs: docs/ARCHITECTURE.md.
 * v3 modules (ADR-017) are mounted below the core routes and guarded by `MODULES`.
 * @feature PL1 PL2
 */
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { getCookie } from 'hono/cookie';
import { SESSION_COOKIE } from '@bridge/shared';
import type { AppEnv, Env } from './env';
import { loadSession } from './lib/auth';
import { HttpError } from './lib/http';
import { appMeta, buildStamp, requireModule } from './lib/modules';
import { posts } from './modules/chapters/forum';
import { chapters } from './modules/chapters/routes';
import { runWeeklyDigest } from './modules/chapters/digest';
import { referrals } from './modules/referrals/routes';
import { recognition } from './modules/recognition/routes';
import { help } from './modules/help/routes';
import { contact } from './routes/contact';
import { admin } from './routes/admin';
import { auth } from './routes/auth';
import { catalogue } from './routes/catalogue';
import { deliveries } from './routes/deliveries';
import { flows } from './routes/flows';
import { me } from './routes/me';
import { offers } from './routes/offers';

const app = new Hono<AppEnv>().basePath('/api');

// Native mobile apps send no Origin and need no CORS; this is for Expo web / Vite on other ports.
app.use('*', async (c, next) => {
  const allowed = c.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
  return cors({
    origin: (origin) => (allowed.includes(origin) ? origin : null),
    credentials: true,
    allowHeaders: ['Content-Type', 'Authorization'],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })(c, next);
});

// Session: bearer token (mobile) or HttpOnly cookie (web).
app.use('*', async (c, next) => {
  const header = c.req.header('Authorization');
  const token = header?.startsWith('Bearer ') ? header.slice(7) : getCookie(c, SESSION_COOKIE);
  c.set('user', token ? await loadSession(c.env, token) : null);
  await next();
});

app.get('/health', (c) => c.json({ ok: true, env: c.env.APP_ENV, ...buildStamp(c.env) }));
app.get('/meta', (c) => c.json(appMeta(c.env)));
app.route('/auth', auth);
app.route('/me', me);
app.route('/', catalogue);
app.route('/offers', offers);
app.route('/flows', flows);
app.route('/deliveries', deliveries);
app.route('/admin', admin);

// v3 modules
app.use('/chapters/*', requireModule('chapters'));
app.use('/chapters', requireModule('chapters'));
app.route('/chapters', chapters);
app.use('/posts/*', requireModule('chapters'));
app.route('/posts', posts);
app.use('/referrals/*', requireModule('referrals'));
app.use('/referrals', requireModule('referrals'));
app.route('/referrals', referrals);
app.use('/recognition/*', requireModule('recognition'));
app.use('/recognition', requireModule('recognition'));
app.route('/recognition', recognition);
app.use('/help/*', requireModule('help'));
app.route('/help', help);
app.route('/contact', contact);

app.notFound((c) => c.json({ error: { code: 'not_found', message: 'No such API route' } }, 404));
app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: { code: err.code, message: err.message } }, err.status);
  console.error(err);
  return c.json({ error: { code: 'internal', message: 'Something went wrong' } }, 500);
});

export default {
  fetch: app.fetch,
  /** CH11 weekly lead digest (ADR-029). The schedule is `triggers.crons` in wrangler.jsonc. */
  scheduled(event, env, ctx) {
    ctx.waitUntil(runWeeklyDigest(env, new Date(event.scheduledTime)).then(() => undefined));
  },
} satisfies ExportedHandler<Env>;
