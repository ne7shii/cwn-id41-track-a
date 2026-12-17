/**
 * B03 · ทดสอบ G12 ผ่าน HTTP กับเว็บที่รันอยู่ (ข้ามเมื่อไม่ตั้ง BASE_URL)
 * รัน: cd web && BASE_URL=http://127.0.0.1:3430 npx tsx --test test/b03/g12.http.test.ts
 * ครอบคลุม TD-G12-2..5 · TD-G8-6 · TD-LOGIN-1 (ส่วน API) จาก ref/docs/TEST-DATA.md §3.2
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.BASE_URL;
const skip = !BASE;

async function login(username: string, password = 'Hw-test-pass'): Promise<{ status: number; cookie: string | null; body: any }> {
  const r = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const setCookie = r.headers.get('set-cookie');
  const cookie = setCookie ? setCookie.split(';')[0] : null;
  return { status: r.status, cookie, body: await r.json().catch(() => null) };
}

async function get(path: string, cookie?: string | null, method = 'GET') {
  return fetch(`${BASE}${path}`, { method, redirect: 'manual', headers: cookie ? { cookie } : {} });
}

function isLoginRedirect(r: Response) {
  return [302, 303, 307, 308].includes(r.status) && new URL(r.headers.get('location')!, BASE).pathname === '/login';
}

test('login: correct → HttpOnly cookie · wrong → 401', { skip }, async () => {
  const ok = await login('staff1');
  assert.equal(ok.status, 200);
  assert.ok(ok.cookie?.startsWith('bc_session='));
  assert.equal(ok.body.user.role, 'staff');
  assert.equal(ok.body.user.unit, 'U1');
  const r = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'staff1', password: 'Hw-test-pass' }),
  });
  assert.match(r.headers.get('set-cookie') ?? '', /HttpOnly/i);
  const bad = await login('staff1', 'wrong-pass');
  assert.equal(bad.status, 401);
  assert.equal(bad.cookie, null);
});

test('no session: pages → /login · API → 401', { skip }, async () => {
  for (const p of ['/submit', '/results', '/report', '/telemetry']) assert.ok(isLoginRedirect(await get(p)), p);
  for (const p of ['/api/batches', '/api/results', '/api/report.csv', '/api/telemetry', '/api/items/1/override']) {
    const method = p === '/api/batches' || p.endsWith('override') ? 'POST' : 'GET';
    assert.equal((await get(p, null, method)).status, 401, p);
  }
  assert.equal((await get('/api/auth/session')).status, 401);
});

test('forged cookie is rejected', { skip }, async () => {
  const fake = Buffer.from(JSON.stringify({ uid: 3, username: 'reviewer1', role: 'reviewer', unit: null, iat: 0, exp: 9e9 })).toString('base64url');
  assert.ok(isLoginRedirect(await get('/report', `bc_session=${fake}.AAAA`)));
  assert.equal((await get('/api/report.csv', `bc_session=${fake}.AAAA`)).status, 401);
});

test('G12 matrix', { skip }, async () => {
  const staff1 = (await login('staff1')).cookie;
  const reviewer1 = (await login('reviewer1')).cookie;
  const admin1 = (await login('admin1')).cookie;

  // TD-G12-2: admin1 เปิด /submit → /login · POST /api/batches → 403
  assert.ok(isLoginRedirect(await get('/submit', admin1)));
  assert.equal((await get('/api/batches', admin1, 'POST')).status, 403);
  // TD-G12-3 / TD-G8-6: override โดย admin1 / staff1 → 403
  assert.equal((await get('/api/items/1/override', admin1, 'POST')).status, 403);
  assert.equal((await get('/api/items/1/override', staff1, 'POST')).status, 403);
  // TD-G12-4 / TD-G12-5: staff1 เปิด /telemetry /report → /login
  assert.ok(isLoginRedirect(await get('/telemetry', staff1)));
  assert.ok(isLoginRedirect(await get('/report', staff1)));
  assert.equal((await get('/api/telemetry', staff1)).status, 403);
  assert.equal((await get('/api/report.csv', staff1)).status, 403);
  // reviewer: ส่งงานไม่ได้ · telemetry ไม่ได้
  assert.ok(isLoginRedirect(await get('/submit', reviewer1)));
  assert.ok(isLoginRedirect(await get('/telemetry', reviewer1)));
  assert.equal((await get('/api/batches', reviewer1, 'POST')).status, 403);
  // admin: /results /report ไม่ได้
  assert.ok(isLoginRedirect(await get('/results', admin1)));
  assert.ok(isLoginRedirect(await get('/report', admin1)));
  assert.equal((await get('/api/results', admin1)).status, 403);

  // ที่ได้รับอนุญาต: ไม่ถูก redirect ไป /login และไม่ได้ 401/403
  const allowed: Array<[string, string | null]> = [
    ['/submit', staff1], ['/results', staff1], ['/results', reviewer1], ['/report', reviewer1], ['/telemetry', admin1],
  ];
  for (const [p, c] of allowed) {
    const r = await get(p, c);
    assert.ok(!isLoginRedirect(r) && r.status !== 401 && r.status !== 403, `${p} → ${r.status}`);
  }
  const s = await (await get('/api/auth/session', reviewer1)).json();
  assert.equal(s.role, 'reviewer');
  assert.equal(s.unit, null);
});

test('logout clears cookie', { skip }, async () => {
  const r = await fetch(`${BASE}/api/auth/logout`, { method: 'POST', headers: { accept: 'application/json' } });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('set-cookie') ?? '', /bc_session=;.*Max-Age=0/i);
});
