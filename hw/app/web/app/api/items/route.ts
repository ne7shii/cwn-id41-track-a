/**
 * GET /api/items[?status=…] · ชื่อเรียกอีกแบบของ GET /api/results (B07 · G12)
 */
import { requireRole } from '@/lib/auth';
import { json, listResults } from '@/components/server/results';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  const s = await requireRole(req, ['staff', 'reviewer']);
  if (s instanceof Response) return s;
  const status = new URL(req.url).searchParams.get('status');
  const items = await listResults(s, { status });
  return json(200, { items, serverTime: new Date().toISOString() });
}
