/**
 * GET /api/results[?status=ERROR] · รายการผลทั้งหมดที่ผู้ใช้เห็นได้ (B07 · DESIGN §7.4 · G12)
 * staff → หน่วยตัวเอง · reviewer → ทุกหน่วย · ไม่แบ่งหน้า · ใหม่อยู่บน (received_at DESC, id DESC)
 * 200 {items:[ResultItem], serverTime} · 401 ไม่ได้เข้าสู่ระบบ · 403 บทบาทอื่น
 */
import { requireRole } from '@/lib/auth';
import { json, listResults } from '@/components/server/results';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  const s = await requireRole(req, ['staff', 'reviewer']);
  if (s instanceof Response) return s;
  const status = new URL(req.url).searchParams.get('status');
  const items = await listResults(s, { status });
  return json(200, { items, serverTime: new Date().toISOString() });
}
