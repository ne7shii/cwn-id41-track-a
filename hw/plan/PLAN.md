# PLAN · bloodcount

**โจทย์:** สร้างระบบ BloodCount (โจทย์ 9 · แทร็ก A · ป้ายเครื่อง hw-41a-ycbr98) ตาม ref/docs/DESIGN.md: เว็บ Next.js พอร์ต 3430 + PostgreSQL Outbox + Dispatcher + โหมดจำลอง (nginx least_conn + mock-ai-0/1) ที่ผ่าน V1–V17 · ชุด AI บนเครื่องเช่า 2 GPU: เทรน YOLO11s 3 คลาส (rbc/wbc/plt) ≤ 60 นาที พร้อม baseline.pt ที่ epoch 3 · FastAPI micro-batching พอร์ต 8101–8104/8201–8204 หลัง NGINX · eval/loadgen/failover · dashboard สดสำหรับ timelapse

วางแผนเมื่อ 18/12/2026 01:01 · MAX_AGENTS 6 · บัญชี cyolo1, yolo1, yolo2 · ตัวปรับเวลา k (ยังไม่มี calib.json → k=1)

> แผนนี้ยังไม่ได้รันจริง — KC-QUEST เลือกบัญชีจากโควตา แล้วจำลองเวลาตาม dependency

## 1) โควตาของแต่ละบัญชี

| บัญชี | แพลน | ใช้ไป 5 ชม. | ใช้ไปสัปดาห์ | headroom | รีเซ็ต/หมดอายุ (ชม.) | U | slot | ที่มา |
|---|---|---|---|---|---|---|---|---|
| cyolo1 | default | 20% | 0% | **80%** | 168.0 | 0.125 | 3 | สมมติ (--accounts) |
| yolo1 | default | 20% | 0% | **80%** | 168.0 | 0.125 | 3 | สมมติ (--accounts) |
| yolo2 | default | 20% | 0% | **80%** | 168.0 | 0.125 | 3 | สมมติ (--accounts) |

- ⚠ ทุกบัญชีเป็นค่าสมมติ (--accounts มี % ครบ) → ไม่ได้เรียก team.py check/quota

## 2) DAG + สกิล + บัญชี

![DAG](dag.png)

**สายวิกฤต:** B01 → B03 → B05 → B07 → B12 · ยาว 9.6M tok

## 3) ตารางแจกงาน (เหตุผล KC-QUEST ทุกบล็อก)

| บล็อก | สกิล | ชื่อ | ขนาด · c | รอ | rank | บัญชี (บทบาท) | เริ่ม–จบ (นาที) | เหตุผล KC-QUEST |
|---|---|---|---|---|---|---|---|---|
| **B01** | ⚙️ cyolo | โครงโปรเจกต์: docker compose · .env.example · Next.js scaffold | S · 0.6 | – | 9.6 | cyolo1 (ทำ) | 0.0–7.5 | ทำ: cyolo1 27.3 (U=0.125 F=0.002 S=0.784 S=0.7 L=0.0) · 0.60M ≈ 5ชม. 1.56% / สัปดาห์ 0.2% |
| B02 | 🖼️ image | โลโก้ BloodCount (PNG) | S · 0.6 | – | 5.1 | cyolo1 (ทำ) | 0.0–7.5 | ทำ: cyolo1 18.8 (U=0.125 F=0.002 S=0.769 S=0.372 L=0.333) · 0.60M ≈ 5ชม. 1.56% / สัปดาห์ 0.2% |
| **B03** | 🧠 yolo | ฐานข้อมูล: schema · migration · seed 4 บัญชี · auth/session · ตรวจสิทธิ์ G12 | M · 1.5 | B01 | 9 | yolo2 (ทำ) | 7.5–20.0 | ทำ: yolo2 30.6 (U=0.125 F=0.005 S=0.761 S=0.938 L=0.0) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% · อันดับ 2 yolo1 27.1 |
| B09 | ⚙️ cyolo | GPU serving: FastAPI micro-batching + run_group.sh + nginx_gpu c1/c2/c3 | M · 1.5 | B01 | 4.5 | cyolo1 (ทำ) | 7.5–26.2 | ทำ: cyolo1 21.0 (U=0.125 F=0.005 S=0.73 S=0.328 L=0.0) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |
| B08 | 🔍 review | สคริปต์เทรน YOLO11s (seed · baseline.pt ที่ epoch 3 · train-log/val-log · split.json · DATA-CARD) | M · 1.5 | B01 | 3.6 | cyolo1 (ทำ), yolo1 (ตรวจ) | 7.5–30.0 | ทำ: cyolo1 16.1 (U=0.125 F=0.005 S=0.691 S=0.262 L=0.333) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% <br> ตรวจ: yolo1 22.5 (U=0.125 F=0.001 S=0.788 S=0.375 L=0.0) · 0.45M ≈ 5ชม. 1.17% / สัปดาห์ 0.15% · อันดับ 2 yolo2 22.5 |
| B06 | ⚙️ cyolo | mock-ai (FastAPI) + nginx โหมดจำลอง (least_conn · failover · log hw) | S · 0.6 | B01 | 2.1 | cyolo1 (ทำ) | 7.5–15.0 | ทำ: cyolo1 10.8 (U=0.125 F=0.002 S=0.675 S=0.153 L=0.667) · 0.60M ≈ 5ชม. 1.56% / สัปดาห์ 0.2% |
| B04 | 🔍 review | rules engine R1–R4 + G7 · นับ answer จาก raw.boxes · รายงาน G9–G11 · BUG_MODE | M · 1.5 | B01 | 9 | yolo1 (ทำ), cyolo1 (ตรวจ) | 15.0–33.1 | ทำ: yolo1 27.1 (U=0.125 F=0.005 S=0.749 S=0.938 L=0.333) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% · อันดับ 2 yolo2 26.7 <br> ตรวจ: cyolo1 18.1 (U=0.125 F=0.001 S=0.663 S=0.657 L=0.667) · 0.45M ≈ 5ชม. 1.17% / สัปดาห์ 0.15% |
| B11 | ⚙️ cyolo | dashboard สด + จับภาพทุก 20 วินาที + สร้าง MP4 | S · 0.6 | B08 | 2.1 | cyolo1 (ทำ) | 30.0–37.5 | ทำ: cyolo1 13.7 (U=0.125 F=0.002 S=0.648 S=0.153 L=0.333) · 0.60M ≈ 5ชม. 1.56% / สัปดาห์ 0.2% |
| **B05** | 🔍 review | ส่งชุด + Outbox + Dispatcher (G1–G6 · SKIP LOCKED · data-seq · ลองซ้ำ · upstream_stats · test API) | L · 3 | B03, B04 | 7.5 | yolo2 (ทำ), cyolo1 (ตรวจ) | 33.1–69.4 | ทำ: yolo2 27.2 (U=0.125 F=0.01 S=0.683 S=0.781 L=0.0) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% · อันดับ 2 yolo1 27.0 <br> ตรวจ: cyolo1 19.3 (U=0.125 F=0.003 S=0.624 S=0.547 L=0.333) · 0.90M ≈ 5ชม. 2.34% / สัปดาห์ 0.29% |
| B10 | 🧠 yolo | eval + loadgen + summary + failover (ตามนิยามของ hw_checker) | M · 1.5 | B04, B09 | 3 | yolo1 (ทำ) | 33.1–45.6 | ทำ: yolo1 20.4 (U=0.125 F=0.005 S=0.71 S=0.312 L=0.0) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% · อันดับ 2 yolo2 16.1 |
| **B07** | 🧠 yolo | หน้าเว็บ: login · submit · results + override · report + CSV · telemetry · build-stamp | L · 3 | B02, B05 | 4.5 | yolo1 (ทำ) | 69.4–94.4 | ทำ: yolo1 21.7 (U=0.125 F=0.01 S=0.632 S=0.469 L=0.0) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% · อันดับ 2 yolo2 21.3 |
| **B12** | 🧠 yolo | รวมระบบ + ทดสอบโหมดจำลองตาม V1–V17 | M · 1.5 | B06, B07, B10, B11 | 1.5 | yolo2 (ทำ) | 94.4–106.9 | ทำ: yolo2 17.1 (U=0.125 F=0.005 S=0.644 S=0.156 L=0.0) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% · อันดับ 2 yolo1 16.3 |

## 4) Gantt แผน

![Gantt](gantt-plan.png)

## 5) รอบแจกงาน

| นาทีที่ | บล็อกที่เริ่ม |
|---|---|
| 0 | B01→cyolo1, B02→cyolo1 |
| 7.5 | B09→cyolo1, B08→cyolo1+yolo1, B06→cyolo1, B03→yolo2 |
| 15 | B04→yolo1+cyolo1 |
| 30 | B11→cyolo1 |
| 33.1 | B05→yolo2+cyolo1, B10→yolo1 |
| 69.4 | B07→yolo1 |
| 94.4 | B12→yolo2 |

## 6) สรุป

- บล็อก 12 · แจกได้ 12 · agent พร้อมกันสูงสุด 6/6
- เวลาประมาณ 106.9 นาที (แท่ง Gantt) · ไฟล์ผลของทีม: `/root/ai-accounts/plans/bloodcount/app/`

ต่อไป: `dagplan.py export bloodcount` → `dagplan.py run bloodcount` → `dagplan.py report bloodcount`

> **หมายเหตุสภาพแวดล้อม:** container `multi-account` มี bind mount `/workspace` ที่ชี้ไปยังโฟลเดอร์บน host ซึ่งถูกลบและสร้างใหม่หลัง container เริ่ม จึงอ่านไม่ได้ · แผนนี้รันด้วย `DAGPLAN_DIR=/root/ai-accounts/plans` และ `MA_TEAM_DIR=/root/ai-accounts/.agent-team` (อยู่ใน volume ของบัญชี) โดยไม่หยุดหรือสร้าง container ใหม่ · ไฟล์แผนคัดลอกกลับมาที่ `hw/plan/` · ตอนวางแผนยังไม่มีบัญชีที่ล็อกอิน จึงใช้โควตาสมมติ `yolo1:80,yolo2:80,cyolo1:80` (Claude 2 บัญชี · Codex 1 บัญชี ตามที่มีจริง)

---

## 7) บล็อกที่เสี่ยงที่สุด

### อันดับ 1: **B05 · ส่งชุด + Outbox + Dispatcher** (`review` · L 3.0M · d4 · นาที 33.1–69.4 · อยู่บนสายวิกฤต)

1. **ยาวที่สุดและอยู่บนสายวิกฤต** `B01 → B03 → B05 → B07 → B12`: ถ้ารอบตรวจแรกไม่ `APPROVED` ต้องแก้รอบ 2 เวลาจะเลื่อน B07 และ B12 ไปทั้งก้อน (ไม่มี slack)
2. **รวมกติกาที่พลาดง่ายที่สุด 4 ข้อในที่เดียว:** G4 (ล็อก `dispatcher_state` · `urgent_streak` · `seq` เฉพาะการหยิบครั้งแรก) · G5 (ลองซ้ำ ≤ 3 · timeout 60 วินาที · `attempt` ใน body เพื่อให้ `fail2` ถูกแม้ไปตก mock คนละตัว) · G6 (advisory lock กันสองชุดผ่านพร้อมกัน · สูตร `Retry-After`) · การแยก `X-Upstream` ที่มีจุลภาคเพื่อ `upstream-row`
3. **fan-in 2 บล็อก (B03 · B04):** ต้องใช้ schema และฟังก์ชันกติกาตรงตามที่สองบล็อกเขียน ถ้าชื่อคอลัมน์หรือ signature ไม่ตรงจะพังตอนรวม
4. **กระทบคะแนนมาก:** V8–V11 · V15 · V16 (6 คะแนนจาก 22) ขึ้นกับบล็อกนี้โดยตรง

**มาตรการ:** ใช้ `review` (Claude ทำ · Codex ตรวจ) · `done` ระบุทุกจุดที่ตรวจได้ · ตัวอย่างลำดับ `seq` ของ V9 อยู่ใน DESIGN §6.3 ให้ผู้ตรวจเทียบได้ทันที · B12 ทดสอบ G4–G6 ซ้ำใน docker จริง

### อันดับ 2: **B08 · สคริปต์เทรน** — ทดสอบจริงได้เฉพาะบนเครื่องเช่า (เงินจริง · จำกัด 60 นาที) · ผิดแล้วกระทบ K5 · K6 · M1–M4 จึงใช้ `review` (Codex ทำ · Claude ตรวจ) และต้องมีโหมด `--smoke` บน CPU ให้ซ้อม (R1) ก่อนเช่าเครื่อง

---

## 8) What-if: บัญชีหนึ่งโควตาหมด

รัน `dagplan.py plan bloodcount --accounts …` จริงบน `blocks.json` ชุดเดียวกัน:

| กรณี | `--accounts` | แจกได้ | agent พร้อมกัน | เวลาตามแผน | ผล |
|---|---|---|---|---|---|
| แผนหลัก | `yolo1:80,yolo2:80,cyolo1:80` | 12/12 | 6/6 | **106.9 นาที** | — |
| **What-if 1: `yolo2` หมด** | `yolo1:80,yolo2:0,cyolo1:80` | 12/12 | 6/6 | **99.4 นาที** | งาน Claude ทั้งหมด (B03 B04 B05 B07 B10 B12 และผู้ตรวจ B08) ไปที่ `yolo1` · เวลาไม่ยาวขึ้นเพราะ slot ของ `yolo1` (3) พอสำหรับงานฝั่ง Claude ที่ขนานกันได้ แต่ `yolo1` ใช้โควตา 5 ชม. เพิ่มขึ้นราวเท่าตัว |
| What-if 2: `cyolo1` หมด | `yolo1:80,yolo2:80,cyolo1:0` | **0/12** | 0 | — | **จุดล้มจุดเดียว:** Codex มีบัญชีเดียว และ B01 (รากของ DAG) เป็น `cyolo` → ทั้งกราฟถูก block · บล็อก `review` ก็ต้องใช้ผู้ตรวจคนละ CLI |

**แผนรับมือ**
- กรณี 1: ปล่อยให้ agent-team ย้ายเอง (export ส่งเป็น "ฝั่ง" `yolo` ไม่ผูกบัญชี) · เฝ้าโควตา `yolo1` ด้วย `team.py quota` ระหว่างรัน
- กรณี 2: ก่อนรันตรวจ `cyolo1` ด้วย `team.py check` · ถ้าไม่พร้อม: (ก) ล็อกอิน `cyolo2` เพิ่ม หรือ (ข) แก้ `blocks.json` ให้ B01 B06 B09 B11 เป็น `yolo` · B02 ใช้โลโก้ทำมือ · บล็อก `review` ใช้ผู้ตรวจ `gyolo` แทน แล้ว `plan` ใหม่
- งานที่ทีมทำไม่เสร็จ (บล็อก `failed`/`blocked`) ทำต่อด้วย Claude Code บน host และบันทึกใน `REPORT.md` ว่าบล็อกใดไม่ได้มาจากทีม
