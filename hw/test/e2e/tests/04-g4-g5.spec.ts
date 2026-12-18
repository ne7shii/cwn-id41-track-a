import { test } from './support/fixture';
import { apiLogin, apiOverride, apiResults, apiSubmit, reset, setPaused, waitFinalApi, sleep } from './support/api';
import { img, imgs, seqNames } from './support/data';
import { login, rowOf, rows, submit, waitFinal, type Row } from './support/ui';

const bySeq = (list: Row[]) => [...list].sort((a, b) => Number(a.seq) - Number(b.seq));
const pattern = (list: Row[]) => bySeq(list).map((r) => (r.urgent === 'true' ? 'U' : 'N')).join('');

// ---------- G4 ----------
test('TC-G4-1 G4 ลำดับ 4:1 · ปกติ 10 + ด่วน 5 + ด่วน 5', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  await setPaused(true);
  const page = await rec.start();
  await login(page, 'staff1');
  ck.eq('ส่งปกติ 10', (await submit(page, imgs(seqNames('n', 10)))).status, 201);
  ck.eq('ส่งด่วน 5 (a)', (await submit(page, imgs([1, 2, 3, 4, 5].map((i) => `u_a${i}.jpg`)), true)).status, 201);
  ck.eq('ส่งด่วน 5 (b)', (await submit(page, imgs([1, 2, 3, 4, 5].map((i) => `u_b${i}.jpg`)), true)).status, 201);
  await page.goto('/results');
  await page.waitForTimeout(1500);
  const q = await rows(page);
  ck.eq('ขณะหยุด: 20 แถว QUEUED', q.filter((r) => r.status === 'QUEUED').length, 20);
  ck.eq('ขณะหยุด: data-seq ว่างทุกแถว', q.filter((r) => r.seq === '').length, 20);
  ck.eq('ขณะหยุด: data-attempts="0" ทุกแถว', q.filter((r) => r.attempts === '0').length, 20);
  await setPaused(false);
  const list = await waitFinal(page, 20);
  await page.waitForTimeout(800);
  const s = bySeq(list);
  ck.eq('ลำดับ seq 1–20 (U=ด่วน N=ปกติ)', pattern(list), 'UUUUNUUUUNUUNNNNNNNN');
  ck.eq('seq ไม่ซ้ำ ต่อเนื่อง 1–20', s.map((r) => Number(r.seq)), Array.from({ length: 20 }, (_, i) => i + 1));
  ck.eq('ปกติเรียงตามเวลารับ', s.filter((r) => r.urgent === 'false').map((r) => r.item), seqNames('n', 10));
  ck.eq('ด่วนเรียงตามเวลารับ', s.filter((r) => r.urgent === 'true').map((r) => r.item), [...[1, 2, 3, 4, 5].map((i) => `u_a${i}.jpg`), ...[1, 2, 3, 4, 5].map((i) => `u_b${i}.jpg`)]);
  const n03 = Number(rowOf(list, 'n_03.jpg')?.seq);
  ck.eq('seq ของ n_03', n03, 13);
  ck.ok('ด่วนทุกรายการ seq < seq ของ n_03', s.filter((r) => r.urgent === 'true').every((r) => Number(r.seq) < n03), 'ทุกรายการ', s.filter((r) => r.urgent === 'true').map((r) => r.seq).join(','));
  const maxRun = Math.max(...(pattern(list).slice(0, 12).match(/U+/g) ?? ['']).map((x) => x.length));
  ck.ok('ด่วนติดกันไม่เกิน 4 ขณะมีปกติรอ', maxRun <= 4, '≤ 4', maxRun);
  await ck.show(page);
  ck.done();
});

test('TC-G4-2 G4 ด่วนอย่างเดียว 5 + 5 → seq 1–10 ด่วนทั้งหมด', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  await setPaused(true);
  const page = await rec.start();
  await login(page, 'staff1');
  ck.eq('ส่งด่วน 5 (a)', (await submit(page, imgs([1, 2, 3, 4, 5].map((i) => `u_a${i}.jpg`)), true)).status, 201);
  ck.eq('ส่งด่วน 5 (b)', (await submit(page, imgs([1, 2, 3, 4, 5].map((i) => `u_b${i}.jpg`)), true)).status, 201);
  await setPaused(false);
  const list = await waitFinal(page, 10);
  await page.waitForTimeout(800);
  ck.eq('ลำดับ seq 1–10', bySeq(list).map((r) => `${r.seq}:${r.item}`), [...[1, 2, 3, 4, 5].map((i) => `u_a${i}.jpg`), ...[1, 2, 3, 4, 5].map((i) => `u_b${i}.jpg`)].map((x, i) => `${i + 1}:${x}`));
  ck.eq('ด่วนทั้งหมด', pattern(list), 'UUUUUUUUUU');
  await ck.show(page);
  ck.done();
});

test('TC-G4-3 G4 ปกติ 2 + ด่วน 3 → ด่วน 1–3 แล้วปกติ 4–5 (FIFO)', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  await setPaused(true);
  const page = await rec.start();
  await login(page, 'staff1');
  ck.eq('ส่งปกติ 2', (await submit(page, imgs(['n_01.jpg', 'n_02.jpg']))).status, 201);
  ck.eq('ส่งด่วน 3', (await submit(page, imgs(['u_a1.jpg', 'u_a2.jpg', 'u_a3.jpg']), true)).status, 201);
  await setPaused(false);
  const list = await waitFinal(page, 5);
  await page.waitForTimeout(800);
  ck.eq('ลำดับ seq 1–5', bySeq(list).map((r) => `${r.seq}:${r.item}`), ['1:u_a1.jpg', '2:u_a2.jpg', '3:u_a3.jpg', '4:n_01.jpg', '5:n_02.jpg']);
  await ck.show(page);
  ck.done();
});

// ---------- G5 ----------
const G5_FILES = ['r11_w2_p1_fail2.jpg', 'poison_x.jpg', 'r11_w1_p1.jpg'];

test('TC-G5-1 G5 fail2 ล้ม 2 ครั้ง ครั้งที่ 3 สำเร็จ · รายการอื่นได้ผลครบ', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  const tSend = Date.now();
  const r = await submit(page, imgs(G5_FILES));
  ck.eq('POST /api/batches', r.status, 201);
  await page.goto('/results');
  // เฝ้าดู data-seq ของ fail2 ทุกรอบรีเฟรชจนได้สถานะสุดท้ายครบ (seq ต้องมีค่าเดียว)
  const seen = new Set<string>();
  const t0 = Date.now();
  let list: Row[] = [];
  while (Date.now() - t0 < 60_000) {
    list = await rows(page);
    const f = rowOf(list, 'r11_w2_p1_fail2.jpg');
    if (f?.seq) seen.add(f.seq);
    if (list.length >= 3 && list.every((x) => ['OK', 'WARN', 'ALERT', 'INVALID', 'ERROR'].includes(x.status))) break;
    await sleep(150);
  }
  await page.waitForTimeout(800);
  const f2 = rowOf(list, 'r11_w2_p1_fail2.jpg') ?? {};
  const ok = rowOf(list, 'r11_w1_p1.jpg') ?? {};
  ck.eq('fail2: data-status', f2.status, 'WARN');
  ck.eq('fail2: data-attempts', f2.attempts, '3');
  ck.eq('fail2: rbc/wbc/plt', `${f2.rbc}/${f2.wbc}/${f2.plt}`, '11/2/1');
  ck.ok('fail2: data-seq มีค่าเดียวตลอดการลองซ้ำ', seen.size === 1, '1 ค่า', [...seen]);
  ck.eq('r11_w1_p1: data-status', ok.status, 'OK');
  ck.eq('r11_w1_p1: data-attempts', ok.attempts, '1');
  const staff = await apiLogin('staff1');
  const it = (await apiResults(staff)).find((i) => i.filename === 'r11_w2_p1_fail2.jpg');
  await staff.dispose();
  ck.note('เวลาเริ่มส่ง → fail2 สถานะสุดท้าย (ms · ไม่ใช้ตัดสิน · PR-7)', `${new Date(tSend).toISOString()} → ${it?.finishedAt} · ${it?.finishedAt ? Date.parse(it.finishedAt) - tSend : '?'} ms`);
  ck.note('ข้อจำกัด L-2', 'ไม่ได้วัด timeout 59/60/61 วินาที (OPEN-1)');
  await ck.show(page);
  ck.done();
});

test('TC-G5-2 G5 poison ล้ม 3 ครั้ง → ERROR · ไม่มีครั้งที่ 4 · แก้ผลไม่ได้', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const staff = await apiLogin('staff1');
  await apiSubmit(staff, imgs(G5_FILES));
  const page = await rec.start();
  await login(page, 'staff1');
  await page.goto('/results');
  await page.locator('[data-testid=result-row][data-item="poison_x.jpg"][data-status="ERROR"]').waitFor({ timeout: 60_000 });
  const id = (await apiResults(staff)).find((i) => i.filename === 'poison_x.jpg')?.id; // P-ID ก่อนสลับบัญชี
  ck.eq('poison: data-status', await page.locator('[data-item="poison_x.jpg"]').getAttribute('data-status'), 'ERROR');
  ck.eq('poison: data-attempts', await page.locator('[data-item="poison_x.jpg"]').getAttribute('data-attempts'), '3');
  await page.waitForTimeout(5000); // เฝ้าดูต่อ 5 วินาที
  ck.eq('หลังเฝ้าดู 5 วินาที data-attempts (ไม่เพิ่มเป็น 4)', await page.locator('[data-item="poison_x.jpg"]').getAttribute('data-attempts'), '3');
  ck.eq('หลังเฝ้าดู 5 วินาที API attempts', (await apiResults(staff)).find((i) => i.id === id)?.attempts, 3);
  await staff.dispose();
  await login(page, 'reviewer1');
  await page.goto('/results');
  await page.locator('[data-testid=result-row][data-item="poison_x.jpg"]').waitFor();
  await page.waitForTimeout(800);
  ck.eq('reviewer: override-open ในแถว ERROR', await page.locator('[data-testid=result-row][data-item="poison_x.jpg"] [data-testid=override-open]').count(), 0);
  const rv = await apiLogin('reviewer1');
  const o = await apiOverride(rv, id!, 'WARN', 'blurry-0010');
  ck.ok('POST /api/items/:id/override แถว ERROR → 4xx', o.status >= 400 && o.status < 500, '4xx', `${o.status} ${o.text.slice(0, 80)}`);
  const after = (await apiResults(rv)).find((i) => i.id === id);
  await rv.dispose();
  ck.eq('สถานะยัง ERROR', after?.status, 'ERROR');
  await page.reload();
  await page.waitForTimeout(1000);
  await ck.show(page);
  ck.done();
});

test('TC-G5-3 G5 ส่ง poison ใหม่หลัง ERROR → รับ · เป็นรายการใหม่', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  ck.eq('ส่งครั้งแรก', (await submit(page, [img('poison_x.jpg')])).status, 201);
  await page.goto('/results');
  await page.locator('[data-testid=result-row][data-item="poison_x.jpg"][data-status="ERROR"]').waitFor({ timeout: 60_000 });
  const first = (await rows(page))[0];
  const r2 = await submit(page, [img('poison_x.jpg')]);
  ck.eq('ส่งใหม่ (เคย ERROR) → HTTP', r2.status, 201);
  const list = await waitFinal(page, 2);
  await page.waitForTimeout(800);
  ck.eq('จำนวน result-row', list.length, 2);
  const old = list.find((x) => x.id === first.id) ?? {};
  const neu = list.find((x) => x.id !== first.id) ?? {};
  ck.eq('แถวเดิม: สถานะ/attempts', `${old.status}/${old.attempts}`, 'ERROR/3');
  ck.ok('แถวใหม่ data-id ต่างจากเดิม', !!neu.id && neu.id !== old.id, 'ต่างกัน', `${old.id} → ${neu.id}`);
  ck.ok('แถวใหม่ attempts ≤ 3', Number(neu.attempts) >= 1 && Number(neu.attempts) <= 3, '1–3', neu.attempts);
  await ck.show(page);
  ck.done();
});

void waitFinalApi;
