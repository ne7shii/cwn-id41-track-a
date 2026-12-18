# Exploration · BloodCount (โจทย์ 9 · แทร็ก A · `hw-41a-ycbr98`)

ระยะ D1 · ผลการสำรวจตาม [CHARTERS.md](CHARTERS.md) · black-box (อ่านเฉพาะ `ref/README-hw.md` · `ref/problem.md` · `ref/docs/*.md` ไม่เปิดซอร์ส `web/` `mock-ai/` `nginx/`)

| หัวข้อ | ค่า |
|---|---|
| วันที่สำรวจ | 2026-12-18 (เวลาไทย 06:39–06:57 · UTC 2026-12-17 23:39–23:57) |
| ระบบ | `cp .env.example .env` (`BUG_MODE=0` · `MOCK_DELAY_MS=200`) → `docker compose -p bcd -f docker-compose.yml -f test/compose.d.yml up -d --build` · `/api/health` → 200 `{"status":"ok"}` |
| URL | `http://127.0.0.1:3431` (ดูข้อสังเกต X-1: `host.docker.internal` ในเครื่องนี้ resolve เป็น IPv6 ที่ต่อไม่ได้ · ใช้ 127.0.0.1 พอร์ตเดียวกัน 3431 ของ override `test/compose.d.yml`) |
| เครื่องมือ | `playwright-cli -s=<session>` (headless ตาม `.playwright/cli.config.json`) · `curl` สำหรับ test API / เติมคิว / ตรวจ header · `docker compose stop/start mock-ai-1` |
| ข้อมูล | ภาพสร้างเอง: JPG 64 × 48 สีเดียว 242 ไบต์ (`ffmpeg`) · PNG 170 ไบต์ · GIF จริง 1,057 ไบต์ · JPG ต่อ `0x00` หลัง EOI ให้ได้ 5,242,879 / 5,242,880 / 5,242,881 ไบต์ · `fake.jpg` = ไฟล์ข้อความ · ตั้งชื่อตาม TEST-DATA §1 |
| หลักฐาน | `test/evidence/exploration/<session>/` · ภาพ `NN-*.png` · snapshot `*.yml` · CSV · ล็อก NGINX · **คำสั่ง playwright-cli ที่รันจริงทุกบรรทัด** ใน `commands.txt` ของแต่ละ session |

**สรุป:** สำรวจครบ 4 Charter · ตรวจ 93 จุด (ทุกแถวเขียนผลที่คาดก่อนผลที่พบ) · **ตรง 93 / ไม่ตรง 0** ที่ `BUG_MODE=0` (ในจำนวนนี้ 5 จุดเป็น ⚠️ = ตรงแต่มีข้อสังเกต) · มีข้อสังเกต/คำถามต่อสเปก 9 ข้อ (X-1…X-9) ส่งต่อให้ D2 ใช้ออกแบบ Test Case

สัญลักษณ์: ✅ ตรงกับผลที่คาด · ❌ ไม่ตรง · ⚠️ ตรงแต่มีข้อสังเกต (ดูหัวข้อข้อสังเกต)

---

## C1 · `C1-submit-status` — ส่งชุดและสถานะ R1–R4 / G7 (+ G1 · G2)

ผู้ใช้ `staff1` (U1) · time-box 45 นาที (ใช้จริง ~15 นาที) · หลักฐาน `test/evidence/exploration/C1-submit-status/`

คำสั่งหลักที่ใช้ (เต็มอยู่ใน `commands.txt` 98 บรรทัด):
```bash
playwright-cli -s=C1-submit-status open http://127.0.0.1:3431/login
playwright-cli -s=C1-submit-status fill [data-testid=login-username] staff1
playwright-cli -s=C1-submit-status fill [data-testid=login-password] Hw-test-pass
playwright-cli -s=C1-submit-status click [data-testid=login-submit]
playwright-cli -s=C1-submit-status click [data-testid=submit-files]          # เปิด file chooser
playwright-cli -s=C1-submit-status upload .tmp-D01/c1/r0_w0_p0.jpg … .tmp-D01/c1/slide.jpg   # 27 ไฟล์ TEST-DATA §2
playwright-cli -s=C1-submit-status click [data-testid=submit-send]
playwright-cli -s=C1-submit-status goto http://127.0.0.1:3431/results
playwright-cli -s=C1-submit-status eval "() => [...document.querySelectorAll('[data-testid=result-row]')].map(r=>({...r.dataset}))" --raw
playwright-cli -s=C1-submit-status screenshot --full-page --filename=test/evidence/exploration/C1-submit-status/03-results-27-rows.png
```

### C1-a · R1–R4 + G7 ค่าขอบ (ชุดปกติ 27 ไฟล์ในชุดเดียว)

ผลที่คาด: TEST-DATA §2 (REQUIREMENTS BR-R1–R4 · BR-G7) · `data-status` = `data-original-status` · จำนวนตาม regex ชื่อไฟล์ (DESIGN §7.3) · ผลที่พบ: `03-results-27-rows.json` · `03-results-27-rows.png`

| # | ไฟล์ (รหัส TD) | ผลที่คาด (สถานะ · rbc/wbc/plt) | ผลที่พบ (`data-status`/`data-original-status` · rbc/wbc/plt) | ตรง |
|---|---|---|---|---|
| 1 | `r11_w1_p1.jpg` (TD-R1-1 · TD-ANS-1) | `OK` · 11/1/1 (กรอบหลอก conf 0.12 ไม่นับ) | `OK`/`OK` · 11/1/1 | ✅ |
| 2 | `r11_w2_p1.jpg` (TD-R1-2) | `WARN` · 11/2/1 | `WARN`/`WARN` · 11/2/1 | ✅ |
| 3 | `r11_w3_p1.jpg` (TD-R1-3) | `ALERT` | `ALERT`/`ALERT` · 11/3/1 | ✅ |
| 4 | `r11_w4_p1.jpg` (TD-R1-4) | `ALERT` | `ALERT`/`ALERT` · 11/4/1 | ✅ |
| 5 | `r11_w1_p3.jpg` (TD-R2-1) | `OK` | `OK`/`OK` | ✅ |
| 6 | `r11_w1_p4.jpg` (TD-R2-2) | `WARN` | `WARN`/`WARN` | ✅ |
| 7 | `r11_w1_p5.jpg` (TD-R2-3) | `WARN` | `WARN`/`WARN` | ✅ |
| 8 | `r4_w1_p1.jpg` (TD-R3-1) | `ALERT` | `ALERT`/`ALERT` · 4/1/1 | ✅ |
| 9 | `r5_w1_p1.jpg` (TD-R3-2) | `WARN` | `WARN`/`WARN` | ✅ |
| 10 | `r6_w1_p1.jpg` (TD-R3-3) | `WARN` | `WARN`/`WARN` | ✅ |
| 11 | `r7_w1_p1.jpg` (TD-R3-4) | `WARN` | `WARN`/`WARN` | ✅ |
| 12 | `r8_w1_p1.jpg` (TD-R3-5) | `OK` | `OK`/`OK` | ✅ |
| 13 | `r9_w1_p1.jpg` (TD-R3-6) | `OK` | `OK`/`OK` | ✅ |
| 14 | `r0_w0_p0.jpg` (TD-R4-1 · T 0) | `INVALID` | `INVALID`/`INVALID` · 0/0/0 | ✅ |
| 15 | `r0_w1_p0.jpg` (TD-R4-2 · T 1) | `ALERT` (R3) | `ALERT`/`ALERT` | ✅ |
| 16 | `r0_w1_p1.jpg` (TD-R4-3 · T 2) | `ALERT` | `ALERT`/`ALERT` | ✅ |
| 17 | `r37_w1_p1.jpg` (TD-R4-4 · T 39) | `OK` | `OK`/`OK` | ✅ |
| 18 | `r38_w1_p1.jpg` (TD-R4-5 · T 40) | `OK` | `OK`/`OK` | ✅ |
| 19 | `r39_w1_p1.jpg` (TD-R4-6 · T 41) | `INVALID` | `INVALID`/`INVALID` | ✅ |
| 20 | `r39_w3_p0.jpg` (TD-PRI-1) | `INVALID` (R4 > R1) | `INVALID`/`INVALID` | ✅ |
| 21 | `r6_w3_p1.jpg` (TD-PRI-2) | `ALERT` (R1 > R3) | `ALERT`/`ALERT` | ✅ |
| 22 | `r6_w1_p4.jpg` (TD-PRI-3) | `WARN` (R2 + R3) | `WARN`/`WARN` | ✅ |
| 23 | `r11_w3_p4.jpg` (TD-PRI-4) | `ALERT` | `ALERT`/`ALERT` | ✅ |
| 24 | `r4_w30_p6.jpg` (TD-PRI-5 · T 40) | `ALERT` (ยังไม่ INVALID) | `ALERT`/`ALERT` · 4/30/6 | ✅ |
| 25 | `slide.jpg` (TD-MOCK-1) | `OK` · 12/1/1 | `OK`/`OK` · 12/1/1 | ✅ |
| 26 | `r11_w2_p1_a.jpg` (TD-MOCK-2) | `WARN` · 11/2/1 | `WARN`/`WARN` · 11/2/1 | ✅ |
| 27 | `r11_w1_p4.png` (TD-MOCK-3) | `WARN` · รับ PNG | `WARN`/`WARN` · 11/1/4 | ✅ |

### C1-b · แถวผลและการส่ง (FR-02 · FR-08)

| # | สิ่งที่ตรวจ | ผลที่คาด (อ้างอิง) | ผลที่พบ | ตรง |
|---|---|---|---|---|
| 28 | ส่ง 27 ไฟล์เป็น 1 ชุด | 201 · ข้อความรับแล้ว · 1 ไฟล์ = 1 รายการ (FR-02) | `role=status` "รับแล้ว 27 รายการ · ดูผล" · 27 `result-row` (`02-submit-accepted.png`) | ✅ |
| 29 | แอตทริบิวต์ `result-row` | `data-item` `data-unit` `data-urgent` `data-status` `data-original-status` `data-seq` `data-attempts` `data-upstream` `data-request-id` (DESIGN §7.4) | ครบทุกตัว · `data-request-id` 32 hex · มี `data-rbc` `data-wbc` `data-plt` `data-id` เพิ่ม · คอลัมน์ "เวลาส่ง·หน่วย·ไฟล์·ด่วน·สถานะ·ผลโมเดล·rbc·wbc·plt·ลำดับ·ส่ง (ครั้ง)·upstream·request id·แก้ผล" | ✅ |
| 30 | เรียงใหม่อยู่บน | `ORDER BY received_at DESC, id DESC` (DESIGN §7.4) | ชุดเดียวกันเรียง id มาก→น้อย (`slide.jpg` seq 27 อยู่บนสุด) · ชุดหลังอยู่บนชุดก่อน | ✅ |
| 31 | ชุด 30 ไฟล์ (TD-G1-1 · NFR-06) | 201 · 30 แถวได้ `OK` ครบ ≤ 60 วินาที | "รับแล้ว 30 รายการ" · 30 `OK` · วัดซ้ำด้วย API: ครบใน **1,135 ms** · ใช้ทั้ง `:8101` และ `:8201` (`09-g1-30-files.png` · `10-results-30-ok.png`) | ✅ |

### C1-c · G1 · G2 การปฏิเสธทั้งชุด

| # | ข้อมูล (TD) | ผลที่คาด (อ้างอิง) | ผลที่พบ | ตรง |
|---|---|---|---|---|
| 32 | 31 ไฟล์ (TD-G1-2) | 400 · `submit-error` · ไม่มีแถวใหม่ (BR-G1 · FR-03) | `POST /api/batches` → **400** `{"ok":false,"rule":"G1","error":"ส่งได้ชุดละไม่เกิน 30 ภาพ (เลือกมา 31 ภาพ)"}` · แถวยังเป็น 27 (`04-g1-31-files.png` · `14-submit-error-31-snapshot.yml`) | ✅ |
| 33 | 0 ไฟล์ กด `submit-send` (TD-G1-3) | ปฏิเสธ · `submit-error` | "กรุณาเลือกภาพอย่างน้อย 1 ภาพ (ชุดละ 1–30 ภาพ)" · ไม่มีแถวใหม่ (`05-g1-0-files.png`) | ✅ |
| 34 | 1 ไฟล์ (TD-G1-4) | รับ | 201 "รับแล้ว 1 รายการ" (ข้อ 35–36) | ✅ |
| 35 | `r11_w1_p1_5mb.jpg` 5,242,880 ไบต์ (TD-G2-1) | รับ · `OK` | รับ · `OK` (`11-g2-5242880.png`) | ✅ |
| 36 | `r11_w1_p1_4mb.jpg` 5,242,879 ไบต์ (TD-G2-3) | รับ | รับ · `OK` (`12-g2-5242879.png`) | ✅ |
| 37 | 5,242,881 ไบต์ + ไฟล์ปกติ 2 (TD-G2-2) | 400 ทั้งชุด · ไม่มีแถวใหม่ | `submit-error` "ไฟล์ "r11_w1_p1_5mb1.jpg" ใหญ่เกิน 5 MB (5,242,880 ไบต์) ทั้งชุดถูกปฏิเสธ" · แถวไม่เพิ่ม (`06-…png`) | ✅ |
| 38 | GIF จริง + JPG 1 (TD-G2-4) | 400 ทั้งชุด | "ไฟล์ "r11_w1_p1.gif" ไม่ใช่ภาพ JPG หรือ PNG ทั้งชุดถูกปฏิเสธ" · แถวไม่เพิ่ม (`07-…png`) | ✅ |
| 39 | `fake.jpg` ข้อความ (TD-G2-5) | 400 (magic bytes ไม่ใช่ JPG) | "ไฟล์ "fake.jpg" ไม่ใช่ภาพ JPG หรือ PNG …" (`08-g2-fake-jpg.png`) | ✅ |
| 40 | (สำรวจเพิ่ม) `r11_w2_p1_up.JPG` + `r11_w3_p1_e.jpeg` | DESIGN §6.1 รับนามสกุล `.jpg` `.jpeg` `.png` (ไม่ระบุตัวพิมพ์) | รับทั้ง 2 · `WARN` 11/2/1 · `ALERT` 11/3/1 (`13-ext-upper-jpeg.png`) | ⚠️ X-6 |

---

## C2 · `C2-queue-urgent` — ลำดับคิวและงานด่วน (G3–G6)

ผู้ใช้ `staff1` (ส่ง) · `admin1` (`telemetry-pending`) · time-box 45 นาที (ใช้จริง ~12 นาที) · หลักฐาน `test/evidence/exploration/C2-queue-urgent/`

คำสั่งหลักที่ใช้ (เต็มใน `commands.txt` 163 บรรทัด):
```bash
curl -X POST http://127.0.0.1:3431/api/test/reset -H 'X-Test-Key: hw-test-key'
curl -X POST http://127.0.0.1:3431/api/test/dispatcher -H 'X-Test-Key: hw-test-key' -H 'Content-Type: application/json' -d '{"paused":true}'
playwright-cli -s=C2-queue-urgent click [data-testid=submit-files]
playwright-cli -s=C2-queue-urgent upload .tmp-D01/ua/u_a1.jpg … u_a5.jpg
playwright-cli -s=C2-queue-urgent check [data-testid=submit-urgent]
playwright-cli -s=C2-queue-urgent click [data-testid=submit-send]
playwright-cli -s=C2-queue-urgent goto http://127.0.0.1:3431/results
playwright-cli -s=C2-queue-urgent eval "() => [...document.querySelectorAll('[data-testid=result-row]')].map(r=>r.dataset.item+' '+r.dataset.urgent+' seq='+r.dataset.seq)" --raw
playwright-cli -s=C2-queue-urgent requests                 # หา POST /api/batches ที่ได้ 429
playwright-cli -s=C2-queue-urgent response-headers 265     # retry-after: 60
```

| # | สิ่งที่ตรวจ (TD) | ผลที่คาด (อ้างอิง) | ผลที่พบ | ตรง |
|---|---|---|---|---|
| 41 | ชุดด่วน 6 (TD-G3-3) | 400 ทั้งชุด "ชุดด่วนส่งได้ไม่เกิน 5 ภาพ" (BR-G3 · DESIGN §6.1) | `submit-error` "ชุดด่วนส่งได้ไม่เกิน 5 ภาพ" · ไม่มีแถว · API: 400 `rule:"G3"` (`01-g3-urgent-6.png` · `21-submit-urgent6-error-snapshot.yml`) | ✅ |
| 42 | ชุดด่วน 5 (TD-G3-2) | รับ · `data-urgent="true"` ครบ 5 | รับ 5 · `urg=true` ทั้ง 5 (`02-…png` · `04-results-urgent-9.png`) | ✅ |
| 43 | ชุดด่วน 4 (TD-G3-1) | รับ · `data-urgent="true"` | รับ 4 · `urg=true` | ✅ |
| 44 | TD-G4-1: หยุด → ปกติ 10 → ด่วน 5 → ด่วน 5 → เปิด | seq 1–4 ด่วน · 5 ปกติ · 6–9 ด่วน · 10 ปกติ · 11–12 ด่วน · 13–20 ปกติ (BR-G4 · DESIGN §6.3) | ขณะหยุด: 20 แถว `QUEUED` `data-seq` ว่าง `data-attempts=0` (`08-…png`) · หลังเปิด: `1:U(u_a1) 2:U 3:U 4:U(u_a4) 5:N(n_01) 6:U(u_a5) 7:U(u_b1) 8:U 9:U(u_b3) 10:N(n_02) 11:U(u_b4) 12:U(u_b5) 13–20:N(n_03…n_10)` (`09-g4-1-after-resume.png`) | ✅ |
| 45 | TD-G4-2: ด่วน 5 + 5 ไม่มีปกติ | seq 1–10 ด่วนทั้งหมด (ติดกัน > 4 ได้) | seq 1–10 = u_a1…u_a5, u_b1…u_b5 ทั้งหมด U (`12-…png`) | ✅ |
| 46 | TD-G4-3: ปกติ 2 → ด่วน 3 | seq 1–3 ด่วน · 4–5 ปกติ | `1:U 2:U 3:U 4:N(n_01) 5:N(n_02)` (`15-…png`) | ✅ |
| 47 | ในกลุ่มเดียวกันเรียงตามเวลารับ | FIFO ตาม `received_at` (BR-G4) | ปกติ n_01→n_10 และด่วน u_a→u_b เรียงตามลำดับส่งทุกกรณี | ✅ |
| 48 | TD-G6-1: P = 199 → ส่งปกติ 1 | รับ (P + n = 200) (BR-G6) | 201 "รับแล้ว 1 รายการ" (`16-…png`) | ✅ |
| 49 | TD-G6-2: P = 200 → ส่งปกติ 1 | 429 · `Retry-After: 60` · `submit-error` · P ยัง 200 | `[POST] /api/batches => [429]` · header `retry-after: 60` · body `{"rule":"G6","retryAfter":60,"pending":200}` · `submit-error` "คิวเต็ม (ค้าง 200 ภาพ) ลองใหม่ในอีก 60 วินาที" (`17-…png`) | ✅ |
| 50 | TD-G6-4: P = 200 → ชุดด่วน 5 | รับ · `telemetry-pending` = 200 | รับ 5 · `admin1` เห็น `telemetry-pending` = **200** (`18-…png` · `19-g6-4-telemetry-pending-200.png`) | ✅ |
| 51 | TD-G6-3: P = 180 → ปกติ 19 | รับ (199) | 201 | ✅ |
| 52 | TD-G6-5: P = 190 → ปกติ 30 | 429 · `Retry-After: 180` (⌈20 ÷ 8⌉ = 3) | 429 · `retry-after: 180` | ✅ |
| 53 | สูตร: P = 190 + 18 (208) / + 19 (209) | 60 / 120 (REQUIREMENTS BR-G6 ตัวอย่างสูตร) | 429 `retry-after: 60` / 429 `retry-after: 120` | ✅ |
| 54 | (สำรวจเพิ่ม) P = 190 ยิงชุดปกติ 10 พร้อมกัน 4 ชุด | รับได้ 1 ชุดเท่านั้น (advisory lock · DESIGN §6.2) | 201 × 1 · 429 × 3 · คิวไม่เกิน 200 | ✅ |
| 55 | คิวระบายหลังเปิด Dispatcher | `telemetry-pending` กลับเป็น 0 | 0 ภายใน ~7 วินาที (200 รายการ) · `upstream-row` 2 แถว count 100/100 (`20-telemetry-after-drain.png`) | ✅ |

---

## C3 · `C3-override-auth-report` — แก้ผล · สิทธิ์ · รายงาน (G8–G12)

ผู้ใช้ `reviewer1` · `staff1` · `staff2` · `admin1` · time-box 45 นาที (ใช้จริง ~15 นาที) · หลักฐาน `test/evidence/exploration/C3-override-auth-report/`

คำสั่งหลักที่ใช้ (เต็มใน `commands.txt` 166 บรรทัด):
```bash
playwright-cli -s=C3-override-auth-report fill [data-testid=login-password] wrong-pass
playwright-cli -s=C3-override-auth-report click '[data-item="r11_w1_p1_01.jpg"] [data-testid=override-open]'
playwright-cli -s=C3-override-auth-report select [data-testid=override-status] WARN
playwright-cli -s=C3-override-auth-report fill [data-testid=override-reason] blurry-09
playwright-cli -s=C3-override-auth-report click [data-testid=override-submit]
playwright-cli -s=C3-override-auth-report goto http://127.0.0.1:3431/report
playwright-cli -s=C3-override-auth-report click [data-testid=report-export-csv]     # ดาวน์โหลด bloodcount-report-2026-12-18.csv
playwright-cli -s=C3-override-auth-report fill [data-testid=report-date] 2026-12-17
playwright-cli -s=C3-override-auth-report cookie-clear
```

### C3-a · เข้าสู่ระบบและสิทธิ์ (FR-01 · BR-G12)

| # | สิ่งที่ตรวจ (TD) | ผลที่คาด (อ้างอิง) | ผลที่พบ | ตรง |
|---|---|---|---|---|
| 56 | `staff1` / `wrong-pass` (TD-LOGIN-1) | `login-error` · ยังอยู่ `/login` | อยู่ `/login` · `login-error` "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" (`01-login-wrong-pass.png`) | ✅ |
| 57 | `staff2` ส่ง 1 ภาพแล้วเปิด `/results` ขณะมีแถว U1 67 แถว (TD-G12-1) | ไม่เห็นแถว U1 | เห็น `{"U2":1}` เท่านั้น · `override-open` = 0 · `fetch('/api/results?unit=U1')` จาก staff2 ก็ได้ 0 รายการของ U1 (`20-staff2-results-U2-only.png`) | ✅ |
| 58 | `staff1` เปิด `/results` | เห็นเฉพาะ U1 · ไม่มี `override-open` (DESIGN §7.4) | `{"U1":67}` · `override-open` = 0 | ✅ |
| 59 | `reviewer1` เปิด `/results` (TD-G12-6) | เห็นทั้ง U1 และ U2 · มี `override-open` | `{"U2":1,"U1":67}` · `override-open` 68 (`23-reviewer-results-U1-U2.png`) | ✅ |
| 60 | `admin1` เปิด `/submit` · `POST /api/batches` (TD-G12-2) | redirect `/login` · 403 | 307 → `/login?next=%2Fsubmit&denied=1` · API 403 `{"error":"ไม่มีสิทธิ์"}` (`22-admin1-submit-redirect.png`) | ✅ |
| 61 | `admin1` เรียก override (TD-G12-3) | 403 | 403 | ✅ |
| 62 | `staff1` เปิด `/telemetry` (TD-G12-4) · `/report` (TD-G12-5) | redirect `/login` หรือ 403 | 307 → `/login?next=%2Ftelemetry&denied=1` · `/login?next=%2Freport&denied=1` (`21-staff1-telemetry-redirect.png`) | ✅ |
| 63 | `staff1` เรียก `POST /api/items/:id/override` ตรง (TD-G8-6) | 403 | 403 `{"error":"ไม่มีสิทธิ์"}` | ✅ |
| 64 | ตารางสิทธิ์หน้าเว็บที่เหลือ | reviewer: `/results` `/report` เท่านั้น · admin: `/telemetry` อย่างเดียว (BR-G12) | reviewer `/submit` `/telemetry` → 307 login · admin `/results` `/report` → 307 login · reviewer `POST /api/batches` 403 · staff1/admin1 `GET /api/report.csv` 403 | ✅ |
| 65 | ไม่ได้เข้าสู่ระบบ | API ตอบ 401 · หน้า redirect `/login` (DESIGN §7.4) | override / batches / report.csv → 401 "กรุณาเข้าสู่ระบบ" · ออกจากระบบแล้วเปิด `/results` → `/login?next=%2Fresults` | ✅ |

### C3-b · แก้ผล G8 (FR-09)

ข้อมูล: reset → `staff1` ส่ง 7 `r11_w1_p1_0N` + 3 `r11_w3_p1_0N` (ชุด 10) และ 5 `r0_w0_p0_0N` + 2 `poison_x_0N` (ชุด 7)

| # | สิ่งที่ตรวจ (TD) | ผลที่คาด (อ้างอิง) | ผลที่พบ | ตรง |
|---|---|---|---|---|
| 66 | `blurry-09` 9 ตัว OK→WARN (TD-G8-1) | ปฏิเสธ · `override-error` · สถานะยัง `OK` (BR-G8) | "เหตุผลต้องมีอย่างน้อย 10 ตัวอักษร (ตอนนี้ 9 ตัวอักษร)" · `OK`/`OK` · ตรวจที่ API ตรงด้วย: 400 (`07-g8-1-reason9.png`) | ✅ |
| 67 | `"  abcdefghi  "` (TD-G8-5) | ปฏิเสธ (9 หลัง trim) | ปฏิเสธ "(ตอนนี้ 9 ตัวอักษร)" (`08-g8-5-trim9.png`) | ✅ |
| 68 | `blurry-010` 10 ตัว (TD-G8-2) | รับ · `data-status="WARN"` · `data-original-status="OK"` | `WARN` / orig `OK` (`09-…png`) | ✅ |
| 69 | `blurry-0011` 11 ตัว OK→ALERT (TD-G8-3) | รับ | `ALERT` / orig `OK` | ✅ |
| 70 | `ภาพเบลอมาก` 10 code point INVALID→ALERT (TD-G8-4) | รับ | `ALERT` / orig `INVALID` (`11-g8-4-thai10.png`) | ✅ |
| 71 | แถว `ERROR` | ไม่มี `override-open` · แก้ไม่ได้ (DESIGN §4 · §7.4) | ไม่มีปุ่ม · API ตรง → **409** "รายการที่ประมวลผลไม่สำเร็จ (ERROR) แก้ผลไม่ได้" · ส่ง `status:"ERROR"` → 400 | ✅ |
| 72 | ตัวเลือก `override-status` · ข้อมูลที่เก็บ | OK · WARN · ALERT · INVALID · เก็บสถานะเดิม ผู้แก้ เวลา เหตุผล (FR-09) | ตัวเลือก `OK,WARN,ALERT,INVALID` · คำตอบ API มี `override:{by:"reviewer1",reason,at,oldStatus,newStatus}` · `modelStatus` คงเดิม | ✅ |

### C3-c · รายงาน G9 · G10 · G11 (FR-10 · FR-11)

| # | ข้อมูล (TD) | ผลที่คาด `report-row` U1 (TEST-DATA §3.1) | ผลที่พบ | ตรง |
|---|---|---|---|---|
| 73 | TD-G9-1 (7 OK · 3 ALERT · 5 INVALID · 2 ERROR) | total 17 · `70.0` · `none` · U2 total 0 `NA` · `report-date` = วันนี้ Asia/Bangkok | `date=2026-12-18` · U1 total=17 ok=7 warn=0 alert=3 inv=5 err=2 rate=`70.0` `none` · U2 total=0 `NA` `none` (`05-report-G9-1.png`) | ✅ |
| 74 | TD-G11-1 กด `report-export-csv` | `date,unit,total,ok,warn,alert,invalid,error,ok_rate` · `<วันนี้>,U1,17,7,0,3,5,2,70.0` · `<วันนี้>,U2,0,0,0,0,0,0,NA` | ไฟล์ `bloodcount-report-2026-12-18.csv` ตรงทุกบรรทัด (LF) · `curl /api/report.csv?date=…` ได้ค่าเดียวกัน `content-type: text/csv` (`06-report-G11-1.csv`) | ✅ |
| 75 | หลังแก้ผล 3 แถว (OK→WARN · OK→ALERT · INVALID→ALERT) | ใช้สถานะหลังแก้: ok 5 · warn 1 · alert 5 · inv 4 · err 2 → 5/11 = 45.45 → `45.5` · `red` (BR-G9 · G10) | total=17 ok=5 warn=1 alert=5 inv=4 err=2 rate=`45.5` `red` (`13-report-after-overrides-red.png`) | ✅ |
| 76 | เปลี่ยน `report-date` เป็นเมื่อวาน | ทุกหน่วย 0 · `NA` | U1/U2 total=0 `NA` `none` (`14-report-yesterday.png`) | ✅ |
| 77 | TD-G10-2 (7 OK · 3 ALERT) | `70.0` · `none` | `70.0` `none` | ✅ |
| 78 | TD-G9-4 (G10-2 แล้วแก้ ALERT→OK 1) | 8 · 0 · 2 → `80.0` · `none` | ok=8 alert=2 `80.0` `none` (`15-…png`) | ✅ |
| 79 | TD-G9-3 (7 OK · 9 WARN) | `43.8` (43.75 ปัดครึ่งขึ้น) · `red` | `43.8` `red` (`16-…png`) | ✅ |
| 80 | TD-G9-2 (INVALID 3 อย่างเดียว) | `NA` · `none` | total=3 `NA` `none` | ✅ |
| 81 | TD-G10-1 (51 OK · 22 WARN · 3 ชุด) | `69.9` · `red` | total=73 `69.9` `red` (`17-…png`) | ✅ |
| 82 | TD-G10-3 (47 OK · 20 WARN) | `70.1` · `none` | total=67 `70.1` `none` (`18-…png`) | ✅ |

---

## C4 · `C4-telemetry-upstream` — telemetry · upstream · ความล้มเหลว

ผู้ใช้ `admin1` · `staff1` · time-box 40 นาที (ใช้จริง ~12 นาที) · หลักฐาน `test/evidence/exploration/C4-telemetry-upstream/`

คำสั่งหลักที่ใช้ (เต็มใน `commands.txt` 94 บรรทัด):
```bash
playwright-cli -s=C4-telemetry-upstream upload .tmp-D01/g5/poison_x.jpg .tmp-D01/g5/r11_w1_p1.jpg .tmp-D01/g5/r11_w2_p1_fail2.jpg
playwright-cli -s=C4-telemetry-upstream eval "() => [...document.querySelectorAll('[data-testid=result-row]')].map(r=>r.dataset.item+':'+r.dataset.status+'/'+r.dataset.attempts).join(' ')" --raw
playwright-cli -s=C4-telemetry-upstream goto http://127.0.0.1:3431/telemetry
playwright-cli -s=C4-telemetry-upstream eval "() => document.querySelector('[data-testid=telemetry-pending]').innerText+' | '+[...document.querySelectorAll('[data-testid=upstream-row]')].map(r=>r.dataset.upstream+' '+r.dataset.state+' '+r.dataset.count).join(' ; ')" --raw
docker compose -p bcd -f docker-compose.yml -f test/compose.d.yml stop mock-ai-1    # แล้ว start
playwright-cli -s=C4-telemetry-upstream snapshot --filename=test/evidence/exploration/C4-telemetry-upstream/10-telemetry-snapshot.yml
```

| # | สิ่งที่ตรวจ (TD) | ผลที่คาด (อ้างอิง) | ผลที่พบ | ตรง |
|---|---|---|---|---|
| 83 | TD-G5-1 `r11_w2_p1_fail2.jpg` | `WARN` `data-attempts="3"` (BR-G5 · DESIGN §6.4) | `WARN` / attempts 3 (`02-g5-results.png`) | ✅ |
| 84 | TD-G5-1 `poison_x.jpg` | `ERROR` `data-attempts="3"` · ไม่มีครั้งที่ 4 | `ERROR` / attempts 3 · เฝ้าดูต่อ 4 วินาทีไม่เพิ่มเป็น 4 | ⚠️ X-3 |
| 85 | TD-G5-1 `r11_w1_p1.jpg` | `OK` `data-attempts="1"` | `OK` / 1 | ✅ |
| 86 | หลัง reset · `/telemetry` | สถิติ upstream ถูกล้าง (DESIGN §7.3) | `telemetry-pending` 0 · ไม่มี `upstream-row` | ✅ |
| 87 | TD-LB-1 ส่ง 30 ภาพ | `upstream-row` 2 แถว `data-count` > 0 ทั้งคู่ · ล็อกมี `:8101` และ `:8201` (FR-17) | `172.18.0.2:8101 up 15` · `172.18.0.4:8201 up 15` · `logs/nginx_access.log` 15 + 15 บรรทัดรูปแบบ `hw` ลงท้าย `hw-41a-ycbr98` (`03-lb-1-telemetry.png` · `04-lb-1-nginx_access.log`) | ⚠️ X-5 |
| 88 | TD-FO-1 stop `mock-ai-1` → 10 วินาที → ส่ง 20 | 20 แถวสถานะสุดท้ายไม่ใช่ `ERROR` · `:8201` = `down` (NFR-05 · DESIGN §6.5) | 20 `OK` attempts 1 ทั้งหมด (16 ตอบจาก `:8101` ตรง · 4 แถว `data-upstream="172.18.0.4:8201, 172.18.0.2:8101"`) · `:8201 down count=15` · `nginx_error.log` "upstream timed out … while connecting to upstream … 8201" (`05-fo-1-telemetry-down.png` · `06-fo-1-nginx_access.log`) | ⚠️ X-4 |
| 89 | TD-FO-2 start `mock-ai-1` → ส่ง 30 | `:8201` กลับ `up` · `data-count` เพิ่ม | ก่อนมีงาน: ยัง `down` 15 · หลังส่ง 30: `up` 27 · ส่งอีก 30: `up` 42 (`07-fo-2-telemetry-up.png`) | ✅ |
| 90 | test API key | `X-Test-Key` ผิด/ไม่มี → 404 (FR-15) | `hw-test-key` → 200 · `wrong` → 404 · ไม่มี header → 404 · `GET /api/test/reset` → 404 | ✅ |
| 91 | `GET /api/health` | 200 `{"status":"ok"}` (FR-14) | 200 `{"status":"ok"}` | ✅ |
| 92 | `build-stamp` ทุกหน้า | `hw-41a-ycbr98 · mock · <sha 7> · <UTC ISO Z>` (FR-13 · DESIGN §7.4) | `/login` `/submit` `/results` `/report` `/telemetry` ทุกหน้า: `hw-41a-ycbr98 · mock · 0000000 · 2026-12-17T23:54:13Z` (เวลาตรงกับ `date -u`) (`08-build-stamp-results.png`) | ⚠️ X-2 |
| 93 | `/results` ≥ 300 แถว (NFR-11) | หน้าเดียว ไม่แบ่งหน้า · โหลด ≤ 3 วินาที | 330 แถว ไม่มีตัวแบ่งหน้า · `domContentLoaded` 209 ms · `load` 321 ms (`09-results-330-rows.png`) | ✅ |

(จำนวนรวม: C1 40 · C2 15 · C3 27 · C4 11 = 93 แถวตรวจ · บางแถวรวมหลายจุดตรวจ · ทุกแถวตรงกับผลที่คาด ไม่พบ ❌ ที่ `BUG_MODE=0`)

---

## ข้อสังเกต / คำถามต่อสเปก (ส่งต่อ D2 · D4)

| รหัส | เรื่อง | รายละเอียด | ข้อเสนอสำหรับ Test Plan / สคริปต์ |
|---|---|---|---|
| X-1 | URL ทดสอบ | ในเครื่องนี้ `host.docker.internal` resolve เป็น IPv6 `fdc4:…::254` ที่ "Network is unreachable" · `127.0.0.1:3431` ใช้ได้ | ให้ `BASE_URL` ตั้งค่าได้ (ค่าเริ่ม `http://127.0.0.1:3431`) |
| X-2 | `build-stamp` commit = `0000000` | โฟลเดอร์ `app/` ไม่ใช่ git repo ในสภาพแวดล้อมนี้ จึงน่าจะเป็นค่า fallback · FR-13 ต้องการ commit แบบสั้น | TC ตรวจรูปแบบ `^hw-41a-ycbr98 · mock · [0-9a-f]{7} · \d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$` · บันทึกว่าค่าจริงต้องตรวจใน repo จริง |
| X-3 | `data-original-status` ของแถว `ERROR` = `ERROR` | DESIGN §7.4 ว่า "ว่างจนกว่าจะได้ผล" และ §4 ว่า `model_status` ตั้งเมื่อได้ผลจากโมเดล · แถว `poison` ไม่เคยได้ผลแต่แสดง `ERROR` (API `modelStatus:"ERROR"`) | สเปกกำกวม · ไม่นับเป็นบั๊ก · TC ของ G5 ตรวจ `data-status` + `data-attempts` เป็นหลัก |
| X-4 | `data-upstream` หลัง failover เป็นรายการ | `"172.18.0.4:8201, 172.18.0.2:8101"` ตรงกับรูปแบบ `X-Upstream` ใน DESIGN §5.3/§6.5 | assert ด้วย "ที่อยู่สุดท้าย" หรือ `endsWith(':8101')` ไม่ใช่เท่ากันทั้งสตริง |
| X-5 | ที่อยู่ upstream เป็น IP ภายใน docker | `172.18.0.x:8101` / `:8201` (ไม่ใช่ชื่อ `mock-ai-0`) · IP เปลี่ยนได้เมื่อสร้าง network ใหม่ | จับด้วยพอร์ต `:8101` / `:8201` |
| X-6 | ตัวพิมพ์นามสกุล | `.JPG` และ `.jpeg` ถูกรับ · สเปกไม่ระบุเรื่องตัวพิมพ์ | ไม่ต้องมี TC บังคับ · ถ้าใส่ให้ระบุว่าเป็นพฤติกรรมที่สังเกต |
| X-7 | input `accept=".jpg,.jpeg,.png"` | file chooser ของ Playwright (`setFiles`) ข้าม `accept` ได้ ทำให้ GIF/31 ไฟล์ไปถึงเซิร์ฟเวอร์จริง · เซิร์ฟเวอร์ตอบ 400 พร้อม `{"ok":false,"rule":"G1"/"G2"/"G3"/"G6","error":…}` | TC ปฏิเสธควร assert ทั้ง `submit-error` และสถานะ HTTP ของ `POST /api/batches` (+ `rule`) และจำนวนแถวไม่เพิ่ม |
| X-8 | เติมคิวเร็วเกินไปโดนเพดาน G6 | ส่งชุดปกติ 30 ติดกัน 11 ชุดเร็ว ๆ ได้ 429 ตั้งแต่ชุดที่ 7 (P ยังไม่ระบาย) — ถูกตามกติกา | TC ที่ต้องมี ≥ 300 แถว ให้เว้นระยะ/รอ `telemetry-pending` ลด หรือใช้ชุดด่วน |
| X-9 | API ที่ค้นพบ (ช่วยเขียนสคริปต์) | `POST /api/batches` multipart ช่อง `files` (หรือ `files[]`) + `urgent=true`/`1`/`on` → 201 `{"batchId","count","urgent","items":[{id,filename}]}` · `GET /api/results` → `{"items":[{id,filename,unit,urgent,status,modelStatus,seq,attempts,rbc,wbc,plt,upstream,requestId,receivedAt,finishedAt,override}]}` (กรองหน่วยตาม session) · `POST /api/items/:id/override` JSON `{"status","reason"}` · `GET /api/report.csv?date=YYYY-MM-DD` · คุกกี้ `bc_session` · login สำเร็จพาไปหน้าแรกตามบทบาท (staff `/submit` · reviewer `/results` · admin `/telemetry`) · ไม่มีสิทธิ์ → 307 `/login?next=…&denied=1` | ใช้ใน fixture/helper ของ `test/e2e/` · `result-row` มี `data-id` ใช้หาแถวเพื่อ override |

ไม่ได้สำรวจในรอบนี้ (เสนอให้ D2 เขียนเป็น TC): ขอบวันของ G9 (16:59:59 / 17:00:00 UTC — ต้องควบคุมเวลาส่ง) · G5 timeout 59/60 วินาที (mock ไม่มีโหมดหน่วงต่อไฟล์) · `data-state="down"` ด้วยเงื่อนไข `last_ok_at` เก่ากว่า 30 วินาที · การคืนรายการที่ค้าง `PROCESSING` เกิน 90 วินาทีเมื่อ Dispatcher เริ่มใหม่
