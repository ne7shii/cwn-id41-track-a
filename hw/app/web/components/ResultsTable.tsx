'use client';
/**
 * ตารางผล /results (B07) · ดึง GET /api/results ทุก 1 วินาที (ไม่ซ้อนคำขอ) · ไม่แบ่งหน้า
 * reviewer: override-open → OverrideDialog
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALL_STATUSES, OVERRIDABLE, STATUS_LABEL, bkkTime, type ResultItem, type ResultsPayload } from './types';
import OverrideDialog from './OverrideDialog';

const REFRESH_MS = 1000;

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`badge st-${status.toLowerCase()}`} title={STATUS_LABEL[status] ?? status}>
      {status}
    </span>
  );
}

export default function ResultsTable({
  initialItems,
  canOverride,
}: {
  initialItems: ResultItem[];
  canOverride: boolean;
}) {
  const [items, setItems] = useState<ResultItem[]>(initialItems);
  const [filter, setFilter] = useState('');
  const [target, setTarget] = useState<ResultItem | null>(null);
  const [notice, setNotice] = useState('');
  const [stale, setStale] = useState(false);
  const inflight = useRef(false);

  const refresh = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    try {
      const res = await fetch('/api/results', { cache: 'no-store', credentials: 'same-origin' });
      if (res.status === 401) {
        window.location.assign('/login?next=/results');
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as ResultsPayload;
      setItems(body.items);
      setStale(false);
    } catch {
      setStale(true);
    } finally {
      inflight.current = false;
    }
  }, []);

  useEffect(() => {
    const t = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(t);
  }, [refresh]);

  const shown = useMemo(() => (filter ? items.filter((i) => i.status === filter) : items), [items, filter]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const i of items) c[i.status] = (c[i.status] ?? 0) + 1;
    return c;
  }, [items]);

  return (
    <>
      <div className="toolbar">
        <label>
          กรองสถานะ{' '}
          <select value={filter} onChange={(e) => setFilter(e.target.value)} data-testid="results-filter">
            <option value="">ทั้งหมด ({items.length})</option>
            {ALL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s} · {STATUS_LABEL[s]} ({counts[s] ?? 0})
              </option>
            ))}
          </select>
        </label>
        <span className="muted" data-testid="results-count">
          {shown.length} รายการ
        </span>
        {stale && <span className="warn-text">เชื่อมต่อไม่ได้ ข้อมูลอาจไม่เป็นปัจจุบัน</span>}
        {notice && (
          <span className="success" role="status" data-testid="override-ok">
            {notice}
          </span>
        )}
      </div>
      <div className="table-wrap">
        <table className="results" data-testid="results-table">
          <thead>
            <tr>
              <th>เวลาส่ง</th>
              <th>หน่วย</th>
              <th>ไฟล์</th>
              <th>ด่วน</th>
              <th>สถานะ</th>
              <th>ผลโมเดล</th>
              <th className="num">rbc</th>
              <th className="num">wbc</th>
              <th className="num">plt</th>
              <th className="num">ลำดับ</th>
              <th className="num">ส่ง (ครั้ง)</th>
              <th>upstream</th>
              <th>request id</th>
              <th>แก้ผล</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={14} className="empty">
                  ยังไม่มีรายการ
                </td>
              </tr>
            )}
            {shown.map((i) => {
              const overridable = canOverride && (OVERRIDABLE as readonly string[]).includes(i.status);
              return (
                <tr
                  key={i.id}
                  data-testid="result-row"
                  data-id={i.id}
                  data-item={i.filename}
                  data-unit={i.unit}
                  data-urgent={i.urgent ? 'true' : 'false'}
                  data-status={i.status}
                  data-original-status={i.modelStatus ?? ''}
                  data-seq={i.seq ?? ''}
                  data-attempts={i.attempts}
                  data-upstream={i.upstream ?? ''}
                  data-request-id={i.requestId ?? ''}
                  data-rbc={i.rbc ?? ''}
                  data-wbc={i.wbc ?? ''}
                  data-plt={i.plt ?? ''}
                  className={i.urgent ? 'urgent' : undefined}
                >
                  <td className="nowrap">{bkkTime(i.receivedAt)}</td>
                  <td>{i.unit}</td>
                  <td className="file" title={i.filename}>
                    {i.filename}
                  </td>
                  <td>{i.urgent ? <span className="badge urgent-badge">ด่วน</span> : ''}</td>
                  <td>
                    <StatusBadge status={i.status} />
                    {i.override && (
                      <div className="ov-note" title={i.override.reason}>
                        แก้โดย {i.override.by} · {bkkTime(i.override.at)}
                        <br />
                        เหตุผล: {i.override.reason}
                      </div>
                    )}
                  </td>
                  <td>{i.modelStatus ? <StatusBadge status={i.modelStatus} /> : ''}</td>
                  <td className="num" data-col="rbc">
                    {i.rbc ?? ''}
                  </td>
                  <td className="num" data-col="wbc">
                    {i.wbc ?? ''}
                  </td>
                  <td className="num" data-col="plt">
                    {i.plt ?? ''}
                  </td>
                  <td className="num">{i.seq ?? ''}</td>
                  <td className="num">{i.attempts}</td>
                  <td className="mono">{i.upstream ?? ''}</td>
                  <td className="mono small">{i.requestId ?? ''}</td>
                  <td>
                    {overridable && (
                      <button
                        type="button"
                        className="btn small"
                        data-testid="override-open"
                        onClick={() => {
                          setNotice('');
                          setTarget(i);
                        }}
                      >
                        แก้ผล
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {target && (
        <OverrideDialog
          item={target}
          onClose={() => setTarget(null)}
          onDone={(updated) => {
            setTarget(null);
            setItems((xs) => xs.map((x) => (x.id === updated.id ? updated : x)));
            setNotice(`แก้ผล ${updated.filename} เป็น ${updated.status} แล้ว`);
            void refresh();
          }}
        />
      )}
    </>
  );
}
