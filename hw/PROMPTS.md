# PROMPTS

พรอมต์ทุกขั้นที่ใช้จริง (เรียงตามรหัสขั้น A1 → E3)

เครื่องมือ: Claude Code (Claude Opus 5.5) · ทำงานใน repository นี้ · ไฟล์อ้างอิงที่ให้ AI อ่าน: `05_Final_Homework/README.md` (โจทย์กลาง) · `05_Final_Homework/problems/09_bloodcount.md` (ไฟล์โจทย์) · `05_Final_Homework/example/A_sitefleet/docs/` (รูปแบบเอกสารตัวอย่าง)

## ระยะ A · Requirement และ Design (2026-12-18)

### A0 · พรอมต์เริ่มระยะ

```text
start phase a
```

(ต่อจากแผนที่ตกลงไว้ก่อนหน้า: ทำ Phase A ของ BloodCount ก่อน แล้ว InvoiceFlow · ตรวจทุกค่าขอบกับไฟล์โจทย์ · ใช้ example/A_sitefleet/docs เป็นแม่แบบรูปแบบ · เก็บพรอมต์ใน hw/PROMPTS.md)

### A1 · User Story

```text
อ่านบทสัมภาษณ์ลูกค้าหัวข้อ 1.1 ของ problems/09_bloodcount.md แล้วเขียน hw/docs/USER-STORIES.md
- อย่างน้อย 15 เรื่อง (ตั้งเป้า 18+) ทุกเรื่องมี Must / Should / Could
- ผู้ใช้ในเรื่องต้องเป็น 1 ใน 3 บทบาทของโจทย์เท่านั้น: ผู้ส่งงาน · ผู้ตรวจทาน · ผู้ดูแลระบบ
- ทุกเรื่องอ้างบทพูดจริงพร้อมเลขบรรทัดของไฟล์โจทย์ และมีเกณฑ์ยอมรับที่เป็นตัวเลขตรงกับโจทย์
- ระบุสิ่งที่อยู่นอกขอบเขตตามบทสัมภาษณ์
```

### A2 · Requirement

```text
เขียน hw/docs/REQUIREMENTS.md จาก USER-STORIES.md โจทย์กลาง และไฟล์โจทย์
- FR ครอบคลุมเว็บ · Outbox · Dispatcher · mock · NGINX · สคริปต์เทรน/serve/eval/loadgen
- BR ครบ 16 ข้อ: G1–G12 และ R1–R4 · กติกาที่มีตัวเลขทุกข้อมีค่าขอบ 3 จุด (ต่ำกว่า · เท่ากับ · สูงกว่า) ตรงกับตารางค่าขอบของโจทย์
- NFR ≥ 6 ข้อ มี SLO (p95 ≤ 500 ms · error < 1%) และเกณฑ์คุณภาพ (status_agreement ≥ 70.0 · ดีกว่า Baseline ≥ 5.0) ตัวเลขเดียวกับไฟล์โจทย์
- ตาราง User Story → Requirement ที่ทุกเรื่อง Must มี Requirement ≥ 1 ข้อ
- คำนวณตัวอย่างค่าขอบของ G9/G10 ด้วยสคริปต์ ไม่คิดในหัว
```

### A3 · Design

```text
เขียน hw/docs/DESIGN.md
- Mermaid 4 ภาพ (Architecture · ER · Sequence · State) ที่ GitHub แสดงผลได้ (ทดสอบ parse ก่อน commit)
- API contract Dispatcher ↔ NGINX ↔ upstream: request/response/error · header X-Request-Id · X-Upstream · NGINX config รูปแบบล็อก hw ของ hw-41a-ycbr98 โดยไม่มี key จริง
- การออกแบบ Outbox / Dispatcher ของ G3 · G4 · G5 · G6 แบบที่ลงมือเขียนโค้ดได้ (SQL · การล็อก · ลำดับ data-seq · การลองซ้ำ)
- ข้อกำหนดของเว็บเพื่อการตรวจครบ 5 ส่วน (การเปิดระบบ · บัญชี · mock + test API · data-testid · V1–V17)
- fail2 ต้องทำงานถูกแม้คำขอลองซ้ำไปตก mock คนละตัว
```

### A4 · Test Data และ BUG_MODE

```text
เขียน hw/docs/TEST-DATA.md: ข้อมูลของค่าขอบทุกจุดของ R1–R4 · G7 · ค่าตั้งต้นของ mock และกติกากลาง G1–G12 (รวมชุดข้อมูลรายงานที่ได้ 69.9 · 70.0 · 70.1)
ใส่ ORDER 10 รายการแรกของชุดวัดผลลับ (คำนวณจาก manifest.csv บนเครื่องเรา) และ SEED
เขียน hw/docs/BUGS-SECRET.md: BUG_MODE=1 ทำให้ผิด 3 กติกาที่ค่าขอบ (R1 เส้น wbc 3 · R3 เส้น rbc 5 · G3 เส้น 5)
ตรวจด้วยสคริปต์ว่า BUG_MODE=0 ผ่านตารางค่าขอบทั้งหมด และ BUG_MODE=1 ผิดเฉพาะจุดที่ตั้งใจ
```

## ระยะ B · Planning และ Build

### B1 · blocks.json

```text
แตกงานสร้างระบบตาม hw/docs/DESIGN.md เป็น 12 บล็อกใน hw/plan/blocks.json ตามรูปแบบของสกิล dag-planner
- ใช้ ≥ 4 สกิล (cyolo · image · yolo · review) · มีบล็อก review ≥ 1 (งานเสี่ยง: rules · dispatcher · train script ให้ค่ายหนึ่งทำ อีกค่ายตรวจ)
- depends_on เฉพาะที่ต้องรอไฟล์จริง · บล็อกสุดท้าย exclusive รวมระบบและทดสอบ V1–V17
- done ของทุกบล็อกต้องตรวจได้ (อ้างหัวข้อใน DESIGN / TEST-DATA / BUGS-SECRET)
- ระบุไฟล์ทั้งหมดที่แต่ละบล็อกเป็นเจ้าของ ไม่ทับกัน ครอบคลุมโครงโค้ดใน DESIGN §8
```

### B2 · PLAN · DAG · Gantt · What-if

```text
รัน dagplan.py dag bloodcount แล้ว plan bloodcount --accounts ด้วยบัญชีที่พร้อมจริงจาก team.py check
บอกบล็อกที่เสี่ยงที่สุดพร้อมเหตุผลอ้างสายวิกฤตและผลต่อคะแนน
What-if: รัน plan ซ้ำโดยตั้งโควตาของบัญชีหนึ่งเป็น 0 / 15% แล้วเทียบจำนวนบล็อกที่แจกได้และเวลา · เขียนแผนรับมือ
```

### B3 · รันทีมจริง และรายงาน

```text
dagplan.py export bloodcount → patchgraph.py bloodcount (แก้บรรทัด "เขียนเฉพาะ <output>" ให้ชี้รายการไฟล์ของบล็อก) → dagplan.py run bloodcount --detach
เฝ้า team.py status · บล็อกที่ล้มเพราะโควตาให้ team.py run graph.json --resume <run_id> หลังโควตารีเซ็ต
จบแล้ว dagplan.py report bloodcount · คัดลอก app/ · โฟลเดอร์ run ของ agent-team · REPORT.md · gantt-actual.png
ตรวจซ้ำบนเครื่อง host: cp .env.example .env && docker compose up -d --build แล้ว scripts/smoke.py
เขียนใน REPORT.md: บล็อกที่เบี่ยงจากแผนมากที่สุดและสาเหตุ · ประวัติทุก run ที่รันจริง
```

## ระยะ M · Model Training (บนเครื่องเช่า Vast.ai 66490080)

### M1 · setup

```text
เช่า 2 GPU ราคาต่ำกว่า $1/ชม. (เครือข่ายแรง · ประเทศเดียวกัน) · bootstrap: ตรวจ sha256 ของ recorder.py แล้วเปิด recorder ก่อนเริ่มงาน (token ผ่าน stdin เท่านั้น)
คลาย hidden_eval ตรวจ sha256 กับ manifest · pip install ai/train/requirements.txt · train.py --prepare-only → split.json · DATA-CARD.md
เปิด dashboard บนเครื่องเช่า + capture.py บนเครื่องเราจับ timelapse ทุก 20 วินาที
```

### M2 · train

```text
PHASE=train · python3 ai/train/train.py --epochs 60 (จำกัด 52 นาทีในสคริปต์ ต่ำกว่า 60 นาที) · ทุก step ลง train-log.csv · ทุก epoch ลง val-log.csv
ถ้ารอบแรกล้ม ให้อ่าน traceback แก้ที่ต้นเหตุ เก็บ log ของรอบที่ล้มแยกไว้ แล้วเทรนใหม่ในช่วง train เดิม
```

### M3 · eval บน validation

```text
PHASE=eval · เปิดระบบแบบที่ 3 หลัง NGINX (2 GPU × 4 process) · NONCE=… python3 ai/eval/eval.py val (ทั้ง baseline และ trained ผ่าน NGINX) → val_predictions.jsonl · val_scores.json
```

### M4 · COMPARE.md

```text
เขียน COMPARE.md: ตาราง status_agreement · WAPE · acc_wbc ของ Baseline และโมเดลที่เทรน (คำนวณซ้ำจาก val_predictions.jsonl ได้)
วิเคราะห์ภาพที่ผิดบน validation ตามสาเหตุ · เปิดภาพชุดลับทั้งหมดดูด้วยตา วาดกรอบที่โมเดลตอบทับ แล้วระบุ id ที่เห็นว่าโมเดลตอบผิด ≤ 10 พร้อมสาเหตุและความมั่นใจ
บอกว่า overfit หรือไม่ โดยอ้างตัวเลขจาก train-log.csv และ val-log.csv
```

## ระยะ C · Deploy และวัดผลบน GPU จริง

### C1 · E2E

```text
PHASE=serve · ssh tunnel 18080 → NGINX :8080 · เว็บบนเครื่องเรา AI_MODE=gpu VAST_INSTANCE_ID=66490080 · scene.mjs e2e: staff1 ส่ง 10 รายการแรกของ ORDER ทาง /submit → /results ครบ → admin1 เปิด /telemetry → gpu-e2e.gif
ตรวจทุก request_id ใน nginx_access.log แล้วเขียน results/deploy/E2E.md
```

### C2 · คุณภาพบนชุดวัดผลลับ

```text
PHASE=eval · eval.py hidden --model baseline แล้ว --model trained ผ่าน NGINX → results/quality/baseline_predictions.jsonl · predictions.jsonl
```

### C3 · ความจุ 3 แบบ

```text
PHASE=load · c1 = run_group.sh 0 1 1 + nginx_c1.conf · c2 = run_group.sh 0 1 32 + nginx_c2.conf · c3 = 2 กลุ่ม × 4 process + nginx_gpu.conf
loadgen.py --config cX ทีละแบบ · ระหว่าง c3 ให้ feeder.mjs ส่งงานผ่านเว็บ และ scene.mjs telemetry อัด gpu-load.gif
```

### C4 · Failover

```text
PHASE=failover · failover.py (N_f = floor(ความจุ c3 × 0.5) · หยุดกลุ่ม GPU1 ที่วินาที 30 · เริ่มใหม่หลัง 90) · feeder + telemetry ช่วงวินาที ~24–44 → gpu-failover.gif · summary.py
ถ้าไม่ผ่าน: หาสาเหตุจาก loadgen_raw.jsonl + nginx_error.log แก้ config แล้วรันซ้ำด้วย --force เก็บผลรอบเดิมไว้
```

### C5 · SERVING.md

```text
เขียน SERVING.md: ความจุ 3 แบบ · c2÷c1 · c3÷c2 · ค่าที่ตั้งจริง · คอขวดอ้างตัวเลขจาก summary.json และ GPU util จาก heartbeat · ผล failover ทั้ง 2 รอบ
```

## ระยะ D · Verification (โหมดจำลอง · agent-team run `bloodcount-d-20261218-063527`)

ทุกบล็อกทำแบบ black-box: อ่านเฉพาะ `ref/` (README-hw · problem · DESIGN · REQUIREMENTS · TEST-DATA · **ไม่มี** `BUGS-SECRET.md`) ห้ามเปิดซอร์ส `web/` · ระบบทดสอบรันด้วย `docker compose -p bcd -f docker-compose.yml -f test/compose.d.yml` (พอร์ต 3431) · ล็อกของทีมอยู่ที่ [`agent-team/phase-d/`](agent-team/phase-d/)

### D1 · Charter และสำรวจ (D01 · yolo1 · Claude)

```text
เขียน test/CHARTERS.md ≥ 4 ใบ (เป้าหมาย · ขอบเขต · ความเสี่ยง · เวลา) แล้วสำรวจเว็บจริงด้วย playwright-cli ทีละ Charter
บันทึก test/EXPLORATION.md: ทุกสิ่งที่พบเขียน "ผลที่คาด" ก่อน "ผลที่พบ" · หลักฐานภาพ/ล็อกใน test/evidence/exploration/
```

### D2 · Test Plan (D02 · yolo1 · Claude)

```text
เขียน test/TEST-PLAN.md ≥ 30 TC (รหัส TC-…) · TC ขั้นต่ำของ problem.md หัวข้อ 9 ครบ · ค่าขอบ 3 จุดของทุกกติกาที่มีตัวเลข
ตาราง Traceability FR/BR → TC ครบทุกข้อ · Entry / Suspension / Exit Criteria เป็นตัวเลข
```

### D3 · ตรวจไขว้ต่างค่าย (D03 · cyolo1 · Codex)

```text
อ่าน TEST-PLAN.md เทียบ ref/ · ห้ามแก้แผนเอง · เขียน test/PLAN-REVIEW.md: หัวไฟล์ระบุผู้เขียน = yolo1 (Claude Code CLI) ผู้ตรวจ = cyolo1 (Codex CLI)
ตารางข้อค้นพบ PR-1.. ความรุนแรง สูง/กลาง/ต่ำ · ข้อเสนอแก้ · คอลัมน์ 'ผลการแก้' เว้นให้ D04
```

### D3b · แก้ตามผลตรวจ (D04 · yolo1 · Claude)

```text
แก้ TEST-PLAN.md ทุกข้อรุนแรงสูง (และกลางที่ทำได้) แล้วกรอก 'ผลการแก้' ใน PLAN-REVIEW.md ทุกแถว
```

### D4 · Playwright ทุก TC + GIF (D05 · yolo1 · Claude)

```text
เขียน test/e2e/ (Playwright) ให้ชื่อ test ขึ้นต้นด้วยรหัส TC ครบทุกข้อในแผน · ห้าม test.skip · บันทึกวิดีโอแล้วแปลงเป็น evidence/gif/TC-*.gif (10 fps · 960 px · ≤ 20 s · ≤ 3 MB)
รันรอบเก็บผลหลัก BUG_MODE=0 · เขียน test/TEST-REPORT.md ผลรายข้อ + จัดสาเหตุข้อที่ไม่ผ่าน เว็บผิด/แผนผิด/สคริปต์ผิด
```

โฮสต์ (หลังทีมจบ): นำ `results/` จริงจากระยะ M/C มาวางเป็น `RESULTS_DIR` แล้วรัน `npx playwright test -g "TC-GPU"` · รอบแรกไม่ผ่าน 3 ข้อเพราะสคริปต์ตีความรูปแบบไฟล์ผลผิด → แก้ `11-gpu.spec.ts` ตาม README-hw §รูปแบบของไฟล์ผล → 4/4 ผ่าน (รวม 100/100) · บันทึกใน TEST-REPORT §รอบเติม TC-GPU

### D5 · ล่าบั๊ก BUG_MODE=1 (D06 · yolo1 · Claude)

```text
เปิด BUG_MODE=1 แล้วรันชุดทดสอบเดิมทั้งหมดโดยไม่แก้สคริปต์ · ห้ามเปิดหรือค้น BUGS-SECRET.md · ห้ามอ่านซอร์ส
เทียบผลกับรอบ BUG_MODE=0 → TC ที่ผ่านใน 0 แต่ไม่ผ่านใน 1 · สรุปใน test/BUG-HUNT.md ว่าจับได้กี่ข้อจาก 3 พร้อมรหัส TC · ผลดิบใน test/evidence/bughunt/ · คืน .env เป็น BUG_MODE=0
```

ผล: จับได้ **3/3** (R1 · R3 · G3) · ผู้เขียนบั๊ก (ระยะ A) ตรวจเทียบกับ `docs/BUGS-SECRET.md` หลังทีมจบแล้วเท่านั้น ตรงทั้ง 3 ข้อ
