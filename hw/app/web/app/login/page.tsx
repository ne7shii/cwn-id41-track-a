/** /login · เข้าสู่ระบบ (B07 · US-01 · DESIGN §7.4) · ทุกคนเปิดได้ */
import { redirect } from 'next/navigation';
import { getSession, homeFor } from '@/lib/auth';
import LoginForm from '@/components/LoginForm';

export const dynamic = 'force-dynamic';

type SP = Promise<Record<string, string | string[] | undefined>>;

function first(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? '') : (v ?? '');
}

export default async function LoginPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const next = first(sp.next);
  const denied = first(sp.denied) === '1';
  const s = await getSession();
  // เข้าสู่ระบบอยู่แล้วและไม่ได้ถูกส่งมาเพราะไม่มีสิทธิ์ → ไปหน้าของบทบาท
  if (s && !denied && !first(sp.error)) redirect(homeFor(s.role));
  return (
    <section className="card narrow">
      <h1>เข้าสู่ระบบ</h1>
      {denied && (
        <p className="notice" data-testid="login-denied">
          บัญชีที่เข้าสู่ระบบอยู่ไม่มีสิทธิ์เปิดหน้านี้ กรุณาเข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์
        </p>
      )}
      <LoginForm next={next} initialError={first(sp.error) ? 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' : ''} />
    </section>
  );
}
