/**
 * POST /api/auth/login · เข้าสู่ระบบ (B03 · FR-01)
 *
 * รับ JSON `{ "username": "...", "password": "...", "next": "/results" }` หรือ form (x-www-form-urlencoded / multipart)
 * - JSON สำเร็จ → 200 `{ ok: true, user: { username, role, unit }, redirect }` + Set-Cookie bc_session (HttpOnly)
 * - JSON ผิด   → 401 `{ ok: false, error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" }`
 * - form สำเร็จ → 303 ไป `next` (ถ้ามีสิทธิ์) หรือหน้าแรกของบทบาท · form ผิด → 303 `/login?error=1`
 */
import { NextResponse } from 'next/server';
import { accessFor, authenticate, homeFor, sessionCookieOptions, signSession, SESSION_COOKIE, type Role } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LOGIN_ERROR = 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง';

/** 303 ด้วย Location แบบ relative (คงโฮสต์ที่เบราว์เซอร์ใช้ เช่น 127.0.0.1 · คุกกี้จึงไม่หาย) */
function seeOther(location: string) {
  return new NextResponse(null, { status: 303, headers: { location } });
}

function safeNext(next: unknown, role: Role): string {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/api/')) {
    return homeFor(role);
  }
  const path = next.split('?')[0];
  if (path === '/login' || path.startsWith('/login/')) return homeFor(role);
  const access = accessFor(path);
  if (access === 'public' || access === 'any' || access.includes(role)) return next;
  return homeFor(role);
}

export async function POST(req: Request) {
  const ctype = req.headers.get('content-type') || '';
  const isJson = ctype.includes('application/json');
  let username = '';
  let password = '';
  let next: unknown;
  try {
    if (isJson) {
      const b = (await req.json()) as Record<string, unknown>;
      username = typeof b.username === 'string' ? b.username : '';
      password = typeof b.password === 'string' ? b.password : '';
      next = b.next;
    } else {
      const f = await req.formData();
      username = String(f.get('username') ?? '');
      password = String(f.get('password') ?? '');
      next = f.get('next') ?? undefined;
    }
  } catch {
    if (isJson) return NextResponse.json({ ok: false, error: LOGIN_ERROR }, { status: 400 });
  }

  const user = await authenticate(username, password);
  if (!user) {
    if (isJson) return NextResponse.json({ ok: false, error: LOGIN_ERROR }, { status: 401 });
    return seeOther('/login?error=1');
  }

  const token = await signSession(user);
  const redirect = safeNext(next, user.role);
  const res = isJson
    ? NextResponse.json({ ok: true, user: { username: user.username, role: user.role, unit: user.unit }, redirect })
    : seeOther(redirect);
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  res.headers.set('cache-control', 'no-store');
  return res;
}
