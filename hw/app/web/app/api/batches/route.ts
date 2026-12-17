/**
 * POST /api/batches · ส่งชุดภาพ (B05 · FR-02 FR-03 FR-04 · DESIGN §3 §6.1 §6.2)
 *
 * สิทธิ์: staff เท่านั้น (401 ไม่ได้เข้าสู่ระบบ · 403 บทบาทอื่น)
 * body: multipart/form-data · ไฟล์ทุกช่อง (files[] / files / file …) ตามลำดับที่ส่ง + urgent = true|1|on
 * ลำดับตรวจ: G1 → G2 → G3 (400) → G6 ใน transaction เดียวกับ INSERT (429 + Retry-After) → 201
 *
 *   201 {ok:true, batchId, count, urgent, message:"รับแล้ว n รายการ", items:[{id, filename}]}
 *   400 {ok:false, rule:'G1'|'G2'|'G3'|'BODY', error}
 *   429 {ok:false, rule:'G6', error:"คิวเต็ม (ค้าง P ภาพ) ลองใหม่ในอีก S วินาที", retryAfter, pending} + Retry-After: S
 */
import { requireRole } from '../../../lib/auth';
import { enqueueBatch, startDispatcher } from '../../../lib/dispatcher';
import { cleanFilename, parseUrgent, validateBatch, type Upload } from './validate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

export async function POST(req: Request): Promise<Response> {
  const s = await requireRole(req, 'staff');
  if (s instanceof Response) return s;
  if (!s.unit) return json(403, { ok: false, error: 'บัญชีนี้ไม่มีหน่วยงาน' });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json(400, {
      ok: false,
      rule: 'BODY',
      error: 'อ่านไฟล์ที่ส่งมาไม่สำเร็จ (ต้องเป็น multipart/form-data และขนาดคำขอไม่ใหญ่เกินไป)',
    });
  }

  const uploads: Upload[] = [];
  let urgentRaw: FormDataEntryValue | null = null;
  for (const [key, value] of form.entries()) {
    if (typeof value === 'string') {
      if (key === 'urgent') urgentRaw = value;
      continue;
    }
    // ช่อง input file ที่ไม่ได้เลือกไฟล์ เบราว์เซอร์ส่ง part ว่าง (ชื่อว่าง · 0 ไบต์) → ไม่นับ
    if (!value.name && value.size === 0) continue;
    uploads.push({ filename: cleanFilename(value.name), bytes: new Uint8Array(await value.arrayBuffer()) });
  }
  const urgent = parseUrgent(urgentRaw);

  const v = validateBatch(uploads, urgent);
  if (!v.ok) return json(400, v);

  startDispatcher(); // idempotent · กันกรณี instrumentation ยังไม่ได้เริ่ม
  try {
    const r = await enqueueBatch({ userId: s.uid, unit: s.unit, urgent, files: uploads });
    if (!r.ok) {
      return json(
        429,
        { ok: false, rule: 'G6', error: r.error, retryAfter: r.retryAfter, pending: r.pending },
        { 'retry-after': String(r.retryAfter) },
      );
    }
    return json(201, {
      ok: true,
      batchId: r.batchId,
      count: r.count,
      urgent: r.urgent,
      message: `รับแล้ว ${r.count} รายการ`,
      items: r.items,
    });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === '23503') return json(401, { ok: false, error: 'กรุณาเข้าสู่ระบบใหม่' }); // ผู้ใช้ในเซสชันไม่มีในฐานข้อมูลแล้ว
    console.error('[api/batches] insert failed:', (e as Error).message);
    return json(500, { ok: false, error: 'บันทึกชุดไม่สำเร็จ กรุณาลองใหม่' });
  }
}
