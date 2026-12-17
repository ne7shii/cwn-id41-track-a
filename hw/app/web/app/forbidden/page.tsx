/** /forbidden · แจ้งว่าไม่มีสิทธิ์เปิดหน้านี้ (B07 · G12) */
import { getSession, homeFor } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function Forbidden() {
  const s = await getSession();
  return (
    <section className="card narrow">
      <h1>ไม่มีสิทธิ์เปิดหน้านี้</h1>
      <p data-testid="forbidden-message">บัญชีนี้ไม่มีสิทธิ์ใช้หน้าที่ขอ</p>
      <p>
        {s ? <a href={homeFor(s.role)}>กลับไปหน้าของฉัน</a> : <a href="/login">เข้าสู่ระบบ</a>}
      </p>
    </section>
  );
}
