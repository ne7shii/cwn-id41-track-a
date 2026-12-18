import type { Page } from '@playwright/test';
import { test, type Checker } from './support/fixture';
import { anonApi, apiGet, apiLogin, apiOverride, apiResults, apiSubmit, reset, waitFinalApi } from './support/api';
import { img } from './support/data';
import { login, rows } from './support/ui';

/** เปิดหน้าโดยไม่มีสิทธิ์ → redirect /login หรือ 403 */
async function denied(ck: Checker, page: Page, path: string, who: string, needNext = false) {
  const resp = await page.goto(path);
  const u = new URL(page.url());
  const ok = u.pathname === '/login' || resp?.status() === 403;
  ck.ok(`${who}: เปิด ${path} → redirect /login หรือ 403`, ok, '/login หรือ 403', `${u.pathname}${u.search} (HTTP ${resp?.status()})`);
  if (needNext) ck.ok(`${who}: ${path} → มี next=`, u.searchParams.has('next'), 'next=…', u.search);
  await page.waitForTimeout(500);
}

async function staffItem(user = 'staff1', name = 'r11_w1_p1_01.jpg'): Promise<number> {
  const s = await apiLogin(user);
  const r = await apiSubmit(s, [img(name)]);
  if (r.status !== 201) throw new Error(`setup ${user} → ${r.status}`);
  await waitFinalApi(s, (await apiResults(s)).length);
  const id = (await apiResults(s)).find((i) => i.filename === name)!.id;
  await s.dispose();
  return id;
}

async function reviewerCheckSame(ck: Checker, id: number, count: number) {
  const rv = await apiLogin('reviewer1');
  const items = await apiResults(rv);
  await rv.dispose();
  const it = items.find((i) => i.id === id);
  ck.eq('reviewer1: แถวเดิม status/modelStatus', `${it?.status}/${it?.modelStatus}`, 'OK/OK');
  ck.eq('reviewer1: จำนวนแถวทั้งระบบ (ไม่มีแถวใหม่)', items.length, count);
}

test('TC-G12-1 G12 staff เห็นเฉพาะหน่วยตัวเอง (UI + API)', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const s1 = await apiLogin('staff1');
  await apiSubmit(s1, [img('r11_w1_p1_01.jpg'), img('r11_w1_p1_02.jpg')]);
  const s2 = await apiLogin('staff2');
  await apiSubmit(s2, [img('r11_w2_p1_01.jpg')]);
  await waitFinalApi(s1, 2);
  await waitFinalApi(s2, 1);
  const page = await rec.start();
  await login(page, 'staff2');
  await page.goto('/results');
  await page.locator('[data-testid=result-row]').first().waitFor();
  await page.waitForTimeout(1000);
  const r2 = await rows(page);
  ck.eq('staff2 /results: data-unit', r2.map((r) => r.unit), ['U2']);
  ck.eq('staff2 /results: override-open', await page.locator('[data-testid=override-open]').count(), 0);
  const a = await apiResults(s2);
  const b = await apiResults(s2, '?unit=U1');
  ck.eq('staff2 GET /api/results หน่วย', [...new Set(a.map((i) => i.unit))], ['U2']);
  ck.eq('staff2 GET /api/results?unit=U1 แถว U1', b.filter((i) => i.unit === 'U1').length, 0);
  await login(page, 'staff1');
  await page.goto('/results');
  await page.locator('[data-testid=result-row]').first().waitFor();
  await page.waitForTimeout(1000);
  const r1 = await rows(page);
  ck.eq('staff1 /results: data-unit', r1.map((r) => r.unit), ['U1', 'U1']);
  await s1.dispose();
  await s2.dispose();
  await ck.show(page);
  ck.done();
});

test('TC-G12-2 G12 admin: /telemetry เท่านั้น · ส่งงาน/แก้ผล → 403', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const id = await staffItem(); // P-ID
  const page = await rec.start();
  const dest = await login(page, 'admin1');
  ck.eq('admin1 ปลายทางหลังล็อกอิน', dest, '/telemetry');
  for (const p of ['/submit', '/results', '/report']) await denied(ck, page, p, 'admin1');
  const admin = await apiLogin('admin1');
  const fd = await apiSubmit(admin, [img('r11_w1_p1_99.jpg')]);
  ck.eq('admin1 POST /api/batches (1 ไฟล์ถูกต้อง)', fd.status, 403);
  const ov = await apiOverride(admin, id, 'WARN', 'blurry-0010');
  ck.eq(`admin1 POST /api/items/${id}/override (body ถูกต้อง)`, ov.status, 403);
  await admin.dispose();
  await reviewerCheckSame(ck, id, 1);
  const resp = await page.goto('/telemetry');
  ck.eq('admin1 เปิด /telemetry', `${new URL(page.url()).pathname} ${resp?.status()}`, '/telemetry 200');
  await page.waitForTimeout(800);
  await ck.show(page);
  ck.done();
});

test('TC-G12-3 G12 staff เข้า /telemetry /report ไม่ได้ · report.csv → 403', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  await denied(ck, page, '/telemetry', 'staff1');
  await denied(ck, page, '/report', 'staff1');
  const s = await apiLogin('staff1');
  ck.eq('staff1 GET /api/report.csv', (await apiGet(s, '/api/report.csv')).status, 403);
  await s.dispose();
  await ck.show(page);
  ck.done();
});

test('TC-G12-4 G12 reviewer เห็นทุกหน่วย · แก้ผลได้ · ส่งงาน/telemetry ไม่ได้', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  await staffItem('staff1', 'r11_w1_p1_01.jpg');
  await staffItem('staff2', 'r11_w1_p1_02.jpg');
  const page = await rec.start();
  await login(page, 'reviewer1');
  await page.goto('/results');
  await page.locator('[data-testid=result-row]').first().waitFor();
  await page.waitForTimeout(1000);
  const list = await rows(page);
  ck.eq('reviewer เห็นหน่วย', [...new Set(list.map((r) => r.unit))].sort(), ['U1', 'U2']);
  const nonErr = list.filter((r) => r.status !== 'ERROR');
  ck.eq('มี override-open ทุกแถวที่ไม่ใช่ ERROR', nonErr.filter((r) => r.hasOverride === 'true').length, nonErr.length);
  await denied(ck, page, '/submit', 'reviewer1');
  await denied(ck, page, '/telemetry', 'reviewer1');
  const rv = await apiLogin('reviewer1');
  ck.eq('reviewer1 POST /api/batches', (await apiSubmit(rv, [img('r11_w1_p1_99.jpg')])).status, 403);
  await rv.dispose();
  await ck.show(page);
  ck.done();
});

test('TC-G12-5 G12 ไม่ได้เข้าสู่ระบบ: หน้า → /login?next= · API → 401', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const id = await staffItem(); // P-ID
  const page = await rec.start();
  await page.context().clearCookies();
  for (const p of ['/results', '/submit', '/report', '/telemetry']) await denied(ck, page, p, 'ไม่ล็อกอิน', true);
  const anon = await anonApi();
  ck.eq('POST /api/batches (ไฟล์ถูกต้อง)', (await apiSubmit(anon, [img('r11_w1_p1_99.jpg')])).status, 401);
  ck.eq(`POST /api/items/${id}/override (body ถูกต้อง)`, (await apiOverride(anon, id, 'WARN', 'blurry-0010')).status, 401);
  ck.eq('GET /api/report.csv', (await apiGet(anon, '/api/report.csv')).status, 401);
  await anon.dispose();
  await reviewerCheckSame(ck, id, 1);
  await ck.show(page);
  ck.done();
});
