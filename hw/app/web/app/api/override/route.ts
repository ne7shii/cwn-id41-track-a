/**
 * POST /api/override · แก้ผล (รูปแบบที่ระบุรายการใน body) (B07 · G8)
 * body: {"itemId": 123, "status": "WARN", "reason": "..."}  (รับ item_id / id ด้วย)
 * กติกาเดียวกับ POST /api/items/:id/override
 */
import { requireRole } from '@/lib/auth';
import { handleOverride, json, readBody } from '@/components/server/results';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  const s = await requireRole(req, 'reviewer');
  if (s instanceof Response) return s;
  const body = await readBody(req);
  if (!body) return json(400, { ok: false, error: 'อ่านข้อมูลที่ส่งมาไม่สำเร็จ' });
  const raw = body.itemId ?? body.item_id ?? body.id;
  const id = typeof raw === 'number' ? raw : typeof raw === 'string' && /^\d{1,15}$/.test(raw.trim()) ? Number(raw) : NaN;
  if (!Number.isSafeInteger(id) || id <= 0) return json(400, { ok: false, error: 'ไม่ได้ระบุรายการ (itemId)' });
  return handleOverride(s, id, body);
}
