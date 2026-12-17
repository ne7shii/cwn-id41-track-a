/**
 * GET /api/report[?date=YYYY-MM-DD] · รายงานรายวันแยกหน่วย (B07 · G9 · G10 · DESIGN §7.4)
 * ไม่ระบุวันที่ → วันนี้ตาม Asia/Bangkok · reviewer เท่านั้น
 * 200 {date, rows:[{date,unit,total,ok,warn,alert,invalid,error,okRate,flag}]} · 400 วันที่ผิดรูปแบบ
 */
import { requireRole } from '@/lib/auth';
import { json } from '@/components/server/results';
import { dailyReportDto, parseReportDate, todayBangkok } from '@/components/server/report';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  const s = await requireRole(req, 'reviewer');
  if (s instanceof Response) return s;
  const q = new URL(req.url).searchParams.get('date');
  const date = q ? parseReportDate(q) : todayBangkok();
  if (!date) return json(400, { ok: false, error: 'วันที่ต้องอยู่ในรูปแบบ YYYY-MM-DD' });
  return json(200, { date, rows: await dailyReportDto(date) });
}
