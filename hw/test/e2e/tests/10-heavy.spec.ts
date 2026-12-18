import { test } from './support/fixture';
import { anonApi, apiLogin, apiPost, apiResults, apiSubmit, compose, port, reset, setPaused, sleep, telemetry, waitFinalApi, waitHealth } from './support/api';
import { sendGroups } from './support/fill';
import { img, imgs, seqNames } from './support/data';
import { TEST_KEY } from './support/env';
import { login, readTelemetry, rows, submit, waitFinal } from './support/ui';

// TEST-PLAN §6 ข้อ 4 · กลุ่มหนัก รันท้าย · TC ที่สร้างบริการใหม่คืนสภาพเดิมใน finally ทุกครั้ง

test('TC-RES-2 /results ≥ 300 แถวในหน้าเดียว ครบใน DOM ≤ 3 วินาที', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const { staff } = await sendGroups('staff1', [['r11_w1_p1', 330]]);
  ck.eq('เตรียม 330 แถว (API)', (await apiResults(staff)).length, 330);
  await staff.dispose();
  const page = await rec.start();
  await login(page, 'staff1');
  const t0 = Date.now();
  await page.goto('/results', { waitUntil: 'commit' });
  await page.waitForFunction(
    () => {
      const r = document.querySelectorAll('[data-testid=result-row]');
      if (r.length < 330) return false;
      const last = r[r.length - 1] as HTMLElement;
      const cell = (c: string) => (last.querySelector(`[data-col=${c}]`)?.textContent ?? '').trim();
      return !!last.dataset.item && !!last.dataset.status && cell('rbc') !== '' && cell('wbc') !== '' && cell('plt') !== '';
    },
    null,
    { polling: 'raf', timeout: 30_000 },
  );
  const t1 = Date.now();
  const load = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    return n ? Math.round(n.loadEventEnd - n.startTime) : null;
  });
  const n = await page.locator('[data-testid=result-row]').count();
  ck.eq('result-row ในหน้าเดียว', n, 330);
  ck.ok('t1 − t0 ≤ 3,000 ms (330 แถวครบใน DOM · ใช้ตัดสิน)', t1 - t0 <= 3000, '≤ 3000', t1 - t0);
  ck.note('load event (ms · แสดงอย่างเดียว)', load);
  const pager = await page.locator('nav[aria-label*="page" i], [class*="pagination" i], [data-testid*="page" i]').count();
  const nextBtn = await page.getByRole('button', { name: /ถัดไป|next/i }).count() + (await page.getByRole('link', { name: /ถัดไป|next/i }).count());
  ck.eq('ไม่มีตัวแบ่งหน้า/ปุ่มหน้าถัดไป', pager + nextBtn, 0);
  await page.mouse.wheel(0, 20000);
  await page.waitForTimeout(800);
  await ck.show(page);
  ck.done();
});

test('TC-API-3 test API ปิดเมื่อ ENABLE_TEST_API=0', async ({ rec }) => {
  const { ck } = rec;
  test.setTimeout(420_000);
  await reset();
  const staff = await apiLogin('staff1');
  await apiSubmit(staff, [img('r11_w1_p1_01.jpg')]);
  await waitFinalApi(staff, 1);
  await staff.dispose();
  let page;
  try {
    compose('up -d --no-deps web', 300_000); // ค่าปกติ ไม่เปลี่ยน (ให้แน่ใจว่าบริการอยู่)
    process.env.ENABLE_TEST_API = '0';
    compose('up -d --no-deps web', 300_000); // สร้าง web ใหม่ด้วย ENABLE_TEST_API=0
    delete process.env.ENABLE_TEST_API;
    ck.note('สร้าง web ใหม่ (ENABLE_TEST_API=0) · health 200 หลัง (ms)', await waitHealth(180_000));
    const anon = await anonApi();
    const a = await apiPost(anon, '/api/test/reset', { headers: { 'X-Test-Key': TEST_KEY } });
    const b = await apiPost(anon, '/api/test/dispatcher', { headers: { 'X-Test-Key': TEST_KEY }, data: { paused: true } });
    await anon.dispose();
    ck.eq('POST /api/test/reset (key ถูก) ขณะปิด', a.status, 404);
    ck.eq('POST /api/test/dispatcher (key ถูก) ขณะปิด', b.status, 404);
    page = await rec.start();
    await login(page, 'staff1');
    ck.ok('ผู้ใช้ล็อกอินได้', new URL(page.url()).pathname === '/submit', '/submit', new URL(page.url()).pathname);
    await page.goto('/results');
    await page.locator('[data-testid=result-row]').first().waitFor({ timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(1200);
    ck.eq('แถวเดิมยังอยู่', (await rows(page)).map((r) => r.item), ['r11_w1_p1_01.jpg']);
  } finally {
    delete process.env.ENABLE_TEST_API;
    compose('up -d --no-deps web', 300_000); // คืน ENABLE_TEST_API=1 (.env)
    await waitHealth(180_000);
  }
  const anon = await anonApi();
  const c = await apiPost(anon, '/api/test/reset', { headers: { 'X-Test-Key': TEST_KEY } });
  await anon.dispose();
  ck.eq('หลังคืนค่า: reset key ถูก', c.status, 200);
  page = page ?? (await rec.start());
  await ck.show(page);
  ck.done();
});

test('TC-G6-5 G6 นับทั้งระบบ: สองหน่วย (เฟส A) + PROCESSING (เฟส B)', async ({ rec }) => {
  const { ck } = rec;
  test.setTimeout(420_000);
  // ---- เฟส A ----
  await reset();
  await setPaused(true);
  const s1 = await apiLogin('staff1');
  const s2 = await apiLogin('staff2');
  const admin = await apiLogin('admin1');
  const names = seqNames('r11_w1_p1', 199, 'jpg', 1, 3);
  for (let i = 0; i < names.length; i += 30) {
    const r = await apiSubmit(s1, imgs(names.slice(i, i + 30)));
    if (r.status !== 201) throw new Error(`เติม U1 → ${r.status}`);
  }
  ck.eq('เฟส A: U1 ปกติ 199 → telemetry-pending', (await telemetry(admin)).pending, 199);
  const page = await rec.start();
  await login(page, 'staff2');
  const r1 = await submit(page, [img('r11_w1_p1_u2a.jpg')]);
  ck.eq('เฟส A: staff2 ส่งปกติ 1 (รวม 200) → HTTP', r1.status, 201);
  const r2 = await submit(page, [img('r11_w1_p1_u2b.jpg')]);
  ck.eq('เฟส A: staff2 ส่งปกติอีก 1 (201) → HTTP', r2.status, 429);
  ck.eq('เฟส A: Retry-After', r2.headers['retry-after'], '60');
  ck.eq('เฟส A: rule', r2.body?.rule, 'G6');
  ck.eq('เฟส A: telemetry-pending (รวมสองหน่วย)', (await telemetry(admin)).pending, 200);
  ck.eq('เฟส A: แถว U2 ไม่เพิ่ม', (await apiResults(s2)).map((i) => i.filename), ['r11_w1_p1_u2a.jpg']);
  await login(page, 'admin1');
  await readTelemetry(page);
  await page.waitForTimeout(1200);
  // ---- เฟส B: mock หน่วง 5000 ms ----
  try {
    process.env.MOCK_DELAY_MS = '5000';
    compose('up -d --no-deps mock-ai-0 mock-ai-1', 180_000);
    delete process.env.MOCK_DELAY_MS;
    compose('restart nginx', 120_000); // ให้ NGINX resolve ที่อยู่ mock ใหม่
    await waitHealth(60_000);
    await sleep(2000);
    await reset(); // reset เปิด Dispatcher ด้วย
    await setPaused(false);
    const r = await apiSubmit(s1, imgs(seqNames('g6b', 10)));
    ck.eq('เฟส B: staff1 ส่งปกติ 10', r.status, 201);
    let seen = { pending: -1, q: -1, p: -1 };
    const t0 = Date.now();
    while (Date.now() - t0 < 4000) {
      const tel = await telemetry(admin);
      const all = [...(await apiResults(s1)), ...(await apiResults(s2))].filter((i) => !i.urgent);
      const q = all.filter((i) => i.status === 'QUEUED').length;
      const p = all.filter((i) => i.status === 'PROCESSING').length;
      const tel2 = await telemetry(admin);
      if (p >= 1 && tel.pending === tel2.pending) { seen = { pending: tel.pending, q, p }; break; }
      await sleep(200);
    }
    await readTelemetry(page);
    await page.waitForTimeout(800);
    ck.ok('เฟส B: เห็น PROCESSING ≥ 1 แถวระหว่างหน่วง', seen.p >= 1, '≥ 1', seen);
    ck.eq('เฟส B: telemetry-pending = QUEUED + PROCESSING (ทั้งระบบ)', seen.pending, seen.q + seen.p);
  } finally {
    delete process.env.MOCK_DELAY_MS;
    compose('up -d --no-deps mock-ai-0 mock-ai-1', 180_000); // คืน MOCK_DELAY_MS=200 (.env)
    compose('restart nginx', 120_000);
    await waitHealth(60_000);
    await sleep(2000);
    await reset();
  }
  await s1.dispose();
  await s2.dispose();
  await admin.dispose();
  await ck.show(page);
  ck.done();
});

test('TC-FO-1 Failover: upstream ล้ม 1 ตัว งานไม่ ERROR', async ({ rec }) => {
  const { ck } = rec;
  test.setTimeout(300_000);
  await reset(); // ตัวนับเริ่มศูนย์
  let page;
  try {
    compose('stop mock-ai-1', 120_000);
    await sleep(10_000); // นอกช่วง GIF
    page = await rec.start();
    await login(page, 'staff1');
    const tSend = Date.now();
    ck.eq('ส่ง 20', (await submit(page, imgs(seqNames('r11_w1_p1', 20)))).status, 201);
    const list = await waitFinal(page, 20);
    ck.note('ส่ง → ครบ 20 (ms)', Date.now() - tSend);
    await page.waitForTimeout(600);
    ck.eq('แถว ERROR', list.filter((r) => r.status === 'ERROR').length, 0);
    ck.eq('ทุกแถว OK', list.filter((r) => r.status === 'OK').length, 20);
    ck.ok('data-attempts ≤ 3', list.every((r) => Number(r.attempts) <= 3), '≤ 3', [...new Set(list.map((r) => r.attempts))]);
    ck.eq('ที่อยู่สุดท้ายของ data-upstream ลงท้าย :8101 ทุกแถว', list.filter((r) => port(r.upstream) === '8101').length, 20);
    ck.note('แถวที่ลองผ่าน :8201 ก่อน (รายการใน data-upstream)', list.filter((r) => (r.upstream ?? '').includes(',')).length);
    await login(page, 'admin1');
    const t0 = Date.now();
    let t = await readTelemetry(page);
    while (Date.now() - t0 < 60_000) {
      const r8201 = t.upstreams.find((u) => port(u.upstream) === '8201');
      if (r8201?.state === 'down') break;
      await sleep(2000);
      t = await readTelemetry(page);
    }
    await page.waitForTimeout(1000);
    const r8201 = t.upstreams.find((u) => port(u.upstream) === '8201');
    ck.ok('พบ upstream-row :8201 และ data-state="down"', r8201?.state === 'down', ':8201 down', r8201 ?? 'ไม่มีแถว :8201');
    ck.note('upstream-row', t.upstreams.map((u) => `:${port(u.upstream)} ${u.state} ${u.count}`).join(' · '));
  } finally {
    compose('start mock-ai-1', 120_000);
  }
  await ck.show(page!);
  ck.done();
});

test('TC-FO-2 upstream กลับมา → up และรับงาน', async ({ rec }) => {
  const { ck } = rec;
  test.setTimeout(420_000);
  await reset();
  let page;
  try {
    compose('stop mock-ai-1', 120_000);
    await sleep(10_000);
    const staff = await apiLogin('staff1');
    await apiSubmit(staff, imgs(seqNames('r11_w1_p1', 20)));
    await waitFinalApi(staff, 20);
    await staff.dispose();
    page = await rec.start();
    await login(page, 'admin1');
    const before = await readTelemetry(page);
    ck.note('ก่อนเริ่ม mock-ai-1 ใหม่', before.upstreams.map((u) => `:${port(u.upstream)} ${u.state} ${u.count}`).join(' · '));
    compose('start mock-ai-1', 120_000);
    // poll /api/health + /telemetry ทุก 2 วินาที (สูงสุด 120 วินาที) · ไม่มีงานเข้า state ของ :8201 จะไม่เปลี่ยน (DESIGN §6.5)
    const tStart = Date.now();
    let pre = await readTelemetry(page);
    let containerUp = false;
    while (Date.now() - tStart < 120_000) {
      await waitHealth(10_000);
      pre = await readTelemetry(page);
      if (pre.upstreams.find((u) => port(u.upstream) === '8201')?.state === 'up') break;
      containerUp = compose('ps --status running --format "{{.Service}}"').split('\n').includes('mock-ai-1');
      if (containerUp && Date.now() - tStart >= 10_000) break; // container พร้อมแล้ว ≥ 10 s → ส่งงานเพื่อพิสูจน์ up
      await sleep(2000);
    }
    const r0 = pre.upstreams.find((u) => port(u.upstream) === '8201');
    ck.note('ก่อนส่งงาน :8201 (state · count)', r0 ? `${r0.state} · ${r0.count}` : 'ไม่มีแถว');
    const c0 = r0?.count ?? 0;
    await login(page, 'staff1');
    ck.eq('ส่ง 30', (await submit(page, imgs(seqNames('fo2', 30)))).status, 201);
    const list = await waitFinal(page, 50);
    await page.waitForTimeout(500);
    ck.eq('ทุกแถว OK (20 เดิม + 30 ใหม่)', list.filter((r) => r.status === 'OK').length, 50);
    await login(page, 'admin1');
    const t1 = Date.now();
    let t = await readTelemetry(page);
    while (Date.now() - t1 < 120_000 && t.upstreams.find((u) => port(u.upstream) === '8201')?.state !== 'up') {
      await sleep(2000);
      t = await readTelemetry(page);
    }
    await page.waitForTimeout(1000);
    const r1 = t.upstreams.find((u) => port(u.upstream) === '8201');
    ck.eq(':8201 data-state', r1?.state, 'up');
    ck.ok(':8201 data-count เพิ่มจาก c0 หลังเริ่มใหม่', (r1?.count ?? 0) > c0, `> ${c0}`, r1?.count);
  } finally {
    compose('start mock-ai-1', 120_000);
    const ps = compose('ps --status running --format "{{.Service}}"');
    ck.ok('finally: mock-ai-1 running', ps.split('\n').includes('mock-ai-1'), 'running', ps.trim().split('\n').join(','));
  }
  await ck.show(page!);
  ck.done();
});

void rows;
