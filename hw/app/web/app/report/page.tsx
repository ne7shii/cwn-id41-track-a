/**
 * /report · รายงานรายวันแยกหน่วย (B07 · US-15..US-17 · G9 G10 G11 · DESIGN §7.4) · reviewer เท่านั้น
 * เปิดมาเป็นวันนี้ตาม Asia/Bangkok (หรือ ?date=YYYY-MM-DD) · report-date · report-row · report-export-csv
 */
import { requirePageRole } from '@/lib/auth';
import { dailyReportDto, parseReportDate, todayBangkok } from '@/components/server/report';
import ReportView from '@/components/ReportView';

export const dynamic = 'force-dynamic';

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function ReportPage({ searchParams }: { searchParams: SP }) {
  await requirePageRole('reviewer');
  const sp = await searchParams;
  const q = Array.isArray(sp.date) ? sp.date[0] : sp.date;
  const date = parseReportDate(q) ?? todayBangkok();
  const rows = await dailyReportDto(date);
  return (
    <section className="card wide">
      <h1>รายงานรายวัน</h1>
      <p className="muted">
        ยึดวันที่ส่งภาพตามเวลาไทย (Asia/Bangkok) · ใช้สถานะหลังแก้ · อัตราปกติ = OK ÷ (OK + WARN + ALERT) ·
        ต่ำกว่า 70.0% แสดงเป็นสีแดง
      </p>
      <ReportView initialDate={date} initialRows={rows} />
    </section>
  );
}
