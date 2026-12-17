/**
 * POST|GET /api/auth/logout · ออกจากระบบ (B03 · FR-01)
 * ลบคุกกี้ bc_session · JSON (Accept: application/json หรือ fetch แบบ POST JSON) → 200 `{ ok: true }` · อื่น ๆ → 303 `/login`
 */
import { NextResponse } from 'next/server';
import { sessionCookieOptions, SESSION_COOKIE } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function logout(req: Request) {
  const wantsJson =
    (req.headers.get('accept') || '').includes('application/json') ||
    (req.headers.get('content-type') || '').includes('application/json');
  const res = wantsJson
    ? NextResponse.json({ ok: true })
    : new NextResponse(null, { status: 303, headers: { location: '/login' } });
  res.cookies.set(SESSION_COOKIE, '', sessionCookieOptions(0));
  res.headers.set('cache-control', 'no-store');
  return res;
}

export const POST = logout;
export const GET = logout;
