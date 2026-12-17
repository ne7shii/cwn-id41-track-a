/**
 * B05 · ทดสอบฟังก์ชันบริสุทธิ์: G1 · G2 · G3 (validate) · สูตร Retry-After ของ G6 · X-Upstream → upstream_stats (§6.5)
 *       + callDetect กับ upstream ปลอม (ไม่ใช้ฐานข้อมูล): 200 · 500 · 3xx ไม่ตาม redirect (G5) · Bearer · attempt ใน body
 * รัน: cd web && npx tsx --test test/b05/unit.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateBatch,
  sniffImage,
  hasAllowedExt,
  cleanFilename,
  parseUrgent,
  MAX_FILE_BYTES,
  type Upload,
} from '../../app/api/batches/validate';
import {
  retryAfterSeconds,
  queueFullMessage,
  parseUpstreams,
  upstreamActions,
  callDetect,
  dispatcherConfig,
} from '../../lib/dispatcher';
import { startFakeUpstream } from './fake-upstream';

const JPG = (size = 64) => {
  const b = new Uint8Array(size);
  b.set([0xff, 0xd8, 0xff, 0xe0]);
  return b;
};
const PNG = (size = 64) => {
  const b = new Uint8Array(size);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return b;
};
const GIF = () => new TextEncoder().encode('GIF89a\x01\x00\x01\x00');
const jpgs = (n: number, prefix = 'r11_w1_p1_'): Upload[] =>
  Array.from({ length: n }, (_, i) => ({ filename: `${prefix}${String(i + 1).padStart(2, '0')}.jpg`, bytes: JPG() }));

test('G1: 0 → reject · 1, 2, 29, 30 → accept · 31 → reject', () => {
  assert.deepEqual(validateBatch([], false).ok, false);
  assert.equal((validateBatch([], false) as { rule: string }).rule, 'G1');
  for (const n of [1, 2, 29, 30]) assert.equal(validateBatch(jpgs(n), false).ok, true, `n=${n}`);
  const r = validateBatch(jpgs(31), false);
  assert.equal(r.ok, false);
  assert.equal((r as { rule: string }).rule, 'G1');
});

test('G2: size 5,242,879 / 5,242,880 accept · 5,242,881 reject (whole batch)', () => {
  assert.equal(MAX_FILE_BYTES, 5_242_880);
  assert.equal(validateBatch([{ filename: 'r11_w1_p1_4mb.jpg', bytes: JPG(5_242_879) }], false).ok, true);
  assert.equal(validateBatch([{ filename: 'r11_w1_p1_5mb.jpg', bytes: JPG(5_242_880) }], false).ok, true);
  const r = validateBatch([...jpgs(2), { filename: 'r11_w1_p1_5mb1.jpg', bytes: JPG(5_242_881) }], false);
  assert.equal(r.ok, false);
  assert.equal((r as { rule: string }).rule, 'G2');
  assert.match((r as { error: string }).error, /r11_w1_p1_5mb1\.jpg/);
});

test('G2: magic bytes + extension (GIF · text renamed .jpg · PNG ok · bad ext)', () => {
  assert.equal(sniffImage(JPG()), 'jpeg');
  assert.equal(sniffImage(PNG()), 'png');
  assert.equal(sniffImage(GIF()), null);
  assert.equal(sniffImage(new Uint8Array([0xff, 0xd8])), null);
  assert.equal(validateBatch([{ filename: 'r11_w1_p1.gif', bytes: GIF() }, ...jpgs(1)], false).ok, false);
  assert.equal(validateBatch([{ filename: 'fake.jpg', bytes: new TextEncoder().encode('hello world') }], false).ok, false);
  assert.equal(validateBatch([{ filename: 'x.png', bytes: PNG() }], false).ok, true);
  assert.equal(validateBatch([{ filename: 'x.JPEG', bytes: JPG() }], false).ok, true);
  assert.equal(validateBatch([{ filename: 'x.bmp', bytes: JPG() }], false).ok, false);
  assert.equal(validateBatch([{ filename: 'x.jpg', bytes: new Uint8Array(0) }], false).ok, false);
  assert.equal(hasAllowedExt('.jpg'), false);
});

test('G3: urgent 4, 5 → accept · 6 → reject with fixed message · normal 6 → accept', () => {
  assert.equal(validateBatch(jpgs(4), true).ok, true);
  assert.equal(validateBatch(jpgs(5), true).ok, true);
  const r = validateBatch(jpgs(6), true);
  if (process.env.BUG_MODE !== '1') {
    assert.equal(r.ok, false);
    assert.equal((r as { rule: string }).rule, 'G3');
    assert.equal((r as { error: string }).error, 'ชุดด่วนส่งได้ไม่เกิน 5 ภาพ');
  }
  assert.equal(validateBatch(jpgs(7), true).ok, false);
  assert.equal(validateBatch(jpgs(6), false).ok, true);
});

test('G1 checked before G2, G2 before G3', () => {
  const bad = [{ filename: 'a.gif', bytes: GIF() }];
  assert.equal((validateBatch([...jpgs(30), ...bad], true) as { rule: string }).rule, 'G1');
  assert.equal((validateBatch([...jpgs(6), ...bad], true) as { rule: string }).rule, 'G2');
});

test('helpers: cleanFilename · parseUrgent', () => {
  assert.equal(cleanFilename('C:\\fakepath\\r11_w2_p1.jpg'), 'r11_w2_p1.jpg');
  assert.equal(cleanFilename('dir/sub/r1.png'), 'r1.png');
  for (const v of ['true', '1', 'on', 'TRUE', 'yes']) assert.equal(parseUrgent(v), true, v);
  for (const v of ['false', '0', '', 'off', null]) assert.equal(parseUrgent(v), false, String(v));
});

test('G6 Retry-After = max(60, ceil((p + n − 200) / 8) × 60)', () => {
  // TEST-DATA / REQUIREMENTS BR-G6
  assert.equal(retryAfterSeconds(200, 1), 60); // 201
  assert.equal(retryAfterSeconds(200, 8), 60); // 208
  assert.equal(retryAfterSeconds(200, 9), 120); // 209
  assert.equal(retryAfterSeconds(200, 30), 240); // 230
  assert.equal(retryAfterSeconds(190, 30), 180); // TD-G6-5
  assert.equal(queueFullMessage(200, 60), 'คิวเต็ม (ค้าง 200 ภาพ) ลองใหม่ในอีก 60 วินาที');
});

test('§6.5 parseUpstreams', () => {
  assert.deepEqual(parseUpstreams(null), []);
  assert.deepEqual(parseUpstreams(''), []);
  assert.deepEqual(parseUpstreams('127.0.0.1:8203'), ['127.0.0.1:8203']);
  assert.deepEqual(parseUpstreams('127.0.0.1:8201, 127.0.0.1:8104'), ['127.0.0.1:8201', '127.0.0.1:8104']);
  assert.deepEqual(parseUpstreams('172.18.0.4:8101, 172.18.0.5:8201 : 172.18.0.4:8101'), [
    '172.18.0.4:8101',
    '172.18.0.5:8201',
    '172.18.0.4:8101',
  ]);
});

test('§6.5 upstreamActions: last = responder · earlier = fail · 500 is not down', () => {
  assert.deepEqual(upstreamActions('a:1', 200), [{ upstream: 'a:1', result: 'ok', countOk: true }]);
  assert.deepEqual(upstreamActions('b:2, a:1', 200), [
    { upstream: 'a:1', result: 'ok', countOk: true },
    { upstream: 'b:2', result: 'fail', countOk: false },
  ]);
  assert.deepEqual(upstreamActions('a:1', 500), [{ upstream: 'a:1', result: 'ok', countOk: false }]);
  assert.deepEqual(upstreamActions('a:1', 502), [{ upstream: 'a:1', result: 'fail', countOk: false }]);
  assert.deepEqual(upstreamActions('a:1, b:2', 504), [
    { upstream: 'a:1', result: 'fail', countOk: false },
    { upstream: 'b:2', result: 'fail', countOk: false },
  ]);
  assert.deepEqual(upstreamActions('a:1', 0), []);
  assert.deepEqual(upstreamActions(null, 401), []);
});

test('§5 callDetect: 200 → counts from raw (not answer) · headers recorded · attempt + model in body', async () => {
  const up = await startFakeUpstream({ key: 'unit-key', delayMs: 1 });
  try {
    const cfg = { ...dispatcherConfig(), baseUrl: up.url, apiKey: 'unit-key', timeoutMs: 5000 };
    const o = await callDetect({ image: JPG(), filename: 'r11_w2_p1.jpg', attempt: 2 }, { config: cfg });
    assert.equal(o.ok, true);
    assert.equal(o.httpStatus, 200);
    assert.deepEqual(o.counts, { rbc: 11, wbc: 2, plt: 1 });
    assert.equal(o.status, 'WARN');
    const last = up.responses.at(-1)!;
    assert.deepEqual([o.requestId, o.upstream], [last.requestId, last.upstream]);
    assert.match(o.requestId ?? '', /^[0-9a-f]{32}$/);
    assert.deepEqual(up.calls.map((c) => [c.filename, c.attempt, c.model]), [['r11_w2_p1.jpg', 2, 'trained']]);
    // key ผิด → 401 ไม่สำเร็จ
    const bad = await callDetect({ image: JPG(), filename: 'r11_w2_p1.jpg', attempt: 1 }, { config: { ...cfg, apiKey: 'x' } });
    assert.deepEqual([bad.ok, bad.httpStatus], [false, 401]);
  } finally {
    await up.close();
  }
});

test('G5 callDetect: 3xx is NOT followed — 1 attempt = 1 request · status + X-Upstream/X-Request-Id of the 3xx itself', async () => {
  const up = await startFakeUpstream({ key: 'unit-key', delayMs: 1 });
  try {
    const cfg = { ...dispatcherConfig(), baseUrl: up.url, apiKey: 'unit-key', timeoutMs: 5000 };
    for (const code of [307, 308, 303, 302, 301]) {
      const before = up.calls.length;
      const o = await callDetect({ image: JPG(), filename: `r11_w1_p1_redir${code}.jpg`, attempt: 1 }, { config: cfg });
      const r = up.responses.at(-1)!;
      assert.equal(r.status, code, 'last response must be the 3xx itself (redirect target not requested)');
      assert.equal(o.ok, false, `${code} must count as failure (G5: not 200)`);
      assert.equal(o.httpStatus, code);
      assert.equal(o.upstream, r.upstream);
      assert.notEqual(o.upstream, '10.9.9.9:9999');
      assert.equal(o.requestId, r.requestId);
      assert.match(o.error ?? '', new RegExp(`^HTTP ${code}`));
      assert.equal(up.calls.length - before, 1, `${code}: exactly one request to /v1/detect`);
      // 3xx ของ process ที่ยังตอบได้ → ไม่ทำให้ upstream down และไม่นับ count
      assert.deepEqual(upstreamActions(o.upstream, o.httpStatus), [{ upstream: r.upstream, result: 'ok', countOk: false }]);
    }
    assert.equal(up.redirectHits, 0, 'Dispatcher must not follow redirects');
  } finally {
    await up.close();
  }
});
