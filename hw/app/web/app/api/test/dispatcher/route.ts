/**
 * POST /api/test/dispatcher {"paused": true|false} (B05 · DESIGN §6.3 §7.3)
 * paused = true → ไม่หยิบรายการใหม่ (worker ที่กำลังส่งอยู่ทำต่อจนจบ) · false → หยิบต่อทันที
 * GET → สถานะ {paused, seqCounter, urgentStreak, running, inflight, concurrency}
 * ต้อง ENABLE_TEST_API=1 + X-Test-Key (ไม่เช่นนั้น 404)
 */
import { getDispatcherState, setPaused, startDispatcher } from '../../../../lib/dispatcher';
import { json, notFound, testApiAllowed } from '../guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  if (!testApiAllowed(req)) return notFound();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(400, { ok: false, error: 'body ต้องเป็น JSON {"paused": true|false}' });
  }
  const paused = (body as { paused?: unknown } | null)?.paused;
  if (typeof paused !== 'boolean') return json(400, { ok: false, error: 'body ต้องเป็น JSON {"paused": true|false}' });
  try {
    await setPaused(paused);
    startDispatcher();
    return json(200, { ok: true, paused });
  } catch (e) {
    console.error('[api/test/dispatcher] failed:', (e as Error).message);
    return json(500, { ok: false, error: (e as Error).message });
  }
}

export async function GET(req: Request): Promise<Response> {
  if (!testApiAllowed(req)) return notFound();
  return json(200, { ok: true, ...(await getDispatcherState()) });
}
