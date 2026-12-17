# Requirements · BloodCount (โจทย์ 9 · แทร็ก A)

**ป้ายเครื่อง:** `hw-41a-ycbr98` · **ที่มา:** [USER-STORIES.md](USER-STORIES.md) · ไฟล์โจทย์ `problems/09_bloodcount.md` · กติกากลางใน `README.md` ของการบ้าน

กติกาการเทียบตัวเลขที่ใช้ทั้งเอกสาร:
- ค่าขอบที่เป็นทศนิยมหรือร้อยละเทียบด้วยจำนวนเต็ม เช่น อัตราปกติเก็บเป็น "ทศนิยม 1 ตำแหน่ง × 10" (69.9 → 699)
- จำนวนตัวอักษรนับเป็น Unicode code point หลังตัดช่องว่างหัวท้าย
- T = `rbc` + `wbc` + `plt`

---

## 1. Functional Requirements (FR)

| รหัส | Requirement | หน้า / ส่วน |
|---|---|---|
| FR-01 | ผู้ใช้เข้าสู่ระบบด้วยชื่อผู้ใช้และรหัสผ่าน ได้เซสชันที่ผูกบทบาท (staff · reviewer · admin) และหน่วย (`U1` · `U2`) · รหัสผิดแสดง `login-error` · ออกจากระบบได้ | `/login` |
| FR-02 | ผู้ส่งงานเลือกหลายไฟล์ (`submit-files` multiple) ติ๊ก `submit-urgent` แล้วกด `submit-send` ส่งเป็น 1 ชุด · 1 ไฟล์ = 1 รายการ | `/submit` · `POST /api/batches` |
| FR-03 | API ส่งชุดตรวจ G1 · G2 · G3 · G6 ก่อนบันทึก · ผิดข้อใดปฏิเสธทั้งชุด ไม่บันทึกรายการใด และแสดงสาเหตุใน `submit-error` · G6 ตอบ HTTP 429 + `Retry-After` | `POST /api/batches` |
| FR-04 | ชุดที่ผ่านถูกบันทึกลง Outbox ใน transaction เดียว 1 แถวต่อรายการ สถานะ `QUEUED` พร้อมหน่วยของผู้ส่ง เวลาที่รับ และ `urgent` | PostgreSQL |
| FR-05 | Dispatcher หยิบรายการตามลำดับ G4 ด้วย `FOR UPDATE SKIP LOCKED` ตั้ง `PROCESSING` ให้เลข `seq` เมื่อหยิบครั้งแรก แล้วส่ง HTTP ไป NGINX พร้อม `Authorization: Bearer <AI_API_KEY>` | Dispatcher |
| FR-06 | Dispatcher บันทึก `raw` · `X-Request-Id` · `X-Upstream` · จำนวนครั้งที่ส่ง · ลองซ้ำตาม G5 (HTTP ไม่ใช่ 200 หรือเกิน 60 วินาที) ครบ 3 ครั้งแล้วตั้ง `ERROR` | Dispatcher |
| FR-07 | เว็บคำนวณ `answer` จาก `raw.boxes` เอง (นับกรอบที่ `conf` ≥ `raw.conf_threshold` แยกคลาส `RBC` · `WBC` · `Platelets`) แล้วคิดสถานะด้วย R1–R4 และ G7 ใน rules engine ชุดเดียวทั้งโหมดจำลองและโหมด GPU | `lib/rules` |
| FR-08 | หน้า `/results` แสดงทุกรายการที่ผู้ใช้มีสิทธิ์เห็นในหน้าเดียว ไม่แบ่งหน้า (≥ 300 แถว) ใหม่อยู่บน · แถวละ `result-row` พร้อมแอตทริบิวต์ครบตาม DESIGN §7.4 และจำนวน `rbc` · `wbc` · `plt` | `/results` |
| FR-09 | ผู้ตรวจทานแก้สถานะผ่านกล่องโต้ตอบ (`override-status` · `override-reason` · `override-submit`) · เก็บสถานะเดิม ผู้แก้ เวลา เหตุผล · `data-original-status` คงเป็นสถานะของโมเดล | `/results` · `POST /api/items/:id/override` |
| FR-10 | หน้า `/report` เลือกวัน (`report-date` ค่าเริ่มต้นวันนี้ Asia/Bangkok) แสดง `report-row` ต่อหน่วย พร้อม total · จำนวนแต่ละสถานะ · อัตราปกติ · สีแดงตาม G10 | `/report` |
| FR-11 | ปุ่ม `report-export-csv` ดาวน์โหลด CSV ของวันที่เลือกตาม G11 | `GET /api/report.csv` |
| FR-12 | หน้า `/telemetry` แสดง `telemetry-pending` (รายการปกติ `QUEUED` + `PROCESSING`) และ `upstream-row` ต่อ upstream พร้อม `data-state` · `data-count` | `/telemetry` |
| FR-13 | ทุกหน้ามี `build-stamp` ท้ายหน้า: `STUDENT_TAG` · `AI_MODE` · commit แบบสั้น · เวลา UTC ของเซิร์ฟเวอร์ · โหมด GPU เพิ่ม instance id ของ Vast.ai | layout |
| FR-14 | `GET /api/health` ตอบ 200 `{"status":"ok"}` เมื่อเว็บและฐานข้อมูลพร้อม | API |
| FR-15 | API ทดสอบ `POST /api/test/reset` และ `POST /api/test/dispatcher` ใช้ได้เมื่อ `ENABLE_TEST_API=1` และ header `X-Test-Key` ถูกต้อง · ไม่เช่นนั้นตอบ 404 | API |
| FR-16 | โหมดจำลอง: `mock-ai-0` · `mock-ai-1` ใช้ API contract เดียวกับฝั่ง GPU · ผลจากชื่อไฟล์ `r<rbc>_w<wbc>_p<plt>` (ชื่ออื่น = `r12_w1_p1`) · `poison` → 500 ทุกครั้ง · `fail2` → 500 ในครั้งที่ 1–2 · หน่วง `MOCK_DELAY_MS` | `mock-ai/` |
| FR-17 | NGINX (ทั้ง 2 โหมด) ตรวจ API key · `least_conn` · Passive Failover · แนบ `X-Request-Id` · `X-Upstream` · เขียนล็อกรูปแบบ `hw` | `nginx/` |
| FR-18 | `BUG_MODE=1` เปิดบั๊กที่ค่าขอบ 3 กติกาตาม `BUGS-SECRET.md` · `BUG_MODE=0` ถูกทุกข้อ | `lib/rules` |
| FR-19 | สคริปต์เทรน fine-tune `yolo11s.pt` 3 คลาสด้วย Training Set 255 ภาพ ≥ 10 epoch ใช้ `SEED` · บันทึก `baseline.pt` เมื่อจบ epoch 3 · เขียน `train-log.csv` ทุก step และ `val-log.csv` ทุก epoch | `ai/train/` |
| FR-20 | บริการโมเดล FastAPI + micro-batching โหลด `best.pt` และ `baseline.pt` เลือกด้วยช่อง `model` · พอร์ต `8101–8104` (GPU 0) · `8201–8204` (GPU 1) · คืน `boxes` ทุกกรอบที่ `conf` ≥ 0.10 | `ai/serve/` |
| FR-21 | สคริปต์วัดผลยิงผ่าน NGINX ด้วยลำดับ `ORDER` เขียน `val_predictions.jsonl` · `baseline_predictions.jsonl` · `predictions.jsonl` ตาม schema กลาง | `ai/eval/` |
| FR-22 | `loadgen` closed-loop ยิง `http://127.0.0.1:8080` ตามขั้น N ของแทร็ก A · แบบ c1 · c2 · c3 และ Failover · เขียน `loadgen_raw.jsonl` และคำนวณ `summary.json` ด้วยนิยามของ `hw_checker` | `ai/loadgen/` |

---

## 2. Business Rules (BR) — G1–G12 และ R1–R4 (16 ข้อ)

ทุกกติกาที่มีตัวเลขมีค่าขอบ 3 จุด (ต่ำกว่า · เท่ากับ · สูงกว่าเส้น) · ข้อมูลทดสอบจริงอยู่ใน [TEST-DATA.md](TEST-DATA.md)

### 2.1 กติกากลาง

| รหัส | กติกา | ค่าขอบ 3 จุด |
|---|---|---|
| **BR-G1** ขนาดชุด | ชุดละ 1–30 รายการ · นอกช่วงปฏิเสธทั้งชุด | เส้นบน: 29 → รับ · **30 → รับ** · **31 → ปฏิเสธ** · เส้นล่าง: **0 → ปฏิเสธ** · 1 → รับ · 2 → รับ |
| **BR-G2** ขนาดรายการ | ภาพ JPG หรือ PNG (ตรวจจาก magic bytes และนามสกุล) ไม่เกิน 5 × 1024 × 1024 ไบต์ · มีรายการใดผิด ปฏิเสธทั้งชุด · (ข้อความ 1–500 ตัวอักษร ใช้กับโจทย์ที่ส่งข้อความ เว็บนี้รับเฉพาะภาพ) | 5,242,879 → รับ · **5,242,880 → รับ** · **5,242,881 → ปฏิเสธ** · ข้อความ (อ้างอิง): 0 → ปฏิเสธ · 500 → รับ · 501 → ปฏิเสธ · ไฟล์ GIF → ปฏิเสธ |
| **BR-G3** งานด่วน | ติ๊ก "ด่วน" ได้ทั้งชุด · ชุดด่วนไม่เกิน 5 รายการ | 4 → รับ · **5 → รับ** · **6 → ปฏิเสธทั้งชุด** |
| **BR-G4** ลำดับ 4 : 1 | หยิบด่วนก่อนปกติ · ขณะมีปกติรอ หยิบด่วนติดกันได้ไม่เกิน 4 แล้วต้องหยิบปกติ · ในกลุ่มเดียวกันเรียงตามเวลาที่รับ · วัดจาก `data-seq` | ด่วนติดกัน **3 → ถัดไปเป็นด่วนได้** · **4 → ถัดไปต้องเป็นปกติ** · ไม่มีปกติรอ → ด่วนติดกัน 5 ขึ้นไปได้ |
| **BR-G5** ลองซ้ำ 3 ครั้ง | ไม่สำเร็จ (HTTP ≠ 200 หรือเกิน 60 วินาที) ส่งรวมไม่เกิน 3 ครั้ง · ครบ 3 ครั้ง → `ERROR` · ผู้ส่งงานส่งใหม่ได้ | **ล้ม 2 ครั้ง ครั้งที่ 3 สำเร็จ → ผลปกติ** · **ล้ม 3 ครั้ง → `ERROR`** · ไม่มีครั้งที่ 4 (`data-attempts` ≤ 3) · เวลา: 59 วินาที → ยังรอ · 60 วินาที → นับเป็นไม่สำเร็จ |
| **BR-G6** เพดาน 429 | P = จำนวนรายการปกติ `QUEUED` + `PROCESSING` ทั้งระบบ · รับชุดปกติขนาด n เมื่อ P + n ≤ 200 · เกิน → 429 + `Retry-After` = max(60, ⌈(P + n − 200) ÷ 8⌉ × 60) · ชุดด่วนไม่นับและไม่ถูกปฏิเสธด้วยกติกานี้ | **199 → รับ** · **200 → รับ** · **201 → 429 `Retry-After: 60`** · ตัวอย่างสูตร: 208 → 60 · 209 → 120 · 230 → 240 |
| **BR-G7** ลำดับสถานะ | หลายเงื่อนไขใช้สถานะสูงสุด `INVALID` > `ALERT` > `WARN` > `OK` | `r39_w3_p0` → `INVALID` · `r6_w3_p1` → `ALERT` · `r6_w1_p4` → `WARN` |
| **BR-G8** การแก้ผล | ผู้ตรวจทานเท่านั้น · เหตุผล ≥ 10 ตัวอักษร · เก็บสถานะเดิม ผู้แก้ เวลา | **9 → ปฏิเสธ** · **10 → รับ** · **11 → รับ** |
| **BR-G9** อัตราปกติรายวัน | `OK ÷ (OK + WARN + ALERT) × 100` ปัดครึ่งขึ้นทศนิยม 1 ตำแหน่ง · ใช้สถานะหลังแก้ · ไม่นับ `INVALID` `ERROR` · ตัวหาร 0 → `NA` · วันตาม Asia/Bangkok ของเวลาส่ง | การปัด: 6.25 → 6.3 (1/16) · 43.75 → 43.8 (7/16) · 66.666… → 66.7 (2/3) · ตัวหาร 0 → `NA` · วัน: ส่ง 16:59:59 UTC → วันเดียวกัน · 17:00:00 UTC → วันถัดไป (เวลาไทย 00:00) |
| **BR-G10** สีแดง | อัตราปกติ **ต่ำกว่า 70.0** → แดง | **69.9 → แดง** (51/73) · **70.0 → ไม่แดง** (7/10) · **70.1 → ไม่แดง** (47/67) · `NA` → ไม่แดง |
| **BR-G11** CSV | คอลัมน์ตามลำดับ `date,unit,total,ok,warn,alert,invalid,error,ok_rate` · 1 แถวต่อหน่วย · `ok_rate` รูปแบบเดียวกับ `data-ok-rate` | — |
| **BR-G12** สิทธิ์ | ผู้ส่งงาน: ส่งและดูผลของหน่วยตัวเอง · ผู้ตรวจทาน: ดูทุกหน่วย แก้ผล ดูรายงาน · ผู้ดูแลระบบ: `/telemetry` อย่างเดียว · ไม่มีสิทธิ์ → พากลับ `/login` หรือ 403 | — |

### 2.2 กติกาเฉพาะโจทย์ (R1–R4)

| รหัส | กติกา | ค่าขอบ 3 จุด (ชื่อไฟล์จำลอง → สถานะ) |
|---|---|---|
| **BR-R1** เม็ดเลือดขาวมาก | `wbc` = 2 → `WARN` · `wbc` ≥ 3 → `ALERT` | เส้น 2: `r11_w1_p1` → `OK` · `r11_w2_p1` → `WARN` · `r11_w3_p1` → `ALERT` · เส้น 3: `r11_w2_p1` → `WARN` · `r11_w3_p1` → `ALERT` · `r11_w4_p1` → `ALERT` |
| **BR-R2** เกล็ดเลือดจับกลุ่ม | `plt` ≥ 4 → อย่างน้อย `WARN` | `r11_w1_p3` → `OK` · `r11_w1_p4` → `WARN` · `r11_w1_p5` → `WARN` |
| **BR-R3** เม็ดเลือดแดงน้อย | 5 ≤ `rbc` ≤ 7 → `WARN` · `rbc` < 5 → `ALERT` | เส้น 8: `r7_w1_p1` → `WARN` · `r8_w1_p1` → `OK` · `r9_w1_p1` → `OK` · เส้น 5: `r4_w1_p1` → `ALERT` · `r5_w1_p1` → `WARN` · `r6_w1_p1` → `WARN` |
| **BR-R4** ภาพใช้ไม่ได้ | T = 0 หรือ T > 40 → `INVALID` | เส้น 40: `r37_w1_p1` (T 39) → `OK` · `r38_w1_p1` (T 40) → `OK` · `r39_w1_p1` (T 41) → `INVALID` · เส้น 1: `r0_w0_p0` (T 0) → `INVALID` · `r0_w1_p0` (T 1) → `ALERT` · `r0_w1_p1` (T 2) → `ALERT` |

ไม่เข้ากติกาใด → `OK` · ชื่อไฟล์ที่ไม่ตรงรูปแบบ (เช่น `slide.jpg`) → ค่าตั้งต้น `r12_w1_p1` → `OK`

---

## 3. Non-Functional Requirements (NFR · 12 ข้อ)

| รหัส | หมวด | Requirement | ค่าที่วัด | วิธีวัด |
|---|---|---|---|---|
| NFR-01 | Performance (SLO) | p95 ของ `latency_ms` ต่อคำขอ | **≤ 500 ms** | `loadgen` closed-loop ผ่าน NGINX · nearest-rank บนคำขอที่สำเร็จในช่วงวัด 60 วินาที |
| NFR-02 | Reliability (SLO) | error rate ต่อขั้นโหลด | **< 1%** (ถึง 1% ไม่ผ่าน) | `loadgen_raw.jsonl` · HTTP ≠ 200 · timeout 60 วินาที · เชื่อมต่อไม่ได้ |
| NFR-03 | Quality | `status_agreement` ของโมเดลที่เทรนบนชุดวัดผลลับ 36 ภาพ | **≥ 70.0** | `predictions.jsonl` · R1–R4 + G7 เทียบเฉลย ทศนิยม 1 ตำแหน่ง |
| NFR-04 | Quality | `status_agreement` ของโมเดลที่เทรน − ของ Baseline (checkpoint จบ epoch 3) | **≥ 5.0** จุด | `predictions.jsonl` เทียบ `baseline_predictions.jsonl` |
| NFR-05 | Availability | Failover: หยุดกลุ่ม GPU 1 ที่วินาทีที่ 30 ของการยิง N_f = max(1, ⌊ความจุ c3 × 0.5⌋) ผู้ใช้ 90 วินาที | error ช่วง [40, 90) = **0** | `failover_timeline.json` · `nginx_error.log` |
| NFR-06 | Throughput (โหมดจำลอง) | ชุด 30 รายการได้สถานะสุดท้ายครบ | **≤ 60 วินาที** | Playwright · `MOCK_DELAY_MS=200` |
| NFR-07 | Deployability | `cp .env.example .env && docker compose up -d --build` แล้ว `/api/health` ตอบ 200 | **≤ 600 วินาที** โดยไม่แก้ไฟล์ | fresh clone |
| NFR-08 | Security | เครื่องที่เช่ารับเฉพาะคำขอที่มี `Authorization: Bearer <AI_API_KEY>` · พอร์ตที่เปิดออกอินเทอร์เน็ตมีเพียง 8080 · upstream เป็น `127.0.0.1` เท่านั้น · ไม่มี key / token / `.env` / Playwright storage state ในทุก branch · ภาพในหลักฐานปิดบังอีเมล ยอดเครดิต และ key | 0 ความลับใน `git log --all -p` | สแกนก่อนส่ง · curl ไม่มี key ได้ 401 |
| NFR-09 | Data governance | ภาพชุดวัดผลลับไม่ออกนอกเครื่องที่เช่า · ไม่ใช้ Test Set 36 ภาพของ Dataset ในการเทรน เลือก checkpoint หรือ `conf_threshold` | 0 รายการซ้ำใน `split.json` (K6) | sha256 ของภาพ |
| NFR-10 | Training budget | ช่วง `train` บนเครื่องที่เช่า (เทรน ≥ 10 epoch) | **≤ 60 นาที** | `train-log.csv` · heartbeat (K5) |
| NFR-11 | Usability | `/results` แสดงทุกรายการในหน้าเดียวไม่แบ่งหน้า | ≥ 300 แถว โหลด ≤ 3 วินาที | Playwright |
| NFR-12 | Cost | ค่าเช่า GPU รวมทั้ง 2 ข้อ | ≤ 5.00 USD | `vast_billing.csv` · `cost.md` |

---

## 4. ตาราง User Story → Requirement

| User Story | ลำดับ | Requirement |
|---|---|---|
| US-01 เข้าสู่ระบบ | Must | FR-01 · BR-G12 |
| US-02 ส่งหลายภาพ | Must | FR-02 · FR-03 · FR-04 · BR-G1 |
| US-03 ปฏิเสธไฟล์ผิด | Must | FR-03 · BR-G2 |
| US-04 ชุดด่วน | Must | FR-02 · FR-03 · BR-G3 |
| US-05 ด่วนก่อนแต่ปกติไม่ค้าง | Must | FR-05 · BR-G4 |
| US-06 คิวเต็ม | Must | FR-03 · BR-G6 · FR-12 |
| US-07 ภาพไม่หาย | Must | FR-04 · FR-06 · BR-G5 · FR-16 |
| US-08 จำนวนกับสถานะ | Must | FR-07 · FR-08 |
| US-09 เม็ดเลือดขาว | Must | FR-07 · BR-R1 |
| US-10 เกล็ดเลือด | Must | FR-07 · BR-R2 · BR-G7 |
| US-11 เม็ดเลือดแดง | Must | FR-07 · BR-R3 |
| US-12 ภาพใช้ไม่ได้ | Must | FR-07 · BR-R4 · BR-G7 |
| US-13 เฉพาะหน่วยตัวเอง | Must | FR-08 · BR-G12 |
| US-14 แก้ผล | Must | FR-09 · BR-G8 |
| US-15 รายงานรายวัน | Must | FR-10 · BR-G9 |
| US-16 สีแดง | Should | FR-10 · BR-G10 |
| US-17 CSV | Should | FR-11 · BR-G11 |
| US-18 telemetry | Must | FR-12 · BR-G12 · FR-13 |
| US-19 ตอบเร็ว | Should | FR-20 · FR-22 · NFR-01 · NFR-02 |
| US-20 ความแม่น | Should | FR-19 · FR-21 · NFR-03 · NFR-04 · NFR-09 · NFR-10 |
| US-21 API key และความลับ | Must | FR-17 · NFR-08 · NFR-09 |
| US-22 GPU ล่ม | Should | FR-17 · FR-20 · NFR-05 |
| US-23 ส่งใหม่ | Could | FR-08 · BR-G5 |

ทุกเรื่องที่เป็น Must มี Requirement อย่างน้อย 1 ข้อ · FR-13 · FR-14 · FR-15 · FR-18 รองรับการตรวจของผู้สอน (หมวด V) ไม่มาจากบทสัมภาษณ์โดยตรง
