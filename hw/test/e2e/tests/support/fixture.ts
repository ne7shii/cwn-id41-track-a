import { test as base, expect, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { BASE_URL, VIDEO_DIR, mask } from './env';

type CheckRow = { label: string; expected: string; actual: string; pass: boolean | null };

const fmt = (v: unknown): string => {
  if (v === undefined) return 'undefined';
  if (typeof v === 'string') return v;
  try { return JSON.stringify(v); } catch { return String(v); }
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Checker: รวบรวมผลตรวจรายข้อ (ผลที่คาด ↔ ผลจริง) แล้วแสดงเป็นตารางใน GIF ก่อนตัดสิน
 * - ไม่แก้ผลให้ผ่าน: ทุก check ที่ไม่ตรงทำให้ TC ไม่ผ่านใน done()
 */
export class Checker {
  rows: CheckRow[] = [];
  notes: string[] = [];
  shown = false;
  constructor(public tc: string, public title: string, private info: TestInfo) {}

  eq(label: string, actual: unknown, expected: unknown): boolean {
    const pass = fmt(actual) === fmt(expected);
    this.rows.push({ label, expected: fmt(expected), actual: fmt(actual), pass });
    return pass;
  }
  ok(label: string, cond: boolean, expected: string, actual: unknown): boolean {
    this.rows.push({ label, expected, actual: fmt(actual), pass: !!cond });
    return !!cond;
  }
  /** ข้อมูลประกอบ (เวลา ms ฯลฯ) ไม่ใช้ตัดสิน */
  note(label: string, value: unknown) {
    this.rows.push({ label, expected: '(บันทึก)', actual: fmt(value), pass: null });
    this.notes.push(`${label}: ${fmt(value)}`);
    this.info.annotations.push({ type: 'note', description: mask(`${label}: ${fmt(value)}`) });
  }
  get failed() { return this.rows.filter((r) => r.pass === false); }

  html(extra?: { errors?: string[]; verdict?: string }): string {
    const failed = this.failed.length > 0 || (extra?.errors?.length ?? 0) > 0;
    const verdict = extra?.verdict ?? (failed ? 'ไม่ผ่าน (FAIL)' : 'ผ่าน (PASS)');
    const color = extra?.verdict ? '#b26a00' : failed ? '#c62828' : '#2e7d32';
    const dense = this.rows.length > 18;
    let list = this.rows;
    if (list.length > 30) list = [...this.rows.filter((r) => r.pass === false), ...this.rows.filter((r) => r.pass !== false)].slice(0, 30);
    const trs = list
      .map((r) => {
        const mark = r.pass === null ? 'ℹ' : r.pass ? '✔' : '✘';
        const c = r.pass === null ? '#555' : r.pass ? '#2e7d32' : '#c62828';
        return `<tr><td>${esc(mask(r.label))}</td><td>${esc(mask(r.expected)).slice(0, 220)}</td><td>${esc(mask(r.actual)).slice(0, 220)}</td><td style="color:${c};font-weight:700;text-align:center">${mark}</td></tr>`;
      })
      .join('');
    const more = this.rows.length > list.length ? `<div class="m">… และอีก ${this.rows.length - list.length} รายการ (ดู test/evidence/run/results.json)</div>` : '';
    const errs = (extra?.errors ?? []).map((e) => `<pre>${esc(mask(e)).slice(0, 900)}</pre>`).join('');
    return `<!doctype html><html><head><meta charset="utf-8"><style>
      body{font-family:'Noto Sans Thai','Noto Sans',Tahoma,sans-serif;margin:10px;font-size:${dense ? 10.5 : 12}px;color:#222;background:#fff}
      h1{font-size:16px;margin:0 0 4px} .v{display:inline-block;padding:3px 10px;color:#fff;border-radius:4px;background:${color};font-weight:700}
      table{border-collapse:collapse;width:100%;margin-top:6px;table-layout:fixed} td,th{border:1px solid #ccc;padding:${dense ? '0 4px' : '2px 5px'};vertical-align:top;word-break:break-all}
      th{background:#eee;text-align:left} th:nth-child(1){width:34%} th:nth-child(4){width:30px} .m{color:#666;margin-top:4px}
      pre{white-space:pre-wrap;background:#fff3f3;border:1px solid #e0b4b4;padding:4px;font-size:11px;max-height:150px;overflow:hidden;margin:6px 0 0}
    </style></head><body><h1>${esc(this.title)}</h1><div><span class="v">${esc(verdict)}</span>
      <span class="m"> BASE_URL ${esc(BASE_URL)} · ${new Date().toISOString()}</span></div>
      <table><tr><th>ตรวจ</th><th>ผลที่คาด</th><th>ผลจริง</th><th></th></tr>${trs}</table>${more}${errs}</body></html>`;
  }

  /** แสดงตารางผลใน GIF (page.setContent) แล้วค้างไว้ให้เห็น */
  async show(page: Page, opts: { hold?: number; errors?: string[]; verdict?: string } = {}) {
    await page.setContent(this.html(opts));
    this.shown = true;
    await page.waitForTimeout(opts.hold ?? 2200);
  }

  /** ตัดสิน: มี check ไม่ตรง → TC ไม่ผ่าน */
  done() {
    this.info.attachments.push({ name: 'checks.json', contentType: 'application/json', body: Buffer.from(JSON.stringify(this.rows.map((r) => ({ ...r, label: mask(r.label), expected: mask(r.expected), actual: mask(r.actual) })), null, 1)) });
    const f = this.failed;
    expect(f.map((r) => `${r.label}: คาด ${r.expected} · จริง ${r.actual}`), `${this.tc} มีผลไม่ตรง ${f.length} ข้อ`).toEqual([]);
  }
}

export type Rec = {
  tc: string;
  ck: Checker;
  /** เริ่มอัด (สร้าง context ที่อัดวิดีโอ) · เรียกหลังเตรียมข้อมูลเสร็จ (TEST-PLAN §2.2 ข้อ 7) */
  start(): Promise<Page>;
  readonly page: Page | undefined;
};

async function newRecordedContext(browser: Browser): Promise<BrowserContext> {
  fs.mkdirSync(VIDEO_DIR, { recursive: true });
  return browser.newContext({
    baseURL: BASE_URL,
    viewport: { width: 960, height: 600 },
    recordVideo: { dir: path.join(VIDEO_DIR, '_raw'), size: { width: 960, height: 600 } },
    locale: 'th-TH',
    timezoneId: 'Asia/Bangkok',
    acceptDownloads: true,
  });
}

export const test = base.extend<{ rec: Rec }>({
  rec: async ({ browser }, use, testInfo) => {
    const tc = (testInfo.title.match(/^(TC-[A-Z0-9]+-\d+)/) || [])[1] ?? testInfo.title.split(' ')[0];
    const ck = new Checker(tc, testInfo.title, testInfo);
    let context: BrowserContext | undefined;
    let page: Page | undefined;
    const t0 = Date.now();
    const rec: Rec = {
      tc,
      ck,
      async start() {
        if (page) return page;
        context = await newRecordedContext(browser);
        page = await context.newPage();
        return page;
      },
      get page() { return page; },
    };
    await use(rec);
    // ---- teardown: แสดงผล/ข้อผิดพลาดใน GIF ทุกกรณี แล้วเก็บวิดีโอ ----
    const failed = testInfo.status !== testInfo.expectedStatus;
    try {
      if (!page) await rec.start();
      if (!ck.shown || (failed && ck.failed.length === 0)) {
        await ck.show(page!, { errors: failed ? testInfo.errors.map((e) => (e.message ?? String(e)).replace(/\u001b\[[0-9;]*m/g, '')) : [], hold: 2600 });
      } else {
        await page!.waitForTimeout(300);
      }
    } catch { /* ไม่ให้การแสดงผลทำให้ teardown ล้ม */ }
    if (!testInfo.attachments.some((a) => a.name === 'checks.json')) {
      testInfo.attachments.push({ name: 'checks.json', contentType: 'application/json', body: Buffer.from(JSON.stringify(ck.rows.map((r) => ({ ...r, label: mask(r.label), expected: mask(r.expected), actual: mask(r.actual) })), null, 1)) });
    }
    const video = page?.video();
    await context?.close().catch(() => {});
    if (video) {
      const out = path.join(VIDEO_DIR, `${tc}.webm`);
      await video.saveAs(out).catch(() => {});
      await video.delete().catch(() => {});
      fs.writeFileSync(
        path.join(VIDEO_DIR, `${tc}.json`),
        JSON.stringify({ tc, title: testInfo.title, status: testInfo.status, ms: Date.now() - t0, at: new Date().toISOString() }),
      );
    }
  },
});

export { expect };
