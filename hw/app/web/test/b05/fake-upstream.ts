/**
 * B05 · upstream ปลอมสำหรับทดสอบ Dispatcher (เลียน NGINX + mock-ai ตาม DESIGN §5 · §7.3)
 * - ตรวจ Bearer key (ผิด → 401) · แนบ X-Request-Id (32 hex) · X-Upstream (สลับ 2 ตัว)
 * - ผลจากชื่อไฟล์ r<rbc>_w<wbc>_p<plt> (ไม่ตรง → r12_w1_p1) + กรอบหลอก conf 0.12 ต่อคลาส
 * - poison → 500 ทุกครั้ง · fail2 → 500 เมื่อ attempt ≤ 2 · slow → หน่วง slowMs · gw502 → 502 (ทั้งสองตัวต่อไม่ได้)
 * - failover → X-Upstream "<b>, <a>" (ตัวแรกต่อไม่ได้ ตัวที่สองตอบ)
 * - redir301/302/303/307/308 → ตอบ 3xx + Location ไปที่ /v1/detect-redirected (ปลายทางนี้ตอบ 200 ผลปกติ
 *   ด้วย X-Upstream 10.9.9.9:9999 และนับใน redirectHits) → ใช้ตรวจว่า Dispatcher ไม่ตาม redirect (G5)
 */
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';

export type FakeUpstream = {
  url: string;
  calls: { filename: string; attempt: number; model: string; at: number }[];
  /** ทุกคำตอบที่ส่งออก (path · status · X-Request-Id · X-Upstream) */
  responses: { path: string; status: number; requestId: string; upstream: string }[];
  /** จำนวนคำขอที่ตามไปถึงปลายทางของ redirect (ต้องเป็น 0) */
  redirectHits: number;
  maxConcurrent: number;
  close(): Promise<void>;
};

export async function startFakeUpstream(opts: { key: string; delayMs?: number; slowMs?: number }): Promise<FakeUpstream> {
  const ups = ['10.0.0.1:8101', '10.0.0.2:8201'];
  let rr = 0;
  let active = 0;
  const state: FakeUpstream = { url: '', calls: [], responses: [], redirectHits: 0, maxConcurrent: 0, close: async () => {} };
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', async () => {
      const rid = randomBytes(16).toString('hex');
      const send = (status: number, body: unknown, upstream: string, extra: Record<string, string> = {}) => {
        state.responses.push({ path: req.url ?? '', status, requestId: rid, upstream });
        res.writeHead(status, { 'content-type': 'application/json', 'x-request-id': rid, 'x-upstream': upstream, ...extra });
        res.end(JSON.stringify(body));
      };
      if (req.url === '/v1/detect-redirected') {
        // ปลายทางของ redirect (ทุก method · มี/ไม่มี body · มี/ไม่มี key): ตอบผลปกติด้วย upstream อื่น
        // ถ้า Dispatcher ตาม redirect รายการจะกลายเป็น OK ผิด ๆ และได้ X-Upstream 10.9.9.9:9999
        state.redirectHits++;
        const boxes = ['RBC', 'WBC', 'Platelets'].flatMap((cls, k) =>
          Array.from({ length: [11, 1, 1][k] }, () => ({ cls, conf: 0.9, xyxy: [0, 0, 10, 10] })),
        );
        return send(200, { model: 'trained', raw: { boxes, conf_threshold: 0.25, imgsz: 640 } }, '10.9.9.9:9999');
      }
      if (req.headers.authorization !== `Bearer ${opts.key}`) {
        res.writeHead(401, { 'x-request-id': rid });
        res.end('unauthorized');
        return;
      }
      if (req.method !== 'POST' || req.url !== '/v1/detect') return send(404, { detail: 'not found' }, '');
      let body: { image_b64: string; filename: string; model: string; attempt: number };
      try {
        body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        return send(422, { detail: 'bad json' }, ups[0]);
      }
      const redir = /redir(30[12378])/.exec(body.filename);
      active++;
      state.maxConcurrent = Math.max(state.maxConcurrent, active);
      state.calls.push({ filename: body.filename, attempt: body.attempt, model: body.model, at: Date.now() });
      const up = ups[rr++ % 2];
      try {
        const name = body.filename;
        if (redir) {
          return send(Number(redir[1]), { detail: 'moved' }, up, { location: `${state.url}/v1/detect-redirected` });
        }
        await new Promise((r) => setTimeout(r, name.includes('slow') ? (opts.slowMs ?? 3000) : (opts.delayMs ?? 20)));
        if (!Buffer.from(body.image_b64, 'base64').length) return send(422, { detail: 'empty image' }, up);
        if (name.includes('gw502')) return send(502, { detail: 'bad gateway' }, `${ups[1]}, ${ups[0]}`);
        if (name.includes('poison') || (name.includes('fail2') && body.attempt <= 2)) {
          return send(500, { detail: 'Simulated detection failure' }, up);
        }
        const m = /^r(\d+)_w(\d+)_p(\d+)/.exec(name.replace(/\.[^.]+$/, ''));
        const counts = m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [12, 1, 1];
        const boxes: { cls: string; conf: number; xyxy: number[] }[] = [];
        ['RBC', 'WBC', 'Platelets'].forEach((cls, k) => {
          for (let i = 0; i <= counts[k]; i++) boxes.push({ cls, conf: i < counts[k] ? 0.9 : 0.12, xyxy: [0, 0, 10, 10] });
        });
        const upstream = name.includes('failover') ? `${ups[1]}, ${ups[0]}` : up;
        send(
          200,
          {
            model: body.model,
            raw: { boxes, conf_threshold: 0.25, imgsz: 640 },
            answer: { rbc: 999, wbc: 999, plt: 999 }, // เว็บต้องไม่ใช้ค่านี้
            infer_ms: 1,
            batch_size: 1,
          },
          upstream,
        );
      } finally {
        active--;
      }
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  state.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  state.close = () =>
    new Promise<void>((r) => {
      server.closeAllConnections?.();
      server.close(() => r());
    });
  return state;
}
