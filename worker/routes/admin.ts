import { Hono } from 'hono';
import { z } from 'zod';
import { hashPassword, requireAdmin, revokeUserSessions } from '../auth';
import { jsonError, parseId } from '../lib';
import type { AppEnv } from '../types';

interface AdminUserRow {
  id: number;
  callsign: string;
  display_name: string;
  email: string | null;
  role: 'admin' | 'user';
  created_at: number;
  activations: number;
  spots: number;
  hunter_qsos: number;
}

const app = new Hono<AppEnv>();

app.use('/*', requireAdmin);

app.get('/users', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.callsign, u.display_name, u.email, u.role, u.created_at,
            (SELECT COUNT(*) FROM activations a WHERE a.user_id = u.id) AS activations,
            (SELECT COUNT(*) FROM spots s WHERE s.user_id = u.id) AS spots,
            (SELECT COUNT(*) FROM hunter_qsos h WHERE h.user_id = u.id) AS hunter_qsos
     FROM users u
     ORDER BY u.id ASC`,
  ).all<AdminUserRow>();
  return c.json({ users: rows.results });
});

const resetPasswordSchema = z.object({
  new_password: z.string().min(8, '新密码至少需要 8 位').max(128),
});

app.put('/users/:id/password', async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return jsonError(c, 400, 'VALIDATION', '无效的用户 ID');
  const body = await c.req.json().catch(() => null);
  const parsed = resetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(c, 400, 'VALIDATION', parsed.error.issues[0]?.message ?? '参数错误');
  }
  const target = await c.env.DB.prepare('SELECT id, callsign FROM users WHERE id = ?')
    .bind(id)
    .first<{ id: number; callsign: string }>();
  if (!target) return jsonError(c, 404, 'NOT_FOUND', '用户不存在');
  const newHash = await hashPassword(parsed.data.new_password);
  await c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(newHash, id).run();
  await revokeUserSessions(c.env, id);
  return c.json({ ok: true, callsign: target.callsign });
});

const roleSchema = z.object({
  role: z.enum(['admin', 'user']),
});

app.put('/users/:id/role', async (c) => {
  const actor = c.get('user');
  if (!actor) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const id = parseId(c.req.param('id'));
  if (!id) return jsonError(c, 400, 'VALIDATION', '无效的用户 ID');
  const body = await c.req.json().catch(() => null);
  const parsed = roleSchema.safeParse(body);
  if (!parsed.success) return jsonError(c, 400, 'VALIDATION', '无效的角色');
  if (id === actor.id) return jsonError(c, 400, 'SELF_ROLE', '不能修改自己的角色');
  const target = await c.env.DB.prepare('SELECT id, callsign, role FROM users WHERE id = ?')
    .bind(id)
    .first<{ id: number; callsign: string; role: 'admin' | 'user' }>();
  if (!target) return jsonError(c, 404, 'NOT_FOUND', '用户不存在');
  if (target.role === parsed.data.role) {
    return c.json({ ok: true, role: parsed.data.role });
  }
  if (target.role === 'admin' && parsed.data.role === 'user') {
    const count = await c.env.DB.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'").first<{ c: number }>();
    if ((count?.c ?? 0) <= 1) {
      return jsonError(c, 400, 'LAST_ADMIN', '至少需要保留一位管理员');
    }
  }
  await c.env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(parsed.data.role, id).run();
  return c.json({ ok: true, role: parsed.data.role });
});

export default app;
