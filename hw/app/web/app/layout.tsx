/** web/app/layout.tsx · โครงทุกหน้า: ส่วนหัว + เนื้อหา + build-stamp (B07) */
import type { Metadata } from 'next';
import { getSession } from '@/lib/auth';
import SiteHeader from '@/components/SiteHeader';
import BuildStamp from '@/components/BuildStamp';
import './globals.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'BloodCount',
  description: 'BloodCount · นับเม็ดเลือดจากภาพสเมียร์และคัดแผ่นดูซ้ำ',
  icons: { icon: '/logo.png' },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  return (
    <html lang="th">
      <body>
        <SiteHeader session={session} />
        <main className="page">{children}</main>
        <BuildStamp />
      </body>
    </html>
  );
}
