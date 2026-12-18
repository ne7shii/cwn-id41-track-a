import { test } from './support/fixture';
import { anonApi, rawLogin } from './support/api';
import { login, loginFill } from './support/ui';
import { STUDENT_TAG } from './support/env';

const STAMP_RE = /^hw-41a-ycbr98 · mock · [0-9a-f]{7} · (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)$/;

// TEST-PLAN §6 ข้อ 2 · กลุ่มไม่ทำลายสถานะ
test('TC-API-1 GET /api/health → 200 {"status":"ok"}', async ({ rec }) => {
  const { ck } = rec;
  const api = await anonApi();
  const r = await api.get('/api/health');
  const text = await r.text();
  await api.dispose();
  ck.eq('HTTP', r.status(), 200);
  let body: unknown = null;
  try { body = JSON.parse(text); } catch { body = text; }
  ck.eq('body JSON', body, { status: 'ok' });
  const page = await rec.start();
  await page.goto('/api/health');
  await page.waitForTimeout(1200);
  await ck.show(page);
  ck.done();
});

test('TC-STAMP-1 build-stamp ทุกหน้า', async ({ rec }) => {
  const { ck } = rec;
  const page = await rec.start();
  const checkStamp = async (where: string) => {
    const l = page.locator('[data-testid=build-stamp]');
    const n = await l.count();
    ck.eq(`${where}: จำนวน build-stamp`, n, 1);
    const txt = n ? (await l.first().innerText()).trim() : '';
    const m = txt.match(STAMP_RE);
    ck.ok(`${where}: รูปแบบ ${STAMP_RE.source}`, !!m, 'ตรง regex', txt);
    if (m) {
      const diff = Math.abs(Date.parse(m[1]) - Date.now()) / 1000;
      ck.ok(`${where}: เวลา UTC ต่างจากเครื่องทดสอบ ≤ 120 s`, diff <= 120, '≤ 120 s', `${diff.toFixed(1)} s`);
    }
    ck.ok(`${where}: STUDENT_TAG · AI_MODE`, txt.startsWith(`${STUDENT_TAG} · mock · `), `${STUDENT_TAG} · mock`, txt.split(' · ').slice(0, 2).join(' · '));
    await page.waitForTimeout(400);
  };
  await page.goto('/login');
  await checkStamp('/login (ไม่ล็อกอิน)');
  await login(page, 'staff1');
  await page.goto('/submit');
  await checkStamp('/submit (staff1)');
  await login(page, 'reviewer1');
  await page.goto('/results');
  await checkStamp('/results (reviewer1)');
  await page.goto('/report');
  await checkStamp('/report (reviewer1)');
  await login(page, 'admin1');
  await page.goto('/telemetry');
  await checkStamp('/telemetry (admin1)');
  await ck.show(page);
  ck.done();
});

test('TC-AUTH-1 ล็อกอินครบ 4 บัญชี · ปลายทางตามบทบาท · ออกจากระบบ', async ({ rec }) => {
  const { ck } = rec;
  const page = await rec.start();
  const dest: Record<string, string> = { staff1: '/submit', staff2: '/submit', reviewer1: '/results', admin1: '/telemetry' };
  for (const u of Object.keys(dest)) {
    await page.context().clearCookies();
    const st = await loginFill(page, u);
    ck.eq(`${u}: HTTP login`, st, 200);
    await page.waitForURL((x) => !x.pathname.startsWith('/login'), { timeout: 15_000 }).catch(() => {});
    ck.eq(`${u}: ปลายทาง`, new URL(page.url()).pathname, dest[u]);
    ck.eq(`${u}: login-error`, await page.locator('[data-testid=login-error]').count(), 0);
    ck.ok(`${u}: build-stamp มองเห็น`, await page.locator('[data-testid=build-stamp]').isVisible(), 'มองเห็น', await page.locator('[data-testid=build-stamp]').isVisible());
    const cookies = await page.context().cookies();
    ck.ok(`${u}: มีคุกกี้ bc_session`, cookies.some((c) => c.name === 'bc_session'), 'มี', cookies.map((c) => c.name));
    await page.waitForTimeout(400);
    const btn = page.getByRole('button', { name: /ออกจากระบบ|logout/i }).or(page.getByRole('link', { name: /ออกจากระบบ|logout/i }));
    await btn.first().click();
    await page.waitForURL((x) => x.pathname.startsWith('/login'), { timeout: 10_000 }).catch(() => {});
    await page.goto('/results');
    ck.eq(`${u}: หลังออกจากระบบ เปิด /results →`, new URL(page.url()).pathname, '/login');
  }
  await ck.show(page);
  ck.done();
});

test('TC-AUTH-2 รหัสผ่านผิด / ผู้ใช้ไม่มีอยู่ เข้าไม่ได้', async ({ rec }) => {
  const { ck } = rec;
  const page = await rec.start();
  for (const [u, pw] of [['staff1', 'wrong-pass'], ['nobody', 'Hw-test-pass']]) {
    await page.context().clearCookies();
    const st = await loginFill(page, u, pw);
    ck.ok(`${u}/${pw}: HTTP ไม่ใช่ 2xx`, st < 200 || st >= 300, 'ไม่ใช่ 2xx', st);
    const err = page.locator('[data-testid=login-error]');
    await err.waitFor({ timeout: 5000 }).catch(() => {});
    ck.ok(`${u}: login-error มองเห็น`, await err.isVisible().catch(() => false), 'มองเห็น', (await err.count()) ? await err.innerText() : 'ไม่มี');
    await page.waitForTimeout(500);
    ck.eq(`${u}: URL ยังเป็น /login`, new URL(page.url()).pathname, '/login');
    const cookies = await page.context().cookies();
    ck.ok(`${u}: ไม่มีคุกกี้ bc_session`, !cookies.some((c) => c.name === 'bc_session'), 'ไม่มี', cookies.map((c) => c.name));
    await page.goto('/submit');
    ck.eq(`${u}: เปิด /submit ต่อ →`, new URL(page.url()).pathname, '/login');
    const raw = await rawLogin(u, pw);
    ck.note(`${u}: API POST /api/auth/login (ค่าจริง)`, `${raw.resp.status} ${raw.resp.text.slice(0, 80)}`);
  }
  await ck.show(page);
  ck.done();
});
