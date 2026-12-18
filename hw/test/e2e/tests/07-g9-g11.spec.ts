import fs from 'node:fs';
import { test, type Checker } from './support/fixture';
import { apiGet, apiLogin, apiResults, reset, setPaused, waitFinalApi, apiSubmit } from './support/api';
import { sendGroups } from './support/fill';
import { imgs, seqNames } from './support/data';
import { bangkokDate, login, openReport, override, reportOf, reportRows, type ReportRow } from './support/ui';

type Exp = Partial<{ total: number; ok: number; warn: number; alert: number; invalid: number; error: number; rate: string; color: string }>;
function checkRep(ck: Checker, label: string, r: ReportRow | undefined, e: Exp) {
  const m: [keyof Exp, string][] = [['total', 'total'], ['ok', 'nOk'], ['warn', 'nWarn'], ['alert', 'nAlert'], ['invalid', 'nInvalid'], ['error', 'nError'], ['rate', 'okRate'], ['color', 'alert']];
  const exp: string[] = [];
  const act: string[] = [];
  for (const [k, attr] of m) {
    if (e[k] === undefined) continue;
    const name = k === 'rate' ? 'data-ok-rate' : k === 'color' ? 'data-alert' : k === 'total' ? 'data-total' : `data-n-${k}`;
    exp.push(`${name}=${e[k]}`);
    act.push(`${name}=${r?.[attr]}`);
  }
  ck.eq(label, act.join(' · '), exp.join(' · '));
}

async function reviewerReport(rec: { start(): Promise<import('@playwright/test').Page> }, date?: string) {
  const page = await rec.start();
  await login(page, 'reviewer1');
  await page.goto('/report');
  const rows = await openReport(page, date);
  await page.waitForTimeout(900);
  return { page, rows };
}

const TD_G9_1: [string, number][] = [['r11_w1_p1', 7], ['r11_w3_p1', 3], ['r0_w0_p0', 5], ['poison_x', 2]];
const TD_G10_1: [string, number][] = [['r11_w1_p1', 51], ['r11_w2_p1', 22]];
const TD_G10_2: [string, number][] = [['r11_w1_p1', 7], ['r11_w3_p1', 3]];

// ---------- G9 ----------
test('TC-G9-1 G9 ไม่นับ INVALID/ERROR ในอัตรา: 7/10 = 70.0', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  (await sendGroups('staff1', TD_G9_1)).staff.dispose();
  const { page, rows } = await reviewerReport(rec);
  checkRep(ck, 'U1', reportOf(rows, 'U1'), { total: 17, ok: 7, warn: 0, alert: 3, invalid: 5, error: 2, rate: '70.0', color: 'none' });
  checkRep(ck, 'U2', reportOf(rows, 'U2'), { total: 0, rate: 'NA' });
  await ck.show(page);
  ck.done();
});

test('TC-G9-2 G9 ตัวหาร 0 (INVALID ล้วน) → NA · ไม่แดง', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  (await sendGroups('staff1', [['r0_w0_p0', 3]])).staff.dispose();
  const { page, rows } = await reviewerReport(rec);
  checkRep(ck, 'U1', reportOf(rows, 'U1'), { total: 3, invalid: 3, rate: 'NA', color: 'none' });
  await ck.show(page);
  ck.done();
});

test('TC-G9-3 G9 ปัดครึ่งขึ้น 43.75 → 43.8 · แดง', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  (await sendGroups('staff1', [['r11_w1_p1', 7], ['r11_w2_p1', 9]])).staff.dispose();
  const { page, rows } = await reviewerReport(rec);
  checkRep(ck, 'U1', reportOf(rows, 'U1'), { total: 16, ok: 7, warn: 9, rate: '43.8', color: 'red' });
  await ck.show(page);
  ck.done();
});

test('TC-G9-4 G9 ใช้สถานะหลังแก้: ALERT → OK 1 แถว → 80.0', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  (await sendGroups('staff1', TD_G10_2)).staff.dispose();
  const page = await rec.start();
  await login(page, 'reviewer1');
  await page.goto('/results');
  await page.locator('[data-testid=result-row]').first().waitFor();
  const o = await override(page, 'r11_w3_p1_01.jpg', 'OK', 'recheck-ok-01');
  ck.eq('override r11_w3_p1_01 ALERT → OK HTTP', o.http, 200);
  await page.waitForTimeout(800);
  await page.goto('/report');
  const rows = await openReport(page);
  await page.waitForTimeout(900);
  checkRep(ck, 'U1', reportOf(rows, 'U1'), { total: 10, ok: 8, alert: 2, rate: '80.0', color: 'none' });
  await ck.show(page);
  ck.done();
});

test('TC-G9-5 G9 แยกหน่วย + การปัด 6.25 → 6.3 · 66.67 → 66.7', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  (await sendGroups('staff1', [['r11_w1_p1', 1], ['r11_w2_p1', 15]])).staff.dispose();
  (await sendGroups('staff2', [['r11_w1_p1', 2], ['r11_w2_p1', 1]])).staff.dispose();
  const { page, rows } = await reviewerReport(rec);
  checkRep(ck, 'U1', reportOf(rows, 'U1'), { total: 16, ok: 1, warn: 15, rate: '6.3', color: 'red' });
  checkRep(ck, 'U2', reportOf(rows, 'U2'), { total: 3, ok: 2, warn: 1, rate: '66.7', color: 'red' });
  ck.eq('จำนวน report-row (1 แถวต่อหน่วย)', rows.length, 2);
  await ck.show(page);
  ck.done();
});

test('TC-G9-6 G9 วันตาม Asia/Bangkok (ค่าเริ่ม report-date · receivedAt · เมื่อวาน)', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const { staff } = await sendGroups('staff1', [['r11_w1_p1', 3]]);
  const items = await apiResults(staff);
  await staff.dispose();
  const today = bangkokDate();
  const yesterday = bangkokDate(new Date(), -1);
  const { page, rows } = await reviewerReport(rec);
  ck.eq('ค่าเริ่ม report-date = วันนี้ Asia/Bangkok', await page.locator('[data-testid=report-date]').inputValue(), today);
  ck.eq('ทุกแถว receivedAt → วันที่ Bangkok', [...new Set(items.map((i) => bangkokDate(new Date(i.receivedAt))))], [today]);
  checkRep(ck, `U1 วันนี้ ${today}`, reportOf(rows, 'U1'), { total: 3, rate: '100.0' });
  const rowsY = await openReport(page, yesterday);
  await page.waitForTimeout(900);
  checkRep(ck, `U1 เมื่อวาน ${yesterday}`, reportOf(rowsY, 'U1'), { total: 0, rate: 'NA', color: 'none' });
  const utc = items.map((i) => i.receivedAt);
  ck.note('เวลาส่งจริง (UTC)', utc.join(' · '));
  const cross = items.some((i) => Date.parse(i.receivedAt) % 86_400_000 >= 16 * 3600e3 + 59 * 60e3 && Date.parse(i.receivedAt) % 86_400_000 <= 17 * 3600e3 + 60e3);
  ck.note('ขอบวัน 17:00:00 UTC', cross ? 'มีแถวใกล้เส้น (ดูเวลา)' : 'ขอบวันยังไม่ถูกพิสูจน์ (ไม่ได้ส่งคร่อม 17:00:00 UTC · L-1)');
  await ck.show(page);
  ck.done();
});

test('TC-G9-7 G9 total ไม่นับรายการที่ยังไม่มีสถานะสุดท้าย (QUEUED)', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  await setPaused(true);
  const staff = await apiLogin('staff1');
  ck.eq('ส่ง 4 รายการ (ค้าง QUEUED)', (await apiSubmit(staff, imgs(seqNames('r11_w1_p1', 4)))).status, 201);
  const { page, rows } = await reviewerReport(rec);
  checkRep(ck, 'U1 ขณะค้าง QUEUED', reportOf(rows, 'U1'), { total: 0, rate: 'NA' });
  await setPaused(false);
  await waitFinalApi(staff, 4);
  await staff.dispose();
  await page.reload();
  const rows2 = await openReport(page);
  await page.waitForTimeout(900);
  checkRep(ck, 'U1 หลังเสร็จ', reportOf(rows2, 'U1'), { total: 4, ok: 4, rate: '100.0' });
  await ck.show(page);
  ck.done();
});

// ---------- G10 ----------
test('TC-G10-1 G10 69.9 → แดง (51/73)', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  (await sendGroups('staff1', TD_G10_1, { chunks: [30, 30, 13] })).staff.dispose();
  const { page, rows } = await reviewerReport(rec);
  checkRep(ck, 'U1', reportOf(rows, 'U1'), { total: 73, ok: 51, warn: 22, rate: '69.9', color: 'red' });
  await ck.show(page);
  ck.done();
});

test('TC-G10-2 G10 70.0 → ไม่แดง (7/10)', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  (await sendGroups('staff1', TD_G10_2)).staff.dispose();
  const { page, rows } = await reviewerReport(rec);
  checkRep(ck, 'U1', reportOf(rows, 'U1'), { total: 10, ok: 7, alert: 3, rate: '70.0', color: 'none' });
  await ck.show(page);
  ck.done();
});

test('TC-G10-3 G10 70.1 → ไม่แดง (47/67)', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  (await sendGroups('staff1', [['r11_w1_p1', 47], ['r5_w1_p1', 20]], { chunks: [30, 30, 7] })).staff.dispose();
  const { page, rows } = await reviewerReport(rec);
  checkRep(ck, 'U1', reportOf(rows, 'U1'), { total: 67, ok: 47, warn: 20, rate: '70.1', color: 'none' });
  await ck.show(page);
  ck.done();
});

test('TC-G10-4 G10 แดงหายเมื่อแก้ผล WARN → OK: 69.9 red → 71.2 none', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  (await sendGroups('staff1', TD_G10_1, { chunks: [30, 30, 13] })).staff.dispose();
  const { page, rows } = await reviewerReport(rec);
  checkRep(ck, 'U1 ก่อนแก้', reportOf(rows, 'U1'), { total: 73, ok: 51, warn: 22, rate: '69.9', color: 'red' });
  await page.goto('/results');
  await page.locator('[data-testid=result-row]').first().waitFor();
  const o = await override(page, 'r11_w2_p1_01.jpg', 'OK', 'recheck-ok-01');
  ck.eq('override r11_w2_p1_01 WARN → OK HTTP', o.http, 200);
  await page.waitForTimeout(700);
  await page.goto('/report');
  const rows2 = await openReport(page);
  await page.waitForTimeout(900);
  checkRep(ck, 'U1 หลังแก้', reportOf(rows2, 'U1'), { total: 73, ok: 52, warn: 21, rate: '71.2', color: 'none' });
  await ck.show(page);
  ck.done();
});

test('TC-G10-5 G10 ปัดก่อนเทียบเกณฑ์: 142/203 = 69.9507 → 70.0 ไม่แดง', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  (await sendGroups('staff1', [['r11_w1_p1', 142], ['r11_w2_p1', 61]])).staff.dispose();
  const { page, rows } = await reviewerReport(rec);
  checkRep(ck, 'U1', reportOf(rows, 'U1'), { total: 203, ok: 142, warn: 61, rate: '70.0', color: 'none' });
  await ck.show(page);
  ck.done();
});

// ---------- G11 ----------
const CSV_HEAD = 'date,unit,total,ok,warn,alert,invalid,error,ok_rate';
async function downloadCsv(page: import('@playwright/test').Page): Promise<string> {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15_000 }), page.click('[data-testid=report-export-csv]')]);
  const p = await dl.path();
  return fs.readFileSync(p!, 'utf8');
}
const csvLines = (s: string) => s.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.length);
const rowToCsv = (d: string, r?: ReportRow) => (r ? [d, r.unit, r.total, r.nOk, r.nWarn, r.nAlert, r.nInvalid, r.nError, r.okRate].join(',') : '(ไม่มี report-row)');

test('TC-G11-1 G11 CSV หัวคอลัมน์ · 1 แถวต่อหน่วย · ตรงกับ report-row', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  (await sendGroups('staff1', TD_G9_1)).staff.dispose();
  const today = bangkokDate();
  const { page, rows } = await reviewerReport(rec);
  const csv = await downloadCsv(page);
  const lines = csvLines(csv);
  ck.eq('บรรทัดแรก', lines[0], CSV_HEAD);
  ck.eq('จำนวนแถวข้อมูล (1 ต่อหน่วย)', lines.length - 1, 2);
  ck.eq('แถว U1', lines.find((l) => l.split(',')[1] === 'U1'), `${today},U1,17,7,0,3,5,2,70.0`);
  ck.eq('แถว U2', lines.find((l) => l.split(',')[1] === 'U2'), `${today},U2,0,0,0,0,0,0,NA`);
  for (const u of ['U1', 'U2']) ck.eq(`CSV ${u} = report-row ${u}`, lines.find((l) => l.split(',')[1] === u), rowToCsv(today, reportOf(rows, u)));
  ck.note('CSV', csv.trim());
  await ck.show(page);
  ck.done();
});

test('TC-G11-2 G11 CSV เป็นของวันที่เลือก · staff1 → 403', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  (await sendGroups('staff1', [['r11_w1_p1', 7], ['r11_w2_p1', 9]])).staff.dispose();
  const today = bangkokDate();
  const yesterday = bangkokDate(new Date(), -1);
  const { page } = await reviewerReport(rec);
  await openReport(page, yesterday);
  const csvY = csvLines(await downloadCsv(page));
  ck.eq('CSV เมื่อวาน: หัว', csvY[0], CSV_HEAD);
  ck.ok(`CSV เมื่อวาน: ช่อง date = ${yesterday} ทุกแถว`, csvY.length > 1 && csvY.slice(1).every((l) => l.startsWith(`${yesterday},`)), yesterday, csvY.slice(1));
  ck.ok('CSV เมื่อวาน: ทุกหน่วย 0 · NA', csvY.slice(1).every((l) => /^[^,]+,U\d+,0,0,0,0,0,0,NA$/.test(l)), '<date>,<unit>,0,0,0,0,0,0,NA', csvY.slice(1));
  await openReport(page, today);
  const csvT = csvLines(await downloadCsv(page));
  ck.eq('CSV วันนี้: แถว U1', csvT.find((l) => l.split(',')[1] === 'U1'), `${today},U1,16,7,9,0,0,0,43.8`);
  await page.waitForTimeout(600);
  const staff = await apiLogin('staff1');
  const r = await apiGet(staff, `/api/report.csv?date=${today}`);
  await staff.dispose();
  ck.eq('staff1 GET /api/report.csv', r.status, 403);
  await ck.show(page);
  ck.done();
});

void reportRows;
