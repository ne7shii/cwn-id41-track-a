/**
 * B03 · unit test ของ lib/auth.ts (ไม่ต้องใช้ฐานข้อมูล)
 * รัน: cd web && npx tsx --test test/b03/auth.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  signSession, verifySession, accessFor, requireRole, hashPassword, verifyPassword, unitScope, homeFor, SESSION_COOKIE,
} from '../../lib/auth';

// lib/auth อ่าน SESSION_SECRET ตอนเรียกใช้ (ไม่ใช่ตอน import)
process.env.SESSION_SECRET = 'unit-test-secret';

const staff1 = { uid: 1, username: 'staff1', role: 'staff' as const, unit: 'U1' as const };
const reviewer1 = { uid: 3, username: 'reviewer1', role: 'reviewer' as const, unit: null };
const admin1 = { uid: 4, username: 'admin1', role: 'admin' as const, unit: null };

function reqWith(token?: string) {
  return new Request('http://localhost/api/x', { headers: token ? { cookie: `${SESSION_COOKIE}=${token}` } : {} });
}

test('sign → verify round trip', async () => {
  const t = await signSession(staff1);
  const s = await verifySession(t);
  assert.ok(s);
  assert.equal(s.username, 'staff1');
  assert.equal(s.role, 'staff');
  assert.equal(s.unit, 'U1');
});

test('tampered payload / signature rejected', async () => {
  const t = await signSession(staff1);
  const [body, sig] = t.split('.');
  const forged = Buffer.from(JSON.stringify({ ...staff1, role: 'reviewer', unit: null, iat: 0, exp: 9e9 })).toString('base64url');
  assert.equal(await verifySession(`${forged}.${sig}`), null);
  assert.equal(await verifySession(`${body}.${sig.slice(0, -2)}AA`), null);
  assert.equal(await verifySession(body), null);
  assert.equal(await verifySession(''), null);
  assert.equal(await verifySession('garbage.garbage'), null);
});

test('other secret rejected', async () => {
  const t = await signSession(staff1);
  process.env.SESSION_SECRET = 'another-secret';
  assert.equal(await verifySession(t), null);
  process.env.SESSION_SECRET = 'unit-test-secret';
  assert.ok(await verifySession(t));
});

test('expired session rejected', async () => {
  const now = Math.floor(Date.now() / 1000);
  const t = await signSession(staff1, 60, now - 120);
  assert.equal(await verifySession(t), null);
});

test('bcrypt hash/verify', async () => {
  const h = await hashPassword('Hw-test-pass', 4);
  assert.match(h, /^\$2[aby]\$/);
  assert.equal(await verifyPassword('Hw-test-pass', h), true);
  assert.equal(await verifyPassword('wrong-pass', h), false);
});

test('requireRole: 401 without session · 403 wrong role · session when allowed', async () => {
  const none = await requireRole(reqWith(), 'reviewer');
  assert.ok(none instanceof Response);
  assert.equal(none.status, 401);

  const st = await requireRole(reqWith(await signSession(staff1)), 'reviewer');
  assert.ok(st instanceof Response);
  assert.equal(st.status, 403);

  const ad = await requireRole(reqWith(await signSession(admin1)), 'staff');
  assert.ok(ad instanceof Response);
  assert.equal(ad.status, 403);

  const rv = await requireRole(reqWith(await signSession(reviewer1)), ['staff', 'reviewer']);
  assert.ok(!(rv instanceof Response));
  assert.equal(rv.username, 'reviewer1');
});

test('G12 access table', () => {
  const cases: Array<[string, unknown]> = [
    ['/login', 'public'],
    ['/api/auth/login', 'public'],
    ['/api/health', 'public'],
    ['/api/test/reset', 'public'],
    ['/logo.png', 'public'],
    ['/submit', ['staff']],
    ['/results', ['staff', 'reviewer']],
    ['/report', ['reviewer']],
    ['/telemetry', ['admin']],
    ['/telemetry/', ['admin']],
    ['/api/batches', ['staff']],
    ['/api/items/12/override', ['reviewer']],
    ['/api/override', ['reviewer']],
    ['/api/items/12', ['staff', 'reviewer']],
    ['/api/results', ['staff', 'reviewer']],
    ['/api/report', ['reviewer']],
    ['/api/report.csv', ['reviewer']],
    ['/api/telemetry', ['admin']],
    ['/api/me', 'any'],
    ['/', 'any'],
  ];
  for (const [p, want] of cases) assert.deepEqual(accessFor(p), want, p);
});

test('unitScope + homeFor', () => {
  assert.equal(unitScope({ ...staff1, iat: 0, exp: 0 }), 'U1');
  assert.equal(unitScope({ ...reviewer1, iat: 0, exp: 0 }), null);
  assert.equal(unitScope({ ...admin1, iat: 0, exp: 0 }), '__none__');
  assert.equal(homeFor('staff'), '/submit');
  assert.equal(homeFor('reviewer'), '/results');
  assert.equal(homeFor('admin'), '/telemetry');
});
