import { Hono } from 'hono';
import { z } from 'zod';
import { requireAdmin } from '../auth';
import { jsonError } from '../lib';
import type { AppEnv } from '../types';

interface RuleRow {
  version: string;
  zh_md: string;
  en_md: string;
  updated_at: number;
}

const app = new Hono<AppEnv>();

app.get('/', async (c) => {
  try {
    const cached = await c.env.KV.get<RuleRow>('cache:rules', 'json');
    if (cached) return c.json(cached);
  } catch {
    // fall through to DB
  }
  const row = await c.env.DB.prepare('SELECT version, zh_md, en_md, updated_at FROM rules WHERE id = ?')
    .bind('main')
    .first<RuleRow>();
  if (!row) return jsonError(c, 404, 'RULES_NOT_FOUND', '规则尚未发布');
  try {
    await c.env.KV.put('cache:rules', JSON.stringify(row), { expirationTtl: 300 });
  } catch {
    // ignore cache failure
  }
  return c.json(row);
});

const putSchema = z.object({
  version: z.string().trim().min(1).max(20),
  zh_md: z.string().min(50).max(60000),
  en_md: z.string().min(50).max(60000),
});

app.put('/', requireAdmin, async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = putSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(c, 400, 'VALIDATION', parsed.error.issues[0]?.message ?? '参数错误');
  }
  const { version, zh_md, en_md } = parsed.data;
  const updatedAt = Date.now();
  await c.env.DB.prepare(
    `INSERT INTO rules (id, version, zh_md, en_md, updated_at) VALUES ('main', ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET version = excluded.version, zh_md = excluded.zh_md,
     en_md = excluded.en_md, updated_at = excluded.updated_at`,
  )
    .bind(version, zh_md, en_md, updatedAt)
    .run();
  const row: RuleRow = { version, zh_md, en_md, updated_at: updatedAt };
  try {
    await c.env.KV.put('cache:rules', JSON.stringify(row), { expirationTtl: 300 });
  } catch {
    // ignore
  }
  return c.json(row);
});

export default app;
