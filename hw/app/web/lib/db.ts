/**
 * web/lib/db.ts · PostgreSQL pool + migration อัตโนมัติตอนเริ่ม (B03)
 *
 * ใช้จากฝั่ง Node เท่านั้น (route handler · server component · instrumentation · dispatcher)
 *
 *   import { query, one, tx, ensureDb } from '@/lib/db';
 *   await ensureDb();                              // instrumentation.ts: migrate + seed ก่อนเริ่ม Dispatcher
 *   const rows = await query<{ id: number }>('SELECT id FROM items WHERE unit = $1', ['U1']);
 *   const u = await one<{ id: number }>('SELECT id FROM users WHERE username = $1', ['staff1']);
 *   await tx(async (c) => { await c.query('SELECT pg_advisory_xact_lock(4106)'); ... });
 *
 * - query/one/tx เรียก ensureDb() ให้เองครั้งแรก (memoized) จึงไม่มีคำขอใดวิ่งก่อน schema พร้อม
 * - migration = ไฟล์ *.sql ใน db/migrations เรียงตามชื่อ · บันทึกใน schema_migrations · ล็อกด้วย advisory lock
 * - pool เก็บไว้บน globalThis เพื่อให้ทุก bundle ของ Next (instrumentation · route) และ HMR ใช้ตัวเดียวกัน
 */
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export type { PoolClient } from 'pg';

const MIGRATION_LOCK_KEY = 4103; // advisory lock ของ migration (คนละเลขกับ 4106 ของ G6)

type DbGlobal = {
  pool?: Pool;
  ready?: Promise<void>;
};
const g = globalThis as unknown as { __bloodcountDb?: DbGlobal };
const state: DbGlobal = (g.__bloodcountDb ??= {});

/** pool เดียวทั้ง process */
export function getPool(): Pool {
  if (!state.pool) {
    const connectionString =
      process.env.DATABASE_URL || 'postgres://bloodcount:bloodcount-local@127.0.0.1:5432/bloodcount';
    const max = Number(process.env.PG_POOL_MAX || 0) || Math.max(20, Number(process.env.DISPATCH_CONCURRENCY || 8) + 12);
    const pool = new Pool({ connectionString, max, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000 });
    pool.on('error', (err) => {
      // client ว่างใน pool หลุด (เช่น db restart) · ไม่ให้ process ล่ม
      console.error('[db] idle client error:', err.message);
    });
    state.pool = pool;
  }
  return state.pool;
}

/** โฟลเดอร์ migration: MIGRATIONS_DIR หรือ <cwd>/db/migrations (cwd ของ next start = web/) */
export function migrationsDir(): string {
  return process.env.MIGRATIONS_DIR || path.join(process.cwd(), 'db', 'migrations');
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/** รอจนเชื่อม db ได้ (สูงสุด ~60 วินาที) */
async function waitForDb(pool: Pool, timeoutMs = 60_000): Promise<void> {
  const start = Date.now();
  let lastErr: unknown;
  while (Date.now() - start < timeoutMs) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (e) {
      lastErr = e;
      await sleep(1000);
    }
  }
  throw new Error(`[db] cannot connect to database: ${(lastErr as Error)?.message ?? lastErr}`);
}

/**
 * รัน migration ที่ยังไม่เคยรัน (แต่ละไฟล์ใน transaction ของตัวเอง)
 * คืนรายชื่อไฟล์ที่รันในรอบนี้
 */
export async function migrate(pool: Pool = getPool()): Promise<string[]> {
  const dir = migrationsDir();
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  const applied: string[] = [];
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name text PRIMARY KEY,
         applied_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
    const done = new Set(
      (await client.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map((r) => r.name),
    );
    for (const file of files) {
      if (done.has(file)) continue;
      const sql = await fs.readFile(path.join(dir, file), 'utf8');
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw new Error(`[db] migration ${file} failed: ${(e as Error).message}`);
      }
      applied.push(file);
    }
    // แถวสถานะของ Dispatcher ต้องมีเสมอ (กันกรณีถูกลบด้วยมือ)
    await client.query(
      `INSERT INTO dispatcher_state (id, paused, seq_counter, urgent_streak)
       VALUES (1, false, 0, 0) ON CONFLICT (id) DO NOTHING`,
    );
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]).catch(() => {});
    client.release();
  }
  if (applied.length) console.log(`[db] applied migrations: ${applied.join(', ')}`);
  return applied;
}

/** เชื่อม db + migrate + seed ครั้งเดียวต่อ process (เรียกซ้ำได้ ได้ promise เดิม) */
export function ensureDb(): Promise<void> {
  if (!state.ready) {
    state.ready = (async () => {
      const pool = getPool();
      await waitForDb(pool);
      await migrate(pool);
    })().catch((e) => {
      state.ready = undefined; // ให้ลองใหม่ได้ในคำขอถัดไป
      throw e;
    });
  }
  return state.ready;
}

/** SELECT/INSERT/UPDATE ทั่วไป · คืน rows */
export async function query<T extends QueryResultRow = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  await ensureDb();
  const res = await getPool().query<T>(text, params as unknown[]);
  return res.rows;
}

/** แถวแรกหรือ null */
export async function one<T extends QueryResultRow = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

/** รัน fn ใน transaction (BEGIN/COMMIT · ROLLBACK เมื่อ throw) */
export async function tx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  await ensureDb();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** ใช้ใน /api/health: true เมื่อ migrate เสร็จและ SELECT 1 ได้ */
export async function dbHealthy(): Promise<boolean> {
  try {
    await ensureDb();
    await getPool().query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

/** ปิด pool (ใช้ในสคริปต์ทดสอบ) */
export async function closeDb(): Promise<void> {
  const pool = state.pool;
  state.pool = undefined;
  state.ready = undefined;
  if (pool) await pool.end();
}
