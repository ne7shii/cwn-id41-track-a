import { request, type APIRequestContext } from '@playwright/test';
import { execSync } from 'node:child_process';
import { APP_DIR, BASE_URL, COMPOSE, PASSWORD, TEST_KEY } from './env';
import type { FileSpec } from './data';

export type Resp = { status: number; body: any; text: string; headers: Record<string, string> };
export type Item = {
  id: number; filename: string; unit: string; urgent: boolean; status: string; modelStatus: string | null;
  seq: number | null; attempts: number; rbc: number | null; wbc: number | null; plt: number | null;
  upstream: string | null; requestId: string | null; receivedAt: string; finishedAt: string | null; override: any;
};
export const FINAL = ['OK', 'WARN', 'ALERT', 'INVALID', 'ERROR'];
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function toResp(r: import('@playwright/test').APIResponse): Promise<Resp> {
  const text = await r.text();
  let body: any = null;
  try { body = JSON.parse(text); } catch { body = null; }
  return { status: r.status(), body, text, headers: r.headers() };
}

/** context ไม่มีคุกกี้ (ไม่ได้เข้าสู่ระบบ) */
export async function anonApi(): Promise<APIRequestContext> {
  return request.newContext({ baseURL: BASE_URL });
}

/** P-RESET */
export async function reset(): Promise<number> {
  const api = await anonApi();
  try {
    for (let i = 0; i < 3; i++) {
      const r = await api.post('/api/test/reset', { headers: { 'X-Test-Key': TEST_KEY } });
      if (r.status() === 200) return 200;
      await sleep(1000);
    }
    throw new Error('P-RESET ไม่ได้ 200');
  } finally { await api.dispose(); }
}

/** P-PAUSE / P-RESUME */
export async function setPaused(paused: boolean): Promise<number> {
  const api = await anonApi();
  try {
    const r = await api.post('/api/test/dispatcher', { headers: { 'X-Test-Key': TEST_KEY }, data: { paused } });
    if (r.status() !== 200) throw new Error(`dispatcher paused=${paused} → ${r.status()}`);
    return r.status();
  } finally { await api.dispose(); }
}

/** P-API-LOGIN(u) · คืน request context ที่มีคุกกี้ bc_session ของ u */
export async function apiLogin(user: string, pw = PASSWORD): Promise<APIRequestContext> {
  const ctx = await request.newContext({ baseURL: BASE_URL });
  const r = await ctx.post('/api/auth/login', { data: { username: user, password: pw } });
  if (r.status() !== 200) throw new Error(`P-API-LOGIN ${user} → ${r.status()}`);
  return ctx;
}

export async function rawLogin(user: string, pw: string): Promise<{ resp: Resp; cookies: string[] }> {
  const ctx = await request.newContext({ baseURL: BASE_URL });
  try {
    const r = await ctx.post('/api/auth/login', { data: { username: user, password: pw }, maxRedirects: 0 });
    const resp = await toResp(r);
    const st = await ctx.storageState();
    return { resp, cookies: st.cookies.map((c) => c.name) };
  } finally { await ctx.dispose(); }
}

/** P-API-SUBMIT · multipart ช่อง files ซ้ำได้ + urgent=true เฉพาะชุดด่วน */
export async function apiSubmit(ctx: APIRequestContext, files: FileSpec[], urgent = false): Promise<Resp> {
  const fd = new FormData();
  for (const f of files) fd.append('files', new File([new Uint8Array(f.buffer)], f.name, { type: f.mimeType }));
  if (urgent) fd.append('urgent', 'true');
  return toResp(await ctx.post('/api/batches', { multipart: fd as any }));
}

export async function apiResults(ctx: APIRequestContext, query = ''): Promise<Item[]> {
  const r = await ctx.get('/api/results' + query);
  if (r.status() !== 200) throw new Error(`GET /api/results${query} → ${r.status()}`);
  return (await r.json()).items as Item[];
}

export async function apiOverride(ctx: APIRequestContext, id: number | string, status: string, reason: string): Promise<Resp> {
  return toResp(await ctx.post(`/api/items/${id}/override`, { data: { status, reason } }));
}

export async function apiGet(ctx: APIRequestContext, url: string): Promise<Resp> {
  return toResp(await ctx.get(url, { maxRedirects: 0 }));
}
export async function apiPost(ctx: APIRequestContext, url: string, opts: any = {}): Promise<Resp> {
  return toResp(await ctx.post(url, { maxRedirects: 0, ...opts }));
}

/** อ่าน telemetry-pending และ upstream-row ผ่าน HTML ของ /telemetry (คุกกี้ admin1) */
export async function telemetry(admin: APIRequestContext): Promise<{ pending: number; upstreams: { upstream: string; state: string; count: number }[] }> {
  const r = await admin.get('/telemetry');
  const html = await r.text();
  const m = html.match(/data-testid="telemetry-pending"[^>]*>(\d+)</);
  const upstreams = [...html.matchAll(/<tr[^>]*data-testid="upstream-row"[^>]*>/g)].map((t) => {
    const a = (n: string) => (t[0].match(new RegExp(`${n}="([^"]*)"`)) || [])[1] ?? '';
    return { upstream: a('data-upstream'), state: a('data-state'), count: Number(a('data-count')) };
  });
  return { pending: m ? Number(m[1]) : NaN, upstreams };
}

/** รอจนรายการทั้งหมดของ ctx ได้สถานะสุดท้ายครบ n รายการ (ใช้เตรียมข้อมูลนอกช่วง GIF) */
export async function waitFinalApi(ctx: APIRequestContext, n: number, timeoutMs = 60_000): Promise<Item[]> {
  const t0 = Date.now();
  let items: Item[] = [];
  while (Date.now() - t0 < timeoutMs) {
    items = await apiResults(ctx);
    if (items.length >= n && items.every((i) => FINAL.includes(i.status))) return items;
    await sleep(500);
  }
  throw new Error(`waitFinalApi: ${items.filter((i) => FINAL.includes(i.status)).length}/${n} final หลัง ${timeoutMs} ms`);
}

/** ส่งชุดปกติทีละ ≤ 30 · Dispatcher ทำงานอยู่ → รอ pending < 170 ก่อนชุดถัดไป (X-8 · §2.2 ข้อ 5) */
export async function submitInChunks(ctx: APIRequestContext, files: FileSpec[], admin?: APIRequestContext, chunk = 30): Promise<Resp[]> {
  const out: Resp[] = [];
  for (let i = 0; i < files.length; i += chunk) {
    if (admin) {
      const t0 = Date.now();
      while ((await telemetry(admin)).pending >= 170 && Date.now() - t0 < 60_000) await sleep(300);
    }
    const r = await apiSubmit(ctx, files.slice(i, i + chunk));
    if (r.status !== 201) throw new Error(`submitInChunks ชุดที่ ${i / chunk + 1} → ${r.status} ${r.text}`);
    out.push(r);
  }
  return out;
}

/** P-COMPOSE */
export function compose(cmd: string, timeoutMs = 300_000): string {
  return execSync(`${COMPOSE} ${cmd}`, { cwd: APP_DIR, timeout: timeoutMs, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
}

export async function waitHealth(timeoutMs = 120_000): Promise<number> {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const api = await anonApi();
      const r = await api.get('/api/health', { timeout: 3000 });
      await api.dispose();
      if (r.status() === 200) return Date.now() - t0;
    } catch { /* ยังไม่พร้อม */ }
    await sleep(1000);
  }
  throw new Error(`health ไม่ 200 ภายใน ${timeoutMs} ms`);
}

export const port = (upstream: string | null | undefined) => {
  const last = String(upstream ?? '').split(',').map((s) => s.trim()).filter(Boolean).pop() ?? '';
  return (last.match(/:(\d+)$/) || [])[1] ?? '';
};
