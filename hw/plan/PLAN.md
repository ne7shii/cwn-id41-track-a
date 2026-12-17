# PLAN · bloodcount

**โจทย์:** สร้างระบบ BloodCount (โจทย์ 9 · แทร็ก A · ป้ายเครื่อง hw-41a-ycbr98) ตาม ref/docs/DESIGN.md: เว็บ Next.js พอร์ต 3430 + PostgreSQL Outbox + Dispatcher + โหมดจำลอง (nginx least_conn + mock-ai-0/1) ที่ผ่าน V1–V17 · ชุด AI บนเครื่องเช่า 2 GPU: เทรน YOLO11s 3 คลาส (rbc/wbc/plt) ≤ 60 นาที พร้อม baseline.pt ที่ epoch 3 · FastAPI micro-batching พอร์ต 8101–8104/8201–8204 หลัง NGINX · eval/loadgen/failover · dashboard สดสำหรับ timelapse

วางแผนเมื่อ 18/12/2026 01:44 · MAX_AGENTS 6 · บัญชี cyolo1, yolo1 · ตัวปรับเวลา k (ยังไม่มี calib.json → k=1)

> แผนนี้ยังไม่ได้รันจริง — KC-QUEST เลือกบัญชีจากโควตา แล้วจำลองเวลาตาม dependency

## 1) โควตาของแต่ละบัญชี

| บัญชี | แพลน | ใช้ไป 5 ชม. | ใช้ไปสัปดาห์ | headroom | รีเซ็ต/หมดอายุ (ชม.) | U | slot | ที่มา |
|---|---|---|---|---|---|---|---|---|
| cyolo1 | plus | 28% | 42% | **58%** | 143.5 | 0.143 | 3 | team.py quota |
| yolo1 | default | 0% | 36% | **64%** | 143.3 | 0.143 | 3 | team.py quota |


## 2) DAG + สกิล + บัญชี

![DAG](dag.png)

**สายวิกฤต:** B01 → B03 → B05 → B07 → B12 · ยาว 9.6M tok

## 3) ตารางแจกงาน (เหตุผล KC-QUEST ทุกบล็อก)

| บล็อก | สกิล | ชื่อ | ขนาด · c | รอ | rank | บัญชี (บทบาท) | เริ่ม–จบ (นาที) | เหตุผล KC-QUEST |
|---|---|---|---|---|---|---|---|---|
| **B01** | ⚙️ cyolo | โครงโปรเจกต์: docker compose · .env.example · Next.js scaffold | S · 0.6 | – | 9.6 | cyolo1 (ทำ) | 0.0–7.5 | ทำ: cyolo1 26.8 (U=0.143 F=0.003 S=0.704 S=0.7 L=0.0) · 0.60M ≈ 5ชม. 1.56% / สัปดาห์ 0.2% |
| B02 | 🖼️ image | โลโก้ BloodCount (PNG) | S · 0.6 | – | 5.1 | cyolo1 (ทำ) | 0.0–7.5 | ทำ: cyolo1 18.4 (U=0.143 F=0.003 S=0.689 S=0.372 L=0.333) · 0.60M ≈ 5ชม. 1.56% / สัปดาห์ 0.2% |
| **B03** | 🧠 yolo | ฐานข้อมูล: schema · migration · seed 4 บัญชี · auth/session · ตรวจสิทธิ์ G12 | M · 1.5 | B01 | 9 | yolo1 (ทำ) | 7.5–20.0 | ทำ: yolo1 34.4 (U=0.143 F=0.008 S=0.961 S=0.938 L=0.0) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |
| B04 | 🔍 review | rules engine R1–R4 + G7 · นับ answer จาก raw.boxes · รายงาน G9–G11 · BUG_MODE | M · 1.5 | B01 | 9 | yolo1 (ทำ), cyolo1 (ตรวจ) | 7.5–25.6 | ทำ: yolo1 30.4 (U=0.143 F=0.008 S=0.922 S=0.938 L=0.333) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% <br> ตรวจ: cyolo1 25.8 (U=0.143 F=0.003 S=0.677 S=0.657 L=0.0) · 0.45M ≈ 5ชม. 1.17% / สัปดาห์ 0.15% |
| B09 | ⚙️ cyolo | GPU serving: FastAPI micro-batching + run_group.sh + nginx_gpu c1/c2/c3 | M · 1.5 | B01 | 4.5 | cyolo1 (ทำ) | 7.5–26.2 | ทำ: cyolo1 17.0 (U=0.143 F=0.008 S=0.638 S=0.328 L=0.333) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |
| B08 | 🔍 review | สคริปต์เทรน YOLO11s (seed · baseline.pt ที่ epoch 3 · train-log/val-log · split.json · DATA-CARD) | M · 1.5 | B01 | 3.6 | cyolo1 (ทำ), yolo1 (ตรวจ) | 7.5–30.0 | ทำ: cyolo1 12.1 (U=0.143 F=0.009 S=0.599 S=0.262 L=0.667) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% <br> ตรวจ: yolo1 18.4 (U=0.143 F=0.002 S=0.91 S=0.375 L=0.667) · 0.45M ≈ 5ชม. 1.17% / สัปดาห์ 0.15% |
| **B05** | 🔍 review | ส่งชุด + Outbox + Dispatcher (G1–G6 · SKIP LOCKED · data-seq · ลองซ้ำ · upstream_stats · test API) | L · 3 | B03, B04 | 7.5 | yolo1 (ทำ), cyolo1 (ตรวจ) | 25.6–61.9 | ทำ: yolo1 26.9 (U=0.143 F=0.016 S=0.832 S=0.781 L=0.333) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% <br> ตรวจ: cyolo1 16.0 (U=0.143 F=0.005 S=0.576 S=0.547 L=0.667) · 0.90M ≈ 5ชม. 2.34% / สัปดาห์ 0.29% |
| B10 | 🧠 yolo | eval + loadgen + summary + failover (ตามนิยามของ hw_checker) | M · 1.5 | B04, B09 | 3 | yolo1 (ทำ) | 26.2–38.7 | ทำ: yolo1 15.8 (U=0.143 F=0.008 S=0.793 S=0.312 L=0.667) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |
| B06 | ⚙️ cyolo | mock-ai (FastAPI) + nginx โหมดจำลอง (least_conn · failover · log hw) | S · 0.6 | B01 | 2.1 | cyolo1 (ทำ) | 26.2–33.8 | ทำ: cyolo1 9.8 (U=0.143 F=0.003 S=0.56 S=0.153 L=0.667) · 0.60M ≈ 5ชม. 1.56% / สัปดาห์ 0.2% |
| B11 | ⚙️ cyolo | dashboard สด + จับภาพทุก 20 วินาที + สร้าง MP4 | S · 0.6 | B08 | 2.1 | cyolo1 (ทำ) | 30.0–37.5 | ทำ: cyolo1 9.6 (U=0.143 F=0.003 S=0.544 S=0.153 L=0.667) · 0.60M ≈ 5ชม. 1.56% / สัปดาห์ 0.2% |
| **B07** | 🧠 yolo | หน้าเว็บ: login · submit · results + override · report + CSV · telemetry · build-stamp | L · 3 | B02, B05 | 4.5 | yolo1 (ทำ) | 61.9–86.9 | ทำ: yolo1 23.8 (U=0.143 F=0.016 S=0.715 S=0.469 L=0.0) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% |
| **B12** | 🧠 yolo | รวมระบบ + ทดสอบโหมดจำลองตาม V1–V17 | M · 1.5 | B06, B07, B10, B11 | 1.5 | yolo1 (ทำ) | 86.9–99.4 | ทำ: yolo1 18.4 (U=0.143 F=0.008 S=0.676 S=0.156 L=0.0) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |

## 4) Gantt แผน

![Gantt](gantt-plan.png)

## 5) รอบแจกงาน

| นาทีที่ | บล็อกที่เริ่ม |
|---|---|
| 0 | B01→cyolo1, B02→cyolo1 |
| 7.5 | B03→yolo1, B04→yolo1+cyolo1, B09→cyolo1, B08→cyolo1+yolo1 |
| 25.6 | B05→yolo1+cyolo1 |
| 26.2 | B10→yolo1, B06→cyolo1 |
| 30 | B11→cyolo1 |
| 61.9 | B07→yolo1 |
| 86.9 | B12→yolo1 |

## 6) สรุป

- บล็อก 12 · แจกได้ 12 · agent พร้อมกันสูงสุด 6/6
- เวลาประมาณ 99.4 นาที (แท่ง Gantt) · ไฟล์ผลของทีม: `/root/ai-accounts/plans/bloodcount/app/`

ต่อไป: `dagplan.py export bloodcount` → `dagplan.py run bloodcount` → `dagplan.py report bloodcount`

> **หมายเหตุสภาพแวดล้อม:** bind mount `/workspace` ของ container `multi-account` ชี้ไปโฟลเดอร์บน host ที่ถูกสร้างใหม่หลัง container เริ่ม จึงอ่านไม่ได้ · แผนนี้รันด้วย `DAGPLAN_DIR=/root/ai-accounts/plans` และ `MA_TEAM_DIR=/root/ai-accounts/.agent-team` (อยู่ใน volume ของบัญชี) โดยไม่หยุดหรือสร้าง container ใหม่ · ไฟล์แผนคัดลอกกลับมาที่ `hw/plan/`
>
> **บัญชีจริง (team.py check 2026-12-18 01:42):** `yolo1` (Claude · ใช้ไปสัปดาห์ 36%) · `cyolo1` (Codex) พร้อม · `yolo2` ล็อกอินด้วยบัญชี Claude เดียวกับ `yolo1` จึง**ไม่ใส่ในแผน** (โควตาเป็นของบัญชี ใส่ซ้ำจะทำให้ KC-QUEST คิดว่ามีโควตาสองเท่า) · ครั้งแรกที่รัน `team.py check` ล้มที่ cyolo1 เพราะยังไม่มี `models_cache.json` จึงรัน `cyolo1 exec` 1 ครั้งให้สร้างไฟล์ก่อน

---

## 7) บล็อกที่เสี่ยงที่สุด

### อันดับ 1: **B05 · ส่งชุด + Outbox + Dispatcher** (`review` · L 3.0M · d4 · นาที 25.6–61.9 · อยู่บนสายวิกฤต)

1. **ยาวที่สุดและอยู่บนสายวิกฤต** `B01 → B03 → B05 → B07 → B12`: ถ้ารอบตรวจแรกไม่ `APPROVED` ต้องแก้รอบ 2 เวลาจะเลื่อน B07 และ B12 ไปทั้งก้อน (ไม่มี slack)
2. **รวมกติกาที่พลาดง่ายที่สุด 4 ข้อในที่เดียว:** G4 (ล็อก `dispatcher_state` · `urgent_streak` · `seq` เฉพาะการหยิบครั้งแรก) · G5 (ลองซ้ำ ≤ 3 · timeout 60 วินาที · `attempt` ใน body เพื่อให้ `fail2` ถูกแม้ไปตก mock คนละตัว) · G6 (advisory lock กันสองชุดผ่านพร้อมกัน · สูตร `Retry-After`) · การแยก `X-Upstream` ที่มีจุลภาคเพื่อ `upstream-row`
3. **fan-in 2 บล็อก (B03 · B04):** ต้องใช้ schema และฟังก์ชันกติกาตรงตามที่สองบล็อกเขียน ถ้าชื่อคอลัมน์หรือ signature ไม่ตรงจะพังตอนรวม
4. **กระทบคะแนนมาก:** V8–V11 · V15 · V16 (6 คะแนนจาก 22) ขึ้นกับบล็อกนี้โดยตรง

**มาตรการ:** ใช้ `review` (Claude ทำ · Codex ตรวจ) · `done` ระบุทุกจุดที่ตรวจได้ · ตัวอย่างลำดับ `seq` ของ V9 อยู่ใน DESIGN §6.3 ให้ผู้ตรวจเทียบได้ทันที · B12 ทดสอบ G4–G6 ซ้ำใน docker จริง

### อันดับ 2: **B08 · สคริปต์เทรน** — ทดสอบจริงได้เฉพาะบนเครื่องเช่า (เงินจริง · จำกัด 60 นาที) · ผิดแล้วกระทบ K5 · K6 · M1–M4 จึงใช้ `review` (Codex ทำ · Claude ตรวจ) และต้องมีโหมด `--smoke` บน CPU ให้ซ้อม (R1) ก่อนเช่าเครื่อง

---

---

## 8) What-if: บัญชีหนึ่งโควตาหมด

รัน `dagplan.py plan bloodcount --accounts …` จริงบน `blocks.json` ชุดเดียวกัน:

| กรณี | `--accounts` | แจกได้ | agent พร้อมกัน | เวลาตามแผน | ผล |
|---|---|---|---|---|---|
| แผนหลัก (โควตาจริง) | `yolo1,cyolo1` | 12/12 | 6/6 | **99.4 นาที** | — |
| **What-if 1: `yolo1` เหลือโควตา 15%** | `yolo1:15,cyolo1:80` | **8/12** | 3/6 | 68.1 นาที | KC-QUEST จองโควตาของ `yolo1` ให้บล็อกที่ rank สูงก่อน แล้วโควตาไม่พอสำหรับ B07 · B12 → บล็อกเหล่านี้ถูก block |
| What-if 2: `yolo1` หมด | `yolo1:0,cyolo1:80` | 4/12 | 2/6 | 26.2 นาที | ทำได้เฉพาะ B01 B02 และบล็อก cyolo ที่ไม่ต้องรอฝั่ง Claude · บล็อก yolo/review ทั้งหมดถูก block |
| What-if 3: `cyolo1` หมด | `yolo1:80,cyolo1:0` | **0/12** | 0 | — | **จุดล้มจุดเดียว:** B01 (รากของ DAG) เป็น `cyolo` และผู้ตรวจของบล็อก `review` ต้องเป็น Codex |
| (เทียบ) แผนเดิมที่สมมติ Claude 2 บัญชี | `yolo1:80,yolo2:80,cyolo1:80` | 12/12 | 6/6 | 106.9 นาที | บัญชี Claude ที่ 2 แทบไม่ย่นเวลา เพราะงานฝั่ง Claude ที่ขนานกันได้ไม่เกิน 3 slot ของบัญชีเดียว · ได้ประโยชน์แค่โควตาสำรอง |

**แผนรับมือ**
- ก่อนรัน: `team.py check` และ `team.py quota` · ระหว่างรันเฝ้า session % ของ `yolo1` · ถ้าเกิน 70% ให้หยุดรับบล็อกใหม่แล้วรอรีเซ็ต 5 ชม. หรือทำบล็อกที่เหลือด้วย Claude Code บน host
- `yolo1` หมด (What-if 1–2): บล็อกที่ถูก block ทำต่อด้วย Claude Code บน host จาก `blocks.json` เดียวกัน และบันทึกใน `REPORT.md` ว่าบล็อกใดไม่ได้มาจากทีม
- `cyolo1` หมด (What-if 3): ล็อกอิน `cyolo2` ด้วยบัญชี Codex อื่น หรือแก้ B01 B06 B09 B11 เป็น `yolo` · B02 ใช้โลโก้ทำมือ · agent-team รองรับเฉพาะ Claude (`yoloN`) และ Codex (`cyoloN`) จึงไม่มีผู้ตรวจค่ายที่ 3: บล็อก `review` ต้องรอโควตา Codex รีเซ็ต แล้ว `plan` ใหม่
