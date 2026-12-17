'use client';
/**
 * ฟอร์มส่งชุด (B07): POST multipart /api/batches (files[] + urgent)
 * ไม่ผ่าน G1/G2/G3 (400) หรือคิวเต็ม G6 (429) → ข้อความจากเซิร์ฟเวอร์ใน submit-error · สำเร็จ → submit-ok
 * ไม่ตรวจไฟล์ฝั่งเบราว์เซอร์ (ให้เซิร์ฟเวอร์ตัดสินที่เดียว)
 */
import { useRef, useState, type FormEvent } from 'react';

export default function SubmitForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const input = form.elements.namedItem('files[]') as HTMLInputElement | null;
    const urgent = (form.elements.namedItem('urgent') as HTMLInputElement | null)?.checked ?? false;
    const fd = new FormData();
    for (const f of Array.from(input?.files ?? [])) fd.append('files[]', f, f.name);
    fd.append('urgent', urgent ? 'true' : 'false');
    setBusy(true);
    setError('');
    setOk('');
    try {
      const res = await fetch('/api/batches', { method: 'POST', body: fd, credentials: 'same-origin' });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        count?: number;
        error?: string;
        retryAfter?: number;
      };
      if (res.status === 201 && body.ok) {
        setOk(body.message || `รับแล้ว ${body.count ?? ''} รายการ`);
        formRef.current?.reset();
      } else if (res.status === 401) {
        setError(body.error || 'กรุณาเข้าสู่ระบบใหม่');
      } else if (res.status === 429) {
        const ra = body.retryAfter ?? Number(res.headers.get('retry-after') || 0);
        setError(body.error || `คิวเต็ม ลองใหม่ในอีก ${ra} วินาที`);
      } else {
        setError(body.error || `ส่งไม่สำเร็จ (HTTP ${res.status})`);
      }
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ยังไม่มีภาพใดเข้าคิว กรุณาลองใหม่');
    }
    setBusy(false);
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="form" encType="multipart/form-data">
      <label>
        เลือกภาพ
        <input type="file" name="files[]" multiple accept=".jpg,.jpeg,.png" data-testid="submit-files" />
      </label>
      <label className="check">
        <input type="checkbox" name="urgent" value="true" data-testid="submit-urgent" />
        ชุดด่วน (ห้องฉุกเฉิน)
      </label>
      <button type="submit" className="btn" data-testid="submit-send" disabled={busy}>
        {busy ? 'กำลังส่ง…' : 'ส่งทั้งชุด'}
      </button>
      {error && (
        <p className="error" role="alert" data-testid="submit-error">
          {error}
        </p>
      )}
      {ok && (
        <p className="success" role="status" data-testid="submit-ok">
          {ok} · <a href="/results">ดูผล</a>
        </p>
      )}
    </form>
  );
}
