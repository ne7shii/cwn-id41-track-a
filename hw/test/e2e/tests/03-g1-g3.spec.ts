import { test, type Rec } from './support/fixture';
import { apiLogin, apiResults, apiSubmit, reset } from './support/api';
import { fixtureFile, img, imgs, seqNames, SIZE_5MB, type FileSpec } from './support/data';
import { login, rows, submit, submitError, waitFinal } from './support/ui';

/** การปฏิเสธ (§2.2 ข้อ 1): HTTP + rule · submit-error มองเห็น · จำนวนแถวไม่เพิ่ม */
async function rejectCase(rec: Rec, files: FileSpec[], o: { urgent?: boolean; http: number; rule: string; before?: number; errorHas?: string | RegExp }) {
  const { ck } = rec;
  const page = rec.page!;
  const r = await submit(page, files, !!o.urgent);
  ck.eq('POST /api/batches HTTP', r.status, o.http);
  ck.eq('body.rule', r.body?.rule, o.rule);
  const err = await submitError(page);
  ck.ok('submit-error มองเห็นและไม่ว่าง', !!err, 'มองเห็น', err ?? 'ไม่มี');
  if (o.errorHas) {
    const ok = typeof o.errorHas === 'string' ? (err ?? '').includes(o.errorHas) : o.errorHas.test(err ?? '');
    ck.ok(`submit-error มี ${String(o.errorHas)}`, ok, String(o.errorHas), err);
  }
  await page.waitForTimeout(800);
  await page.goto('/results');
  await page.waitForTimeout(1500);
  const list = await rows(page);
  ck.eq('จำนวน result-row (ไม่เพิ่ม)', list.length, o.before ?? 0);
  ck.eq('แถวจากชุดที่ถูกปฏิเสธ', list.filter((x) => files.some((f) => f.name === x.item)).length, 0);
  return { r, err, list };
}

// ---------- G1 ----------
test('TC-G1-1 G1 ชุด 30 ไฟล์ → รับ · สถานะสุดท้ายครบ ≤ 60 วินาที', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  const names = seqNames('r11_w1_p1', 30);
  const t0 = Date.now();
  const r = await submit(page, imgs(names));
  ck.eq('POST /api/batches', r.status, 201);
  const ok = (await page.locator('[data-testid=submit-ok]').innerText().catch(() => '')).trim();
  ck.ok('ข้อความรับ 30 รายการ', /30/.test(ok) || r.body?.count === 30, 'มีเลข 30', ok || r.body?.message);
  const list = await waitFinal(page, 30);
  const t1 = Date.now();
  await page.waitForTimeout(600);
  ck.eq('จำนวน result-row', list.length, 30);
  ck.eq('ทุกแถว OK', list.filter((x) => x.status === 'OK').length, 30);
  ck.ok('t1 − t0 ≤ 60,000 ms (NFR-06)', t1 - t0 <= 60_000, '≤ 60000', t1 - t0);
  ck.note('t0 (คลิกส่ง) / t1 (ครบ 30)', `${new Date(t0).toISOString()} / ${new Date(t1).toISOString()} · ${t1 - t0} ms`);
  const seqs = list.map((x) => Number(x.seq)).sort((a, b) => a - b);
  ck.eq('data-seq = {1…30} ไม่ซ้ำ', seqs, Array.from({ length: 30 }, (_, i) => i + 1));
  await ck.show(page);
  ck.done();
});

test('TC-G1-2 G1 ชุด 31 ไฟล์ → 400 rule G1 · ไม่มีแถวใหม่', async ({ rec }) => {
  await reset();
  const staff = await apiLogin('staff1');
  await apiSubmit(staff, [img('r11_w1_p1.jpg')]); // แถวตั้งต้น 1
  await staff.dispose();
  const page = await rec.start();
  await login(page, 'staff1');
  await rejectCase(rec, imgs(seqNames('r11_w1_p1', 31)), { http: 400, rule: 'G1', before: 1 });
  await rec.ck.show(page);
  rec.ck.done();
});

test('TC-G1-3 G1 0 ไฟล์ → ปฏิเสธ (UI + API)', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  await page.goto('/submit');
  const wait = page.waitForResponse((r) => r.url().includes('/api/batches') && r.request().method() === 'POST', { timeout: 5000 }).catch(() => null);
  await page.click('[data-testid=submit-send]');
  const resp = await wait;
  ck.note('UI ส่งคำขอถึงเซิร์ฟเวอร์', resp ? `HTTP ${resp.status()}` : 'ไม่ส่ง (ตรวจฝั่งหน้าเว็บ)');
  await page.locator('[data-testid=submit-error]').waitFor({ timeout: 5000 }).catch(() => {});
  const err = await submitError(page);
  ck.ok('submit-error มองเห็น (ชุดละ 1–30)', !!err, 'มองเห็น', err ?? 'ไม่มี');
  await page.waitForTimeout(800);
  const staff = await apiLogin('staff1');
  const a = await apiSubmit(staff, []);
  ck.eq('API 0 ไฟล์ → HTTP', a.status, 400);
  ck.eq('API 0 ไฟล์ → rule', a.body?.rule, 'G1');
  ck.eq('GET /api/results จำนวน', (await apiResults(staff)).length, 0);
  await staff.dispose();
  await page.goto('/results');
  await page.waitForTimeout(1200);
  ck.eq('จำนวน result-row', (await rows(page)).length, 0);
  await ck.show(page);
  ck.done();
});

test('TC-G1-4 G1 ชุด 1 ไฟล์ และ 2 ไฟล์ → รับ', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  const r1 = await submit(page, [img('r11_w1_p1_01.jpg')]);
  const r2 = await submit(page, imgs(['r11_w1_p1_02.jpg', 'r11_w1_p1_03.jpg']));
  ck.eq('ชุด 1 ไฟล์ HTTP', r1.status, 201);
  ck.eq('ชุด 2 ไฟล์ HTTP', r2.status, 201);
  const list = await waitFinal(page, 3);
  await page.waitForTimeout(600);
  ck.eq('จำนวน result-row', list.length, 3);
  ck.eq('ทุกแถว OK', list.filter((x) => x.status === 'OK').length, 3);
  await ck.show(page);
  ck.done();
});

test('TC-G1-5 G1 ชุด 29 ไฟล์ → รับ', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  const r = await submit(page, imgs(seqNames('r11_w1_p1', 29)));
  ck.eq('POST /api/batches', r.status, 201);
  const list = await waitFinal(page, 29);
  await page.waitForTimeout(600);
  ck.eq('จำนวน result-row', list.length, 29);
  ck.eq('ทุกแถว OK', list.filter((x) => x.status === 'OK').length, 29);
  await ck.show(page);
  ck.done();
});

// ---------- G2 ----------
async function acceptOne(rec: Rec, f: FileSpec, label: string) {
  const { ck } = rec;
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  ck.note('ขนาดไฟล์ (ไบต์)', `${f.name} = ${f.buffer.length}`);
  const r = await submit(page, [f]);
  ck.eq(`${label} → HTTP`, r.status, 201);
  const list = await waitFinal(page, 1);
  await page.waitForTimeout(600);
  ck.eq('จำนวน result-row', list.length, 1);
  ck.eq('data-item', list[0]?.item, f.name);
  ck.eq('data-status', list[0]?.status, 'OK');
  await ck.show(page);
  ck.done();
}

test('TC-G2-1 G2 ไฟล์ 5,242,880 ไบต์ (เท่ากับ) → รับ · OK', async ({ rec }) => {
  await acceptOne(rec, fixtureFile('r11_w1_p1_5mb.jpg', SIZE_5MB), '5,242,880 ไบต์');
});

test('TC-G2-2 G2 ไฟล์ 5,242,881 ไบต์ + ไฟล์ปกติ 2 → 400 ทั้งชุด', async ({ rec }) => {
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  const big = fixtureFile('r11_w1_p1_5mb1.jpg', SIZE_5MB + 1);
  rec.ck.note('ขนาดไฟล์ (ไบต์)', `${big.name} = ${big.buffer.length}`);
  await rejectCase(rec, [big, img('r11_w1_p1_a.jpg'), img('r11_w1_p1_b.jpg')], { http: 400, rule: 'G2', errorHas: 'r11_w1_p1_5mb1.jpg' });
  await rec.ck.show(page);
  rec.ck.done();
});

test('TC-G2-3 G2 ไฟล์ 5,242,879 ไบต์ (ต่ำกว่า) → รับ', async ({ rec }) => {
  await acceptOne(rec, fixtureFile('r11_w1_p1_4mb.jpg', SIZE_5MB - 1), '5,242,879 ไบต์');
});

test('TC-G2-4 G2 GIF จริง + JPG → 400 ทั้งชุด', async ({ rec }) => {
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  await rejectCase(rec, [img('r11_w1_p1.gif'), img('r11_w1_p1.jpg')], { http: 400, rule: 'G2' });
  await rec.ck.show(page);
  rec.ck.done();
});

test('TC-G2-5 G2 fake.jpg (magic bytes ไม่ใช่ JPG) + JPG → 400 ทั้งชุด', async ({ rec }) => {
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  const fake = fixtureFile('fake.jpg');
  rec.ck.note('fake.jpg 3 ไบต์แรก', fake.buffer.subarray(0, 3).toString('hex'));
  await rejectCase(rec, [fake, img('r11_w1_p1.jpg')], { http: 400, rule: 'G2' });
  await rec.ck.show(page);
  rec.ck.done();
});

// ---------- G3 ----------
async function urgentAccept(rec: Rec, n: number) {
  const { ck } = rec;
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  const names = Array.from({ length: n }, (_, i) => `u_a${i + 1}.jpg`);
  const r = await submit(page, imgs(names), true);
  ck.eq(`ชุดด่วน ${n} ไฟล์ HTTP`, r.status, 201);
  const list = await waitFinal(page, n);
  await page.waitForTimeout(600);
  ck.eq('จำนวน result-row', list.length, n);
  ck.eq('data-urgent="true" ทุกแถว', list.filter((x) => x.urgent === 'true').length, n);
  ck.eq('สถานะ OK (ค่าตั้งต้น r12_w1_p1)', list.filter((x) => x.status === 'OK').length, n);
  await ck.show(page);
  ck.done();
}
test('TC-G3-1 G3 ชุดด่วน 4 ไฟล์ → รับ', async ({ rec }) => urgentAccept(rec, 4));
test('TC-G3-2 G3 ชุดด่วน 5 ไฟล์ → รับ ครบ 5 แถวด่วน', async ({ rec }) => urgentAccept(rec, 5));

test('TC-G3-3 G3 ชุดด่วน 6 ไฟล์ → 400 rule G3 ทั้งชุด', async ({ rec }) => {
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  const names = Array.from({ length: 6 }, (_, i) => `u_a${i + 1}.jpg`);
  await rejectCase(rec, imgs(names), { urgent: true, http: 400, rule: 'G3', errorHas: '5' });
  await rec.ck.show(page);
  rec.ck.done();
});

test('TC-G3-4 G3 ชุดปกติ 6 ไฟล์ (ไม่ติ๊กด่วน) → รับ · ไม่ด่วน', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  const r = await submit(page, imgs(seqNames('n', 6)), false);
  ck.eq('HTTP', r.status, 201);
  const list = await waitFinal(page, 6);
  await page.waitForTimeout(600);
  ck.eq('จำนวน result-row', list.length, 6);
  ck.eq('data-urgent="false" ทุกแถว', list.filter((x) => x.urgent === 'false').length, 6);
  await ck.show(page);
  ck.done();
});

