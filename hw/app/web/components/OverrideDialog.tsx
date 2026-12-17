'use client';
/**
 * กล่องแก้ผล (B07 · G8 · US-14) · POST /api/items/:id/override {status, reason}
 * เซิร์ฟเวอร์ตัดสิน [...reason.trim()].length >= 10 · ถูกปฏิเสธ → ข้อความใน override-error และไม่บันทึกอะไร
 */
import { useEffect, useState, type FormEvent } from 'react';
import { OVERRIDABLE, REASON_MIN, STATUS_LABEL, reasonLength, type ResultItem } from './types';

export default function OverrideDialog({
  item,
  onClose,
  onDone,
}: {
  item: ResultItem;
  onClose: () => void;
  onDone: (updated: ResultItem) => void;
}) {
  const [status, setStatus] = useState<string>(item.status);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/items/${item.id}/override`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status, reason }),
        credentials: 'same-origin',
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; item?: ResultItem };
      if (res.ok && body.ok && body.item) {
        onDone(body.item);
        return;
      }
      setError(body.error || `แก้ผลไม่สำเร็จ (HTTP ${res.status})`);
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่');
    }
    setBusy(false);
  }

  const n = reasonLength(reason);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="override-title"
        data-testid="override-dialog"
        data-item={item.filename}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="override-title">แก้ผล</h2>
        <p className="muted">
          {item.filename} · หน่วย {item.unit} · สถานะปัจจุบัน <strong>{item.status}</strong> · ผลเดิมของโมเดล{' '}
          <strong>{item.modelStatus ?? '-'}</strong>
          <br />
          rbc {item.rbc ?? '-'} · wbc {item.wbc ?? '-'} · plt {item.plt ?? '-'}
        </p>
        <form onSubmit={onSubmit} className="form">
          <label>
            สถานะใหม่
            <select
              name="status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              data-testid="override-status"
            >
              {OVERRIDABLE.map((s) => (
                <option key={s} value={s}>
                  {s} · {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label>
            เหตุผล (อย่างน้อย {REASON_MIN} ตัวอักษร)
            <textarea
              name="reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              data-testid="override-reason"
            />
            <span className={`small ${n < REASON_MIN ? 'warn-text' : 'muted'}`}>{n} ตัวอักษร</span>
          </label>
          <div className="row">
            <button type="submit" className="btn" data-testid="override-submit" disabled={busy}>
              {busy ? 'กำลังบันทึก…' : 'บันทึกการแก้ผล'}
            </button>
            <button type="button" className="btn secondary" data-testid="override-cancel" onClick={onClose}>
              ยกเลิก
            </button>
          </div>
          {error && (
            <p className="error" role="alert" data-testid="override-error">
              {error}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
