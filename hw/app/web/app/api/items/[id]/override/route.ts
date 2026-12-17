/**
 * POST /api/items/:id/override · แก้ผล (B07 · G8 · V12 · DESIGN §7.4)
 *
 * สิทธิ์: reviewer เท่านั้น (ไม่ได้เข้าสู่ระบบ 401 · บทบาทอื่น 403) — ตรวจก่อนอ่าน body
 * body (JSON หรือ form): {"status":"OK|WARN|ALERT|INVALID","reason":"..."}  (รับ new_status / newStatus ด้วย)
 * ตรวจ [...reason.trim()].length >= 10 · ไม่ผ่าน → 400 {ok:false,error} ไม่บันทึกอะไร
 *   200 {ok:true,item} · 400 ข้อมูลผิด · 404 ไม่พบรายการ · 409 รายการ ERROR / ยังไม่ได้ผล
 * บันทึก overrides (old_status · new_status · reason · reviewer_id · at) + items.status · model_status คงเดิม
 */
import { requireRole } from '@/lib/auth';
import { handleOverride, json, readBody } from '@/components/server/results';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const s = await requireRole(req, 'reviewer');
  if (s instanceof Response) return s;
  const { id } = await ctx.params;
  if (!/^\d{1,15}$/.test(id)) return json(404, { ok: false, error: 'ไม่พบรายการ' });
  return handleOverride(s, Number(id), await readBody(req));
}
