import type { Context } from 'hono';
import type { AppEnv } from './types';

export const SESSION_COOKIE = 'fota_session';
export const SESSION_TTL = 60 * 60 * 24 * 30;

export const CALLSIGN_RE = /^[A-Z0-9/]{3,12}$/;
export const REF_RE = /^FOTA-[A-Z]{2,3}-\d{4}$/;

export function nowMs(): number {
  return Date.now();
}

export function jsonError(
  c: Context<AppEnv>,
  status: 400 | 401 | 403 | 404 | 409 | 429 | 500,
  code: string,
  message: string,
) {
  return c.json({ error: code, message }, status);
}

export function sanitizeFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() || 'log';
  const safe = base.replace(/[^a-zA-Z0-9._-]/g, '_');
  return safe.slice(-80) || 'log';
}

export async function bustStats(c: Context<AppEnv>): Promise<void> {
  try {
    await c.env.KV.delete('cache:stats');
  } catch {
    // Cache is best-effort; never fail a write because of it.
  }
}

export function cleanString(value: unknown, max = 200): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function parseId(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
