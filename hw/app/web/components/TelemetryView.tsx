'use client';
/** หน้าสถานะระบบ (B07) · GET /api/telemetry ทุก 1 วินาที */
import { useEffect, useRef, useState } from 'react';
import { bkkTime, type TelemetryPayload } from './types';

const REFRESH_MS = 1000;

export default function TelemetryView({ initial }: { initial: TelemetryPayload }) {
  const [snap, setSnap] = useState(initial);
  const [stale, setStale] = useState(false);
  const inflight = useRef(false);

  useEffect(() => {
    const t = setInterval(async () => {
      if (inflight.current) return;
      inflight.current = true;
      try {
        const res = await fetch('/api/telemetry', { cache: 'no-store', credentials: 'same-origin' });
        if (!res.ok) throw new Error(String(res.status));
        setSnap((await res.json()) as TelemetryPayload);
        setStale(false);
      } catch {
        setStale(true);
      } finally {
        inflight.current = false;
      }
    }, REFRESH_MS);
    return () => clearInterval(t);
  }, []);

  const d = snap.dispatcher;
  return (
    <>
      <div className="stats">
        <div className="stat">
          <div className="stat-label">ภาพปกติที่ค้างในคิว (QUEUED + PROCESSING)</div>
          <div className="stat-value" data-testid="telemetry-pending">
            {snap.pending}
          </div>
          <div className="small muted">เพดาน 200 ภาพ (ชุดด่วนไม่นับ)</div>
        </div>
        <div className="stat">
          <div className="stat-label">Dispatcher</div>
          <div className="stat-value small-value" data-testid="telemetry-dispatcher">
            {d ? (d.paused ? 'หยุดชั่วคราว' : d.running ? 'ทำงาน' : 'ไม่ทำงาน') : '-'}
          </div>
          {d && (
            <div className="small muted">
              กำลังส่ง {d.inflight} / {d.concurrency} worker
            </div>
          )}
        </div>
      </div>
      {stale && <p className="warn-text">เชื่อมต่อไม่ได้ ข้อมูลอาจไม่เป็นปัจจุบัน</p>}
      <h2>Upstream</h2>
      <div className="table-wrap">
        <table data-testid="upstream-table">
          <thead>
            <tr>
              <th>upstream</th>
              <th>สถานะ</th>
              <th className="num">สำเร็จ (ครั้ง)</th>
              <th>ผลล่าสุด</th>
              <th>สำเร็จล่าสุด</th>
            </tr>
          </thead>
          <tbody>
            {snap.upstreams.length === 0 && (
              <tr>
                <td colSpan={5} className="empty">
                  ยังไม่มีข้อมูล upstream
                </td>
              </tr>
            )}
            {snap.upstreams.map((u) => (
              <tr
                key={u.upstream}
                data-testid="upstream-row"
                data-upstream={u.upstream}
                data-state={u.state}
                data-count={u.count}
              >
                <td className="mono">{u.upstream}</td>
                <td>
                  <span className={`badge ${u.state === 'up' ? 'st-ok' : 'st-alert'}`}>{u.state}</span>
                </td>
                <td className="num">{u.count}</td>
                <td>{u.lastResult ?? ''}</td>
                <td className="nowrap">{bkkTime(u.lastOkAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">อัปเดตล่าสุด {bkkTime(snap.serverTime)} (เวลาไทย)</p>
    </>
  );
}
