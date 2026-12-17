/** /submit · ส่งชุดภาพ (B07 · US-02..US-06 · DESIGN §7.4) · staff เท่านั้น */
import { requirePageRole } from '@/lib/auth';
import { URGENT_MAX } from '@/lib/rules';
import SubmitForm from '@/components/SubmitForm';

export const dynamic = 'force-dynamic';

export default async function SubmitPage() {
  const s = await requirePageRole('staff');
  return (
    <section className="card">
      <h1>ส่งภาพสเมียร์เลือด</h1>
      <p className="muted">
        หน่วย <strong data-testid="submit-unit">{s.unit}</strong> · ส่งได้ครั้งละ 1–30 ภาพ (JPG/PNG ไม่เกิน 5 MB ต่อไฟล์) ·
        ชุดด่วนไม่เกิน {URGENT_MAX} ภาพ · ถ้ามีไฟล์ใดผิด ระบบจะไม่รับทั้งชุด
      </p>
      <SubmitForm />
    </section>
  );
}
