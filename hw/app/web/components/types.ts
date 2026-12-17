/** web/components/types.ts · ชนิดข้อมูลที่ใช้ร่วมกันระหว่าง API (server) และหน้าเว็บ (client) · B07 */

export type Role = 'staff' | 'reviewer' | 'admin';

/** 1 แถว result-row (ไม่มีภาพ/raw) */
export type ResultItem = {
  id: number;
  /** data-item */
  filename: string;
  /** data-unit */
  unit: string;
  /** data-urgent */
  urgent: boolean;
  /** data-status */
  status: string;
  /** data-original-status · null จนกว่าจะได้ผล */
  modelStatus: string | null;
  /** data-seq · null เมื่อยังไม่ถูกหยิบ */
  seq: number | null;
  /** data-attempts */
  attempts: number;
  rbc: number | null;
  wbc: number | null;
  plt: number | null;
  /** data-upstream */
  upstream: string | null;
  /** data-request-id */
  requestId: string | null;
  receivedAt: string;
  finishedAt: string | null;
  /** การแก้ผลล่าสุด (ถ้ามี) */
  override: { by: string; reason: string; at: string; oldStatus: string; newStatus: string } | null;
};

export type ResultsPayload = { items: ResultItem[]; serverTime: string };

/** 1 แถว report-row */
export type ReportRowDto = {
  date: string;
  unit: string;
  total: number;
  ok: number;
  warn: number;
  alert: number;
  invalid: number;
  error: number;
  /** data-ok-rate: "90.0" หรือ "NA" */
  okRate: string;
  /** data-alert */
  flag: 'red' | 'none';
};

export type ReportPayload = { date: string; rows: ReportRowDto[] };

export type UpstreamDto = {
  upstream: string;
  state: 'up' | 'down';
  count: number;
  lastResult: string | null;
  lastOkAt: string | null;
};

export type TelemetryPayload = {
  pending: number;
  upstreams: UpstreamDto[];
  dispatcher: { paused: boolean; running: boolean; inflight: number; concurrency: number } | null;
  serverTime: string;
};

/** สถานะสุดท้ายที่ reviewer แก้ได้ (ERROR แก้ไม่ได้) */
export const OVERRIDABLE = ['OK', 'WARN', 'ALERT', 'INVALID'] as const;
export const ALL_STATUSES = ['QUEUED', 'PROCESSING', 'OK', 'WARN', 'ALERT', 'INVALID', 'ERROR'] as const;

export const STATUS_LABEL: Record<string, string> = {
  QUEUED: 'รอคิว',
  PROCESSING: 'กำลังนับ',
  OK: 'ปกติ',
  WARN: 'เตือน',
  ALERT: 'จัดการทันที',
  INVALID: 'ใช้ไม่ได้',
  ERROR: 'ไม่สำเร็จ',
};

/** G8: เหตุผลอย่างน้อย 10 code point หลังตัดช่องว่างหัวท้าย */
export const REASON_MIN = 10;
export function reasonLength(reason: string): number {
  return [...reason.trim()].length;
}

/** แสดงเวลาตาม Asia/Bangkok แบบ YYYY-MM-DD HH:MM:SS */
export function bkkTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  return new Date(ms + 7 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');
}
