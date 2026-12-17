/**
 * web/middleware.ts · ตรวจสิทธิ์ G12 ทุกคำขอ (B03)
 *
 * - หน้าเว็บที่ไม่มีสิทธิ์ (ไม่ได้เข้าสู่ระบบ หรือบทบาทไม่ตรง) → 307 redirect `/login?next=<path>`
 * - API ที่ไม่ได้เข้าสู่ระบบ → 401 · บทบาทไม่ตรง → 403 (DESIGN §7.4)
 * - ตารางสิทธิ์อยู่ใน lib/auth.ts · accessFor()
 * - route handler ต้องตรวจซ้ำด้วย requireRole() เสมอ (defense in depth)
 *
 * runtime: nodejs (Next ≥ 15.5) · ใช้ SESSION_SECRET ตัวเดียวกับ route handler ใน process เดียวกัน
 */
import { NextResponse, type NextRequest } from 'next/server';
import { accessFor, forbidden, getSession, hasRole, isApiPath, unauthorized } from './lib/auth';

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const access = accessFor(pathname);
  if (access === 'public') return NextResponse.next();

  const session = await getSession(req);
  const allowed = access === 'any' ? !!session : hasRole(session, access);
  if (allowed) return NextResponse.next();

  if (isApiPath(pathname)) return session ? forbidden() : unauthorized();

  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  url.searchParams.set('next', pathname + search);
  if (session) url.searchParams.set('denied', '1');
  return NextResponse.redirect(url);
}

export const config = {
  runtime: 'nodejs',
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/batches).*)'],
};
