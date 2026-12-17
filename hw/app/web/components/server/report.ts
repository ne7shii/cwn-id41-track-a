/**
 * web/components/server/report.ts · รายงานรายวัน (B07 · G9 · G10 · G11 · DESIGN §7.4)
 *
 * query เดียวใช้ทั้ง report-row (/report · GET /api/report) และ CSV (GET /api/report.csv) → ตัวเลขตรงกันเสมอ
 * - วันที่ = วันที่ส่ง (received_at) ตาม Asia/Bangkok
 * - ใช้สถานะหลังแก้ (items.status) · QUEUED/PROCESSING ไม่นับ
 * - 1 แถวต่อหน่วย U1 · U2 เสมอ (หน่วยอื่นที่พบต่อท้าย)
 */
import { query } from '@/lib/db';
import { bangkokDate, bangkokDayRange, makeRow, toCsv, type ReportRow, type Tally } from '@/lib/report';
import type { ReportRowDto } from '../types';

export const REPORT_UNITS = ['U1', 'U2'] as const;

/** ตรวจรูปแบบวันที่ YYYY-MM-DD และเป็นวันที่จริง · ไม่ถูกต้อง → null */
export function parseReportDate(v: string | null | undefined): string | null {
  if (!v) return null;
  const s = v.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return null;
  return s;
}

export function todayBangkok(): string {
  return bangkokDate(new Date());
}

export async function dailyReport(date: string): Promise<ReportRow[]> {
  const { start, end } = bangkokDayRange(date);
  const rows = await query<{ unit: string; status: string; n: number }>(
    `SELECT unit, status, count(*)::int AS n
       FROM items
      WHERE received_at >= $1 AND received_at < $2
        AND status IN ('OK','WARN','ALERT','INVALID','ERROR')
      GROUP BY unit, status`,
    [start, end],
  );
  const by = new Map<string, Tally>();
  for (const u of REPORT_UNITS) by.set(u, { ok: 0, warn: 0, alert: 0, invalid: 0, error: 0 });
  for (const r of rows) {
    const t = by.get(r.unit) ?? { ok: 0, warn: 0, alert: 0, invalid: 0, error: 0 };
    const key = r.status.toLowerCase() as keyof Tally;
    if (key in t) t[key] += r.n;
    by.set(r.unit, t);
  }
  const extra = [...by.keys()].filter((u) => !(REPORT_UNITS as readonly string[]).includes(u)).sort();
  return [...REPORT_UNITS, ...extra].map((u) => makeRow(date, u, by.get(u)!));
}

export function toDto(r: ReportRow): ReportRowDto {
  return {
    date: r.date,
    unit: r.unit,
    total: r.total,
    ok: r.ok,
    warn: r.warn,
    alert: r.alert,
    invalid: r.invalid,
    error: r.error,
    okRate: r.okRate.text,
    flag: r.okRate.red ? 'red' : 'none',
  };
}

export async function dailyReportDto(date: string): Promise<ReportRowDto[]> {
  return (await dailyReport(date)).map(toDto);
}

/** G11: date,unit,total,ok,warn,alert,invalid,error,ok_rate */
export async function dailyReportCsv(date: string): Promise<string> {
  return toCsv(await dailyReport(date));
}
