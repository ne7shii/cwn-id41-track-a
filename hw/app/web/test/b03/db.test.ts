/**
 * B03 · ทดสอบ migration + seed กับ PostgreSQL จริง (ข้ามเมื่อไม่ตั้ง DATABASE_URL)
 * ⚠ ลบ schema public ทั้งหมดก่อนทดสอบ · ใช้กับฐานข้อมูลทดสอบเท่านั้น (ต้องตั้ง B03_DB_TEST=1)
 * รัน: cd web && B03_DB_TEST=1 DATABASE_URL=postgres://bloodcount:bloodcount-local@127.0.0.1:55432/bloodcount npx tsx --test test/b03/db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as db from '../../lib/db';
import * as auth from '../../lib/auth';

const enabled = !!process.env.DATABASE_URL && process.env.B03_DB_TEST === '1';

before(async () => {
  if (!enabled) return;
  const pool = db.getPool();
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
});
after(async () => {
  await db.closeDb();
});

const ER: Record<string, string[]> = {
  users: ['id', 'username', 'password_hash', 'role', 'unit'],
  batches: ['id', 'user_id', 'unit', 'urgent', 'size', 'received_at'],
  items: [
    'id', 'batch_id', 'unit', 'urgent', 'filename', 'image', 'size_bytes', 'status', 'model_status', 'seq',
    'attempt_count', 'next_attempt_at', 'raw', 'rbc', 'wbc', 'plt', 'upstream', 'request_id', 'received_at', 'finished_at',
  ],
  attempts: ['id', 'item_id', 'n', 'http_status', 'upstream', 'request_id', 'latency_ms', 'error', 'at'],
  overrides: ['id', 'item_id', 'reviewer_id', 'old_status', 'new_status', 'reason', 'at'],
  dispatcher_state: ['id', 'paused', 'seq_counter', 'urgent_streak'],
  upstream_stats: ['upstream', 'ok_count', 'last_result', 'last_ok_at', 'last_seen_at'],
};

test('migrate creates every ER table with exact columns', { skip: !enabled }, async () => {
  await db.ensureDb();
  for (const [table, cols] of Object.entries(ER)) {
    const rows = await db.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
      [table],
    );
    assert.deepEqual(rows.map((r) => r.column_name).sort(), [...cols].sort(), table);
  }
});

test('column types follow ER', { skip: !enabled }, async () => {
  const t = async (table: string, col: string) =>
    (await db.one<{ data_type: string }>(
      `SELECT data_type FROM information_schema.columns WHERE table_name = $1 AND column_name = $2`,
      [table, col],
    ))?.data_type;
  assert.equal(await t('items', 'id'), 'bigint');
  assert.equal(await t('items', 'image'), 'bytea');
  assert.equal(await t('items', 'raw'), 'jsonb');
  assert.equal(await t('items', 'urgent'), 'boolean');
  assert.equal(await t('items', 'received_at'), 'timestamp with time zone');
  assert.equal(await t('attempts', 'item_id'), 'bigint');
  assert.equal(await t('users', 'id'), 'integer');
});

test('items_pick index matches DESIGN', { skip: !enabled }, async () => {
  const r = await db.one<{ indexdef: string }>(`SELECT indexdef FROM pg_indexes WHERE indexname = 'items_pick'`);
  assert.ok(r);
  assert.match(r.indexdef, /ON public\.items USING btree \(urgent DESC, received_at, id\) WHERE \(status = 'QUEUED'::text\)/);
  const rep = await db.one<{ indexdef: string }>(`SELECT indexdef FROM pg_indexes WHERE indexname = 'items_report'`);
  assert.ok(rep);
  assert.match(rep.indexdef, /\(unit, received_at\)/);
});

test('dispatcher_state always has row id=1', { skip: !enabled }, async () => {
  const rows = await db.query<{ id: number; paused: boolean; seq_counter: number; urgent_streak: number }>(
    'SELECT * FROM dispatcher_state',
  );
  assert.deepEqual(rows, [{ id: 1, paused: false, seq_counter: 0, urgent_streak: 0 }]);
  await assert.rejects(db.query('DELETE FROM dispatcher_state WHERE id = 1'));
  await assert.rejects(db.query('TRUNCATE dispatcher_state'));
  await assert.rejects(db.query('INSERT INTO dispatcher_state (id) VALUES (2)'));
  const n = await db.one<{ n: string }>('SELECT count(*) AS n FROM dispatcher_state');
  assert.equal(n?.n, '1');
});

test('seed 4 accounts with bcrypt Hw-test-pass', { skip: !enabled }, async () => {
  const users = await db.query<{ username: string; role: string; unit: string | null; password_hash: string }>(
    'SELECT username, role, unit, password_hash FROM users ORDER BY username',
  );
  assert.deepEqual(
    users.map((u) => [u.username, u.role, u.unit]),
    [
      ['admin1', 'admin', null],
      ['reviewer1', 'reviewer', null],
      ['staff1', 'staff', 'U1'],
      ['staff2', 'staff', 'U2'],
    ],
  );
  for (const u of users) {
    assert.match(u.password_hash, /^\$2[aby]\$10\$/);
    assert.equal(await auth.verifyPassword('Hw-test-pass', u.password_hash), true);
  }
  assert.ok(await auth.authenticate('staff1', 'Hw-test-pass'));
  assert.equal(await auth.authenticate('staff1', 'wrong-pass'), null);
  assert.equal(await auth.authenticate('nobody', 'Hw-test-pass'), null);
});

test('migrate is idempotent', { skip: !enabled }, async () => {
  const again = await db.migrate();
  assert.deepEqual(again, []);
  const n = await db.one<{ n: string }>('SELECT count(*) AS n FROM users');
  assert.equal(n?.n, '4');
});

test('constraints: status / attempt_count / reason / cascade', { skip: !enabled }, async () => {
  const uid = (await db.one<{ id: number }>(`SELECT id FROM users WHERE username = 'staff1'`))!.id;
  const rid = (await db.one<{ id: number }>(`SELECT id FROM users WHERE username = 'reviewer1'`))!.id;
  const b = (await db.one<{ id: number }>(
    `INSERT INTO batches (user_id, unit, urgent, size) VALUES ($1, 'U1', false, 1) RETURNING id`,
    [uid],
  ))!;
  const it = (await db.one<{ id: string; status: string; attempt_count: number; seq: number | null }>(
    `INSERT INTO items (batch_id, unit, urgent, filename, image, size_bytes) VALUES ($1, 'U1', false, 'r12_w1_p1.jpg', '\\xffd8ff'::bytea, 3)
     RETURNING id, status, attempt_count, seq`,
    [b.id],
  ))!;
  assert.equal(it.status, 'QUEUED');
  assert.equal(it.attempt_count, 0);
  assert.equal(it.seq, null);
  await assert.rejects(db.query(`UPDATE items SET status = 'DONE' WHERE id = $1`, [it.id]));
  await assert.rejects(db.query(`UPDATE items SET attempt_count = 4 WHERE id = $1`, [it.id]));
  await db.query(`UPDATE items SET status = 'OK', model_status = 'OK' WHERE id = $1`, [it.id]);
  await assert.rejects(
    db.query(`INSERT INTO overrides (item_id, reviewer_id, old_status, new_status, reason) VALUES ($1, $2, 'OK', 'WARN', '123456789')`, [it.id, rid]),
  );
  await db.query(
    `INSERT INTO overrides (item_id, reviewer_id, old_status, new_status, reason) VALUES ($1, $2, 'OK', 'WARN', 'ครบสิบตัวอักษรแล้ว')`,
    [it.id, rid],
  );
  await db.query(`INSERT INTO attempts (item_id, n, http_status) VALUES ($1, 1, 200)`, [it.id]);
  // reset ตาม DESIGN §6.3: ลบ items/batches ได้ (cascade attempts/overrides) · dispatcher_state ใช้ UPDATE
  await db.tx(async (c) => {
    await c.query('DELETE FROM overrides; DELETE FROM attempts; DELETE FROM items; DELETE FROM batches; DELETE FROM upstream_stats;');
    await c.query('UPDATE dispatcher_state SET seq_counter = 0, urgent_streak = 0, paused = false WHERE id = 1');
  });
  const left = await db.one<{ n: string }>('SELECT count(*) AS n FROM items');
  assert.equal(left?.n, '0');
});
