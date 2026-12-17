/**
 * web/components/server/telemetry.ts · ข้อมูลหน้า /telemetry (B07 · DESIGN §6.5 · US-18)
 * telemetry-pending = pendingCount() (= P ของ G6) · upstream-row = getUpstreamRows() ของ B05
 */
import { getDispatcherState, getUpstreamRows, pendingCount } from '@/lib/dispatcher';
import type { TelemetryPayload } from '../types';

export async function telemetrySnapshot(): Promise<TelemetryPayload> {
  const [pending, ups, disp] = await Promise.all([
    pendingCount(),
    getUpstreamRows(),
    getDispatcherState().catch(() => null),
  ]);
  return {
    pending,
    upstreams: ups.map((u) => ({
      upstream: u.upstream,
      state: u.state,
      count: u.count,
      lastResult: u.lastResult,
      lastOkAt: u.lastOkAt ? new Date(u.lastOkAt).toISOString() : null,
    })),
    dispatcher: disp
      ? { paused: disp.paused, running: disp.running, inflight: disp.inflight, concurrency: disp.concurrency }
      : null,
    serverTime: new Date().toISOString(),
  };
}
