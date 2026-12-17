/**
 * GET /api/report.csv[?date=YYYY-MM-DD] · ดาวน์โหลดรายงานรายวันเป็น CSV (B07 · G11 · US-17)
 * คอลัมน์: date,unit,total,ok,warn,alert,invalid,error,ok_rate · ตัวเลขจาก query เดียวกับ report-row
 * ไม่ระบุวันที่ → วันนี้ตาม Asia/Bangkok · reviewer เท่านั้น
 */
import { requireRole } from '@/lib/auth';
import { json } from '@/components/server/results';
import { dailyReportCsv, parseReportDate, todayBangkok } from '@/components/server/report';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  const s = await requireRole(req, 'reviewer');
  if (s instanceof Response) return s;
  const q = new URL(req.url).searchParams.get('date');
  const date = q ? parseReportDate(q) : todayBangkok();
  if (!date) return json(400, { ok: false, error: 'วันที่ต้องอยู่ในรูปแบบ YYYY-MM-DD' });
  const csv = await dailyReportCsv(date);
  return new Response(csv, {
    status: 200,
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="bloodcount-report-${date}.csv"`,
      'cache-control': 'no-store',
    },
  });
}
