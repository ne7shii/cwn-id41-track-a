import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { test } from './support/fixture';
import { anonApi, apiLogin, apiPost, apiResults, apiSubmit, port, reset, setPaused, sleep, telemetry, waitFinalApi } from './support/api';
import { img, imgs, seqNames } from './support/data';
import { APP_DIR, COMPOSE, NGINX_LOG, TEST_KEY, mask } from './support/env';
import { login, readTelemetry, rowOf, rows, submit, waitFinal } from './support/ui';

const HEX32 = /^[0-9a-f]{32}$/;

test('TC-SUB-1 Outbox บันทึก QUEUED ครบแอตทริบิวต์ แล้ว Dispatcher หยิบ', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  await setPaused(true);
  const page = await rec.start();
  await login(page, 'staff1');
  ck.eq('ส่งปกติ 3', (await submit(page, imgs(['n_01.jpg', 'n_02.jpg', 'n_03.jpg']))).status, 201);
  ck.eq('ส่งด่วน 2', (await submit(page, imgs(['u_a1.jpg', 'u_a2.jpg']), true)).status, 201);
  await page.goto('/results');
  await page.waitForTimeout(1500);
  const q = await rows(page);
  ck.eq('ขณะหยุด: จำนวนแถว', q.length, 5);
  for (const r of q) {
    const u = r.item.startsWith('u_') ? 'true' : 'false';
    ck.eq(`ขณะหยุด ${r.item}`, `status=${r.status} seq="${r.seq}" attempts=${r.attempts} unit=${r.unit} urgent=${r.urgent} original="${r.originalStatus}"`, `status=QUEUED seq="" attempts=0 unit=U1 urgent=${u} original=""`);
  }
  await setPaused(false);
  const list = await waitFinal(page, 5);
  await page.waitForTimeout(800);
  ck.eq('หลังเปิด: ทุกแถว OK', list.filter((r) => r.status === 'OK').length, 5);
  ck.eq('seq {1…5}', list.map((r) => Number(r.seq)).sort(), [1, 2, 3, 4, 5]);
  ck.eq('ด่วนได้ seq 1–2', list.filter((r) => r.urgent === 'true').map((r) => Number(r.seq)).sort(), [1, 2]);
  ck.eq('data-attempts="1" ทุกแถว', list.filter((r) => r.attempts === '1').length, 5);
  ck.eq('data-upstream ลงท้าย :8101/:8201 ทุกแถว', list.filter((r) => ['8101', '8201'].includes(port(r.upstream))).length, 5);
  ck.eq('data-request-id 32 hex ทุกแถว', list.filter((r) => HEX32.test(r.requestId ?? '')).length, 5);
  await ck.show(page);
  ck.done();
});

test('TC-RES-1 แอตทริบิวต์ result-row ครบ และรายการใหม่อยู่บน', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  ck.eq('ชุด A', (await submit(page, imgs(['r11_w1_p1_a1.jpg', 'r11_w2_p1_a2.jpg']))).status, 201);
  await page.waitForTimeout(300);
  ck.eq('ชุด B', (await submit(page, imgs(['r11_w3_p1_b1.jpg', 'slide_b2.jpg']))).status, 201);
  await waitFinal(page, 4);
  await page.waitForTimeout(800);
  const attrs = ['data-item', 'data-unit', 'data-urgent', 'data-status', 'data-original-status', 'data-seq', 'data-attempts', 'data-upstream', 'data-request-id'];
  const has = await page.$$eval('[data-testid=result-row]', (els, a) => els.map((e) => (a as string[]).filter((x) => !e.hasAttribute(x))), attrs);
  ck.eq('ทุกแถวมีครบ 9 แอตทริบิวต์ (แอตทริบิวต์ที่ขาด)', has, [[], [], [], []]);
  const list = await rows(page);
  ck.eq('rbc/wbc/plt ทุกแถว', list.map((r) => `${r.item}:${r.rbcText}/${r.wbcText}/${r.pltText}`), ['slide_b2.jpg:12/1/1', 'r11_w3_p1_b1.jpg:11/3/1', 'r11_w2_p1_a2.jpg:11/2/1', 'r11_w1_p1_a1.jpg:11/1/1']);
  ck.eq('data-request-id ^[0-9a-f]{32}$ ทุกแถว', list.filter((r) => HEX32.test(r.requestId ?? '')).length, 4);
  ck.eq('ลำดับ DOM (ใหม่อยู่บน · ชุด B บนชุด A · ไฟล์ส่งหลังอยู่บน)', list.map((r) => r.item), ['slide_b2.jpg', 'r11_w3_p1_b1.jpg', 'r11_w2_p1_a2.jpg', 'r11_w1_p1_a1.jpg']);
  await ck.show(page);
  ck.done();
});

test('TC-TEL-1 telemetry-pending = ปกติ QUEUED + PROCESSING · reset ล้างสถิติ', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const admin = await apiLogin('admin1');
  const t0 = await telemetry(admin); // ทันทีหลัง reset ก่อนมีคำขอใด
  ck.eq('หลัง reset: telemetry-pending', t0.pending, 0);
  ck.ok('หลัง reset: upstream-row ไม่มีประวัติ (ไม่มีแถว หรือ data-count = 0 ทุกแถว)', t0.upstreams.every((u) => u.count === 0), 'ไม่มี/0', t0.upstreams);
  const page = await rec.start();
  await login(page, 'admin1');
  const u0 = await readTelemetry(page);
  ck.eq('UI หลัง reset: telemetry-pending', u0.pending, 0);
  await page.waitForTimeout(800);
  await setPaused(true);
  const staff = await apiLogin('staff1');
  ck.eq('ส่งปกติ 7', (await apiSubmit(staff, imgs(seqNames('r11_w1_p1', 7)))).status, 201);
  ck.eq('ส่งด่วน 3', (await apiSubmit(staff, imgs(['u_a1.jpg', 'u_a2.jpg', 'u_a3.jpg']), true)).status, 201);
  const u1 = await readTelemetry(page);
  await page.waitForTimeout(1000);
  ck.eq('ขณะหยุด: telemetry-pending (ด่วนไม่นับ)', u1.pending, 7);
  await setPaused(false);
  const tStart = Date.now();
  let u2 = u1;
  while (Date.now() - tStart < 30_000) {
    u2 = await readTelemetry(page);
    if (u2.pending === 0 && u2.upstreams.reduce((a, b) => a + b.count, 0) >= 10) break;
    await sleep(700);
  }
  ck.ok('หลังเปิด: pending = 0 ภายใน 30 วินาที', u2.pending === 0, '0 ≤ 30 s', `${u2.pending} @ ${Date.now() - tStart} ms`);
  ck.ok('upstream-row ≥ 1 แถว', u2.upstreams.length >= 1, '≥ 1', u2.upstreams.length);
  ck.eq('ผลรวม data-count', u2.upstreams.reduce((a, b) => a + b.count, 0), 10);
  await staff.dispose();
  await admin.dispose();
  await page.waitForTimeout(800);
  await ck.show(page);
  ck.done();
});

test('TC-LB-1 กระจายงานไปทั้ง 2 upstream (least_conn) และล็อก NGINX', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const before = fs.readFileSync(NGINX_LOG, 'utf8').split('\n').filter(Boolean).length;
  const page = await rec.start();
  await login(page, 'staff1');
  ck.eq('ส่ง 30', (await submit(page, imgs(seqNames('r11_w1_p1', 30)))).status, 201);
  const list = await waitFinal(page, 30);
  await page.waitForTimeout(500);
  await login(page, 'admin1');
  const t = await readTelemetry(page);
  await page.waitForTimeout(1200);
  const byPort = (p: string) => t.upstreams.find((u) => port(u.upstream) === p);
  ck.eq('upstream-row จำนวน', t.upstreams.length, 2);
  for (const p of ['8101', '8201']) {
    const u = byPort(p);
    ck.ok(`:${p} data-state="up" · data-count > 0`, u?.state === 'up' && (u?.count ?? 0) > 0, 'up · > 0', u ? `${u.state} · ${u.count}` : 'ไม่มีแถว');
  }
  ck.eq('ผลรวม data-count', t.upstreams.reduce((a, b) => a + b.count, 0), 30);
  await sleep(500);
  const lines = fs.readFileSync(NGINX_LOG, 'utf8').split('\n').filter(Boolean).slice(before);
  ck.ok('บรรทัดใหม่ในล็อก ≥ 30', lines.length >= 30, '≥ 30', lines.length);
  const f = lines.map((l) => l.split('|'));
  ck.eq('ทุกบรรทัด 9 ช่อง', f.filter((x) => x.length !== 9).length, 0);
  ck.eq('ช่องสุดท้าย hw-41a-ycbr98', f.filter((x) => x[8] !== 'hw-41a-ycbr98').length, 0);
  const ports = new Set(f.map((x) => port(x[2])));
  ck.ok('ล็อกมีทั้ง :8101 และ :8201', ports.has('8101') && ports.has('8201'), ':8101 + :8201', [...ports]);
  const ids = new Set(f.map((x) => x[0]));
  ck.eq('data-request-id ของทุกแถวพบในช่องที่ 1 ของล็อก', list.filter((r) => ids.has(r.requestId)).length, 30);
  ck.note('ตัวอย่างบรรทัดล็อก', lines[0]);
  await ck.show(page);
  ck.done();
});

test('TC-API-2 test API กั้นด้วย key · reset ล้างข้อมูลและเปิด Dispatcher ที่หยุดไว้', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const staff = await apiLogin('staff1');
  await apiSubmit(staff, imgs(['r11_w1_p1_01.jpg', 'r11_w1_p1_02.jpg']));
  await waitFinalApi(staff, 2);
  await setPaused(true); // หยุดไว้
  const anon = await anonApi();
  const a = await apiPost(anon, '/api/test/reset');
  ck.eq('(ก) POST reset ไม่มี header', a.status, 404);
  const b = await apiPost(anon, '/api/test/reset', { headers: { 'X-Test-Key': 'wrong' } });
  ck.eq('(ข) POST reset X-Test-Key: wrong', b.status, 404);
  const c = await anon.get('/api/test/reset', { headers: { 'X-Test-Key': TEST_KEY }, maxRedirects: 0 });
  ck.ok('(ค) GET reset (key ถูก) ไม่ใช่ 200', c.status() !== 200, '404/405', c.status());
  const d = await apiPost(anon, '/api/test/dispatcher', { headers: { 'X-Test-Key': 'wrong' }, data: { paused: false } });
  ck.eq('(ง) POST dispatcher key ผิด', d.status, 404);
  ck.eq('หลัง (ก)–(ง) แถวยังอยู่', (await apiResults(staff)).length, 2);
  const e = await apiPost(anon, '/api/test/reset', { headers: { 'X-Test-Key': TEST_KEY } });
  ck.eq('(จ) POST reset key ถูก (ไม่เรียก P-RESUME)', e.status, 200);
  await anon.dispose();
  await staff.dispose();
  const page = await rec.start();
  await login(page, 'staff1'); // บัญชียังล็อกอินได้
  ck.ok('บัญชียังล็อกอินได้หลัง reset', true, 'ได้', 'ได้');
  await page.goto('/results');
  await page.waitForTimeout(1500);
  ck.eq('/results หลัง reset', (await rows(page)).length, 0);
  ck.eq('ส่ง 1 ภาพหลัง reset', (await submit(page, [img('r11_w1_p1_03.jpg')])).status, 201);
  const list = await waitFinal(page, 1, 20_000);
  await page.waitForTimeout(800);
  ck.eq('ภาพหลัง reset ถูกประมวลผลเอง (Dispatcher เปิด)', list[0]?.status, 'OK');
  ck.eq('ภาพหลัง reset data-seq', list[0]?.seq, '1');
  await ck.show(page);
  ck.done();
});

test('TC-NGX-1 contract ของ mock ผ่าน NGINX + ตรวจ API key', async ({ rec }) => {
  const { ck } = rec;
  const env = fs.readFileSync(path.join(APP_DIR, '.env'), 'utf8');
  const key = (env.match(/^AI_API_KEY=(.*)$/m) || [])[1]?.trim() ?? '';
  const b64 = fs.readFileSync(path.join(path.resolve(__dirname, '..'), '.fixtures', 'base.jpg')).toString('base64');
  const script = `(async () => {
    const url = 'http://nginx:8080/v1/detect';
    const body = JSON.stringify({ image_b64: process.env.IMGB64, filename: 'r11_w2_p1.jpg', model: 'trained', attempt: 1 });
    const out = {};
    for (const [k, h] of [['a', {}], ['b', { Authorization: 'Bearer wrong' }], ['c', { Authorization: 'Bearer ' + process.env.AIKEY }]]) {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body });
      const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
      out[k] = { status: r.status, xrid: r.headers.get('x-request-id'), xup: r.headers.get('x-upstream'), body: j ?? t.slice(0, 200) };
    }
    console.log(JSON.stringify(out));
  })();`;
  let out: any = null;
  let how = 'web: node';
  try {
    const raw = execSync(`${COMPOSE} exec -T -e AIKEY -e IMGB64 web node -`, { cwd: APP_DIR, input: script, env: { ...process.env, AIKEY: key, IMGB64: b64 }, timeout: 60_000 }).toString();
    out = JSON.parse(raw.trim().split('\n').pop()!);
  } catch (e) {
    how = `web: node ล้มเหลว (${mask(String((e as Error).message)).slice(0, 120)})`;
  }
  ck.note('วิธีเรียก (L-8)', how);
  ck.eq('(ก) ไม่มี Authorization → HTTP', out?.a?.status, 401);
  ck.eq('(ข) Bearer wrong → HTTP', out?.b?.status, 401);
  const c = out?.c ?? {};
  ck.eq('(ค) key ถูก → HTTP', c.status, 200);
  ck.ok('X-Request-Id 32 hex', HEX32.test(c.xrid ?? ''), '32 hex', c.xrid);
  ck.ok('X-Upstream ลงท้าย :8101/:8201', ['8101', '8201'].includes(port(c.xup)), ':8101|:8201', c.xup);
  const raw = c.body?.raw ?? {};
  const boxes: { cls: string; conf: number }[] = raw.boxes ?? [];
  ck.eq('raw.conf_threshold', raw.conf_threshold, 0.25);
  ck.ok('raw.boxes ทุกกรอบ conf ≥ 0.10', boxes.length > 0 && boxes.every((b) => b.conf >= 0.1), '≥ 0.10', boxes.map((b) => b.conf).join(','));
  const cnt = (cls: string) => boxes.filter((b) => b.cls === cls && b.conf >= 0.25).length;
  ck.eq('นับกรอบ conf ≥ 0.25 (RBC/WBC/Platelets)', `${cnt('RBC')}/${cnt('WBC')}/${cnt('Platelets')}`, '11/2/1');
  ck.ok('มีกรอบ conf 0.12 อย่างน้อย 1', boxes.some((b) => b.conf === 0.12), '≥ 1', boxes.filter((b) => b.conf === 0.12).length);
  ck.eq('answer', c.body?.answer, { rbc: 11, wbc: 2, plt: 1 });
  ck.note('ข้อจำกัด (PR-8 · L-10)', 'พิสูจน์ contract ของ mock เท่านั้น ไม่แยก "เว็บนับเอง" กับ "คัดลอก answer"');
  const page = await rec.start();
  await ck.show(page, { hold: 3500 });
  ck.done();
});

void rowOf;
