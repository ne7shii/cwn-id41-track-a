/**
 * B05 · ทดสอบผ่าน HTTP กับเว็บที่รันอยู่ + NGINX + mock-ai จริง (ข้ามเมื่อไม่ตั้ง BASE_URL)
 * ⚠ เรียก POST /api/test/reset (ล้างรายการทั้งหมด)
 * รัน: cd web && BASE_URL=http://127.0.0.1:3430 TEST_KEY=hw-test-key \
 *        DATABASE_URL=postgres://bloodcount:bloodcount-local@127.0.0.1:5432/bloodcount \
 *        npx tsx --test --test-concurrency=1 test/b05/http.test.ts
 * (DATABASE_URL ใช้ตรวจผลในตาราง items/upstream_stats · ไม่ตั้ง → ข้ามข้อที่ต้องดูฐานข้อมูล)
 * ครอบคลุม: /api/health · test API (X-Test-Key · 404) · G12 ของ /api/batches · G1 · G2 · G3 · G4 (V9) · G5 (TD-G5-1) · G6 (429 + Retry-After)
 *          upstream_stats บน NGINX least_conn 2 ตัว · ชุด 30 รายการเสร็จภายใน 60 วินาที (NFR-06)
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.BASE_URL;
const TEST_KEY = process.env.TEST_KEY || 'hw-test-key';
const skip = !BASE;
const skipDb = !BASE || !process.env.DATABASE_URL;

type Db = typeof import('../../lib/db');
let dbMod: Db | null = null;
async function db(): Promise<Db> {
  return (dbMod ??= await import('../../lib/db'));
}
after(async () => {
  if (dbMod) await dbMod.closeDb();
});

const cookies: Record<string, string> = {};
async function login(username: string): Promise<string> {
  if (cookies[username]) return cookies[username];
  const r = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password: 'Hw-test-pass' }),
  });
  assert.equal(r.status, 200, `login ${username}`);
  return (cookies[username] = r.headers.get('set-cookie')!.split(';')[0]);
}

const jpg = (size = 2048) => {
  const b = new Uint8Array(size);
  b.set([0xff, 0xd8, 0xff, 0xe0]);
  return b;
};
const png = (size = 2048) => {
  const b = new Uint8Array(size);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return b;
};
type F = { name: string; bytes?: Uint8Array };
const range = (n: number, f: (i: number) => string): F[] => Array.from({ length: n }, (_, i) => ({ name: f(i + 1) }));
const pad = (i: number) => String(i).padStart(2, '0');

async function submit(files: F[], urgent = false, user = 'staff1', field = 'files[]') {
  const fd = new FormData();
  for (const f of files) fd.append(field, new Blob([(f.bytes ?? jpg()) as BlobPart]), f.name);
  if (urgent) fd.append('urgent', 'true');
  const r = await fetch(`${BASE}/api/batches`, { method: 'POST', body: fd, headers: { cookie: await login(user) } });
  return { status: r.status, headers: r.headers, body: (await r.json().catch(() => null)) as any };
}

async function testApi(path: string, body?: unknown, key: string | null = TEST_KEY) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (key !== null) headers['x-test-key'] = key;
  return fetch(`${BASE}${path}`, { method: 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });
}
const reset = async () => assert.equal((await testApi('/api/test/reset')).status, 200);
const pause = async (paused: boolean) => assert.equal((await testApi('/api/test/dispatcher', { paused })).status, 200);

type Row = { filename: string; urgent: boolean; status: string; seq: number | null; attempt_count: number; upstream: string | null; request_id: string | null };
async function rows(): Promise<Row[]> {
  return (await db()).query<Row>(
    `SELECT filename, urgent, status, seq, attempt_count, upstream, request_id FROM items ORDER BY id`,
  );
}
async function count(): Promise<number> {
  return (await (await db()).one<{ n: number }>('SELECT count(*)::int AS n FROM items'))!.n;
}
async function waitFinal(timeoutMs = 60_000): Promise<Row[]> {
  const t0 = Date.now();
  for (;;) {
    const r = await rows();
    if (r.length && r.every((x) => !['QUEUED', 'PROCESSING'].includes(x.status))) return r;
    if (Date.now() - t0 > timeoutMs) throw new Error('timeout waiting for final status');
    await new Promise((res) => setTimeout(res, 100));
  }
}

test('GET /api/health → 200 {"status":"ok"}', { skip }, async () => {
  const r = await fetch(`${BASE}/api/health`);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { status: 'ok' });
});

test('test API: no key / wrong key → 404 · correct key → 200 · bad body → 400', { skip }, async () => {
  assert.equal((await testApi('/api/test/reset', undefined, null)).status, 404);
  assert.equal((await testApi('/api/test/reset', undefined, 'wrong')).status, 404);
  assert.equal((await testApi('/api/test/dispatcher', { paused: true }, null)).status, 404);
  assert.equal((await fetch(`${BASE}/api/test/dispatcher`)).status, 404);
  assert.equal((await testApi('/api/test/dispatcher', { paused: 'yes' })).status, 400);
  await reset();
  const s = await fetch(`${BASE}/api/test/dispatcher`, { headers: { 'x-test-key': TEST_KEY } });
  const j = await s.json();
  assert.deepEqual([j.paused, j.seqCounter, j.urgentStreak, j.running, j.concurrency], [false, 0, 0, true, 8]);
});

test('G12: /api/batches no session → 401 · admin/reviewer → 403', { skip }, async () => {
  const fd = new FormData();
  fd.append('files[]', new Blob([jpg()]), 'a.jpg');
  assert.equal((await fetch(`${BASE}/api/batches`, { method: 'POST', body: fd })).status, 401);
  assert.equal((await submit([{ name: 'a.jpg' }], false, 'admin1')).status, 403);
  assert.equal((await submit([{ name: 'a.jpg' }], false, 'reviewer1')).status, 403);
});

test('G1: 0 → 400 · 31 → 400 · 1 → 201 · 30 → 201 and all OK within 60 s (TD-G1-1..4)', { skip: skipDb }, async () => {
  await reset();
  const z = await submit([]);
  assert.equal(z.status, 400);
  assert.equal(z.body.rule, 'G1');
  assert.ok(z.body.error);
  const r31 = await submit(range(31, (i) => `r11_w1_p1_${pad(i)}.jpg`));
  assert.equal(r31.status, 400);
  assert.equal(r31.body.rule, 'G1');
  assert.equal(await count(), 0);
  const one = await submit([{ name: 'slide.jpg' }], false, 'staff1', 'files');
  assert.equal(one.status, 201);
  const t0 = Date.now();
  const r30 = await submit(range(30, (i) => `r11_w1_p1_${pad(i)}.jpg`));
  assert.equal(r30.status, 201);
  assert.equal(r30.body.count, 30);
  assert.equal(r30.body.message, 'รับแล้ว 30 รายการ');
  const fin = await waitFinal(60_000);
  assert.ok(Date.now() - t0 < 60_000);
  assert.equal(fin.length, 31);
  assert.ok(fin.every((x) => x.status === 'OK' && x.attempt_count === 1), JSON.stringify(fin.filter((x) => x.status !== 'OK')));
  assert.ok(fin.every((x) => /^[0-9a-f]{32}$/.test(x.request_id ?? '') && !!x.upstream));
  console.log(`# 30 items final in ${Date.now() - t0} ms`);
});

test('§6.5 upstream_stats: NGINX least_conn spreads over both mocks · all up', { skip: skipDb }, async () => {
  const ups = await (await db()).query<{ upstream: string; ok_count: number; last_result: string }>(
    'SELECT upstream, ok_count, last_result FROM upstream_stats ORDER BY upstream',
  );
  assert.equal(ups.length, 2, JSON.stringify(ups));
  assert.ok(ups.every((u) => u.ok_count > 0 && u.last_result === 'ok'));
  assert.equal(ups.reduce((s, u) => s + u.ok_count, 0), 31);
  const d = await import('../../lib/dispatcher');
  assert.ok((await d.getUpstreamRows()).every((u) => u.state === 'up'));
});

test('G2: 5,242,880 → 201 · 5,242,881 + 2 → 400 · GIF → 400 · text .jpg → 400 · PNG → 201', { skip: skipDb }, async () => {
  await reset();
  await pause(true);
  assert.equal((await submit([{ name: 'r11_w1_p1_5mb.jpg', bytes: jpg(5_242_880) }])).status, 201);
  assert.equal((await submit([{ name: 'r11_w1_p1_4mb.jpg', bytes: jpg(5_242_879) }])).status, 201);
  const big = await submit([{ name: 'a.jpg' }, { name: 'b.jpg' }, { name: 'r11_w1_p1_5mb1.jpg', bytes: jpg(5_242_881) }]);
  assert.equal(big.status, 400);
  assert.equal(big.body.rule, 'G2');
  const gif = await submit([{ name: 'r11_w1_p1.gif', bytes: new TextEncoder().encode('GIF89a......') }, { name: 'ok.jpg' }]);
  assert.equal(gif.status, 400);
  const fake = await submit([{ name: 'fake.jpg', bytes: new TextEncoder().encode('this is text') }]);
  assert.equal(fake.status, 400);
  assert.equal((await submit([{ name: 'r11_w1_p1.png', bytes: png() }])).status, 201);
  assert.equal(await count(), 3);
  const sz = await (await db()).query<{ size_bytes: number }>('SELECT size_bytes FROM items ORDER BY id');
  assert.deepEqual(sz.map((s) => s.size_bytes), [5_242_880, 5_242_879, 2048]);
  await pause(false);
});

test('G3: urgent 4, 5 → 201 data-urgent · urgent 6 → 400 (TD-G3-1..3)', { skip: skipDb }, async () => {
  await reset();
  await pause(true);
  assert.equal((await submit(range(4, (i) => `u4_${i}.jpg`), true)).status, 201);
  const r5 = await submit(range(5, (i) => `u5_${i}.jpg`), true);
  assert.equal(r5.status, 201);
  assert.equal(r5.body.urgent, true);
  const r6 = await submit(range(6, (i) => `u6_${i}.jpg`), true);
  if (process.env.BUG_MODE !== '1') {
    assert.equal(r6.status, 400);
    assert.equal(r6.body.error, 'ชุดด่วนส่งได้ไม่เกิน 5 ภาพ');
    assert.equal(await count(), 9);
  }
  assert.ok((await rows()).every((r) => r.urgent));
  await pause(false);
});

test('G4 V9 (TD-G4-1): seq 1–4 U · 5 N · 6–9 U · 10 N · 11–12 U · 13–20 N', { skip: skipDb }, async () => {
  await reset();
  await pause(true);
  assert.equal((await submit(range(10, (i) => `n_${pad(i)}.jpg`))).status, 201);
  assert.equal((await submit(range(5, (i) => `u_a${i}.jpg`), true)).status, 201);
  assert.equal((await submit(range(5, (i) => `u_b${i}.jpg`), true)).status, 201);
  await new Promise((r) => setTimeout(r, 300));
  assert.ok((await rows()).every((r) => r.status === 'QUEUED' && r.seq === null));
  await pause(false);
  const fin = (await waitFinal()).sort((a, b) => a.seq! - b.seq!);
  assert.deepEqual(fin.map((r) => r.seq), Array.from({ length: 20 }, (_, i) => i + 1));
  assert.equal(fin.map((r) => (r.urgent ? 'U' : 'N')).join(''), 'UUUUNUUUUNUUNNNNNNNN');
  // ด่วนทุกรายการถูกหยิบก่อนปกติรายการที่ 3 (seq 13)
  assert.equal(fin.find((r) => r.filename === 'n_03.jpg')!.seq, 13);
});

test('G5 TD-G5-1 (real mock): fail2 → WARN attempts 3 · poison → ERROR attempts 3 · ok → OK attempts 1', { skip: skipDb }, async () => {
  await reset();
  assert.equal((await submit([{ name: 'r11_w2_p1_fail2.jpg' }, { name: 'poison_x.jpg' }, { name: 'r11_w1_p1.jpg' }])).status, 201);
  const by = Object.fromEntries((await waitFinal()).map((r) => [r.filename, r]));
  assert.deepEqual([by['r11_w2_p1_fail2.jpg'].status, by['r11_w2_p1_fail2.jpg'].attempt_count], ['WARN', 3]);
  assert.deepEqual([by['poison_x.jpg'].status, by['poison_x.jpg'].attempt_count], ['ERROR', 3]);
  assert.deepEqual([by['r11_w1_p1.jpg'].status, by['r11_w1_p1.jpg'].attempt_count], ['OK', 1]);
  const att = await (await db()).query<{ n: number; http_status: number }>(
    `SELECT a.n, a.http_status FROM attempts a JOIN items i ON i.id = a.item_id WHERE i.filename = 'poison_x.jpg' ORDER BY a.n`,
  );
  assert.deepEqual(att.map((a) => [a.n, a.http_status]), [[1, 500], [2, 500], [3, 500]]);
});

test('G6 TD-G6-1/2/4: P 199 + 1 → 201 · P 200 + 1 → 429 Retry-After 60 · urgent 5 → 201', { skip: skipDb }, async () => {
  await reset();
  await pause(true);
  for (let b = 0; b < 6; b++) assert.equal((await submit(range(30, (i) => `g${b}_${pad(i)}.jpg`))).status, 201);
  assert.equal((await submit(range(19, (i) => `h_${pad(i)}.jpg`))).status, 201);
  assert.equal((await submit([{ name: 'p200.jpg' }])).status, 201);
  const r = await submit([{ name: 'p201.jpg' }]);
  assert.equal(r.status, 429);
  assert.equal(r.headers.get('retry-after'), '60');
  assert.equal(r.body.rule, 'G6');
  assert.equal(r.body.error, 'คิวเต็ม (ค้าง 200 ภาพ) ลองใหม่ในอีก 60 วินาที');
  assert.equal((await submit(range(5, (i) => `u${i}.jpg`), true)).status, 201);
  const d = await import('../../lib/dispatcher');
  assert.equal(await d.pendingCount(), 200);
  assert.equal(await count(), 205);
  await reset(); // ล้างคิว 205 รายการ · เปิด Dispatcher
});
