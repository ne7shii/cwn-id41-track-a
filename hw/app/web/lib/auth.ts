/**
 * web/lib/auth.ts · bcrypt · เซสชันคุกกี้ HttpOnly ที่ลงนาม HMAC-SHA256 · ตรวจสิทธิ์ G12 (B03)
 *
 * คุกกี้ `bc_session` = base64url(JSON payload) + "." + base64url(HMAC-SHA256(SESSION_SECRET, payload))
 * SESSION_SECRET: จาก env · ถ้าไม่ตั้ง สุ่มตอนเริ่ม process (เก็บใน process.env ให้ middleware และ route ใช้ค่าเดียวกัน)
 *
 * การใช้ใน route handler:
 *   const s = await requireRole(req, 'reviewer');          // หรือ ['staff', 'reviewer']
 *   if (s instanceof Response) return s;                    // 401 ไม่ได้เข้าสู่ระบบ · 403 บทบาทไม่ตรง
 *   s.uid · s.role · s.unit
 * การใช้ใน server component (หน้าเว็บ):
 *   const s = await requirePageRole('staff');              // ไม่มีสิทธิ์ → redirect('/login')
 * การกรองผลตามหน่วย (G12): unitScope(s) → 'U1' | 'U2' (staff) หรือ null (reviewer เห็นทุกหน่วย)
 *
 * ไฟล์นี้ไม่ import pg ที่ระดับบนสุด (middleware import ไฟล์นี้) · ฐานข้อมูลโหลดแบบ dynamic ใน authenticate()
 */
import bcrypt from 'bcryptjs';

export type Role = 'staff' | 'reviewer' | 'admin';
export type Unit = 'U1' | 'U2';
export const ROLES: readonly Role[] = ['staff', 'reviewer', 'admin'];

export type Session = {
  uid: number;
  username: string;
  role: Role;
  unit: Unit | null;
  iat: number; // วินาที (epoch)
  exp: number; // วินาที (epoch)
};

export const SESSION_COOKIE = 'bc_session';
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

// ---------------------------------------------------------------- secret

function randomHex(bytes: number): string {
  const a = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** SESSION_SECRET จาก env หรือสุ่มครั้งเดียวต่อ process */
export function sessionSecret(): string {
  let s = process.env.SESSION_SECRET;
  if (!s) {
    const g = globalThis as unknown as { __bloodcountSessionSecret?: string };
    s = g.__bloodcountSessionSecret ??= randomHex(32);
    process.env.SESSION_SECRET = s;
  }
  return s;
}

// ---------------------------------------------------------------- base64url + HMAC (Web Crypto: ใช้ได้ทั้ง Node และ Edge)

const enc = new TextEncoder();
const dec = new TextDecoder();

function b64urlEncode(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const keyCache = new Map<string, Promise<CryptoKey>>();
function hmacKey(secret: string): Promise<CryptoKey> {
  let k = keyCache.get(secret);
  if (!k) {
    k = globalThis.crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
      'sign',
      'verify',
    ]);
    keyCache.set(secret, k);
  }
  return k;
}

/** ลงนาม payload → ค่าคุกกี้ */
export async function signSession(
  data: Pick<Session, 'uid' | 'username' | 'role' | 'unit'>,
  ttlSeconds = SESSION_TTL_SECONDS,
  nowSec = Math.floor(Date.now() / 1000),
): Promise<string> {
  const payload: Session = { ...data, iat: nowSec, exp: nowSec + ttlSeconds };
  const body = b64urlEncode(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await globalThis.crypto.subtle.sign('HMAC', await hmacKey(sessionSecret()), enc.encode(body)));
  return `${body}.${b64urlEncode(sig)}`;
}

/** ตรวจลายเซ็นและวันหมดอายุ · ไม่ถูกต้อง → null */
export async function verifySession(token: string | null | undefined, nowSec = Math.floor(Date.now() / 1000)): Promise<Session | null> {
  if (!token || typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0 || dot !== token.lastIndexOf('.')) return null;
  const body = token.slice(0, dot);
  const sigPart = token.slice(dot + 1);
  try {
    const sig = b64urlDecode(sigPart);
    const ok = await globalThis.crypto.subtle.verify('HMAC', await hmacKey(sessionSecret()), sig, enc.encode(body));
    if (!ok) return null;
    const p = JSON.parse(dec.decode(b64urlDecode(body))) as Session;
    if (
      typeof p.uid !== 'number' ||
      typeof p.username !== 'string' ||
      !ROLES.includes(p.role) ||
      (p.unit !== null && p.unit !== 'U1' && p.unit !== 'U2') ||
      typeof p.exp !== 'number' ||
      p.exp <= nowSec
    ) {
      return null;
    }
    return p;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- bcrypt + login

export async function hashPassword(plain: string, rounds = 10): Promise<string> {
  return bcrypt.hash(plain, rounds);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(plain, hash);
  } catch {
    return false;
  }
}

// hash หลอกไว้เทียบเมื่อไม่พบชื่อผู้ใช้ (เวลาตอบใกล้เคียงกัน)
const DUMMY_HASH = '$2b$10$u6icJZ5NBnindJHSn5FUae2RJ3r/KTPtBT2AOXYr1uXmosEBzwGRi';

/** ตรวจชื่อผู้ใช้ + รหัสผ่านกับตาราง users · ถูกต้อง → ข้อมูลผู้ใช้ */
export async function authenticate(
  username: string,
  password: string,
): Promise<Pick<Session, 'uid' | 'username' | 'role' | 'unit'> | null> {
  if (typeof username !== 'string' || typeof password !== 'string') return null;
  const name = username.trim();
  if (!name || !password || name.length > 100 || password.length > 200) return null;
  const { one } = await import('./db');
  const u = await one<{ id: number; username: string; password_hash: string; role: Role; unit: Unit | null }>(
    'SELECT id, username, password_hash, role, unit FROM users WHERE username = $1',
    [name],
  );
  const ok = await verifyPassword(password, u?.password_hash ?? DUMMY_HASH);
  if (!u || !ok) return null;
  return { uid: u.id, username: u.username, role: u.role, unit: u.unit };
}

// ---------------------------------------------------------------- cookie

export function sessionCookieOptions(maxAge = SESSION_TTL_SECONDS) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure: process.env.COOKIE_SECURE === '1',
    maxAge,
  };
}

function readCookie(header: string | null | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      const v = part.slice(i + 1).trim();
      try {
        return decodeURIComponent(v);
      } catch {
        return v;
      }
    }
  }
  return null;
}

/**
 * อ่านเซสชันจากคำขอ (route handler · middleware) หรือจาก next/headers เมื่อไม่ส่ง req (server component)
 */
export async function getSession(req?: Request | null): Promise<Session | null> {
  if (req) {
    const anyReq = req as Request & { cookies?: { get(name: string): { value: string } | undefined } };
    const v = anyReq.cookies?.get?.(SESSION_COOKIE)?.value ?? readCookie(req.headers.get('cookie'), SESSION_COOKIE);
    return verifySession(v);
  }
  const { cookies } = await import('next/headers');
  const jar = await cookies();
  return verifySession(jar.get(SESSION_COOKIE)?.value);
}

// ---------------------------------------------------------------- สิทธิ์ (G12)

function asRoles(roles: Role | readonly Role[]): readonly Role[] {
  return typeof roles === 'string' ? [roles] : roles;
}

export function hasRole(s: Session | null, roles: Role | readonly Role[]): s is Session {
  return !!s && asRoles(roles).includes(s.role);
}

function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export const unauthorized = () => jsonError(401, 'กรุณาเข้าสู่ระบบ');
export const forbidden = () => jsonError(403, 'ไม่มีสิทธิ์');

/**
 * สำหรับ API: คืน Session เมื่อมีสิทธิ์ · ไม่ได้เข้าสู่ระบบ → Response 401 · บทบาทไม่ตรง → Response 403
 */
export async function requireRole(req: Request | null, roles: Role | readonly Role[]): Promise<Session | Response> {
  const s = await getSession(req);
  if (!s) return unauthorized();
  if (!hasRole(s, roles)) return forbidden();
  return s;
}

/** สำหรับหน้าเว็บ (server component): ไม่มีสิทธิ์ → redirect('/login') */
export async function requirePageRole(roles: Role | readonly Role[]): Promise<Session> {
  const s = await getSession();
  if (!hasRole(s, roles)) {
    const { redirect } = await import('next/navigation');
    redirect('/login');
  }
  return s as Session;
}

/** หน่วยที่ผู้ใช้เห็นได้: staff → หน่วยตัวเอง · reviewer → null (ทุกหน่วย) · admin → ไม่มีสิทธิ์ดูผล (คืน '__none__') */
export function unitScope(s: Session): Unit | null | '__none__' {
  if (s.role === 'staff') return s.unit ?? '__none__';
  if (s.role === 'reviewer') return null;
  return '__none__';
}

/** หน้าแรกของแต่ละบทบาท */
export function homeFor(role: Role): string {
  return role === 'staff' ? '/submit' : role === 'reviewer' ? '/results' : '/telemetry';
}

export type Access = 'public' | 'any' | readonly Role[];

/**
 * ตาราง G12 (ใช้ร่วมกันระหว่าง middleware และโค้ดอื่น)
 *  - หน้า: /submit staff · /results staff+reviewer · /report reviewer · /telemetry admin
 *  - API : /api/batches staff · /api/items/:id/override + /api/override reviewer · /api/items + /api/results staff+reviewer
 *          /api/report + /api/report.csv reviewer · /api/telemetry admin
 *  - public: /login · /api/auth/* · /api/health · /api/test/* (ตรวจ X-Test-Key เอง) · ไฟล์ static
 *  - อื่น ๆ: ต้องเข้าสู่ระบบ (บทบาทใดก็ได้)
 */
export function accessFor(pathname: string): Access {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const under = (base: string) => p === base || p.startsWith(base + '/');

  if (under('/login') || under('/api/auth') || under('/api/health') || under('/api/test') || under('/_next')) return 'public';
  if (p === '/favicon.ico' || p === '/robots.txt' || p === '/forbidden') return 'public';
  if (!p.startsWith('/api/') && /\.[a-z0-9]{2,5}$/i.test(p)) return 'public'; // ไฟล์ใน public/ เช่น /logo.png

  // หน้าเว็บ
  if (under('/submit')) return ['staff'];
  if (under('/results')) return ['staff', 'reviewer'];
  if (under('/report')) return ['reviewer'];
  if (under('/telemetry')) return ['admin'];

  // API
  if (under('/api/batches')) return ['staff'];
  if (/^\/api\/items\/[^/]+\/override$/.test(p) || under('/api/override')) return ['reviewer'];
  if (under('/api/items') || under('/api/results')) return ['staff', 'reviewer'];
  if (under('/api/report') || under('/api/report.csv')) return ['reviewer'];
  if (under('/api/telemetry')) return ['admin'];

  return 'any';
}

export function isApiPath(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/');
}
