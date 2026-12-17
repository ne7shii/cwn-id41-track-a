/**
 * web/lib/dispatcher.ts · Outbox + Dispatcher (B05) — G4 · G5 · G6 · upstream_stats (DESIGN §3 §5 §6)
 *
 * ใช้จากฝั่ง Node เท่านั้น (instrumentation · route handler · server component)
 *
 *   import { enqueueBatch, startDispatcher, kickDispatcher, pendingCount, getUpstreamRows } from '@/lib/dispatcher';
 *
 * ── ส่วนที่บล็อกอื่นใช้ ─────────────────────────────────────────────────────────────
 *   pendingCount()        → P ของ G6 = telemetry-pending (ปกติ QUEUED + PROCESSING)
 *   getUpstreamRows()     → แถว upstream-row: { upstream, count (= data-count), state ('up'|'down' = data-state), ... }
 *   getDispatcherState()  → { paused, seqCounter, urgentStreak, running, inflight, concurrency }
 *   enqueueBatch()        → G6 (advisory lock 4106) + INSERT batch/items ใน transaction เดียว (ใช้โดย POST /api/batches)
 *   resetAll() · setPaused() → POST /api/test/reset · POST /api/test/dispatcher
 *
 * ── API ส่งชุด (app/api/batches/route.ts) ────────────────────────────────────────────
 *   POST /api/batches  multipart: ไฟล์ทุกช่อง (files[] / files / file) + urgent=true|1|on
 *     201 {ok:true, batchId, count, urgent, message:"รับแล้ว n รายการ", items:[{id, filename}]}
 *     400 {ok:false, rule:'G1'|'G2'|'G3'|'BODY', error:"<ข้อความไทยสำหรับ submit-error>"}
 *     429 {ok:false, rule:'G6', error:"คิวเต็ม (ค้าง P ภาพ) ลองใหม่ในอีก S วินาที", retryAfter:S, pending:P} + header Retry-After: S
 *
 * ── Dispatcher (loop ใน process ของ web · เริ่มใน instrumentation.ts) ─────────────────
 *   - loop เดียวทำหน้าที่ "หยิบ" ทีละรายการตาม G4 (transaction ที่ล็อกแถว dispatcher_state + FOR UPDATE SKIP LOCKED)
 *     แล้วส่งให้ worker pool ขนาด DISPATCH_CONCURRENCY (ค่าเริ่ม 8) เรียก HTTP ขนานกัน
 *     → การหยิบเรียงกัน (seq แน่นอน) การเรียก HTTP ขนานกัน
 *   - ตื่นทุก 100 ms หรือทันทีเมื่อ kickDispatcher() (ชุดใหม่ · worker ว่าง · เปิด Dispatcher · reset)
 *   - ตอนหยิบ: status = PROCESSING · seq = COALESCE(seq, seq_counter + 1) · attempt_count += 1 · next_attempt_at = now()
 *     (next_attempt_at ของแถว PROCESSING = เวลาที่หยิบ ใช้คืนรายการที่ค้างเกิน 90 วินาที · schema ไม่มี picked_at)
 *   - เรียก POST {AI_BASE_URL}/v1/detect + Bearer AI_API_KEY · body {image_b64, filename, model:"trained", attempt}
 *     timeout 60 s ด้วย AbortController (DISPATCH_TIMEOUT_MS) · redirect: 'manual' (ไม่ตาม 3xx · 1 ครั้งที่ส่ง = 1 คำขอ)
 *   - 200 → นับ answer จาก raw.boxes (lib/answer) → statusOf (lib/rules) → status = model_status
 *     ไม่ใช่ 200 (รวม 3xx) / timeout / body ผิดรูป → attempt_count < 3: QUEUED + next_attempt_at = now() + 0.5 s × attempt_count
 *                                         attempt_count = 3: ERROR (model_status = 'ERROR')
 *   - ทุกครั้งที่ส่ง INSERT attempts (n · http_status (0 = timeout/ต่อไม่ได้) · upstream · request_id · latency_ms · error)
 *   - upstream_stats ตาม §6.5: แยก X-Upstream ด้วยจุลภาค · ตัวสุดท้ายคือผู้ตอบ · ตัวก่อนหน้า = fail
 *     ผู้ตอบ 200 → ok_count+1 · ok · last_ok_at · 502/503/504 → fail · 5xx/4xx อื่นของแอป → ยังมีชีวิต (ok, ไม่นับ count)
 *   - ทุก 10 วินาที (และตอนเริ่ม) คืนรายการ PROCESSING ที่หยิบไปนานเกิน 90 วินาที (ไม่ใช่ของ worker ที่ยังทำอยู่)
 *     เป็น QUEUED (หรือ ERROR ถ้าครบ 3 ครั้ง) โดยนับเป็นครั้งที่ไม่สำเร็จ 1 ครั้ง
 *
 * ตัวแปรแวดล้อม: AI_BASE_URL (http://nginx:8080) · AI_API_KEY · DISPATCH_CONCURRENCY (8) · DISPATCH_TIMEOUT_MS (60000)
 *               DISPATCH_POLL_MS (100) · DISPATCHER_ENABLED (0 = ไม่เริ่ม loop) · DISPATCH_LOG (1 = log ทุกรายการ)
 *
 * สถานะของ loop เก็บบน globalThis (instrumentation กับ route อยู่คนละ bundle แต่ process เดียวกัน)
 */
import { ensureDb, query, tx, type PoolClient } from './db';
import { countAnswer, type Answer } from './answer';
import { statusOf, type Status } from './rules';

// ---------------------------------------------------------------- ค่าคงที่ตาม DESIGN

/** G4: ขณะมีปกติรอ หยิบด่วนติดกันได้ไม่เกิน 4 */
export const URGENT_STREAK_MAX = 4;
/** G5: ส่งรวมไม่เกิน 3 ครั้ง */
export const MAX_ATTEMPTS = 3;
/** G5: หน่วงก่อนส่งซ้ำ = 0.5 s × attempt_count */
export const RETRY_STEP_MS = 500;
/** G6: เพดานรายการปกติที่ค้าง */
export const QUEUE_CAP = 200;
/** G6: advisory lock ของคิว (คิวเดียว ล็อกเดียว) */
export const QUEUE_LOCK_KEY = 4106;
/** §4: คืนรายการ PROCESSING ที่ค้างเกิน 90 วินาที */
export const STUCK_AFTER_MS = 90_000;
/** ตรวจรายการค้างทุก 10 วินาที */
export const RECLAIM_EVERY_MS = 10_000;
/** §6.5: upstream ที่ไม่มี ok ใน 30 วินาที (ขณะที่ตัวอื่นมี) = down */
export const UPSTREAM_STALE_MS = 30_000;
/** model ที่เว็บใช้เสมอ (§5.2) */
export const MODEL = 'trained';

export type ItemStatus = 'QUEUED' | 'PROCESSING' | Status | 'ERROR';

export type DispatcherConfig = {
  baseUrl: string;
  apiKey: string;
  concurrency: number;
  timeoutMs: number;
  pollMs: number;
  log: boolean;
};

function intEnv(name: string, def: number, min = 1): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v >= min ? Math.floor(v) : def;
}

/** อ่านค่าจาก env ทุกครั้งที่เรียก (ทดสอบเปลี่ยน env ได้) */
export function dispatcherConfig(): DispatcherConfig {
  return {
    baseUrl: (process.env.AI_BASE_URL || 'http://nginx:8080').replace(/\/+$/, ''),
    apiKey: process.env.AI_API_KEY || '',
    concurrency: intEnv('DISPATCH_CONCURRENCY', 8),
    timeoutMs: intEnv('DISPATCH_TIMEOUT_MS', 60_000),
    pollMs: intEnv('DISPATCH_POLL_MS', 100, 5),
    log: process.env.DISPATCH_LOG === '1',
  };
}

// ---------------------------------------------------------------- G6 · Outbox insert

/** G6: Retry-After = max(60, ceil((p + n − 200) / 8) × 60) · จำนวนเต็มล้วน */
export function retryAfterSeconds(p: number, n: number): number {
  const over = p + n - QUEUE_CAP;
  return Math.max(60, Math.ceil(over / 8) * 60);
}

/** ข้อความ submit-error ของ G6 */
export function queueFullMessage(p: number, retryAfter: number): string {
  return `คิวเต็ม (ค้าง ${p} ภาพ) ลองใหม่ในอีก ${retryAfter} วินาที`;
}

const PENDING_SQL = `SELECT count(*)::int AS p FROM items WHERE urgent = false AND status IN ('QUEUED','PROCESSING')`;

/** P ของ G6 = telemetry-pending (รายการปกติ QUEUED + PROCESSING ทั้งระบบ) */
export async function pendingCount(client?: PoolClient): Promise<number> {
  if (client) return (await client.query<{ p: number }>(PENDING_SQL)).rows[0].p;
  const rows = await query<{ p: number }>(PENDING_SQL);
  return rows[0]?.p ?? 0;
}

export type NewItem = { filename: string; bytes: Uint8Array };

export type EnqueueResult =
  | { ok: true; batchId: number; urgent: boolean; count: number; items: { id: number; filename: string }[] }
  | { ok: false; status: 429; pending: number; retryAfter: number; error: string };

/**
 * G6 + Outbox: ใน transaction เดียว — pg_advisory_xact_lock(4106) → นับ P (ชุดปกติ) → INSERT batch + items (QUEUED)
 * ไฟล์ต้องผ่าน G1–G3 มาแล้ว (ตรวจใน route) · ชุดด่วนข้ามการตรวจ G6 ทั้งหมด
 * ลำดับของ items = ลำดับไฟล์ (received_at เท่ากันทั้งชุด · id เรียงตามลำดับ INSERT)
 */
export async function enqueueBatch(opts: {
  userId: number;
  unit: string;
  urgent: boolean;
  files: NewItem[];
}): Promise<EnqueueResult> {
  const { userId, unit, urgent, files } = opts;
  const n = files.length;
  const res = await tx<EnqueueResult>(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock($1)', [QUEUE_LOCK_KEY]);
    if (!urgent) {
      const p = await pendingCount(c);
      if (p + n > QUEUE_CAP) {
        const retryAfter = retryAfterSeconds(p, n);
        return { ok: false, status: 429, pending: p, retryAfter, error: queueFullMessage(p, retryAfter) };
      }
    }
    const b = await c.query<{ id: number }>(
      `INSERT INTO batches (user_id, unit, urgent, size) VALUES ($1, $2, $3, $4) RETURNING id`,
      [userId, unit, urgent, n],
    );
    const batchId = b.rows[0].id;
    const items: { id: number; filename: string }[] = [];
    for (const f of files) {
      const buf = Buffer.isBuffer(f.bytes) ? f.bytes : Buffer.from(f.bytes.buffer, f.bytes.byteOffset, f.bytes.byteLength);
      const r = await c.query<{ id: string }>(
        `INSERT INTO items (batch_id, unit, urgent, filename, image, size_bytes, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'QUEUED') RETURNING id`,
        [batchId, unit, urgent, f.filename, buf, buf.byteLength],
      );
      items.push({ id: Number(r.rows[0].id), filename: f.filename });
    }
    return { ok: true, batchId, urgent, count: n, items };
  });
  if (res.ok) kickDispatcher();
  return res;
}

// ---------------------------------------------------------------- G4 · หยิบรายการ

export type PickedItem = {
  id: number;
  seq: number;
  /** ครั้งที่ส่ง (1–3) = attempt_count หลังหยิบ */
  attempt: number;
  urgent: boolean;
  filename: string;
  firstPick: boolean;
};

type Candidate = { id: string; seq: number | null; urgent: boolean };

async function candidate(c: PoolClient, urgent: boolean): Promise<Candidate | null> {
  const r = await c.query<Candidate>(
    `SELECT id, seq, urgent FROM items
      WHERE status = 'QUEUED' AND next_attempt_at <= now() AND urgent = $1 AND attempt_count < $2
      ORDER BY received_at, id
      LIMIT 1 FOR UPDATE SKIP LOCKED`,
    [urgent, MAX_ATTEMPTS],
  );
  return r.rows[0] ?? null;
}

/**
 * G4: หยิบ 1 รายการใน transaction ที่ล็อกแถว dispatcher_state (DESIGN §6.3)
 *   want_urgent = NOT has_normal OR urgent_streak < 4 · ไม่มีแถวในกลุ่มที่ต้องการ → ใช้อีกกลุ่ม
 *   seq ให้เฉพาะการหยิบครั้งแรก · urgent_streak +1 เมื่อหยิบด่วน · 0 เมื่อหยิบปกติ
 * คืน null เมื่อ paused หรือไม่มีงานพร้อมส่ง
 */
export async function pickNext(): Promise<PickedItem | null> {
  return tx(async (c) => {
    const s = (
      await c.query<{ paused: boolean; seq_counter: number; urgent_streak: number }>(
        'SELECT paused, seq_counter, urgent_streak FROM dispatcher_state WHERE id = 1 FOR UPDATE',
      )
    ).rows[0];
    if (!s || s.paused) return null;
    const hasNormal = (
      await c.query<{ x: boolean }>(
        `SELECT EXISTS (SELECT 1 FROM items
                         WHERE status = 'QUEUED' AND urgent = false AND next_attempt_at <= now()
                           AND attempt_count < $1) AS x`,
        [MAX_ATTEMPTS],
      )
    ).rows[0].x;
    const wantUrgent = !hasNormal || s.urgent_streak < URGENT_STREAK_MAX;
    const row = (await candidate(c, wantUrgent)) ?? (await candidate(c, !wantUrgent));
    if (!row) return null;
    const firstPick = row.seq === null;
    const u = await c.query<{ id: string; seq: number; attempt_count: number; urgent: boolean; filename: string }>(
      `UPDATE items
          SET status = 'PROCESSING',
              seq = COALESCE(seq, $2),
              attempt_count = attempt_count + 1,
              next_attempt_at = now()
        WHERE id = $1
        RETURNING id, seq, attempt_count, urgent, filename`,
      [row.id, s.seq_counter + 1],
    );
    await c.query(
      `UPDATE dispatcher_state
          SET seq_counter = seq_counter + $1,
              urgent_streak = CASE WHEN $2 THEN urgent_streak + 1 ELSE 0 END
        WHERE id = 1`,
      [firstPick ? 1 : 0, row.urgent],
    );
    const it = u.rows[0];
    return {
      id: Number(it.id),
      seq: it.seq,
      attempt: it.attempt_count,
      urgent: it.urgent,
      filename: it.filename,
      firstPick,
    };
  });
}

// ---------------------------------------------------------------- §5 · เรียก NGINX

export type DetectOutcome = {
  ok: boolean;
  /** 0 = timeout หรือเชื่อมต่อไม่ได้ */
  httpStatus: number;
  /** X-Upstream ตามที่ได้ (อาจมีหลายตัวคั่นด้วยจุลภาค) */
  upstream: string | null;
  requestId: string | null;
  latencyMs: number;
  error: string | null;
  raw?: unknown;
  counts?: Answer;
  status?: Status;
  timedOut?: boolean;
};

/**
 * POST /v1/detect 1 ครั้ง (ไม่ลองซ้ำเอง — G5 อยู่ที่ Dispatcher · ไม่ตาม redirect: 3xx คืนเป็น httpStatus 3xx
 * พร้อม X-Upstream / X-Request-Id ของคำตอบนั้น)
 * timeout ครอบทั้งการรอ header และ body · signal ภายนอก (reset/stop) ยกเลิกได้
 */
export async function callDetect(
  input: { image: Uint8Array; filename: string; attempt: number },
  opts: { signal?: AbortSignal; config?: DispatcherConfig } = {},
): Promise<DetectOutcome> {
  const cfg = opts.config ?? dispatcherConfig();
  const ac = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ac.abort(new Error(`timeout ${cfg.timeoutMs} ms`));
  }, cfg.timeoutMs);
  const onOuterAbort = () => ac.abort(opts.signal?.reason ?? new Error('aborted'));
  if (opts.signal) {
    if (opts.signal.aborted) onOuterAbort();
    else opts.signal.addEventListener('abort', onOuterAbort, { once: true });
  }
  const t0 = performance.now();
  const out: DetectOutcome = { ok: false, httpStatus: 0, upstream: null, requestId: null, latencyMs: 0, error: null };
  try {
    const img = Buffer.isBuffer(input.image)
      ? input.image
      : Buffer.from(input.image.buffer, input.image.byteOffset, input.image.byteLength);
    const res = await fetch(`${cfg.baseUrl}/v1/detect`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        image_b64: img.toString('base64'),
        filename: input.filename,
        model: MODEL,
        attempt: input.attempt,
      }),
      signal: ac.signal,
      cache: 'no-store',
      // G5: 1 ครั้งที่ส่ง = 1 คำขอ · ห้ามตาม 3xx เอง (fetch ค่าเริ่มตาม redirect → ส่ง body ซ้ำไปปลายทางอื่นโดยไม่นับ
      // และได้ X-Upstream / X-Request-Id ของปลายทางผิดตัว) → 3xx = "ไม่ใช่ 200" นับเป็นไม่สำเร็จ พร้อม header ของคำตอบจริง
      redirect: 'manual',
    });
    out.httpStatus = res.status;
    out.requestId = res.headers.get('x-request-id') || null;
    out.upstream = res.headers.get('x-upstream') || null;
    const text = await res.text();
    if (res.status !== 200) {
      out.error = `HTTP ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`;
      return out;
    }
    let body: { raw?: unknown };
    try {
      body = JSON.parse(text);
    } catch {
      out.error = 'invalid JSON in 200 response';
      return out;
    }
    try {
      const counts = countAnswer(body?.raw);
      out.raw = body.raw;
      out.counts = counts;
      out.status = statusOf(counts);
      out.ok = true;
    } catch (e) {
      out.error = `invalid raw: ${(e as Error).message}`;
    }
    return out;
  } catch (e) {
    // เกิน 60 วินาที · ต่อไม่ได้ · ถูกยกเลิก → http_status 0
    out.httpStatus = 0;
    out.timedOut = timedOut;
    out.error = timedOut
      ? `timeout after ${cfg.timeoutMs} ms`
      : `${(e as Error)?.name === 'AbortError' ? 'aborted' : 'fetch failed'}: ${errMessage(e)}`;
    return out;
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onOuterAbort);
    out.latencyMs = Math.round(performance.now() - t0);
  }
}

function errMessage(e: unknown): string {
  const err = e as { message?: string; cause?: { message?: string; code?: string } };
  const cause = err?.cause ? ` (${err.cause.code ?? err.cause.message ?? ''})` : '';
  return `${err?.message ?? String(e)}${cause}`.slice(0, 300);
}

// ---------------------------------------------------------------- §6.5 · upstream_stats

/** แยก X-Upstream: "a, b" (NGINX ลองตัวถัดไป) และ "a : b" (internal redirect) · ตัดค่าว่าง/"-" */
export function parseUpstreams(header: string | null | undefined): string[] {
  if (!header) return [];
  return header
    .split(/\s*,\s*|\s+:\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== '-');
}

export type UpstreamAction = { upstream: string; result: 'ok' | 'fail'; countOk: boolean };

/**
 * §6.5: ที่อยู่สุดท้ายคือผู้ตอบ · ที่อยู่ก่อนหน้า NGINX ต่อไม่ได้ → fail
 * ผู้ตอบ: 200 → ok + นับ · 502/503/504 (NGINX ต่อ/รอไม่ได้) → fail · อื่น (500 ของแอป ฯลฯ) → ok ไม่นับ
 * httpStatus 0 (Dispatcher timeout / ต่อ NGINX ไม่ได้) ไม่มี header จึงไม่มี action
 * คืนเรียงตามชื่อ (กัน deadlock เมื่อหลาย worker upsert พร้อมกัน)
 */
export function upstreamActions(header: string | null | undefined, httpStatus: number): UpstreamAction[] {
  const addrs = parseUpstreams(header);
  if (!addrs.length || httpStatus === 0) return [];
  const m = new Map<string, UpstreamAction>();
  addrs.slice(0, -1).forEach((a) => m.set(a, { upstream: a, result: 'fail', countOk: false }));
  const last = addrs[addrs.length - 1];
  if (httpStatus === 200) m.set(last, { upstream: last, result: 'ok', countOk: true });
  else if (httpStatus === 502 || httpStatus === 503 || httpStatus === 504) m.set(last, { upstream: last, result: 'fail', countOk: false });
  else m.set(last, { upstream: last, result: 'ok', countOk: false });
  return [...m.values()].sort((a, b) => (a.upstream < b.upstream ? -1 : a.upstream > b.upstream ? 1 : 0));
}

async function applyUpstreamActions(c: PoolClient, actions: UpstreamAction[]): Promise<void> {
  for (const a of actions) {
    if (a.result === 'ok') {
      await c.query(
        `INSERT INTO upstream_stats (upstream, ok_count, last_result, last_ok_at, last_seen_at)
         VALUES ($1, $2, 'ok', now(), now())
         ON CONFLICT (upstream) DO UPDATE
           SET ok_count = upstream_stats.ok_count + EXCLUDED.ok_count,
               last_result = 'ok', last_ok_at = now(), last_seen_at = now()`,
        [a.upstream, a.countOk ? 1 : 0],
      );
    } else {
      await c.query(
        `INSERT INTO upstream_stats (upstream, ok_count, last_result, last_ok_at, last_seen_at)
         VALUES ($1, 0, 'fail', NULL, now())
         ON CONFLICT (upstream) DO UPDATE SET last_result = 'fail', last_seen_at = now()`,
        [a.upstream],
      );
    }
  }
}

export type UpstreamRow = {
  /** data-upstream */
  upstream: string;
  /** data-count = ok_count ตั้งแต่ reset */
  count: number;
  /** data-state */
  state: 'up' | 'down';
  lastResult: 'ok' | 'fail' | null;
  lastOkAt: Date | null;
  lastSeenAt: Date | null;
};

/**
 * แถว upstream-row ของ /telemetry (§6.5)
 * down เมื่อ last_result = 'fail' หรือ (last_ok_at เก่ากว่า 30 วินาที และมี upstream อื่นที่ ok ใน 30 วินาทีล่าสุด)
 */
export async function getUpstreamRows(): Promise<UpstreamRow[]> {
  const rows = await query<{
    upstream: string;
    ok_count: number;
    last_result: 'ok' | 'fail' | null;
    last_ok_at: Date | null;
    last_seen_at: Date | null;
    down: boolean;
  }>(
    `SELECT s.upstream, s.ok_count, s.last_result, s.last_ok_at, s.last_seen_at,
            (s.last_result = 'fail'
             OR ((s.last_ok_at IS NULL OR s.last_ok_at < now() - make_interval(secs => $1::double precision / 1000))
                 AND EXISTS (SELECT 1 FROM upstream_stats o
                              WHERE o.upstream <> s.upstream
                                AND o.last_ok_at >= now() - make_interval(secs => $1::double precision / 1000)))
            ) AS down
       FROM upstream_stats s
      ORDER BY s.upstream`,
    [UPSTREAM_STALE_MS],
  );
  return rows.map((r) => ({
    upstream: r.upstream,
    count: r.ok_count,
    state: r.down ? 'down' : 'up',
    lastResult: r.last_result,
    lastOkAt: r.last_ok_at,
    lastSeenAt: r.last_seen_at,
  }));
}

// ---------------------------------------------------------------- G5 · บันทึกผล

export type RecordResult = { recorded: boolean; status: ItemStatus | null };

/**
 * บันทึกผลของการส่งครั้งที่ `attempt` ใน transaction เดียว: items · attempts · upstream_stats
 * อัปเดตเฉพาะเมื่อรายการยัง PROCESSING ด้วย attempt เดิม (ถูก reset/คืนคิวไปแล้ว → ไม่บันทึกอะไร)
 */
export async function recordOutcome(itemId: number, attempt: number, o: DetectOutcome): Promise<RecordResult> {
  return tx(async (c) => {
    let status: ItemStatus | null = null;
    if (o.ok && o.status && o.counts) {
      const r = await c.query<{ status: ItemStatus }>(
        `UPDATE items
            SET status = $3, model_status = $3, raw = $4::jsonb,
                rbc = $5, wbc = $6, plt = $7,
                upstream = $8, request_id = $9, finished_at = now()
          WHERE id = $1 AND status = 'PROCESSING' AND attempt_count = $2
          RETURNING status`,
        [itemId, attempt, o.status, JSON.stringify(o.raw), o.counts.rbc, o.counts.wbc, o.counts.plt, o.upstream, o.requestId],
      );
      status = r.rows[0]?.status ?? null;
    } else {
      const r = await c.query<{ status: ItemStatus }>(
        `UPDATE items
            SET status = CASE WHEN attempt_count >= $3 THEN 'ERROR' ELSE 'QUEUED' END,
                model_status = CASE WHEN attempt_count >= $3 THEN 'ERROR' ELSE model_status END,
                next_attempt_at = CASE WHEN attempt_count >= $3 THEN next_attempt_at
                                       ELSE now() + make_interval(secs => $4::double precision * attempt_count / 1000) END,
                finished_at = CASE WHEN attempt_count >= $3 THEN now() ELSE NULL END,
                upstream = CASE WHEN attempt_count >= $3 THEN COALESCE($5, upstream) ELSE upstream END,
                request_id = CASE WHEN attempt_count >= $3 THEN COALESCE($6, request_id) ELSE request_id END
          WHERE id = $1 AND status = 'PROCESSING' AND attempt_count = $2
          RETURNING status`,
        [itemId, attempt, MAX_ATTEMPTS, RETRY_STEP_MS, o.upstream, o.requestId],
      );
      status = r.rows[0]?.status ?? null;
    }
    if (!status) return { recorded: false, status: null };
    await c.query(
      `INSERT INTO attempts (item_id, n, http_status, upstream, request_id, latency_ms, error)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [itemId, attempt, o.httpStatus, o.upstream, o.requestId, o.latencyMs, o.error],
    );
    await applyUpstreamActions(c, upstreamActions(o.upstream, o.httpStatus));
    return { recorded: true, status };
  });
}

/**
 * §4: คืนรายการ PROCESSING ที่หยิบไปนานเกิน 90 วินาที (ไม่รวม id ที่ worker ใน process นี้ยังทำอยู่)
 * นับเป็นครั้งที่ไม่สำเร็จ 1 ครั้ง (attempt_count เพิ่มไปแล้วตอนหยิบ) → QUEUED หรือ ERROR เมื่อครบ 3
 */
export async function reclaimStuck(excludeIds: number[] = [], olderThanMs = STUCK_AFTER_MS): Promise<number> {
  const rows = await query<{ item_id: string }>(
    `WITH stuck AS (
       SELECT id FROM items
        WHERE status = 'PROCESSING'
          AND next_attempt_at < now() - make_interval(secs => $1::double precision / 1000)
          AND NOT (id = ANY($2::bigint[]))
        FOR UPDATE SKIP LOCKED
     ), upd AS (
       UPDATE items i
          SET attempt_count = GREATEST(i.attempt_count, 1),
              status = CASE WHEN GREATEST(i.attempt_count, 1) >= $3 THEN 'ERROR' ELSE 'QUEUED' END,
              model_status = CASE WHEN GREATEST(i.attempt_count, 1) >= $3 THEN 'ERROR' ELSE i.model_status END,
              finished_at = CASE WHEN GREATEST(i.attempt_count, 1) >= $3 THEN now() ELSE NULL END,
              next_attempt_at = now()
         FROM stuck WHERE i.id = stuck.id
       RETURNING i.id, i.attempt_count
     )
     INSERT INTO attempts (item_id, n, http_status, error)
     SELECT id, attempt_count, 0, 'reclaimed: PROCESSING longer than 90 s (dispatcher restarted)' FROM upd
     RETURNING item_id`,
    [olderThanMs, excludeIds, MAX_ATTEMPTS],
  );
  if (rows.length) console.warn(`[dispatcher] reclaimed ${rows.length} stuck item(s): ${rows.map((r) => r.item_id).join(', ')}`);
  return rows.length;
}

// ---------------------------------------------------------------- test API · สถานะ

/** POST /api/test/dispatcher {"paused": bool} */
export async function setPaused(paused: boolean): Promise<void> {
  await query('UPDATE dispatcher_state SET paused = $1 WHERE id = 1', [paused]);
  kickDispatcher();
}

/**
 * POST /api/test/reset: ล้าง items · batches · attempts · overrides · upstream_stats
 * และตั้ง seq_counter = 0 · urgent_streak = 0 · paused = false (คงบัญชี · Dispatcher ทำงานต่อ)
 * ล็อกแถว dispatcher_state ก่อน (ลำดับล็อกเดียวกับ pickNext) · worker ที่ค้างอยู่ถูกยกเลิกหลัง commit
 */
export async function resetAll(): Promise<void> {
  await tx(async (c) => {
    await c.query('SELECT 1 FROM dispatcher_state WHERE id = 1 FOR UPDATE');
    await c.query('DELETE FROM overrides');
    await c.query('DELETE FROM attempts');
    await c.query('DELETE FROM items');
    await c.query('DELETE FROM batches');
    await c.query('DELETE FROM upstream_stats');
    await c.query('UPDATE dispatcher_state SET seq_counter = 0, urgent_streak = 0, paused = false WHERE id = 1');
  });
  const st = state();
  for (const ac of st.inflight.values()) ac.abort(new Error('reset'));
  kickDispatcher();
}

export type DispatcherSnapshot = {
  paused: boolean;
  seqCounter: number;
  urgentStreak: number;
  running: boolean;
  inflight: number;
  concurrency: number;
};

export async function getDispatcherState(): Promise<DispatcherSnapshot> {
  const r = await query<{ paused: boolean; seq_counter: number; urgent_streak: number }>(
    'SELECT paused, seq_counter, urgent_streak FROM dispatcher_state WHERE id = 1',
  );
  const st = state();
  return {
    paused: r[0]?.paused ?? false,
    seqCounter: r[0]?.seq_counter ?? 0,
    urgentStreak: r[0]?.urgent_streak ?? 0,
    running: st.running,
    inflight: st.inflight.size,
    concurrency: st.concurrency,
  };
}

// ---------------------------------------------------------------- loop + worker pool

type LoopState = {
  running: boolean;
  loop?: Promise<void>;
  inflight: Map<number, AbortController>;
  workers: Set<Promise<void>>;
  wake?: () => void;
  kicked: boolean;
  concurrency: number;
  lastReclaimAt: number;
  lastErrorAt: number;
};

const g = globalThis as unknown as { __bloodcountDispatcher?: LoopState };

function state(): LoopState {
  return (g.__bloodcountDispatcher ??= {
    running: false,
    inflight: new Map(),
    workers: new Set(),
    kicked: false,
    concurrency: 8,
    lastReclaimAt: 0,
    lastErrorAt: 0,
  });
}

/** ปลุก loop ทันที (ชุดใหม่ · worker ว่าง · เปิด Dispatcher · reset) */
export function kickDispatcher(): void {
  const st = state();
  st.kicked = true;
  st.wake?.();
}

function waitForWake(st: LoopState, ms: number): Promise<void> {
  if (st.kicked || !st.running) {
    st.kicked = false;
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(t);
      if (st.wake === done) st.wake = undefined;
      st.kicked = false;
      resolve();
    };
    const t = setTimeout(done, ms);
    st.wake = done;
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** ทำ 1 รายการที่หยิบแล้ว: โหลดภาพ → เรียก NGINX → บันทึก (G5) */
export async function processItem(item: PickedItem, signal?: AbortSignal, cfg = dispatcherConfig()): Promise<RecordResult> {
  const img = await query<{ image: Buffer }>(`SELECT image FROM items WHERE id = $1 AND status = 'PROCESSING'`, [item.id]);
  if (!img.length) return { recorded: false, status: null }; // ถูก reset ไปแล้ว
  const o = await callDetect({ image: img[0].image, filename: item.filename, attempt: item.attempt }, { signal, config: cfg });
  const r = await recordOutcome(item.id, item.attempt, o);
  if (cfg.log || !o.ok) {
    const msg = `[dispatcher] item ${item.id} seq ${item.seq} ${item.urgent ? 'urgent' : 'normal'} attempt ${item.attempt} → ${
      o.httpStatus
    } ${o.upstream ?? '-'} ${o.ok ? o.status : o.error} → ${r.status ?? 'not recorded'} (${o.latencyMs} ms)`;
    if (o.ok) console.log(msg);
    else console.warn(msg);
  }
  return r;
}

function launch(st: LoopState, item: PickedItem, cfg: DispatcherConfig): void {
  const ac = new AbortController();
  st.inflight.set(item.id, ac);
  const p: Promise<void> = processItem(item, ac.signal, cfg)
    .then(() => undefined)
    .catch((e) => {
      // ฐานข้อมูลล่มระหว่างบันทึก → รายการค้าง PROCESSING แล้วถูกคืนคิวเมื่อเกิน 90 วินาที
      console.error(`[dispatcher] item ${item.id} failed to record: ${(e as Error).message}`);
    })
    .finally(() => {
      st.inflight.delete(item.id);
      st.workers.delete(p);
      kickDispatcher();
    });
  st.workers.add(p);
}

async function mainLoop(st: LoopState): Promise<void> {
  let dbReady = false;
  while (st.running) {
    const cfg = dispatcherConfig();
    st.concurrency = cfg.concurrency;
    try {
      if (!dbReady) {
        await ensureDb();
        dbReady = true;
      }
      if (Date.now() - st.lastReclaimAt >= RECLAIM_EVERY_MS) {
        st.lastReclaimAt = Date.now();
        await reclaimStuck([...st.inflight.keys()]);
      }
      if (st.inflight.size >= cfg.concurrency) {
        await waitForWake(st, cfg.pollMs);
        continue;
      }
      const item = await pickNext();
      if (!item) {
        await waitForWake(st, cfg.pollMs);
        continue;
      }
      if (cfg.log) console.log(`[dispatcher] pick item ${item.id} seq ${item.seq} urgent=${item.urgent} attempt ${item.attempt}`);
      launch(st, item, cfg);
    } catch (e) {
      dbReady = false;
      if (Date.now() - st.lastErrorAt > 10_000) {
        st.lastErrorAt = Date.now();
        console.error(`[dispatcher] loop error: ${(e as Error).message}`);
      }
      await sleep(1000);
    }
  }
}

/** เริ่ม Dispatcher (เรียกซ้ำได้ · มี loop เดียวต่อ process) · DISPATCHER_ENABLED=0 → ไม่เริ่ม */
export function startDispatcher(): boolean {
  if (process.env.DISPATCHER_ENABLED === '0') return false;
  const st = state();
  if (st.running) return true;
  st.running = true;
  st.lastReclaimAt = 0;
  const cfg = dispatcherConfig();
  st.concurrency = cfg.concurrency;
  console.log(
    `[dispatcher] started · ${cfg.baseUrl}/v1/detect · concurrency ${cfg.concurrency} · timeout ${cfg.timeoutMs} ms`,
  );
  st.loop = mainLoop(st).catch((e) => {
    console.error('[dispatcher] loop crashed:', e);
    st.running = false;
  });
  return true;
}

/** หยุด loop · รอ worker ที่ส่งอยู่จนจบ (abort = true → ยกเลิกคำขอที่ค้าง) · ใช้ในทดสอบ */
export async function stopDispatcher(opts: { abort?: boolean } = {}): Promise<void> {
  const st = state();
  st.running = false;
  st.wake?.();
  if (opts.abort) for (const ac of st.inflight.values()) ac.abort(new Error('stopped'));
  await st.loop;
  await Promise.allSettled([...st.workers]);
  st.loop = undefined;
}

export function isDispatcherRunning(): boolean {
  return state().running;
}
