export interface Env {
  DB: D1Database;
  KV: KVNamespace;
  LOGS: R2Bucket;
  ASSETS: Fetcher;
  ADMIN_CALLSIGNS?: string;
}

export interface UserRow {
  id: number;
  callsign: string;
  display_name: string;
  email: string | null;
  role: 'user' | 'admin';
  created_at: number;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    user: UserRow | null;
  };
};
