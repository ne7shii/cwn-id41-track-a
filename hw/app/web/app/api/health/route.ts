/**
 * GET /api/health (B05 · FR-14 · DESIGN §7.1)
 * 200 {"status":"ok"} เมื่อเว็บและฐานข้อมูลพร้อม (migration + seed เสร็จ) · ไม่พร้อม → 503 {"status":"error"}
 */
import { dbHealthy } from '../../../lib/db';
import { startDispatcher } from '../../../lib/dispatcher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  const ok = await dbHealthy();
  if (ok) startDispatcher(); // idempotent
  return new Response(JSON.stringify({ status: ok ? 'ok' : 'error' }), {
    status: ok ? 200 : 503,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
