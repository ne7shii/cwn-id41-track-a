/**
 * GET /api/auth/session · ข้อมูลเซสชันปัจจุบัน (B03)
 * เข้าสู่ระบบแล้ว → 200 `{ username, role, unit, home }` · ยังไม่เข้า → 401
 */
import { NextResponse } from 'next/server';
import { getSession, homeFor, unauthorized } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const s = await getSession(req);
  if (!s) return unauthorized();
  return NextResponse.json(
    { username: s.username, role: s.role, unit: s.unit, home: homeFor(s.role) },
    { headers: { 'cache-control': 'no-store' } },
  );
}
