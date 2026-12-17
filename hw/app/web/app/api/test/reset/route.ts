/**
 * POST /api/test/reset (B05 · DESIGN §6.3 §7.3)
 * ล้าง items · batches · attempts · overrides · upstream_stats · seq_counter = 0 · urgent_streak = 0 · paused = false
 * คงบัญชี · Dispatcher ทำงานต่อ · ต้อง ENABLE_TEST_API=1 + X-Test-Key (ไม่เช่นนั้น 404)
 */
import { resetAll, startDispatcher } from '../../../../lib/dispatcher';
import { json, notFound, testApiAllowed } from '../guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  if (!testApiAllowed(req)) return notFound();
  try {
    await resetAll();
    startDispatcher();
    return json(200, { ok: true, paused: false, seq: 0 });
  } catch (e) {
    console.error('[api/test/reset] failed:', (e as Error).message);
    return json(500, { ok: false, error: (e as Error).message });
  }
}

export async function GET(): Promise<Response> {
  return notFound();
}
