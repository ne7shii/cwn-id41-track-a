// รายงานรายวัน G9 · G10 · G11 (DESIGN §7.4 · REQUIREMENTS BR-G9..G11)
// อัตราปกติคิดด้วยจำนวนเต็มล้วน: d = ok + warn + alert · r10 = floor((2000·ok + d) / (2d))

export type FinalStatus = "OK" | "WARN" | "ALERT" | "INVALID" | "ERROR";

export type Tally = {
  ok: number;
  warn: number;
  alert: number;
  invalid: number;
  error: number;
};

export type OkRate = {
  /** อัตราปกติ × 10 (จำนวนเต็ม) · null เมื่อตัวหารเป็น 0 */
  r10: number | null;
  /** ข้อความแสดงผล เช่น "69.9" หรือ "NA" (ใช้ทั้ง data-ok-rate และ CSV) */
  text: string;
  /** G10: แดงเมื่อ r10 < 700 · NA ไม่แดง */
  red: boolean;
};

export type ReportRow = Tally & {
  date: string;
  unit: string;
  total: number;
  okRate: OkRate;
};

export const CSV_HEADER = "date,unit,total,ok,warn,alert,invalid,error,ok_rate";
export const RED_BELOW_R10 = 700;
export const REPORT_TZ = "Asia/Bangkok";
const BKK_OFFSET_MS = 7 * 3600 * 1000; // Asia/Bangkok ไม่มี DST

export function emptyTally(): Tally {
  return { ok: 0, warn: 0, alert: 0, invalid: 0, error: 0 };
}

/** G9: อัตราปกติ ปัดครึ่งขึ้นทศนิยม 1 ตำแหน่งด้วยจำนวนเต็ม · ไม่นับ INVALID/ERROR */
export function okRate(ok: number, warn: number, alert: number): OkRate {
  const d = ok + warn + alert;
  if (d === 0) return { r10: null, text: "NA", red: false };
  const r10 = Math.floor((2000 * ok + d) / (2 * d));
  return { r10, text: (r10 / 10).toFixed(1), red: r10 < RED_BELOW_R10 };
}

/** นับสถานะสุดท้าย (หลังแก้) · สถานะอื่น (QUEUED/PROCESSING/null) ไม่นับ */
export function tally(statuses: Iterable<string | null | undefined>): Tally {
  const t = emptyTally();
  for (const s of statuses) {
    switch (s) {
      case "OK": t.ok++; break;
      case "WARN": t.warn++; break;
      case "ALERT": t.alert++; break;
      case "INVALID": t.invalid++; break;
      case "ERROR": t.error++; break;
      default: break;
    }
  }
  return t;
}

export function totalOf(t: Tally): number {
  return t.ok + t.warn + t.alert + t.invalid + t.error;
}

export function makeRow(date: string, unit: string, t: Tally): ReportRow {
  return { date, unit, ...t, total: totalOf(t), okRate: okRate(t.ok, t.warn, t.alert) };
}

/**
 * สร้างแถวรายงาน 1 แถวต่อหน่วย จากรายการ { unit, status } (status = สถานะหลังแก้)
 * units = หน่วยที่ต้องแสดงเสมอ (เช่น U1, U2) แม้ไม่มีรายการ · หน่วยอื่นที่พบจะต่อท้าย
 */
export function buildReport(
  date: string,
  items: Iterable<{ unit: string; status: string | null | undefined }>,
  units: readonly string[] = [],
): ReportRow[] {
  const by = new Map<string, Tally>();
  for (const u of units) by.set(u, emptyTally());
  const byStatus = new Map<string, (string | null | undefined)[]>();
  for (const it of items) {
    if (!byStatus.has(it.unit)) byStatus.set(it.unit, []);
    byStatus.get(it.unit)!.push(it.status);
  }
  for (const [u, ss] of byStatus) by.set(u, tally(ss));
  const order = [...units, ...[...by.keys()].filter((u) => !units.includes(u)).sort()];
  return order.map((u) => makeRow(date, u, by.get(u)!));
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function csvLine(r: ReportRow): string {
  return [r.date, r.unit, r.total, r.ok, r.warn, r.alert, r.invalid, r.error, r.okRate.text]
    .map(csvCell)
    .join(",");
}

/** G11: บรรทัดแรกเป็นหัวคอลัมน์ · 1 แถวต่อหน่วย · ลงท้ายด้วย \n */
export function toCsv(rows: readonly ReportRow[]): string {
  return [CSV_HEADER, ...rows.map(csvLine)].join("\n") + "\n";
}

/** วันที่ (YYYY-MM-DD) ตาม Asia/Bangkok ของเวลาที่กำหนด */
export function bangkokDate(at: Date | number | string = new Date()): string {
  const ms = new Date(at).getTime();
  return new Date(ms + BKK_OFFSET_MS).toISOString().slice(0, 10);
}

/** ช่วงเวลา UTC [start, end) ของวันที่ตาม Asia/Bangkok (ใช้กรอง received_at) */
export function bangkokDayRange(date: string): { start: Date; end: Date } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("invalid date");
  const start = new Date(Date.parse(`${date}T00:00:00Z`) - BKK_OFFSET_MS);
  if (Number.isNaN(start.getTime())) throw new Error("invalid date");
  return { start, end: new Date(start.getTime() + 24 * 3600 * 1000) };
}
