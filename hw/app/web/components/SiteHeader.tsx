/** ส่วนหัวทุกหน้า: โลโก้ · เมนูตามบทบาท · ผู้ใช้ · ออกจากระบบ (B07 · server component) */
import type { Session } from '@/lib/auth';

const NAV: { href: string; label: string; roles: Session['role'][] }[] = [
  { href: '/submit', label: 'ส่งงาน', roles: ['staff'] },
  { href: '/results', label: 'ผล', roles: ['staff', 'reviewer'] },
  { href: '/report', label: 'รายงานรายวัน', roles: ['reviewer'] },
  { href: '/telemetry', label: 'สถานะระบบ', roles: ['admin'] },
];

const ROLE_LABEL: Record<Session['role'], string> = {
  staff: 'ผู้ส่งงาน',
  reviewer: 'ผู้ตรวจทาน',
  admin: 'ผู้ดูแลระบบ',
};

export default function SiteHeader({ session }: { session: Session | null }) {
  return (
    <header className="site-header">
      <a href="/" className="brand" aria-label="BloodCount หน้าแรก">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="BloodCount" width={36} height={36} />
        <span>BloodCount</span>
      </a>
      {session && (
        <nav className="nav" aria-label="เมนูหลัก">
          {NAV.filter((n) => n.roles.includes(session.role)).map((n) => (
            <a key={n.href} href={n.href}>
              {n.label}
            </a>
          ))}
        </nav>
      )}
      <div className="user">
        {session ? (
          <>
            <span data-testid="current-user" data-role={session.role} data-unit={session.unit ?? ''}>
              {session.username} · {ROLE_LABEL[session.role]}
              {session.unit ? ` · หน่วย ${session.unit}` : session.role === 'reviewer' ? ' · ทุกหน่วย' : ''}
            </span>
            <form method="post" action="/api/auth/logout">
              <button type="submit" className="btn-link" data-testid="logout">
                ออกจากระบบ
              </button>
            </form>
          </>
        ) : (
          <a href="/login">เข้าสู่ระบบ</a>
        )}
      </div>
    </header>
  );
}
