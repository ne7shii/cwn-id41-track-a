'use client';
/** ฟอร์มเข้าสู่ระบบ: POST JSON /api/auth/login · ผิด → login-error และยังอยู่ /login (B07 · US-01) */
import { useState, type FormEvent } from 'react';

export default function LoginForm({ next, initialError }: { next: string; initialError: string }) {
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          username: String(f.get('username') ?? ''),
          password: String(f.get('password') ?? ''),
          next: next || undefined,
        }),
        credentials: 'same-origin',
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; redirect?: string; error?: string };
      if (res.ok && body.ok) {
        window.location.assign(body.redirect || '/');
        return;
      }
      setError(body.error || 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่');
    }
    setBusy(false);
  }

  return (
    <form method="post" action="/api/auth/login" onSubmit={onSubmit} className="form">
      <input type="hidden" name="next" value={next} />
      <label>
        ชื่อผู้ใช้
        <input name="username" data-testid="login-username" autoComplete="username" required autoFocus />
      </label>
      <label>
        รหัสผ่าน
        <input name="password" type="password" data-testid="login-password" autoComplete="current-password" required />
      </label>
      <button type="submit" data-testid="login-submit" className="btn" disabled={busy}>
        {busy ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}
      </button>
      {error && (
        <p className="error" role="alert" data-testid="login-error">
          {error}
        </p>
      )}
    </form>
  );
}
