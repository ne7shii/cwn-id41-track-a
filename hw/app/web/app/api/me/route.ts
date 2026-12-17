/**
 * GET /api/me · ผู้ใช้ปัจจุบัน + build-stamp (B07)
 * 200 {username, role, unit, home, buildStamp} · 401 ไม่ได้เข้าสู่ระบบ
 */
import { getSession, homeFor, unauthorized } from '@/lib/auth';
import { json } from '@/components/server/results';
import { buildStampText } from '@/components/server/build-stamp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  const s = await getSession(req);
  if (!s) return unauthorized();
  return json(200, { username: s.username, role: s.role, unit: s.unit, home: homeFor(s.role), buildStamp: buildStampText() });
}
