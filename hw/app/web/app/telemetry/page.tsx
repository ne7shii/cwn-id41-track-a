/**
 * /telemetry · สถานะระบบ (B07 · US-18 · DESIGN §6.5 §7.4) · admin เท่านั้น
 * telemetry-pending (= P ของ G6) · upstream-row 1 แถวต่อ upstream (data-upstream · data-state · data-count) · รีเฟรชทุก 1 วินาที
 */
import { requirePageRole } from '@/lib/auth';
import { telemetrySnapshot } from '@/components/server/telemetry';
import TelemetryView from '@/components/TelemetryView';

export const dynamic = 'force-dynamic';

export default async function TelemetryPage() {
  await requirePageRole('admin');
  const snap = await telemetrySnapshot();
  return (
    <section className="card wide">
      <h1>สถานะระบบ</h1>
      <TelemetryView initial={snap} />
    </section>
  );
}
