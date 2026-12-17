/**
 * B05 · ทดสอบ Outbox + Dispatcher กับ PostgreSQL จริง + upstream ปลอม (ข้ามเมื่อไม่ตั้ง DATABASE_URL + B05_DB_TEST=1)
 * ⚠ ล้างข้อมูล items/batches/attempts/overrides/upstream_stats · ใช้กับฐานข้อมูลทดสอบเท่านั้น
 * รัน: cd web && B05_DB_TEST=1 DATABASE_URL=postgres://bloodcount:bloodcount-local@127.0.0.1:55445/bloodcount \
 *        npx tsx --test --test-concurrency=1 test/b05/dispatcher.db.test.ts
 * ครอบคลุม: G4 (V9 · TD-G4-1..3) · seq เฉพาะครั้งแรก · G5 (fail2 · poison · timeout · 307 ไม่ตาม redirect · attempt ใน body)
 *          G6 (TD-G6-1..5 · advisory lock)
 *          upstream_stats (§6.5) · worker pool 8 · reset · paused · คืนรายการค้าง 90 วินาที
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as db from '../../lib/db';
import * as d from '../../lib/dispatcher';
import { startFakeUpstream, type FakeUpstream } from './fake-upstream';

const enabled = !!process.env.DATABASE_URL && process.env.B05_DB_TEST === '1';
const skip = !enabled;
const KEY = 'b05-test-key';
let up: FakeUpstream;
let staff1 = 0;

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const files = (names: string[]) => names.map((filename) => ({ filename, bytes: JPG }));
const range = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i + 1));
const pad = (i: number) => String(i).padStart(2, '0');

async function submit(names: string[], urgent = false) {
  return d.enqueueBatch({ userId: staff1, unit: 'U1', urgent, files: files(names) });
}

type Row = {
  id: string;
  filename: string;
  urgent: boolean;
  status: string;
  model_status: string | null;
  seq: number | null;
  attempt_count: number;
  rbc: number | null;
  wbc: number | null;
  plt: number | null;
  upstream: string | null;
  request_id: string | null;
};
const items = () =>
  db.query<Row>(
    `SELECT id, filename, urgent, status, model_status, seq, attempt_count, rbc, wbc, plt, upstream, request_id
       FROM items ORDER BY id`,
  );

async function waitFinal(timeoutMs = 20_000): Promise<Row[]> {
  const t0 = Date.now();
  for (;;) {
    const rows = await items();
    if (rows.length && rows.every((r) => !['QUEUED', 'PROCESSING'].includes(r.status))) return rows;
    if (Date.now() - t0 > timeoutMs) throw new Error(`timeout waiting final: ${JSON.stringify(rows.map((r) => [r.filename, r.status]))}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

before(async () => {
  if (!enabled) return;
  up = await startFakeUpstream({ key: KEY, delayMs: 20, slowMs: 3000 });
  process.env.AI_BASE_URL = up.url;
  process.env.AI_API_KEY = KEY;
  process.env.DISPATCH_CONCURRENCY = '8';
  process.env.DISPATCH_TIMEOUT_MS = '60000';
  await db.ensureDb();
  staff1 = (await db.one<{ id: number }>(`SELECT id FROM users WHERE username = 'staff1'`))!.id;
});

after(async () => {
  if (!enabled) return;
  await d.stopDispatcher({ abort: true });
  await up?.close();
  await db.closeDb();
});

test('reset: clears tables · seq_counter = urgent_streak = 0 · paused = false', { skip }, async () => {
  await d.setPaused(true);
  await submit(['a.jpg']);
  await d.resetAll();
  assert.equal((await items()).length, 0);
  const s = await d.getDispatcherState();
  assert.deepEqual([s.paused, s.seqCounter, s.urgentStreak], [false, 0, 0]);
  for (const t of ['items', 'batches', 'attempts', 'overrides', 'upstream_stats']) {
    assert.equal((await db.one<{ n: number }>(`SELECT count(*)::int AS n FROM ${t}`))!.n, 0, t);
  }
  assert.equal((await db.one<{ n: number }>(`SELECT count(*)::int AS n FROM users`))!.n, 4);
});

test('paused → pickNext returns null', { skip }, async () => {
  await d.resetAll();
  await d.setPaused(true);
  await submit(['r11_w1_p1.jpg']);
  assert.equal(await d.pickNext(), null);
  await d.setPaused(false);
  const p = await d.pickNext();
  assert.ok(p);
  assert.deepEqual([p.seq, p.attempt, p.firstPick], [1, 1, true]);
});

async function pickAll(): Promise<{ seq: number; urgent: boolean; filename: string }[]> {
  const out = [];
  for (;;) {
    const p = await d.pickNext();
    if (!p) return out;
    out.push({ seq: p.seq, urgent: p.urgent, filename: p.filename });
  }
}

test('G4 V9 / TD-G4-1 (pickNext): 1–4 U · 5 N · 6–9 U · 10 N · 11–12 U · 13–20 N', { skip }, async () => {
  await d.resetAll();
  await d.setPaused(true);
  await submit(range(10, (i) => `n_${pad(i)}.jpg`));
  await submit(range(5, (i) => `u_a${i}.jpg`), true);
  await submit(range(5, (i) => `u_b${i}.jpg`), true);
  await d.setPaused(false);
  const picks = await pickAll();
  assert.deepEqual(
    picks.map((p) => p.seq),
    Array.from({ length: 20 }, (_, i) => i + 1),
  );
  const pattern = picks.map((p) => (p.urgent ? 'U' : 'N')).join('');
  assert.equal(pattern, 'UUUUNUUUUNUUNNNNNNNN');
  assert.deepEqual(
    picks.map((p) => p.filename),
    [
      'u_a1.jpg', 'u_a2.jpg', 'u_a3.jpg', 'u_a4.jpg', 'n_01.jpg',
      'u_a5.jpg', 'u_b1.jpg', 'u_b2.jpg', 'u_b3.jpg', 'n_02.jpg',
      'u_b4.jpg', 'u_b5.jpg', ...range(8, (i) => `n_${pad(i + 2)}.jpg`),
    ],
  );
});

test('TD-G4-2: urgent 5 + 5 with no normal → seq 1–10 all urgent', { skip }, async () => {
  await d.resetAll();
  await d.setPaused(true);
  await submit(range(5, (i) => `u_a${i}.jpg`), true);
  await submit(range(5, (i) => `u_b${i}.jpg`), true);
  await d.setPaused(false);
  const picks = await pickAll();
  assert.equal(picks.map((p) => (p.urgent ? 'U' : 'N')).join(''), 'UUUUUUUUUU');
  assert.equal((await d.getDispatcherState()).urgentStreak, 10);
});

test('TD-G4-3: normal 2 → urgent 3 → seq 1–3 urgent · 4–5 normal', { skip }, async () => {
  await d.resetAll();
  await d.setPaused(true);
  await submit(['n_01.jpg', 'n_02.jpg']);
  await submit(['u_1.jpg', 'u_2.jpg', 'u_3.jpg'], true);
  await d.setPaused(false);
  const picks = await pickAll();
  assert.deepEqual(
    picks.map((p) => `${p.seq}${p.urgent ? 'U' : 'N'}`),
    ['1U', '2U', '3U', '4N', '5N'],
  );
});

test('G5 retry keeps seq · seq_counter only on first pick · back-off 0.5 s × attempt_count', { skip }, async () => {
  await d.resetAll();
  await submit(['r11_w1_p1_fail.jpg', 'second.jpg']);
  const p1 = (await d.pickNext())!;
  assert.deepEqual([p1.seq, p1.attempt], [1, 1]);
  const fail: d.DetectOutcome = { ok: false, httpStatus: 500, upstream: 'x:1', requestId: 'r1', latencyMs: 5, error: 'HTTP 500' };
  assert.deepEqual(await d.recordOutcome(p1.id, 1, fail), { recorded: true, status: 'QUEUED' });
  const row = (await db.one<{ seq: number; wait_ms: number; attempt_count: number }>(
    `SELECT seq, attempt_count, EXTRACT(EPOCH FROM (next_attempt_at - now())) * 1000 AS wait_ms FROM items WHERE id = $1`,
    [p1.id],
  ))!;
  assert.equal(row.seq, 1);
  assert.equal(row.attempt_count, 1);
  assert.ok(row.wait_ms > 300 && row.wait_ms <= 500, `wait ${row.wait_ms}`);
  // ระหว่างรอ back-off รายการถัดไปได้ seq 2
  const p2 = (await d.pickNext())!;
  assert.deepEqual([p2.filename, p2.seq], ['second.jpg', 2]);
  assert.equal(await d.pickNext(), null);
  await new Promise((r) => setTimeout(r, 550));
  const p1b = (await d.pickNext())!;
  assert.deepEqual([p1b.id, p1b.seq, p1b.attempt, p1b.firstPick], [p1.id, 1, 2, false]);
  assert.equal((await d.getDispatcherState()).seqCounter, 2);
  // ผลที่มาช้าของ attempt เก่าไม่ถูกบันทึกทับ
  assert.deepEqual(await d.recordOutcome(p1.id, 1, fail), { recorded: false, status: null });
  // ครั้งที่ 3 ล้ม → ERROR
  assert.equal((await d.recordOutcome(p1.id, 2, fail)).status, 'QUEUED');
  await new Promise((r) => setTimeout(r, 1050));
  const p1c = (await d.pickNext())!;
  assert.equal(p1c.attempt, 3);
  assert.equal((await d.recordOutcome(p1.id, 3, fail)).status, 'ERROR');
  const e = (await db.one<{ status: string; model_status: string; attempt_count: number; n: number }>(
    `SELECT status, model_status, attempt_count, (SELECT count(*)::int FROM attempts WHERE item_id = items.id) AS n
       FROM items WHERE id = $1`,
    [p1.id],
  ))!;
  assert.deepEqual([e.status, e.model_status, e.attempt_count, e.n], ['ERROR', 'ERROR', 3, 3]);
  assert.equal(await d.pickNext(), null); // ไม่มีครั้งที่ 4
});

test('G6: TD-G6-1..4 (199+1 accept · 200+1 → 429 Retry-After 60 · urgent bypass)', { skip }, async () => {
  await d.resetAll();
  await d.setPaused(true);
  for (let b = 0; b < 6; b++) assert.ok((await submit(range(30, (i) => `n${b}_${i}.jpg`))).ok);
  assert.ok((await submit(range(19, (i) => `m_${i}.jpg`))).ok);
  assert.equal(await d.pendingCount(), 199);
  assert.ok((await submit(['p200.jpg'])).ok); // TD-G6-1
  assert.equal(await d.pendingCount(), 200);
  const r = await submit(['p201.jpg']); // TD-G6-2
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.equal(r.status, 429);
    assert.equal(r.retryAfter, 60);
    assert.equal(r.pending, 200);
    assert.equal(r.error, 'คิวเต็ม (ค้าง 200 ภาพ) ลองใหม่ในอีก 60 วินาที');
  }
  assert.equal(await d.pendingCount(), 200);
  assert.ok((await submit(range(5, (i) => `u${i}.jpg`), true)).ok); // TD-G6-4
  assert.equal(await d.pendingCount(), 200);
  assert.equal((await db.one<{ n: number }>('SELECT count(*)::int AS n FROM items'))!.n, 205);
});

test('G6: TD-G6-3 (180+19 accept) · TD-G6-5 (190+30 → 429 Retry-After 180) · PROCESSING counts', { skip }, async () => {
  await d.resetAll();
  await d.setPaused(true);
  for (let b = 0; b < 6; b++) assert.ok((await submit(range(30, (i) => `n${b}_${i}.jpg`))).ok);
  assert.ok((await submit(range(19, (i) => `a_${i}.jpg`))).ok); // TD-G6-3: 180 + 19
  assert.equal(await d.pendingCount(), 199);
  await d.resetAll();
  await d.setPaused(true);
  for (let b = 0; b < 6; b++) assert.ok((await submit(range(30, (i) => `n${b}_${i}.jpg`))).ok);
  assert.ok((await submit(range(10, (i) => `b_${i}.jpg`))).ok); // 190
  const r = await submit(range(30, (i) => `c_${i}.jpg`));
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.retryAfter, 180);
  // PROCESSING นับใน P · สถานะสุดท้ายไม่นับ
  await db.query(`UPDATE items SET status = 'PROCESSING' WHERE id IN (SELECT id FROM items ORDER BY id LIMIT 5)`);
  await db.query(`UPDATE items SET status = 'OK' WHERE id IN (SELECT id FROM items ORDER BY id DESC LIMIT 7)`);
  assert.equal(await d.pendingCount(), 183);
});

test('G6: advisory lock — two concurrent normal batches of 30 at P = 170 → exactly one accepted', { skip }, async () => {
  await d.resetAll();
  await d.setPaused(true);
  for (let b = 0; b < 5; b++) assert.ok((await submit(range(30, (i) => `n${b}_${i}.jpg`))).ok);
  assert.ok((await submit(range(20, (i) => `m_${i}.jpg`))).ok);
  assert.equal(await d.pendingCount(), 170);
  const rs = await Promise.all([submit(range(30, (i) => `x_${i}.jpg`)), submit(range(30, (i) => `y_${i}.jpg`))]);
  assert.equal(rs.filter((r) => r.ok).length, 1);
  assert.equal(await d.pendingCount(), 200);
});

test('Dispatcher loop: V9 order through real loop + fake upstream · results recorded', { skip }, async () => {
  await d.resetAll();
  await d.setPaused(true);
  assert.equal(d.startDispatcher(), true);
  await submit(range(10, (i) => `r11_w1_p1_n${pad(i)}.jpg`));
  await submit(range(5, (i) => `r11_w2_p1_ua${i}.jpg`), true);
  await submit(range(5, (i) => `r11_w3_p1_ub${i}.jpg`), true);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal((await items()).filter((r) => r.status !== 'QUEUED').length, 0, 'paused must not pick');
  await d.setPaused(false);
  const rows = await waitFinal();
  const bySeq = [...rows].sort((a, b) => a.seq! - b.seq!);
  assert.equal(bySeq.map((r) => (r.urgent ? 'U' : 'N')).join(''), 'UUUUNUUUUNUUNNNNNNNN');
  for (const r of rows) {
    const expected = r.filename.includes('_ua') ? 'WARN' : r.filename.includes('_ub') ? 'ALERT' : 'OK';
    assert.equal(r.status, expected, r.filename);
    assert.equal(r.model_status, expected);
    assert.equal(r.attempt_count, 1);
    assert.equal(r.rbc, 11); // นับจาก raw (ไม่ใช้ answer 999 · ไม่นับกรอบ 0.12)
    assert.match(r.request_id ?? '', /^[0-9a-f]{32}$/);
    assert.match(r.upstream ?? '', /^10\.0\.0\.[12]:8[12]01$/);
  }
  const ups = await d.getUpstreamRows();
  assert.deepEqual(ups.map((u) => u.upstream), ['10.0.0.1:8101', '10.0.0.2:8201']);
  assert.equal(ups.reduce((s, u) => s + u.count, 0), 20);
  assert.ok(ups.every((u) => u.state === 'up' && u.count > 0));
  for (const c of up.calls.slice(-20)) assert.deepEqual([c.model, c.attempt], ['trained', 1]);
});

test('G5 through loop: fail2 → WARN attempts 3 · poison → ERROR attempts 3 · ok → attempts 1 (TD-G5-1)', { skip }, async () => {
  await d.resetAll();
  up.calls.length = 0;
  await submit(['r11_w2_p1_fail2.jpg', 'poison_x.jpg', 'r11_w1_p1.jpg']);
  const rows = await waitFinal();
  const by = Object.fromEntries(rows.map((r) => [r.filename, r]));
  assert.deepEqual([by['r11_w2_p1_fail2.jpg'].status, by['r11_w2_p1_fail2.jpg'].attempt_count], ['WARN', 3]);
  assert.deepEqual([by['poison_x.jpg'].status, by['poison_x.jpg'].attempt_count], ['ERROR', 3]);
  assert.deepEqual([by['r11_w1_p1.jpg'].status, by['r11_w1_p1.jpg'].attempt_count], ['OK', 1]);
  assert.deepEqual(
    up.calls.filter((c) => c.filename === 'r11_w2_p1_fail2.jpg').map((c) => c.attempt),
    [1, 2, 3],
  );
  const att = await db.query<{ filename: string; n: number; http_status: number; request_id: string | null }>(
    `SELECT i.filename, a.n, a.http_status, a.request_id FROM attempts a JOIN items i ON i.id = a.item_id ORDER BY i.id, a.n`,
  );
  assert.deepEqual(
    att.filter((a) => a.filename === 'poison_x.jpg').map((a) => [a.n, a.http_status]),
    [[1, 500], [2, 500], [3, 500]],
  );
  assert.ok(att.every((a) => /^[0-9a-f]{32}$/.test(a.request_id ?? '')));
  // seq ให้ครั้งเดียว: 3 รายการ = seq 1..3
  assert.deepEqual(rows.map((r) => r.seq).sort(), [1, 2, 3]);
  // 500 ของแอปไม่ทำให้ upstream down · count = จำนวน 200 (fail2 ครั้งที่ 3 + ok 1) = 2
  const ups = await d.getUpstreamRows();
  assert.equal(ups.reduce((s, u) => s + u.count, 0), 2);
  assert.ok(ups.every((u) => u.state === 'up'));
});

test('G5 through loop: HTTP 307 not followed → 1 attempt = 1 request · ERROR after 3 · attempts keep the 307 headers', { skip }, async () => {
  await d.resetAll();
  up.calls.length = 0;
  up.responses.length = 0;
  up.redirectHits = 0;
  await submit(['r11_w1_p1_redir307.jpg']);
  const rows = await waitFinal();
  assert.deepEqual([rows[0].status, rows[0].model_status, rows[0].attempt_count, rows[0].seq], ['ERROR', 'ERROR', 3, 1]);
  // ส่งจริง 3 คำขอ (attempt 1..3 ใน body) · ไม่มีคำขอไปปลายทางของ redirect
  assert.deepEqual(up.calls.map((c) => c.attempt), [1, 2, 3]);
  assert.equal(up.redirectHits, 0);
  assert.deepEqual(up.responses.map((r) => r.status), [307, 307, 307]);
  // attempts ตรงกับคำตอบ 307 ที่ได้จริงทุกครั้ง (X-Request-Id · X-Upstream ของคำตอบนั้น)
  const att = await db.query<{ n: number; http_status: number; upstream: string | null; request_id: string | null }>(
    `SELECT n, http_status, upstream, request_id FROM attempts ORDER BY n`,
  );
  assert.deepEqual(
    att.map((a) => [a.n, a.http_status, a.upstream, a.request_id]),
    up.responses.map((r, i) => [i + 1, 307, r.upstream, r.requestId]),
  );
  assert.deepEqual([rows[0].upstream, rows[0].request_id], [up.responses[2].upstream, up.responses[2].requestId]);
  // upstream_stats: process ตอบได้ (ไม่ down) แต่ไม่นับ count · ปลายทางของ redirect ไม่ถูกบันทึก
  const ups = await d.getUpstreamRows();
  assert.ok(ups.length > 0);
  assert.ok(ups.every((u) => u.count === 0 && u.state === 'up'));
  assert.ok(!ups.some((u) => u.upstream === '10.9.9.9:9999'));
});

test('§6.5 failover header: first address → fail/down · responder counted · 502 → fail', { skip }, async () => {
  await d.resetAll();
  await submit(['r11_w1_p1_failover.jpg']);
  let rows = await waitFinal();
  assert.equal(rows[0].status, 'OK');
  assert.equal(rows[0].upstream, '10.0.0.2:8201, 10.0.0.1:8101');
  let ups = Object.fromEntries((await d.getUpstreamRows()).map((u) => [u.upstream, u]));
  assert.deepEqual([ups['10.0.0.2:8201'].state, ups['10.0.0.2:8201'].count], ['down', 0]);
  assert.deepEqual([ups['10.0.0.1:8101'].state, ups['10.0.0.1:8101'].count], ['up', 1]);
  // ตัวที่ fail กลับมาตอบ 200 → up
  await submit(['r11_w1_p1_a.jpg', 'r11_w1_p1_b.jpg']);
  rows = await waitFinal();
  ups = Object.fromEntries((await d.getUpstreamRows()).map((u) => [u.upstream, u]));
  assert.equal(ups['10.0.0.2:8201'].state, 'up');
  // 502 จาก NGINX (ต่อไม่ได้ทุกตัว) → ทั้งสองตัว fail · รายการ ERROR หลัง 3 ครั้ง
  await submit(['gw502.jpg']);
  rows = await waitFinal();
  assert.equal(rows.find((r) => r.filename === 'gw502.jpg')!.status, 'ERROR');
  ups = Object.fromEntries((await d.getUpstreamRows()).map((u) => [u.upstream, u]));
  assert.deepEqual([ups['10.0.0.1:8101'].lastResult, ups['10.0.0.2:8201'].lastResult], ['fail', 'fail']);
});

test('§6.5 data-state: last_ok_at older than 30 s while another is fresh → down', { skip }, async () => {
  await d.resetAll();
  await db.query(
    `INSERT INTO upstream_stats (upstream, ok_count, last_result, last_ok_at, last_seen_at) VALUES
       ('a:1', 5, 'ok', now(), now()),
       ('b:2', 3, 'ok', now() - interval '31 seconds', now() - interval '31 seconds'),
       ('c:3', 1, 'fail', now() - interval '45 seconds', now())`,
  );
  const s = Object.fromEntries((await d.getUpstreamRows()).map((u) => [u.upstream, u.state]));
  assert.deepEqual(s, { 'a:1': 'up', 'b:2': 'down', 'c:3': 'down' });
  // ไม่มีตัวอื่นที่ ok ใน 30 วินาที → ตัวเก่ายัง up
  await db.query(`UPDATE upstream_stats SET last_ok_at = now() - interval '60 seconds' WHERE upstream = 'a:1'`);
  const s2 = Object.fromEntries((await d.getUpstreamRows()).map((u) => [u.upstream, u.state]));
  assert.deepEqual(s2, { 'a:1': 'up', 'b:2': 'up', 'c:3': 'down' });
});

test('worker pool 8: 30 items × 200 ms finish fast with max 8 concurrent requests', { skip }, async () => {
  await d.resetAll();
  await d.stopDispatcher();
  const prev = up.maxConcurrent;
  up.maxConcurrent = 0;
  const up2 = await startFakeUpstream({ key: KEY, delayMs: 200 });
  process.env.AI_BASE_URL = up2.url;
  try {
    d.startDispatcher();
    const t0 = Date.now();
    await submit(range(30, (i) => `r11_w1_p1_${pad(i)}.jpg`));
    const rows = await waitFinal();
    const ms = Date.now() - t0;
    assert.ok(rows.every((r) => r.status === 'OK'));
    assert.equal(up2.maxConcurrent, 8);
    assert.ok(ms < 3000, `took ${ms} ms`);
  } finally {
    await d.stopDispatcher();
    process.env.AI_BASE_URL = up.url;
    await up2.close();
    up.maxConcurrent = prev;
    d.startDispatcher();
  }
});

test('G5 timeout (DISPATCH_TIMEOUT_MS) → http_status 0 · retried · reset aborts in-flight', { skip }, async () => {
  await d.resetAll();
  await d.stopDispatcher();
  process.env.DISPATCH_TIMEOUT_MS = '400';
  try {
    d.startDispatcher();
    await submit(['slow_1.jpg']);
    const rows = await waitFinal(15_000);
    assert.deepEqual([rows[0].status, rows[0].attempt_count], ['ERROR', 3]);
    const att = await db.query<{ http_status: number; error: string }>(`SELECT http_status, error FROM attempts ORDER BY n`);
    assert.deepEqual(att.map((a) => a.http_status), [0, 0, 0]);
    assert.match(att[0].error, /timeout after 400 ms/);
  } finally {
    await d.stopDispatcher({ abort: true });
    process.env.DISPATCH_TIMEOUT_MS = '60000';
  }
  // reset ระหว่างมีคำขอค้าง: worker ถูกยกเลิก ไม่มีรายการหรือ stats ค้าง
  d.startDispatcher();
  await d.resetAll();
  await submit(['slow_2.jpg']);
  for (let i = 0; i < 40 && (await d.getDispatcherState()).inflight === 0; i++) await new Promise((r) => setTimeout(r, 25));
  assert.equal((await d.getDispatcherState()).inflight, 1);
  const t0 = Date.now();
  await d.resetAll();
  for (let i = 0; i < 40 && (await d.getDispatcherState()).inflight > 0; i++) await new Promise((r) => setTimeout(r, 25));
  assert.equal((await d.getDispatcherState()).inflight, 0);
  assert.ok(Date.now() - t0 < 1500);
  assert.equal((await items()).length, 0);
  assert.equal((await db.one<{ n: number }>('SELECT count(*)::int AS n FROM attempts'))!.n, 0);
});

test('reclaim: PROCESSING picked > 90 s ago → QUEUED (+1 failed attempt) or ERROR at 3', { skip }, async () => {
  await d.stopDispatcher();
  await d.resetAll();
  await submit(['stuck_a.jpg', 'stuck_b.jpg', 'fresh.jpg']);
  await db.query(
    `UPDATE items SET status = 'PROCESSING', seq = id, attempt_count = CASE WHEN filename = 'stuck_b.jpg' THEN 3 ELSE 1 END,
            next_attempt_at = CASE WHEN filename = 'fresh.jpg' THEN now() - interval '10 seconds' ELSE now() - interval '91 seconds' END`,
  );
  assert.equal(await d.reclaimStuck(), 2);
  const by = Object.fromEntries((await items()).map((r) => [r.filename, r]));
  assert.deepEqual([by['stuck_a.jpg'].status, by['stuck_a.jpg'].attempt_count], ['QUEUED', 1]);
  assert.deepEqual([by['stuck_b.jpg'].status, by['stuck_b.jpg'].attempt_count], ['ERROR', 3]);
  assert.equal(by['fresh.jpg'].status, 'PROCESSING');
  const p = (await d.pickNext())!;
  assert.deepEqual([p.filename, p.attempt, p.firstPick], ['stuck_a.jpg', 2, false]);
  // ที่ worker ยังถืออยู่ไม่ถูกคืน
  await db.query(`UPDATE items SET next_attempt_at = now() - interval '100 seconds' WHERE filename = 'fresh.jpg'`);
  assert.equal(await d.reclaimStuck([Number(by['fresh.jpg'].id)]), 0);
});
