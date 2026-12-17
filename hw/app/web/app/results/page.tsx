/**
 * /results · ผลทุกรายการ (B07 · US-08 · US-13 · US-14 · US-23 · DESIGN §7.4)
 *
 * สิทธิ์: staff (เฉพาะหน่วยตัวเอง) · reviewer (ทุกหน่วย) · อื่น ๆ → redirect /login (middleware + requirePageRole)
 * - ไม่แบ่งหน้า · ใหม่อยู่บน (ORDER BY received_at DESC, id DESC) · รีเฟรชข้อมูลทุก 1 วินาที (GET /api/results)
 * - แต่ละแถว `result-row`: data-item · data-unit · data-urgent · data-status · data-original-status · data-seq ·
 *   data-attempts · data-upstream · data-request-id + คอลัมน์ rbc · wbc · plt · สถานะ · หน่วย · เวลาส่ง
 * - reviewer: ปุ่ม `override-open` เฉพาะแถวสถานะสุดท้ายที่ไม่ใช่ ERROR → กล่องแก้ผล
 *   (`override-status` · `override-reason` · `override-submit` · `override-error`) → POST /api/items/:id/override
 */
import { requirePageRole } from '@/lib/auth';
import { listResults } from '@/components/server/results';
import ResultsTable from '@/components/ResultsTable';

export const dynamic = 'force-dynamic';

export default async function ResultsPage() {
  const s = await requirePageRole(['staff', 'reviewer']);
  const items = await listResults(s);
  const scopeLabel = s.role === 'staff' ? `หน่วย ${s.unit}` : 'ทุกหน่วย';
  return (
    <section className="card wide">
      <h1>ผลการนับ</h1>
      <p className="muted">
        แสดง <span data-testid="results-scope">{scopeLabel}</span> · รายการใหม่อยู่บน · อัปเดตอัตโนมัติทุก 1 วินาที
      </p>
      <ResultsTable initialItems={items} canOverride={s.role === 'reviewer'} />
    </section>
  );
}
