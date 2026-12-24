import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { SESSION_COOKIE, SESSION_TTL } from './lib';
import type { AppEnv, Env, UserRow } from './types';

const encoder = new TextEncoder();
const PBKDF2_ITERATIONS = 100_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToBase64(salt)}$${bytesToBase64(new Uint8Array(bits))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations <= 0) return false;
  try {
    const salt = base64ToBytes(parts[2]);
    const expected = base64ToBytes(parts[3]);
    const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
        key,
        expected.length * 8,
      ),
    );
    if (bits.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < bits.length; i++) diff |= bits[i] ^ expected[i];
    return diff === 0;
  } catch {
    return false;
  }
}

function newSessionToken(): string {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function createSession(c: Context<AppEnv>, userId: number, env: Env): Promise<void> {
  const token = newSessionToken();
  await env.KV.put(`sess:${token}`, String(userId), { expirationTtl: SESSION_TTL });
  const isSecure = new URL(c.req.url).protocol === 'https:';
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: isSecure,
    path: '/',
    maxAge: SESSION_TTL,
  });
}

export async function destroySession(c: Context<AppEnv>): Promise<void> {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    try {
      await c.env.KV.delete(`sess:${token}`);
    } catch {
      // ignore
    }
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

export async function revokeUserSessions(env: Env, userId: number): Promise<void> {
  try {
    let cursor: string | undefined;
    do {
      const list = await env.KV.list({ prefix: `sess:`, cursor });
      await Promise.all(
        list.keys.map(async (key) => {
          const value = await env.KV.get(key.name);
          if (value === String(userId)) await env.KV.delete(key.name);
        }),
      );
      cursor = list.list_complete ? undefined : list.cursor;
    } while (cursor);
  } catch (err) {
    console.error('revoke sessions failed', err);
  }
}

export const withUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  let user: UserRow | null = null;
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    try {
      const userId = await c.env.KV.get(`sess:${token}`);
      if (userId) {
        const row = await c.env.DB.prepare(
          'SELECT id, callsign, display_name, email, role, created_at FROM users WHERE id = ?',
        )
          .bind(Number(userId))
          .first<UserRow>();
        if (row) user = row;
      }
    } catch (err) {
      console.error('session lookup failed', err);
    }
  }
  c.set('user', user);
  await next();
};

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get('user')) return c.json({ error: 'UNAUTHORIZED', message: '请先登录 / Please sign in first' }, 401);
  await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'UNAUTHORIZED', message: '请先登录 / Please sign in first' }, 401);
  if (user.role !== 'admin') return c.json({ error: 'FORBIDDEN', message: '需要管理员权限 / Admin only' }, 403);
  await next();
};
