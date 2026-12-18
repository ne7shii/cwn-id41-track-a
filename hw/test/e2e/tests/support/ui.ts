import { expect, type Page } from '@playwright/test';
import { PASSWORD } from './env';
import type { FileSpec } from './data';
import { FINAL, type Resp } from './api';

export type Row = Record<string, string>;

/** P-LOGIN-FILL · คืน HTTP status ของ POST /api/auth/login (ไม่รอออกจาก /login) */
export async function loginFill(page: Page, user: string, pw = PASSWORD): Promise<number> {
  await page.goto('/login');
  await page.fill('[data-testid=login-username]', user);
  await page.fill('[data-testid=login-password]', pw);
  const [resp] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/api/auth/login') && r.request().method() === 'POST'),
    page.click('[data-testid=login-submit]'),
  ]);
  return resp.status();
}

/** P-LOGIN-OK · ล้างคุกกี้เดิมก่อน (สลับบัญชีใน context เดียวเพื่อให้ GIF ต่อเนื่อง) */
export async function login(page: Page, user: string, pw = PASSWORD): Promise<string> {
  await page.context().clearCookies();
  const st = await loginFill(page, user, pw);
  if (st !== 200) throw new Error(`P-LOGIN-OK ${user} → HTTP ${st}`);
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15_000 });
  return new URL(page.url()).pathname;
}

/** P-SUBMIT · คืน HTTP status · body · header ของ POST /api/batches */
export async function submit(page: Page, files: FileSpec[], urgent = false): Promise<Resp> {
  await page.goto('/submit');
  if (files.length) await page.setInputFiles('[data-testid=submit-files]', files.map((f) => ({ name: f.name, mimeType: f.mimeType, buffer: f.buffer })));
  if (urgent) await page.check('[data-testid=submit-urgent]');
  const [resp] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/api/batches') && r.request().method() === 'POST', { timeout: 30_000 }),
    page.click('[data-testid=submit-send]'),
  ]);
  const text = await resp.text().catch(() => '');
  let body: any = null;
  try { body = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ }
  // ให้ข้อความ submit-ok / submit-error ขึ้นใน GIF
  await page.locator('[data-testid=submit-ok], [data-testid=submit-error]').first().waitFor({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  return { status: resp.status(), body, text, headers: resp.headers() };
}

export async function submitError(page: Page): Promise<string | null> {
  const l = page.locator('[data-testid=submit-error]');
  if (!(await l.count()) || !(await l.first().isVisible())) return null;
  return (await l.first().innerText()).trim();
}

/** P-ROW ทุกแถว (dataset + ข้อความ rbc/wbc/plt) ตามลำดับใน DOM */
export async function rows(page: Page): Promise<Row[]> {
  return page.$$eval('[data-testid=result-row]', (els) =>
    els.map((e) => {
      const d: Record<string, string> = { ...(e as HTMLElement).dataset } as any;
      for (const c of ['rbc', 'wbc', 'plt']) {
        const td = e.querySelector(`[data-col=${c}]`);
        d[`${c}Text`] = td ? (td.textContent ?? '').trim() : '';
      }
      d.hasOverride = String(!!e.querySelector('[data-testid=override-open]'));
      return d;
    }),
  );
}

/** P-WAIT-FINAL(n) · เปิด /results แล้วรอจน result-row n แถวมีสถานะสุดท้าย (หมดเวลา 60 วินาที · NFR-06) */
export async function waitFinal(page: Page, n: number, timeoutMs = 60_000): Promise<Row[]> {
  if (!new URL(page.url()).pathname.startsWith('/results')) await page.goto('/results');
  let last: Row[] = [];
  await expect
    .poll(
      async () => {
        last = await rows(page);
        return last.filter((r) => FINAL.includes(r.status)).length >= n && last.length >= n ? 'ok' : `${last.filter((r) => FINAL.includes(r.status)).length}/${last.length}`;
      },
      { timeout: timeoutMs, intervals: [250, 500] , message: `P-WAIT-FINAL(${n})` },
    )
    .toBe('ok');
  return last;
}

export const rowOf = (list: Row[], item: string) => list.find((r) => r.item === item);

/** P-OVERRIDE ผ่านกล่องโต้ตอบ · คืน HTTP ของคำขอ (null = ไม่มีคำขอถึงเซิร์ฟเวอร์) + ข้อความ override-error */
export async function override(page: Page, item: string, status: string, reason: string): Promise<{ http: number | null; body: any; error: string | null; dialogOpen: boolean }> {
  if (!new URL(page.url()).pathname.startsWith('/results')) await page.goto('/results');
  await page.locator(`[data-testid=result-row][data-item="${item}"] [data-testid=override-open]`).click();
  await page.selectOption('[data-testid=override-status]', status);
  await page.fill('[data-testid=override-reason]', reason);
  const wait = page
    .waitForResponse((r) => /\/api\/items\/[^/]+\/override/.test(r.url()) && r.request().method() === 'POST', { timeout: 8000 })
    .catch(() => null);
  await page.click('[data-testid=override-submit]');
  const resp = await wait;
  let body: any = null;
  if (resp) body = await resp.json().catch(() => null);
  await page.waitForTimeout(700);
  const errL = page.locator('[data-testid=override-error]');
  const error = (await errL.count()) && (await errL.first().isVisible()) ? (await errL.first().innerText()).trim() : null;
  const dialogOpen = (await page.locator('[data-testid=override-dialog]').count()) > 0;
  return { http: resp ? resp.status() : null, body, error, dialogOpen };
}

export async function closeDialog(page: Page) {
  const c = page.locator('[data-testid=override-cancel]');
  if (await c.count()) await c.click().catch(() => {});
}

export type ReportRow = Record<string, string>;
/** P-REPORT · อ่าน report-row ทั้งหมด (dataset) */
export async function reportRows(page: Page): Promise<ReportRow[]> {
  return page.$$eval('[data-testid=report-row]', (els) => els.map((e) => ({ ...(e as HTMLElement).dataset }) as any));
}
export async function openReport(page: Page, date?: string): Promise<ReportRow[]> {
  if (!new URL(page.url()).pathname.startsWith('/report')) await page.goto('/report');
  await page.locator('[data-testid=report-date]').waitFor();
  if (date) {
    await page.fill('[data-testid=report-date]', date);
    await expect.poll(async () => (await reportRows(page)).every((r) => !r.date || r.date === date), { timeout: 10_000 }).toBe(true);
    await page.waitForTimeout(500);
  }
  await page.locator('[data-testid=report-row]').first().waitFor({ timeout: 10_000 }).catch(() => {});
  return reportRows(page);
}
export const reportOf = (list: ReportRow[], unit: string) => list.find((r) => r.unit === unit);

/** อ่าน /telemetry */
export async function readTelemetry(page: Page): Promise<{ pending: number; upstreams: { upstream: string; state: string; count: number }[] }> {
  if (!new URL(page.url()).pathname.startsWith('/telemetry')) await page.goto('/telemetry');
  else await page.reload();
  await page.locator('[data-testid=telemetry-pending]').waitFor();
  const pending = Number((await page.locator('[data-testid=telemetry-pending]').innerText()).trim());
  const upstreams = await page.$$eval('[data-testid=upstream-row]', (els) =>
    els.map((e) => ({ upstream: (e as HTMLElement).dataset.upstream ?? '', state: (e as HTMLElement).dataset.state ?? '', count: Number((e as HTMLElement).dataset.count) })),
  );
  return { pending, upstreams };
}

/** วันที่ Asia/Bangkok (YYYY-MM-DD) */
export function bangkokDate(d = new Date(), offsetDays = 0): string {
  const x = new Date(d.getTime() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(x);
}
