/**
 * web/components/server/results.ts · ข้อมูลหน้า /results และการแก้ผล (B07 · DESIGN §7.4 · G8 · G12)
 * ใช้จาก server เท่านั้น (route handler · server component)
 */
import { one, query, tx } from '@/lib/db';
import { unitScope, type Session } from '@/lib/auth';
import { isStatus, type Status } from '@/lib/rules';
import { REASON_MIN, reasonLength, type ResultItem } from '../types';

type Row = {
  id: string;
  filename: string;
  unit: string;
  urgent: boolean;
  status: string;
  model_status: string | null;
  seq: number | null;
  attempt_count: number;
  rbc: number | null;
  wbc: number | null;
  plt: number | null;
  upstream: string | null;
  request_id: string | null;
  received_at: Date;
  finished_at: Date | null;
  ov_by: string | null;
  ov_reason: string | null;
  ov_at: Date | null;
  ov_old: string | null;
  ov_new: string | null;
};

function toItem(r: Row): ResultItem {
  return {
    id: Number(r.id),
    filename: r.filename,
    unit: r.unit,
    urgent: r.urgent,
    status: r.status,
    modelStatus: r.model_status,
    seq: r.seq,
    attempts: r.attempt_count,
    rbc: r.rbc,
    wbc: r.wbc,
    plt: r.plt,
    upstream: r.upstream,
    requestId: r.request_id,
    receivedAt: r.received_at.toISOString(),
    finishedAt: r.finished_at ? r.finished_at.toISOString() : null,
    override: r.ov_at
      ? {
          by: r.ov_by ?? '',
          reason: r.ov_reason ?? '',
          at: r.ov_at.toISOString(),
          oldStatus: r.ov_old ?? '',
          newStatus: r.ov_new ?? '',
        }
      : null,
  };
}

// ไม่ดึง image/raw (bytea/jsonb ใหญ่) · การแก้ผลล่าสุดของแต่ละรายการด้วย LATERAL (ใช้ดัชนี overrides_item)
const SELECT = `
  SELECT i.id, i.filename, i.unit, i.urgent, i.status, i.model_status, i.seq, i.attempt_count,
         i.rbc, i.wbc, i.plt, i.upstream, i.request_id, i.received_at, i.finished_at,
         ov.username AS ov_by, ov.reason AS ov_reason, ov.at AS ov_at,
         ov.old_status AS ov_old, ov.new_status AS ov_new
    FROM items i
    LEFT JOIN LATERAL (
      SELECT u.username, o.reason, o.at, o.old_status, o.new_status
        FROM overrides o JOIN users u ON u.id = o.reviewer_id
       WHERE o.item_id = i.id
       ORDER BY o.at DESC, o.id DESC
       LIMIT 1
    ) ov ON true`;

const STATUS_FILTERS = new Set(['QUEUED', 'PROCESSING', 'OK', 'WARN', 'ALERT', 'INVALID', 'ERROR']);

/**
 * รายการทั้งหมดที่ผู้ใช้เห็นได้ · ไม่แบ่งหน้า · ใหม่อยู่บน (ORDER BY received_at DESC, id DESC)
 * staff → เฉพาะหน่วยตัวเอง · reviewer → ทุกหน่วย · admin → ว่าง (G12)
 * status (ตัวกรองของ US-23) ไม่บังคับ
 */
export async function listResults(s: Session, opts: { status?: string | null } = {}): Promise<ResultItem[]> {
  const scope = unitScope(s);
  if (scope === '__none__') return [];
  const where: string[] = [];
  const params: unknown[] = [];
  if (scope) {
    params.push(scope);
    where.push('i.unit = $' + params.length);
  }
  const st = (opts.status ?? '').trim().toUpperCase();
  if (STATUS_FILTERS.has(st)) {
    params.push(st);
    where.push('i.status = $' + params.length);
  }
  const sql = SELECT + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY i.received_at DESC, i.id DESC';
  const rows = await query<Row>(sql, params);
  return rows.map(toItem);
}

/** รายการเดียว (กรองตามหน่วยของผู้ใช้) */
export async function getResult(s: Session, id: number): Promise<ResultItem | null> {
  const scope = unitScope(s);
  if (scope === '__none__') return null;
  const r = scope
    ? await one<Row>(SELECT + ' WHERE i.id = $1 AND i.unit = $2', [id, scope])
    : await one<Row>(SELECT + ' WHERE i.id = $1', [id]);
  return r ? toItem(r) : null;
}

export type OverrideResult =
  | { ok: true; status: 200; item: ResultItem }
  | { ok: false; status: 400 | 404 | 409; error: string };

/** ตรวจข้อมูลการแก้ผล (ไม่แตะฐานข้อมูล) · G8: [...reason.trim()].length >= 10 */
export function validateOverride(body: {
  status?: unknown;
  new_status?: unknown;
  newStatus?: unknown;
  reason?: unknown;
}): { ok: true; status: Status; reason: string } | { ok: false; error: string } {
  const raw = body.status ?? body.new_status ?? body.newStatus;
  const status = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (!isStatus(status)) return { ok: false, error: 'กรุณาเลือกสถานะใหม่ (OK · WARN · ALERT · INVALID)' };
  if (typeof body.reason !== 'string') return { ok: false, error: `กรุณาใส่เหตุผลอย่างน้อย ${REASON_MIN} ตัวอักษร` };
  const reason = body.reason.trim();
  const n = reasonLength(reason);
  if (n < REASON_MIN) return { ok: false, error: `เหตุผลต้องมีอย่างน้อย ${REASON_MIN} ตัวอักษร (ตอนนี้ ${n} ตัวอักษร)` };
  if (n > 2000) return { ok: false, error: 'เหตุผลยาวเกิน 2,000 ตัวอักษร' };
  return { ok: true, status, reason };
}

/**
 * G8: reviewer แก้สถานะ · บันทึก overrides (สถานะเดิม · ใหม่ · เหตุผล · ผู้แก้ · เวลา) และ items.status ใน transaction เดียว
 * model_status (data-original-status) ไม่เปลี่ยน · แก้ได้เฉพาะสถานะสุดท้าย OK/WARN/ALERT/INVALID (ERROR และที่ยังไม่เสร็จ → 409)
 * ผู้เรียกต้องตรวจ role = reviewer ก่อน (requireRole)
 */
export async function overrideItem(
  s: Session,
  itemId: number,
  body: Record<string, unknown>,
): Promise<OverrideResult> {
  const v = validateOverride(body);
  if (!v.ok) return { ok: false, status: 400, error: v.error };
  if (!Number.isSafeInteger(itemId) || itemId <= 0) return { ok: false, status: 404, error: 'ไม่พบรายการ' };

  const r = await tx<OverrideResult | null>(async (c) => {
    const cur = await c.query<{ status: string; unit: string }>(
      'SELECT status, unit FROM items WHERE id = $1 FOR UPDATE',
      [itemId],
    );
    const it = cur.rows[0];
    if (!it) return { ok: false, status: 404, error: 'ไม่พบรายการ' };
    const scope = unitScope(s);
    if (scope === '__none__' || (scope && scope !== it.unit)) return { ok: false, status: 404, error: 'ไม่พบรายการ' };
    if (!isStatus(it.status)) {
      return {
        ok: false,
        status: 409,
        error:
          it.status === 'ERROR'
            ? 'รายการที่ประมวลผลไม่สำเร็จ (ERROR) แก้ผลไม่ได้'
            : 'รายการนี้ยังไม่ได้ผลจากเครื่องนับ แก้ผลไม่ได้',
      };
    }
    await c.query(
      'INSERT INTO overrides (item_id, reviewer_id, old_status, new_status, reason) VALUES ($1, $2, $3, $4, $5)',
      [itemId, s.uid, it.status, v.status, v.reason],
    );
    await c.query('UPDATE items SET status = $2 WHERE id = $1', [itemId, v.status]);
    return null;
  });
  if (r) return r;
  const item = await getResult(s, itemId);
  return item ? { ok: true, status: 200, item } : { ok: false, status: 404, error: 'ไม่พบรายการ' };
}

/** อ่าน body ของคำขอแก้ผล (JSON หรือ form) · อ่านไม่ได้ → null */
export async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  const ctype = req.headers.get('content-type') || '';
  try {
    if (ctype.includes('multipart/form-data') || ctype.includes('application/x-www-form-urlencoded')) {
      const f = await req.formData();
      const o: Record<string, unknown> = {};
      for (const [k, v] of f.entries()) if (typeof v === 'string') o[k] = v;
      return o;
    }
    const text = await req.text();
    if (!text) return {};
    const b: unknown = JSON.parse(text);
    return b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

/** ใช้ร่วมกันโดย POST /api/items/:id/override และ POST /api/override */
export async function handleOverride(s: Session, itemId: number, body: Record<string, unknown> | null): Promise<Response> {
  if (!body) return json(400, { ok: false, error: 'อ่านข้อมูลที่ส่งมาไม่สำเร็จ' });
  try {
    const r = await overrideItem(s, itemId, body);
    if (!r.ok) return json(r.status, { ok: false, error: r.error });
    return json(200, { ok: true, item: r.item });
  } catch (e) {
    console.error('[override] failed:', (e as Error).message);
    return json(500, { ok: false, error: 'บันทึกการแก้ผลไม่สำเร็จ กรุณาลองใหม่' });
  }
}
