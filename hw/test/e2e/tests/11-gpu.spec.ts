import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { test, type Checker } from './support/fixture';
import { RESULTS_DIR, STUDENT_TAG } from './support/env';

/**
 * TC-GPU-1…4 · ตรวจไฟล์ผลจากเครื่อง GPU ใน RESULTS_DIR (ค่าเริ่ม ../results ของ app/)
 * ห้าม test.skip (PR-1): ไม่มีไฟล์ → TC รันจริงแล้วไม่ผ่านด้วยสถานะ "รอตรวจ-GPU" พร้อมรายชื่อไฟล์ที่ขาด
 * ตัวอ่านลอง <ชื่อ> แล้ว <ชื่อ>.gz
 */
function readMaybeGz(rel: string): string | null {
  const p = path.join(RESULTS_DIR, rel);
  if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
  if (fs.existsSync(p + '.gz')) return zlib.gunzipSync(fs.readFileSync(p + '.gz')).toString('utf8');
  return null;
}
function need(ck: Checker, files: string[]): Record<string, string> | null {
  const got: Record<string, string> = {};
  const missing: string[] = [];
  for (const f of files) {
    const t = readMaybeGz(f);
    if (t === null) missing.push(f);
    else got[f] = t;
  }
  for (const f of files) ck.ok(`ไฟล์ ${f} (หรือ .gz)`, !missing.includes(f), 'มี', missing.includes(f) ? 'ขาด' : 'มี');
  if (missing.length) {
    ck.note('สถานะ', `รอตรวจ-GPU · RESULTS_DIR=${RESULTS_DIR} (${fs.existsSync(RESULTS_DIR) ? 'มีโฟลเดอร์' : 'ไม่มีโฟลเดอร์'}) · ขาด ${missing.length}/${files.length} ไฟล์ · ยอดจริง: มี ${files.length - missing.length} ไฟล์`);
    return null;
  }
  return got;
}
const csv = (t: string) => t.trim().split(/\r?\n/).map((l) => l.split(','));
const jsonl = (t: string) => t.trim().split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
const verdict = (ok: boolean | null) => (ok === null ? 'รอตรวจ-GPU (ไม่ผ่าน · ไม่มีไฟล์ผล)' : undefined);

async function finish(rec: { ck: Checker; start(): Promise<import('@playwright/test').Page> }, pending: boolean) {
  const page = await rec.start();
  await rec.ck.show(page, { hold: 3000, verdict: pending ? verdict(null) : undefined });
  rec.ck.done();
}

test('TC-GPU-1 ล็อกการเทรน (train-config · train-log · val-log · model-card)', async ({ rec }) => {
  const { ck } = rec;
  const f = need(ck, ['train/train-config.json', 'train/train-log.csv', 'train/val-log.csv', 'train/model-card.json']);
  if (f) {
    const cfg = JSON.parse(f['train/train-config.json']);
    ck.eq('seed', cfg.seed, 1785110214);
    ck.ok('base_model มี yolo11s', String(cfg.base_model ?? '').includes('yolo11s'), 'yolo11s', cfg.base_model);
    ck.ok('epochs ≥ 10', Number(cfg.epochs) >= 10, '≥ 10', cfg.epochs);
    const tr = csv(f['train/train-log.csv']);
    ck.eq('หัว train-log.csv', tr[0].join(','), 'tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb');
    const steps = tr.slice(1).map((r) => Number(r[2]));
    ck.ok('step เพิ่มทีละ 1', steps.every((s, i) => i === 0 || s === steps[i - 1] + 1), 'ทีละ 1', `${steps[0]}…${steps[steps.length - 1]}`);
    const va = csv(f['train/val-log.csv']);
    ck.eq('หัว val-log.csv', va[0].join(','), 'tag,ts_utc,epoch,step,val_loss,val_metric');
    ck.ok('val-log ≥ 10 แถว epoch', va.length - 1 >= 10, '≥ 10', va.length - 1);
    ck.ok(`ทุกแถว tag = ${STUDENT_TAG}`, [...tr.slice(1), ...va.slice(1)].every((r) => r[0] === STUDENT_TAG), STUDENT_TAG, 'ตรวจทุกแถว');
    ck.ok('model-card.json มี baseline.pt', f['train/model-card.json'].includes('baseline.pt'), 'baseline.pt', 'model-card.json');
    const sec = (Date.parse(tr[tr.length - 1][1]) - Date.parse(tr[1][1])) / 1000;
    ck.ok('เวลา train ≤ 3,600 s (NFR-10)', sec <= 3600, '≤ 3600', sec);
  }
  await finish(rec, !f);
});

test('TC-GPU-2 บริการโมเดลและพอร์ต (serving/nginx.conf · nginx_access.log)', async ({ rec }) => {
  const { ck } = rec;
  const f = need(ck, ['serving/nginx.conf', 'serving/nginx_access.log']);
  if (f) {
    const ok = (a: string) => /^127\.0\.0\.1:(810[1-4]|820[1-4])$/.test(a.trim());
    const ups = [...f['serving/nginx.conf'].matchAll(/^\s*server\s+([^\s;{]+)[^;{]*;/gm) /* host fix: นับเฉพาะ directive `server addr;` ไม่นับบล็อก `server {` */].map((m) => m[1]);
    ck.ok('upstream มีเฉพาะ 127.0.0.1:8101–8104 / 8201–8204', ups.length > 0 && ups.every(ok), 'เฉพาะชุดพอร์ต', ups);
    const lines = f['serving/nginx_access.log'].trim().split('\n').map((l) => l.split('|'));
    const bad = lines.filter((x) => !String(x[2] ?? '').split(',').every((a) => ok(a) || a.trim() === '-'));
    ck.eq('ทุกบรรทัดล็อก $upstream_addr เป็น 127.0.0.1 ในชุดพอร์ต (บรรทัดผิด)', bad.length, 0);
  }
  await finish(rec, !f);
});

test('TC-GPU-3 ไฟล์ predictions (ลับ 2 ไฟล์ · validation · manifest · request_id)', async ({ rec }) => {
  const { ck } = rec;
  const f = need(ck, ['quality/predictions.jsonl', 'quality/baseline_predictions.jsonl', 'quality/manifest.csv', 'train/val_predictions.jsonl', 'train/split.json', 'serving/nginx_access.log']);
  if (f) {
    const ids = csv(f['quality/manifest.csv']).slice(1).map((r) => r[0]);
    const reqIds = new Set(f['serving/nginx_access.log'].split('\n').map((l) => l.split('|')[0]));
    const recount = (p: any) => {
      const th = p.raw?.conf_threshold ?? 0.25;
      const c = { rbc: 0, wbc: 0, plt: 0 } as Record<string, number>;
      for (const b of p.raw?.boxes ?? []) if (b.conf >= th) c[b.cls === 'RBC' ? 'rbc' : b.cls === 'WBC' ? 'wbc' : 'plt']++;
      return c;
    };
    for (const name of ['quality/predictions.jsonl', 'quality/baseline_predictions.jsonl']) {
      const rows = jsonl(f[name]);
      const got = rows.map((r) => r.id);
      ck.eq(`${name}: id ไม่ซ้ำ ตรง manifest (${ids.length})`, [...new Set(got)].sort(), [...ids].sort());
      const okRows = rows.filter((r) => r.status === 200 && !r.error);
      ck.eq(`${name}: answer คำนวณซ้ำจาก raw.boxes ตรง (แถวที่ไม่ตรง)`, okRows.filter((r) => JSON.stringify(recount(r)) !== JSON.stringify({ rbc: r.answer?.rbc, wbc: r.answer?.wbc, plt: r.answer?.plt })).length, 0);
      ck.eq(`${name}: แถว error มี error และ answer=null (แถวผิด)`, rows.filter((r) => r.status !== 200 && !(r.error && r.answer === null)).length, 0);
      ck.eq(`${name}: request_id อยู่ใน nginx_access.log (ไม่พบ)`, rows.filter((r) => !reqIds.has(r.request_id)).length, 0);
      const ts = rows.map((r) => Date.parse(r.t_send));
      ck.ok(`${name}: เรียงตามเวลาส่ง`, ts.every((t, i) => i === 0 || t >= ts[i - 1]), 'ไม่ลดลง', 'ตรวจ t_send');
    }
    const split = JSON.parse(f['train/split.json']);
    const valIds: string[] = (split.val ?? split.validation ?? []).map((x: any) => (typeof x === 'string' ? x : x.id)); // host fix: README-hw §รูปแบบไฟล์ผล split.json = [{id, sha256}]
    const vp = jsonl(f['train/val_predictions.jsonl']);
    for (const m of ['trained', 'baseline']) {
      const ids2 = new Set(vp.filter((r) => r.model === m).map((r) => r.id));
      ck.eq(`validation ${m}: id ครบตาม split.val (${valIds.length})`, ids2.size === valIds.length && valIds.every((i) => ids2.has(i)), true);
    }
    ck.ok('validation มี truth ทุกแถว', vp.every((r) => r.truth), 'มี truth', vp.filter((r) => !r.truth).length);
    ck.note('NFR-03/04', 'ไม่มีเฉลยลับ → ตรวจ schema/จำนวนได้ แต่ไม่ตัดสินคะแนน');
  }
  await finish(rec, !f);
});

test('TC-GPU-4 loadgen และ summary (นิยาม hw_checker)', async ({ rec }) => {
  const { ck } = rec;
  const f = need(ck, ['serving/loadgen_raw.jsonl', 'serving/summary.json']);
  if (f) {
    const raw = jsonl(f['serving/loadgen_raw.jsonl']);
    const summary = JSON.parse(f['serving/summary.json']);
    const configs = [...new Set(raw.map((r) => r.config))];
    ck.ok('config ครบ c1 c2 c3 failover', ['c1', 'c2', 'c3', 'failover'].every((c) => configs.includes(c)), 'c1,c2,c3,failover', configs);
    const sec = (v: any) => (typeof v === 'number' ? v : Date.parse(v) / 1000); // host fix: เวลาใน loadgen_raw เป็น UTC ISO string
    const p95 = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.ceil(0.95 * s.length) - 1] : null; };
    for (const c of ['c1', 'c2', 'c3']) {
      const rs = raw.filter((r) => r.config === c);
      const stages = [...new Set(rs.map((r) => r.users ?? r.n ?? r.stage))];
      let cap = 0;
      for (const n of stages) {
        const st = rs.filter((r) => (r.users ?? r.n ?? r.stage) === n);
        const run = Math.min(...st.map((r) => r.run ?? 1));
        const s1 = st.filter((r) => (r.run ?? 1) === run);
        const t0 = Math.min(...s1.map((r) => sec(r.level_start ?? r.stage_start ?? r.t_stage ?? r.t_start)));
        const cnt = s1.filter((r) => sec(r.t_start) >= t0 + 10 && sec(r.t_start) < t0 + 70);
        const okR = cnt.filter((r) => r.status === 200 && !r.error);
        const er = cnt.length ? ((cnt.length - okR.length) / cnt.length) * 100 : 100;
        const p = p95(okR.map((r) => Math.round((sec(r.t_end) - sec(r.t_start)) * 1000)));
        if (p !== null && p <= 500 && er < 1) cap = Math.max(cap, Number(n));
      }
      const rep = summary?.[c]?.capacity ?? summary?.capacity?.[c];
      ck.eq(`${c}: ความจุ (คำนวณ = summary)`, rep, cap);
    }
    ck.eq('failover.errors_40_90', summary?.failover?.errors_40_90, 0);
    ck.note('ข้อจำกัด', 'ชื่อช่องของ loadgen_raw ตาม README-hw · ตรวจได้เมื่อมีไฟล์จริง');
  }
  await finish(rec, !f);
});
