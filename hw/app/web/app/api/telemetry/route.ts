/**
 * GET /api/telemetry · สถานะระบบ (B07 · US-18 · DESIGN §6.5) · admin เท่านั้น
 * 200 {pending, upstreams:[{upstream,state,count,lastResult,lastOkAt}], dispatcher, serverTime}
 */
import { requireRole } from '@/lib/auth';
import { json } from '@/components/server/results';
import { telemetrySnapshot } from '@/components/server/telemetry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  const s = await requireRole(req, 'admin');
  if (s instanceof Response) return s;
  return json(200, await telemetrySnapshot());
}
