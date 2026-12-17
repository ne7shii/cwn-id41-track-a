/**
 * web/app/api/test/guard.ts · ตัวกันของ API ทดสอบ (B05 · FR-15 · DESIGN §7.3)
 * ใช้ได้เมื่อ ENABLE_TEST_API=1 และ header X-Test-Key ตรงกับ TEST_KEY (ค่าเริ่ม hw-test-key) · ไม่เช่นนั้น 404
 */
import { timingSafeEqual } from 'node:crypto';

export function notFound(): Response {
  return new Response(JSON.stringify({ error: 'Not Found' }), {
    status: 404,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/** true เมื่อเปิด test API และ X-Test-Key ถูกต้อง */
export function testApiAllowed(req: Request): boolean {
  if (process.env.ENABLE_TEST_API !== '1') return false;
  const expected = Buffer.from(process.env.TEST_KEY || 'hw-test-key');
  const got = Buffer.from(req.headers.get('x-test-key') ?? '');
  return got.length === expected.length && timingSafeEqual(got, expected);
}
