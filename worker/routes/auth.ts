import { Hono } from 'hono';
import { z } from 'zod';
import { createSession, destroySession, hashPassword, requireAuth, verifyPassword } from '../auth';
import { jsonError } from '../lib';
import type { AppEnv, UserRow } from '../types';

const app = new Hono<AppEnv>();

const callsignSchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .refine((v) => /^[A-Z0-9/]{3,12}$/.test(v), '呼号格式不正确（3–12 位字母数字，可含 /）');

const registerSchema = z.object({
  callsign: callsignSchema,
  display_name: z.string().trim().min(1).max(40),
  email: z.union([z.string().trim().email(), z.literal('')]).optional(),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  callsign: callsignSchema,
  password: z.string().min(1).max(128),
});

app.post('/register', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'VALIDATION', message: parsed.error.issues[0]?.message ?? '参数错误' }, 400);
  }
  const { callsign, display_name, email, password } = parsed.data;

  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE callsign = ?').bind(callsign).first();
  if (existing) return jsonError(c, 409, 'CALLSIGN_TAKEN', '这个呼号已经注册过了');

  const countRow = await c.env.DB.prepare('SELECT COUNT(*) AS c FROM users').first<{ c: number }>();
  const adminList = (c.env.ADMIN_CALLSIGNS ?? '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const role: 'admin' | 'user' = (countRow?.c ?? 0) === 0 || adminList.includes(callsign) ? 'admin' : 'user';

  const passwordHash = await hashPassword(password);
  const createdAt = Date.now();
  let id: number;
  try {
    const res = await c.env.DB.prepare(
      'INSERT INTO users (callsign, display_name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(callsign, display_name, email || null, passwordHash, role, createdAt)
      .run();
    id = Number(res.meta.last_row_id);
  } catch {
    return jsonError(c, 409, 'CALLSIGN_TAKEN', '这个呼号已经注册过了');
  }

  await createSession(c, id, c.env);
  const user: UserRow = {
    id,
    callsign,
    display_name,
    email: email || null,
    role,
    created_at: createdAt,
  };
  return c.json({ user }, 201);
});

app.post('/login', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return jsonError(c, 400, 'VALIDATION', '呼号或密码格式不正确');
  const { callsign, password } = parsed.data;

  const row = await c.env.DB.prepare(
    'SELECT id, callsign, display_name, email, role, created_at, password_hash FROM users WHERE callsign = ?',
  )
    .bind(callsign)
    .first<UserRow & { password_hash: string }>();
  if (!row || !(await verifyPassword(password, row.password_hash))) {
    return jsonError(c, 401, 'BAD_CREDENTIALS', '呼号或密码不正确');
  }
  await createSession(c, row.id, c.env);
  const user: UserRow = {
    id: row.id,
    callsign: row.callsign,
    display_name: row.display_name,
    email: row.email,
    role: row.role,
    created_at: row.created_at,
  };
  return c.json({ user });
});

app.post('/logout', async (c) => {
  await destroySession(c);
  return c.json({ ok: true });
});

app.get('/me', requireAuth, (c) => {
  return c.json({ user: c.get('user') });
});

export default app;
