# REPORT · bloodcount

**run:** `bloodcount-20261218-023119` · `/root/ai-accounts/.agent-team/bloodcount-20261218-023119` · โจทย์: สร้างระบบ BloodCount (โจทย์ 9 · แทร็ก A · ป้ายเครื่อง hw-41a-ycbr98) ตาม ref/docs/DESIGN.md: เว็บ Next.js พอร์ต 3430 + PostgreSQL Outbox + Dispatcher + โหมดจำลอง (nginx least_conn + mock-ai-0/1) ที่ผ่าน V1–V17 · ชุด AI บนเครื่องเช่า 2 GPU: เทรน YOLO11s 3 คลาส (rbc/wbc/plt) ≤ 60 นาที พร้อม baseline.pt ที่ epoch 3 · FastAPI micro-batching พอร์ต 8101–8104/8201–8204 หลัง NGINX · eval/loadgen/failover · dashboard สดสำหรับ timelapse

## ตารางบล็อก (แผน vs จริง)

| บล็อก | สกิล | บัญชีแผน | บัญชีจริง | นาทีแผน | นาทีจริง | tokens (ไม่รวม cache read) | ครั้ง | สถานะ | ไฟล์ผล |
|---|---|---|---|---|---|---|---|---|---|
| **B01** | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 7.50 | 3.48 | 22,963 | 1 | ok | ✅ docker-compose.yml |
| B02 | 🖼️ image | cyolo1(ทำ) | cyolo1(ทำ) | 7.50 | 0.72 | 11,253 | 1 | ok | ✅ web/public/logo.png |
| **B03** | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 12.50 | 8.65 | 135,220 | 1 | ok | ✅ web/lib/db.ts |
| B04 | 🔍 review | yolo1(ทำ), cyolo1(ตรวจ) | yolo1(ทำ), cyolo1(ตรวจ) | 18.12 | 4.18 | 103,849 | 2 | ok | ✅ web/lib/rules.ts |
| **B05** | 🔍 review | yolo1(ทำ), cyolo1(ตรวจ) | yolo1(ทำ), cyolo1(ตรวจ) | 36.25 | 12.95 | 662,320 | 5 | ok | ✅ web/lib/dispatcher.ts |
| B06 | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 7.50 | 2.15 | 21,864 | 1 | ok | ✅ mock-ai/main.py |
| **B07** | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 25.00 | 10.77 | 225,786 | 1 | ok | ✅ web/app/results/page.tsx |
| B08 | 🔍 review | cyolo1(ทำ), yolo1(ตรวจ) | cyolo1(ทำ), yolo1(ตรวจ) | 22.50 | 13.70 | 214,262 | 2 | ok | ✅ ai/train/train.py |
| B09 | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 18.75 | 6.17 | 57,952 | 1 | ok | ✅ ai/serve/app.py |
| B10 | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 12.50 | 21.60 | 18,510 | 1 | ok | ✅ ai/loadgen/loadgen.py |
| B11 | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 7.50 | 3.77 | 37,055 | 2 | ok | ✅ dashboard/capture.py |
| **B12** | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 12.50 | 12.55 | 147,072 | 1 | ok | ✅ TEST.md |

- tokens รวมของบล็อก **1,658,106** = ผลรวมจาก ledger ของ run (19 การเรียก) **1,658,106** ✅ ตรงกัน
- การเรียกที่ไม่ใช่บล็อก (ตรวจความพร้อม ฯลฯ): 0 ครั้ง · 0 tokens (ไม่นับในตาราง)
- เวลารวม: แผน 99.4 นาที · จริง 79.7 นาที
- บล็อกเสร็จ 12/12

## ภาพ

![Gantt จริง](gantt-actual.png)

![แผน vs จริง](compare.png)

## ความต่างระหว่างแผนกับของจริง

- บัญชีจริงตรงกับแผนทุกบล็อก
- (export ส่งเป็นฝั่ง yolo/cyolo ไม่ผูกบัญชี เพื่อให้ failover ของ agent-team ทำงาน → agent-team เลือกบัญชีในฝั่งเองตามโหลด/โควตา ดู references/run.md)
- event worker_switch: B11 cyolo1→ cyolo1 ล้มเพราะ limit

## ตัวปรับเวลา k (calib.json)

`/root/ai-accounts/plans/calib.json`: {"cyolo": 0.3774, "image": 0.0956, "yolo": 0.8571, "review": 0.4011}

k = นาทีจริง ÷ นาทีแผน (ก่อนคูณ k) แยกตามสกิล · `plan` ครั้งถัดไปคูณเวลาแต่ละบล็อกด้วย k ของสกิลนั้น

---

## บล็อกที่เบี่ยงจากแผนมากที่สุด

| อันดับ | บล็อก | แผน | จริง | ต่าง | สาเหตุ |
|---|---|---|---|---|---|
| 1 (เวลา) | **B10** eval/loadgen/summary/failover | 12.5 นาที | **21.6 นาที** | **+73%** (บล็อกเดียวที่เกินแผน) | agent สร้างชุดทดสอบจริงเอง: mock-ai 2 ตัว + nginx ใน container แล้วยิง `loadgen` แบบ closed-loop ครบขั้น (warm-up 10 s + วัด 60 s ต่อขั้น) และ failover 90 s · เวลาส่วนใหญ่เป็นเวลารอโหลดตามนิยามของการวัด ไม่ใช่เวลาคิดของโมเดล จึงใช้ token น้อยที่สุด (18,510) แต่ใช้เวลามากที่สุด · แผนคิดเวลาจาก token อย่างเดียวจึงประเมินต่ำ |
| 2 (รอบ) | **B05** Outbox + Dispatcher | 1 รอบ (36.3 นาที) | 12.95 นาที · **5 การเรียก** · 662,320 tokens (40% ของทั้ง run) | รอบตรวจ 2 รอบ × 2 ครั้ง | การรันครั้งแรกของ run นี้เขียนเสร็จแต่ผู้ตรวจ (cyolo1) ติดโควตา → resume แล้วผู้ตรวจรอบ 1 ส่งกลับ (`fetch` ตามไป redirect เอง ต้อง `redirect:'manual'` ให้ 3xx เป็นความล้มเหลวของ G5) · รอบ 2 แก้และเพิ่มทดสอบ 307/308 แล้ว `APPROVED` · ตรงกับที่ PLAN.md §7 ทำนายไว้ว่า B05 เสี่ยงที่สุด |

**สิ่งที่ปรับให้แผนครั้งถัดไป:** `calib.json` ได้ k ใหม่ (yolo 0.86 · review 0.40 · cyolo 0.38) · บล็อกที่ต้องรอโหลดจริง (B10 · B12) ควรใส่ `size` ใหญ่ขึ้นหรือ `timeout` ตามเวลารอ ไม่ใช่ตาม token

## ประวัติการรันจริง (ทั้งหมด 2 run)

| run | เวลา (Asia/Bangkok) | ผล | เหตุ |
|---|---|---|---|
| `bloodcount-20261218-014831` (run 1 · ไฟล์ใน `agent-team/run1/` · log `run1.log`) | 01:48–02:29 | **ยกเลิก** 8/12 ok · B05 B10 timeout 600 s · B05 ไม่ผ่าน review 2 รอบ · B07 B12 ถูกบล็อก | **แผนผิดเอง (ไม่ใช่ agent ผิด):** `dagplan.py export` เขียนในทุก prompt ว่า "เขียนเฉพาะ `<output>`" แต่ `done` ของหลายบล็อกต้องการหลายไฟล์ → agent ทำตามคำสั่งเขียนไฟล์เดียว ได้แอปแค่ 14 ไฟล์ (ไม่มี package.json · Dockerfile · auth.ts · route · หน้าเว็บ) · ผู้ตรวจ B05 ขอ route กับ `instrumentation.ts` ซึ่งผู้ทำไม่มีสิทธิ์เขียน จึงไม่มีทางผ่าน |
| `bloodcount-20261218-023119` (run 2 · ไฟล์ใน `agent-team/`) | 02:31–03:51 | **สำเร็จ 12/12** | แก้ `blocks.json`: ทุกบล็อกมีรายการ "ไฟล์ของบล็อกนี้" ที่ไม่ทับกันและครอบคลุม DESIGN §8 · `timeout` ตามขนาด (20–50 นาที) · ไฟล์ทดสอบชั่วคราวอยู่ใน `.tmp-<id>/` และต้องลบ · `patchgraph.py` แก้บรรทัด "เขียนเฉพาะ" ของ export ให้ชี้ไปที่รายการไฟล์ และเพิ่มรายการไฟล์ลงเกณฑ์ของผู้ตรวจ `review` |

### What-if ที่เกิดขึ้นจริงใน run 2: `cyolo1` โควตาหมด

- 02:49 B11 ล้มด้วย `You've hit your usage limit … try again at 3:12 AM` · agent-team หาบัญชี Codex อื่นไม่ได้ (มีบัญชีเดียว) → B12 ถูกบล็อก และ B05 ที่เขียนเสร็จแล้วล้มตอนหาผู้ตรวจ (`ไม่มีบัญชีที่พร้อมสำหรับ cyolo (kind=review)`) → B07 ถูกบล็อก
- ตรงกับ What-if 3 ใน PLAN.md §8 (จุดล้มจุดเดียวของฝั่ง Codex)
- รับมือ: รอโควตารีเซ็ต แล้ว 03:14 `team.py run graph.json --resume bloodcount-20261218-023119 --recheck` รันใหม่เฉพาะ B05 B11 B07 B12 · เสียเวลารอ ~25 นาที (02:49–03:14) ซึ่ง**ไม่อยู่**ในคอลัมน์ "นาทีจริง" ของตาราง (นับเฉพาะเวลาที่ agent ทำงาน) · เวลาตามนาฬิกาจริงของ run 2 = 80 นาที

## ตรวจซ้ำบนเครื่อง host (ไม่ใช่ agent)

2026-12-18 ~04:00 คัดลอก `app/` มาที่ `hw/app/` แล้วรันบน Docker Desktop ของเครื่องเราด้วยโฟลเดอร์ใหม่: `cp .env.example .env && docker compose -p bcverify up -d --build` → `/api/health` = 200 ภายใน 10 วินาทีหลัง container ขึ้น · `COMPOSE_PROJECT_NAME=bcverify python scripts/smoke.py` → **86/86 passed in 58s** (รวม V9 ลำดับ seq · V15 upstream 2 ตัว · V16 failover) แล้ว `down -v`
