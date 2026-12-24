import { Hono } from 'hono';
import { withUser } from './auth';
import type { AppEnv } from './types';
import activations from './routes/activations';
import admin from './routes/admin';
import auth from './routes/auth';
import dashboard from './routes/dashboard';
import hunter from './routes/hunter';
import leaderboard from './routes/leaderboard';
import rules from './routes/rules';
import schedule from './routes/schedule';
import sites from './routes/sites';
import spots from './routes/spots';
import stats from './routes/stats';

const app = new Hono<AppEnv>();

app.use('/api/*', withUser);

const api = new Hono<AppEnv>();
api.route('/auth', auth);
api.route('/admin', admin);
api.route('/rules', rules);
api.route('/spots', spots);
api.route('/schedules', schedule);
api.route('/sites', sites);
api.route('/activations', activations);
api.route('/hunter-qsos', hunter);
api.route('/dashboard', dashboard);
api.route('/leaderboard', leaderboard);
api.route('/stats', stats);
app.route('/api', api);

app.notFound((c) => {
  const path = new URL(c.req.url).pathname;
  if (path === '/api' || path.startsWith('/api/')) {
    return c.json({ error: 'NOT_FOUND', message: '接口不存在' }, 404);
  }
  if (c.env.ASSETS) return c.env.ASSETS.fetch(c.req.raw);
  return c.text('Not Found', 404);
});

app.onError((err, c) => {
  console.error('Unhandled error:', err);
  const path = new URL(c.req.url).pathname;
  if (path === '/api' || path.startsWith('/api/')) {
    return c.json({ error: 'INTERNAL', message: '服务器开小差了，请稍后再试' }, 500);
  }
  return c.text('Internal Server Error', 500);
});

export default app;
