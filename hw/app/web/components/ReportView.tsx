'use client';
/**
 * ตารางรายงานรายวัน (B07) · เปลี่ยน report-date → GET /api/report?date= · รีเฟรชทุก 2 วินาที
 * report-export-csv → GET /api/report.csv?date= (query เดียวกับ report-row · G11)
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReportPayload, ReportRowDto } from './types';

const REFRESH_MS = 2000;

export default function ReportView({ initialDate, initialRows }: { initialDate: string; initialRows: ReportRowDto[] }) {
  const [date, setDate] = useState(initialDate);
  const [rows, setRows] = useState<ReportRowDto[]>(initialRows);
  const [error, setError] = useState('');
  const dateRef = useRef(initialDate);

  const load = useCallback(async (d: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    try {
      const res = await fetch(`/api/report?date=${encodeURIComponent(d)}`, { cache: 'no-store', credentials: 'same-origin' });
      const body = (await res.json().catch(() => ({}))) as Partial<ReportPayload> & { error?: string };
      if (dateRef.current !== d) return; // ผู้ใช้เปลี่ยนวันที่ไปแล้ว
      if (!res.ok || !body.rows) {
        setError(body.error || `โหลดรายงานไม่สำเร็จ (HTTP ${res.status})`);
        return;
      }
      setRows(body.rows);
      setError('');
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้');
    }
  }, []);

  useEffect(() => {
    const t = setInterval(() => void load(dateRef.current), REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  function onDate(v: string) {
    setDate(v);
    dateRef.current = v;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
      const u = new URL(window.location.href);
      u.searchParams.set('date', v);
      window.history.replaceState(null, '', u.toString());
      void load(v);
    }
  }

  const csvHref = `/api/report.csv?date=${encodeURIComponent(date)}`;

  return (
    <>
      <div className="toolbar">
        <label>
          วันที่{' '}
          <input type="date" value={date} onChange={(e) => onDate(e.target.value)} data-testid="report-date" />
        </label>
        <a className="btn" href={csvHref} download={`bloodcount-report-${date}.csv`} data-testid="report-export-csv">
          ดาวน์โหลด CSV
        </a>
        {error && <span className="error">{error}</span>}
      </div>
      <div className="table-wrap">
        <table className="report" data-testid="report-table">
          <thead>
            <tr>
              <th>วันที่</th>
              <th>หน่วย</th>
              <th className="num">ทั้งหมด</th>
              <th className="num">OK</th>
              <th className="num">WARN</th>
              <th className="num">ALERT</th>
              <th className="num">INVALID</th>
              <th className="num">ERROR</th>
              <th className="num">อัตราปกติ (%)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.unit}
                data-testid="report-row"
                data-date={r.date}
                data-unit={r.unit}
                data-ok-rate={r.okRate}
                data-alert={r.flag}
                data-total={r.total}
                data-n-ok={r.ok}
                data-n-warn={r.warn}
                data-n-alert={r.alert}
                data-n-invalid={r.invalid}
                data-n-error={r.error}
              >
                <td>{r.date}</td>
                <td>{r.unit}</td>
                <td className="num">{r.total}</td>
                <td className="num">{r.ok}</td>
                <td className="num">{r.warn}</td>
                <td className="num">{r.alert}</td>
                <td className="num">{r.invalid}</td>
                <td className="num">{r.error}</td>
                <td className={`num rate ${r.flag === 'red' ? 'red' : ''}`}>{r.okRate}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
