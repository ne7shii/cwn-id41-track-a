/**
 * GET /api/items/:id · รายการเดียว (กรองตามหน่วยของ staff) (B07)
 * 200 {item} · 404 ไม่พบหรือไม่มีสิทธิ์เห็น · 401/403 ตาม G12
 */
import { requireRole } from '@/lib/auth';
import { getResult, json } from '@/components/server/results';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const s = await requireRole(req, ['staff', 'reviewer']);
  if (s instanceof Response) return s;
  const { id } = await ctx.params;
  const n = /^\d{1,15}$/.test(id) ? Number(id) : NaN;
  const item = Number.isSafeInteger(n) ? await getResult(s, n) : null;
  if (!item) return json(404, { ok: false, error: 'ไม่พบรายการ' });
  return json(200, { ok: true, item });
}
