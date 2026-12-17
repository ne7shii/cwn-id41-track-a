/**
 * B07 · ทดสอบหน้าเว็บและ API ของ B07 ผ่าน HTTP (ต้องมีเว็บที่รันอยู่ + test API · เรียก POST /api/test/reset)
 *
 *   BASE_URL=http://127.0.0.1:3430 TEST_KEY=hw-test-key npx tsx --test --test-concurrency=1 test/b07/web.http.test.ts
 *
 * ครอบคลุม: data-testid ทุกหน้าตาม DESIGN §7.4 · build-stamp ทุกหน้า · /results (ใหม่อยู่บน · data-* · หน่วย · override-open)
 * · override (G8 · 401/403 · [...reason.trim()].length ≥ 10 · ERROR 409 · original-status คงเดิม)
 * · /report วันนี้ Asia/Bangkok · report-row · CSV G11 ตรงกับ report-row · /telemetry · G12 ของ API ของ B07
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3430';
const TEST_KEY = process.env.TEST_KEY || 'hw-test-key';
const PASS = 'Hw-test-pass';

const jar = new Map<string, string>();

async function login(user: string): Promise<string> {
  if (jar.has(user)) return jar.get(user)!;
  const r = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: user, password: PASS }),
  });
  assert.equal(r.status, 200, `login ${user}`);
  const c = (r.headers.get('set-cookie') || '').split(';')[0];
  jar.set(user, c);
  return c;
}

async function get(path: string, user?: string): Promise<Response> {
  const headers: Record<string, string> = {};
  if (user) headers.cookie = await login(user);
  return fetch(BASE + path, { headers, redirect: 'manual' });
}

async function post(path: string, body: unknown, user?: string): Promise<Response> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (user) headers.cookie = await login(user);
  return fetch(BASE + path, { method: 'POST', headers, body: JSON.stringify(body), redirect: 'manual' });
}

const jpg = () => {
  const b = new Uint8Array(1024);
  b.set([0xff, 0xd8, 0xff, 0xe0]);
  return b;
};

async function submit(user: string, names: string[], urgent = false): Promise<Response> {
  const fd = new FormData();
  for (const n of names) fd.append('files[]', new Blob([jpg() as BlobPart]), n);
  if (urgent) fd.append('urgent', 'true');
  return fetch(`${BASE}/api/batches`, { method: 'POST', headers: { cookie: await login(user) }, body: fd });
}

type Item = { id: number; filename: string; unit: string; status: string; modelStatus: string | null; attempts: number; seq: number | null };

async function results(user: string): Promise<Item[]> {
  const r = await get('/api/results', user);
  assert.equal(r.status, 200);
  return ((await r.json()) as { items: Item[] }).items;
}

async function waitFinal(user: string, n: number, timeoutMs = 30_000): Promise<Item[]> {
  const t0 = Date.now();
  for (;;) {
    const xs = await results(user);
    if (xs.length >= n && xs.every((x) => !['QUEUED', 'PROCESSING'].includes(x.status))) return xs;
    if (Date.now() - t0 > timeoutMs) throw new Error('timeout waiting for final status');
    await new Promise((r) => setTimeout(r, 300));
  }
}

function attrsOf(html: string, testid: string): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  const re = new RegExp(`<[a-z]+\\b[^>]*data-testid="${testid}"[^>]*>`, 'g');
  for (const m of html.matchAll(re)) {
    const a: Record<string, string> = {};
    for (const am of m[0].matchAll(/([a-zA-Z-]+)="([^"]*)"/g)) a[am[1]] = am[2];
    out.push(a);
  }
  return out;
}

function bangkokToday(): string {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

const STAMP_RE = /data-testid="build-stamp"[^>]*>hw-41a-ycbr98 · (mock|gpu) · [0-9a-f]{7} · \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z/;

test('reset', async () => {
  const r = await fetch(`${BASE}/api/test/reset`, { method: 'POST', headers: { 'x-test-key': TEST_KEY } });
  assert.equal(r.status, 200);
});

test('/login: testids · build-stamp · wrong password → 401 (login-error ฝั่ง client)', async () => {
  const r = await get('/login');
  assert.equal(r.status, 200);
  const html = await r.text();
  for (const id of ['login-username', 'login-password', 'login-submit']) assert.ok(html.includes(`data-testid="${id}"`), id);
  assert.match(html, STAMP_RE);
  const bad = await post('/api/auth/login', { username: 'staff1', password: 'nope' });
  assert.equal(bad.status, 401);
  const e = await get('/login?error=1');
  assert.ok((await e.text()).includes('data-testid="login-error"'));
});

test('/submit: testids · accept · build-stamp · G12', async () => {
  const html = await (await get('/submit', 'staff1')).text();
  const f = attrsOf(html, 'submit-files')[0];
  assert.equal(f.type, 'file');
  assert.equal(f.accept, '.jpg,.jpeg,.png');
  assert.ok('multiple' in f || /data-testid="submit-files"[^>]*multiple|multiple[^>]*data-testid="submit-files"/.test(html));
  assert.equal(attrsOf(html, 'submit-urgent')[0].type, 'checkbox');
  assert.ok(html.includes('data-testid="submit-send"'));
  assert.match(html, STAMP_RE);
  for (const u of ['reviewer1', 'admin1']) {
    const r = await get('/submit', u);
    assert.equal(r.status, 307, `${u} /submit`);
    assert.match(r.headers.get('location') || '', /\/login/);
  }
  const anon = await get('/submit');
  assert.match(anon.headers.get('location') || '', /\/login/);
});

test('/results: ใหม่อยู่บน · data-* · หน่วย · override-open เฉพาะ reviewer', async () => {
  assert.equal((await submit('staff1', ['r12_w1_p1_a.jpg', 'r12_w1_p1_b.jpg', 'r11_w2_p1.jpg', 'r11_w3_p1.jpg', 'r0_w0_p0.jpg', 'poison_1.jpg'])).status, 201);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal((await submit('staff2', ['r12_w1_p1_u2.jpg'], true)).status, 201);
  const all = await waitFinal('reviewer1', 7);
  assert.equal(all.length, 7);
  assert.equal(all[0].filename, 'r12_w1_p1_u2.jpg', 'newest first');

  const html = await (await get('/results', 'reviewer1')).text();
  assert.match(html, STAMP_RE);
  const rows = attrsOf(html, 'result-row');
  assert.equal(rows.length, 7);
  assert.equal(rows[0]['data-item'], 'r12_w1_p1_u2.jpg');
  assert.equal(rows[0]['data-urgent'], 'true');
  assert.equal(rows[0]['data-unit'], 'U2');
  const byName = Object.fromEntries(rows.map((r) => [r['data-item'], r]));
  assert.equal(byName['r12_w1_p1_a.jpg']['data-status'], 'OK');
  assert.equal(byName['r12_w1_p1_a.jpg']['data-original-status'], 'OK');
  assert.equal(byName['r11_w2_p1.jpg']['data-status'], 'WARN');
  assert.equal(byName['r11_w3_p1.jpg']['data-status'], 'ALERT');
  assert.equal(byName['r0_w0_p0.jpg']['data-status'], 'INVALID');
  assert.equal(byName['poison_1.jpg']['data-status'], 'ERROR');
  assert.equal(byName['poison_1.jpg']['data-attempts'], '3');
  for (const r of rows) {
    for (const k of ['data-item', 'data-unit', 'data-urgent', 'data-status', 'data-original-status', 'data-seq', 'data-attempts', 'data-upstream', 'data-request-id']) {
      assert.ok(k in r, `${k} on result-row`);
    }
    assert.match(r['data-seq'], /^\d+$/);
    assert.ok(r['data-upstream'].length > 0);
    assert.ok(r['data-request-id'].length > 0);
    assert.equal(r['data-urgent'], r['data-item'] === 'r12_w1_p1_u2.jpg' ? 'true' : 'false');
  }
  assert.match(html, /data-col="rbc"/);
  assert.match(html, /data-col="wbc"/);
  assert.match(html, /data-col="plt"/);
  // override-open: 6 แถว (ไม่รวม ERROR)
  assert.equal(attrsOf(html, 'override-open').length, 6);

  const s1 = await (await get('/results', 'staff1')).text();
  const r1 = attrsOf(s1, 'result-row');
  assert.equal(r1.length, 6);
  assert.ok(r1.every((r) => r['data-unit'] === 'U1'));
  assert.equal(attrsOf(s1, 'override-open').length, 0);
  const s2 = await results('staff2');
  assert.deepEqual(s2.map((x) => x.unit), ['U2']);

  assert.equal((await get('/api/results')).status, 401);
  assert.equal((await get('/api/results', 'admin1')).status, 403);
  assert.equal((await get('/results', 'admin1')).status, 307);
});

test('override: G12 · reason ≥ 10 code points หลัง trim · ERROR 409 · original-status คงเดิม', async () => {
  const xs = await results('reviewer1');
  const ok = xs.find((x) => x.filename === 'r12_w1_p1_a.jpg')!;
  const err = xs.find((x) => x.filename === 'poison_1.jpg')!;
  const u2 = xs.find((x) => x.unit === 'U2')!;
  const url = `/api/items/${ok.id}/override`;

  assert.equal((await post(url, { status: 'WARN', reason: '1234567890' })).status, 401);
  assert.equal((await post(url, { status: 'WARN', reason: '1234567890' }, 'staff1')).status, 403);
  assert.equal((await post(url, { status: 'WARN', reason: '1234567890' }, 'admin1')).status, 403);

  for (const reason of ['123456789', '  123456789  ', '😀'.repeat(9), '', '\n\t 12345 \n']) {
    const r = await post(url, { status: 'WARN', reason }, 'reviewer1');
    assert.equal(r.status, 400, JSON.stringify(reason));
    assert.ok(((await r.json()) as { error: string }).error.length > 0);
  }
  assert.equal((await post(url, { status: 'BAD', reason: '1234567890' }, 'reviewer1')).status, 400);
  assert.equal((await results('reviewer1')).find((x) => x.id === ok.id)!.status, 'OK', 'nothing saved after rejects');

  const r10 = await post(url, { status: 'WARN', reason: '1234567890' }, 'reviewer1');
  assert.equal(r10.status, 200);
  const r11 = await post(`/api/items/${u2.id}/override`, { status: 'ALERT', reason: '😀'.repeat(11) }, 'reviewer1');
  assert.equal(r11.status, 200);
  const alias = await post('/api/override', { itemId: u2.id, status: 'INVALID', reason: 'ตรวจซ้ำด้วยกล้องแล้ว' }, 'reviewer1');
  assert.equal(alias.status, 200);
  assert.equal((await post(`/api/items/${err.id}/override`, { status: 'OK', reason: '1234567890' }, 'reviewer1')).status, 409);
  assert.equal((await post('/api/items/99999999/override', { status: 'OK', reason: '1234567890' }, 'reviewer1')).status, 404);

  const html = await (await get('/results', 'reviewer1')).text();
  const row = attrsOf(html, 'result-row').find((r) => r['data-item'] === 'r12_w1_p1_a.jpg')!;
  assert.equal(row['data-status'], 'WARN');
  assert.equal(row['data-original-status'], 'OK');
  const row2 = attrsOf(html, 'result-row').find((r) => r['data-item'] === 'r12_w1_p1_u2.jpg')!;
  assert.equal(row2['data-status'], 'INVALID');
  assert.equal(row2['data-original-status'], 'OK');
});

test('/report: วันนี้ Asia/Bangkok · report-row · CSV G11 ตรงกัน', async () => {
  const today = bangkokToday();
  const html = await (await get('/report', 'reviewer1')).text();
  assert.match(html, STAMP_RE);
  const d = attrsOf(html, 'report-date')[0];
  assert.equal(d.type, 'date');
  assert.equal(d.value, today);
  assert.ok(html.includes('data-testid="report-export-csv"'));
  const rows = attrsOf(html, 'report-row');
  assert.deepEqual(rows.map((r) => r['data-unit']), ['U1', 'U2']);
  const u1 = rows[0];
  // U1: OK 1 (อีกตัวถูกแก้เป็น WARN) · WARN 2 · ALERT 1 · INVALID 1 · ERROR 1 → 1/4 = 25.0 red
  assert.deepEqual(
    [u1['data-total'], u1['data-n-ok'], u1['data-n-warn'], u1['data-n-alert'], u1['data-n-invalid'], u1['data-n-error'], u1['data-ok-rate'], u1['data-alert']],
    ['6', '1', '2', '1', '1', '1', '25.0', 'red'],
  );
  // U2: INVALID 1 (หลังแก้) → NA none
  assert.equal(rows[1]['data-ok-rate'], 'NA');
  assert.equal(rows[1]['data-alert'], 'none');
  assert.equal(rows[1]['data-total'], '1');

  const csvRes = await get('/api/report.csv', 'reviewer1');
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.headers.get('content-type') || '', /text\/csv/);
  const lines = (await csvRes.text()).trim().split('\n');
  assert.equal(lines[0], 'date,unit,total,ok,warn,alert,invalid,error,ok_rate');
  assert.equal(lines[1], `${today},U1,6,1,2,1,1,1,25.0`);
  assert.equal(lines[2], `${today},U2,1,0,0,0,1,0,NA`);

  const api = (await (await get(`/api/report?date=${today}`, 'reviewer1')).json()) as { rows: { unit: string; okRate: string }[] };
  assert.equal(api.rows[0].okRate, '25.0');
  const empty = await (await get('/api/report.csv?date=2020-01-01', 'reviewer1')).text();
  assert.equal(empty, 'date,unit,total,ok,warn,alert,invalid,error,ok_rate\n2020-01-01,U1,0,0,0,0,0,0,NA\n2020-01-01,U2,0,0,0,0,0,0,NA\n');
  assert.equal((await get('/api/report?date=2020-13-45', 'reviewer1')).status, 400);
  const past = await (await get('/report?date=2020-01-01', 'reviewer1')).text();
  assert.equal(attrsOf(past, 'report-date')[0].value, '2020-01-01');

  assert.equal((await get('/api/report.csv', 'staff1')).status, 403);
  assert.equal((await get('/api/report', 'admin1')).status, 403);
  assert.equal((await get('/report', 'staff1')).status, 307);
});

test('/telemetry: telemetry-pending · upstream-row · admin เท่านั้น', async () => {
  const html = await (await get('/telemetry', 'admin1')).text();
  assert.match(html, STAMP_RE);
  assert.match(html, /data-testid="telemetry-pending"[^>]*>0</);
  const ups = attrsOf(html, 'upstream-row');
  assert.ok(ups.length >= 1);
  for (const u of ups) {
    assert.ok(u['data-upstream']);
    assert.match(u['data-state'], /^(up|down)$/);
    assert.match(u['data-count'], /^\d+$/);
  }
  const sum = ups.reduce((a, u) => a + Number(u['data-count']), 0);
  assert.equal(sum, 6, 'ok_count total = 6 successful items (poison never succeeds)');
  const api = (await (await get('/api/telemetry', 'admin1')).json()) as { pending: number };
  assert.equal(api.pending, 0);
  assert.equal((await get('/telemetry', 'staff1')).status, 307);
  assert.equal((await get('/telemetry', 'reviewer1')).status, 307);
  assert.equal((await get('/api/telemetry', 'reviewer1')).status, 403);
});

test('build-stamp ทุกหน้า · /api/me · หน้าแรก redirect ตามบทบาท', async () => {
  const forb = await (await get('/forbidden')).text();
  assert.match(forb, STAMP_RE);
  const me = (await (await get('/api/me', 'staff1')).json()) as { role: string; unit: string; buildStamp: string };
  assert.equal(me.role, 'staff');
  assert.equal(me.unit, 'U1');
  assert.match(me.buildStamp, /^hw-41a-ycbr98 · (mock|gpu) · [0-9a-f]{7} · \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z/);
  assert.equal((await get('/api/me')).status, 401);
  assert.match((await get('/', 'staff1')).headers.get('location') || '', /\/submit$/);
  assert.match((await get('/', 'reviewer1')).headers.get('location') || '', /\/results$/);
  assert.match((await get('/', 'admin1')).headers.get('location') || '', /\/telemetry$/);
});
