import { test } from './support/fixture';
import { apiResults, apiSubmit, telemetry } from './support/api';
import { addNormal, pFill } from './support/fill';
import { imgs, seqNames } from './support/data';
import { login, readTelemetry, rows, submit, submitError } from './support/ui';

test('TC-G6-1 G6 P = 180 → ส่ง 19 (199) และ 1 (200) → รับทั้งคู่ · pending 200', async ({ rec }) => {
  const { ck } = rec;
  const { staff, admin, pending } = await pFill(180);
  ck.eq('P-FILL(180) telemetry-pending', pending, 180);
  const page = await rec.start();
  await login(page, 'staff1');
  const r1 = await submit(page, imgs(seqNames('g6a', 19)));
  ck.eq('ส่งปกติ 19 (P + n = 199) → HTTP', r1.status, 201);
  const r2 = await submit(page, imgs(['g6b_01.jpg']));
  ck.eq('ส่งปกติ 1 (P + n = 200) → HTTP', r2.status, 201);
  await login(page, 'admin1');
  const t = await readTelemetry(page);
  await page.waitForTimeout(1200);
  ck.eq('telemetry-pending (ไม่ resume)', t.pending, 200);
  ck.eq('GET /api/results U1 QUEUED ปกติ', (await apiResults(staff)).filter((i) => !i.urgent && i.status === 'QUEUED').length, 200);
  await staff.dispose();
  await admin.dispose();
  await ck.show(page);
  ck.done();
});

test('TC-G6-2 G6 P = 200 → ส่งปกติ 1 (201) → 429 · Retry-After 60', async ({ rec }) => {
  const { ck } = rec;
  const { staff, admin, pending } = await pFill(200);
  ck.eq('P-FILL(200) telemetry-pending', pending, 200);
  const page = await rec.start();
  await login(page, 'staff1');
  const r = await submit(page, imgs(['g6c_01.jpg']));
  ck.eq('POST /api/batches HTTP', r.status, 429);
  ck.eq('header Retry-After', r.headers['retry-after'], '60');
  ck.eq('body.rule', r.body?.rule, 'G6');
  const err = await submitError(page);
  ck.ok('submit-error มองเห็น และมีเลข 60', !!err && /60/.test(err), 'มีเลข 60', err ?? 'ไม่มี');
  await page.waitForTimeout(1000);
  await login(page, 'admin1');
  const t = await readTelemetry(page);
  await page.waitForTimeout(1000);
  ck.eq('telemetry-pending ยัง', t.pending, 200);
  const items = await apiResults(staff);
  ck.eq('จำนวนแถว U1 (ไม่เพิ่ม)', items.length, 200);
  ck.eq('ไม่มีแถว g6c_01.jpg', items.filter((i) => i.filename === 'g6c_01.jpg').length, 0);
  await staff.dispose();
  await admin.dispose();
  await ck.show(page);
  ck.done();
});

test('TC-G6-3 G6 P = 200 → ส่งด่วน 5 → รับ · pending ยัง 200', async ({ rec }) => {
  const { ck } = rec;
  const { staff, admin, pending } = await pFill(200);
  ck.eq('P-FILL(200) telemetry-pending', pending, 200);
  const page = await rec.start();
  await login(page, 'staff1');
  const names = [1, 2, 3, 4, 5].map((i) => `u_a${i}.jpg`);
  const r = await submit(page, imgs(names), true);
  ck.eq('ส่งด่วน 5 → HTTP', r.status, 201);
  await page.goto('/results');
  await page.waitForTimeout(1500);
  const u = (await rows(page)).filter((x) => names.includes(x.item));
  ck.eq('แถวด่วน 5 แถว data-urgent="true"', u.filter((x) => x.urgent === 'true').length, 5);
  ck.eq('แถวด่วน QUEUED (Dispatcher หยุด)', u.filter((x) => x.status === 'QUEUED').length, 5);
  await login(page, 'admin1');
  const t = await readTelemetry(page);
  await page.waitForTimeout(1000);
  ck.eq('telemetry-pending ยัง (ด่วนไม่นับ)', t.pending, 200);
  await staff.dispose();
  await admin.dispose();
  await ck.show(page);
  ck.done();
});

test('TC-G6-4 G6 สูตร Retry-After: P+n = 208 · 209 · 220 · 230 → 60 · 120 · 180 · 240', async ({ rec }) => {
  const { ck } = rec;
  const { staff, admin, pending } = await pFill(190);
  ck.eq('P-FILL(190) telemetry-pending', pending, 190);
  const cases: [number, number, number][] = [[18, 208, 60], [19, 209, 120], [30, 220, 180]];
  let k = 0;
  for (const [n, sum, ra] of cases) {
    const r = await apiSubmit(staff, imgs(seqNames(`g6d${k++}`, n)));
    ck.eq(`P 190 + n ${n} = ${sum} → HTTP`, r.status, 429);
    ck.eq(`P 190 + n ${n} → Retry-After`, r.headers['retry-after'], String(ra));
    ck.eq(`P 190 + n ${n} → rule`, r.body?.rule, 'G6');
    ck.eq(`หลังครั้งนี้ P ยัง`, (await telemetry(admin)).pending, 190);
  }
  await addNormal(staff, 10, 191); // P-FILL(200): เติมอีก 10 ให้ P = 200 (Dispatcher ยังหยุด)
  ck.eq('P-FILL(200) telemetry-pending', (await telemetry(admin)).pending, 200);
  const r = await apiSubmit(staff, imgs(seqNames('g6e', 30)));
  ck.eq('P 200 + n 30 = 230 → HTTP', r.status, 429);
  ck.eq('P 200 + n 30 → Retry-After', r.headers['retry-after'], '240');
  ck.eq('P 200 + n 30 → rule', r.body?.rule, 'G6');
  ck.eq('หลังครั้งนี้ P ยัง', (await telemetry(admin)).pending, 200);
  await staff.dispose();
  await admin.dispose();
  const page = await rec.start();
  await ck.show(page, { hold: 3500 });
  ck.done();
});
