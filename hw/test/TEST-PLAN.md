# Test Plan · BloodCount (โจทย์ 9 · แทร็ก A · `hw-41a-ycbr98`)

ระยะ D2 · **ฉบับแก้ D04 (v2)** ตามผลตรวจไขว้ D03 ([PLAN-REVIEW.md](PLAN-REVIEW.md) · PR-1…PR-16 · คอลัมน์ "ผลการแก้" อ้างตำแหน่งในไฟล์นี้) · ทดสอบแบบ **black-box** จากเอกสารใน `ref/` เท่านั้น (`ref/README-hw.md` · `ref/problem.md` · `ref/docs/REQUIREMENTS.md` · `ref/docs/DESIGN.md` · `ref/docs/TEST-DATA.md` · `ref/docs/USER-STORIES.md`) และผลสำรวจ [CHARTERS.md](CHARTERS.md) · [EXPLORATION.md](EXPLORATION.md) · ไม่เปิดซอร์ส `web/` `mock-ai/` `nginx/`

| หัวข้อ | ค่า |
|---|---|
| ระบบที่ทดสอบ | เว็บ BloodCount โหมดจำลอง (`AI_MODE=mock`) · service `web` `db` `nginx` `mock-ai-0` `mock-ai-1` |
| วิธีเปิด | **รอบวัดเปิดระบบ (TC-BOOT-1):** `cp .env.example .env` → `docker compose up -d --build` (คำสั่งมาตรฐาน · พอร์ต 3430) · **รอบรันชุดทดสอบ:** `docker compose -p bcd -f docker-compose.yml -f test/compose.d.yml up -d --build` (`BUG_MODE=0` · `MOCK_DELAY_MS=200` · พอร์ต 3431) |
| `BASE_URL` | ชุดทดสอบรันบน `http://127.0.0.1:3431` (ตั้งใหม่ได้ด้วยตัวแปร `BASE_URL` · EXPLORATION X-1: `host.docker.internal` ในเครื่องนี้ใช้ไม่ได้) · การพิสูจน์ "เปิดระบบด้วยคำสั่งมาตรฐาน" ใช้พอร์ต **3430** ตาม README-hw (ดู TC-BOOT-1 · PR-3) |
| เครื่องมือรัน | Playwright Test (`test/e2e/`) · Chromium headless · `workers: 1` · `fullyParallel: false` (ทุก TC ใช้สถานะร่วมของระบบ: reset · Dispatcher · P ของ G6) |
| หลักฐาน | GIF ต่อ TC ที่ `evidence/gif/TC-<รหัส>.gif` **ทั้ง 100 TC รวม TC-GPU-1…4** · 10 fps · กว้าง 960 px · ≤ 3 MB · **ยาว ≤ 20 วินาที** (จำกัดเฉพาะส่วนที่ตัดมาแสดงเป็นหลักฐาน ไม่ใช่เวลารันจริง) · trace/screenshot เมื่อไม่ผ่าน |
| ผู้ใช้ | `staff1` (U1) · `staff2` (U2) · `reviewer1` · `admin1` · รหัสผ่าน `Hw-test-pass` |
| test API | `POST /api/test/reset` · `POST /api/test/dispatcher {"paused":true|false}` · header `X-Test-Key: hw-test-key` |
| จำนวน TC | **100 ข้อ** (TC ขั้นต่ำของโจทย์ 20 · กติกาเสริม R/G7/mock 8 · กติกากลาง G1–G6 · G8–G12 52 · FR/ระบบ 16 · ไฟล์ผล GPU 4) · TC ของกติกากลาง G1–G12 รวม G7 = 57 ข้อ · v2 เพิ่ม 5 ข้อ: TC-G6-5 · TC-G8-7 · TC-G8-8 · TC-G10-5 · TC-API-3 (PR-5/9/10/11) |

---

## 1. ขอบเขต

**ทดสอบ:** FR-01–FR-18 บนเว็บโหมดจำลองครบทุกข้อ · BR-G1–G12 และ BR-R1–R4 ที่ค่าขอบ 3 จุด (ตาม REQUIREMENTS §2 และ TEST-DATA §2–§4) · NFR ที่วัดได้ในโหมดจำลอง (NFR-05 แบบจำลอง · NFR-06 · NFR-07 · NFR-08 บางส่วน · NFR-11) · "ค่าขอบ 3 จุด" ใช้กับกติกาที่วัดค่าได้จริงเท่านั้น: **G5 ด้านเวลา (59/60/61 วินาที) และ G9 คร่อมเที่ยงคืน (16:59:59/17:00:00/17:00:01 UTC) ยังไม่ครอบคลุม** (L-1 · L-2 · PR-7)

**ทดสอบแบบตรวจไฟล์ผล (v2 · PR-1):** FR-19–FR-22 (เทรน · บริการโมเดล GPU · วัดผล · loadgen) เป็นงานบนเครื่อง GPU · TC-GPU-1…4 **เป็น TC ปกติที่ต้องมีผลรันและ GIF ครบทุกข้อ** · ถ้ามีไฟล์ใน `RESULTS_DIR` → ตรวจตามเกณฑ์ใน §4.O · **ถ้ายังไม่มีไฟล์ → ห้าม `test.skip` และห้ามนับเป็นผ่าน**: ให้ TC รันจริงแล้วรายงานสถานะ **`รอตรวจ-GPU`** พร้อมรายชื่อไฟล์ที่ขาดและยอดจริง (นับเป็น "ไม่ผ่าน" ในตัวหาร 100 ของ EC-3 · GIF แสดงตารางไฟล์ที่ขาด) · ตัวอย่างนี้ปิด D4 ได้เมื่อจัดหาไฟล์ผลจริงมารันแล้วเท่านั้น · ยอดผ่านรายงานแยก "ผ่านโหมดจำลอง 96 ข้อ" กับ "GPU 4 ข้อ" (ดู §7.3 EC-3 · EC-7)

**ไม่ทดสอบ (เหตุผล):**

| เรื่อง | เหตุผล | ทางแทน |
|---|---|---|
| G2 ข้อความ 0/500/501 ตัวอักษร | เว็บนี้รับเฉพาะภาพ (REQUIREMENTS BR-G2) | — |
| G5 timeout 59 / 60 / 61 วินาที | mock ไม่มีโหมดหน่วงต่อไฟล์ (`MOCK_DELAY_MS` ใช้ทั้งระบบ) · TC-G5-1/2 พิสูจน์ได้เฉพาะ **จำนวนครั้ง** (ล้ม 2 → ครั้งที่ 3 สำเร็จ · ล้ม 3 → ERROR · ไม่มีครั้งที่ 4) ไม่ได้วัดเวลา · BR-G5 เขียนทั้ง "เกิน 60" และ "60 วินาที → นับเป็นไม่สำเร็จ" จึง **รอยืนยันเกณฑ์จุดเท่ากับ 60** (OPEN-1) | ข้อจำกัด L-2 (§8) · ใช้รอบหน่วงเมื่อควบคุมได้ · บันทึกเวลาจริงของคำขอ/ผลทุกแถว G5 |
| G9 ขอบวัน 16:59:59 / 17:00:00 / 17:00:01 UTC | black-box ควบคุมนาฬิกาเซิร์ฟเวอร์ไม่ได้ (ปรับนาฬิกาเบราว์เซอร์ไม่มีผลต่อเวลาฝั่งเซิร์ฟเวอร์) · G9 ไม่ได้สร้างรายการคร่อมเที่ยงคืน | TC-G9-6 ตรวจสูตรวันจาก `receivedAt` ทุกแถว · **ทดสอบคร่อมเส้นได้เฉพาะเมื่อมีเวลาส่งจริงคร่อม 17:00:00 UTC** (ตาราง L-1) · ระบุจุดที่ไม่ได้วัดใน `TEST-REPORT.md` |
| NFR-01–04 · 09 · 10 · 12 | วัดบน GPU / ไฟล์ผลระยะ M · C | — |

---

## 2. แนวทางและข้อตกลงของสคริปต์ (สำหรับ D04/D05)

### 2.1 ขั้นตอนมาตรฐาน (อ้างในคอลัมน์ "ขั้นตอน" ของทุก TC)

| รหัส | ขั้นตอน |
|---|---|
| **P-RESET** | `POST {BASE_URL}/api/test/reset` header `X-Test-Key: hw-test-key` → คาด 200 · ทำต้นทุก TC (ยกเว้นที่ระบุ) |
| **P-PAUSE / P-RESUME** | `POST /api/test/dispatcher` body `{"paused":true}` / `{"paused":false}` + `X-Test-Key` → 200 |
| **P-LOGIN-FILL(u, pw?)** | เปิด `/login` → กรอก `login-username` = u · `login-password` = pw (ค่าเริ่ม `Hw-test-pass`) → คลิก `login-submit` พร้อม `waitForResponse(POST /api/login หรือ endpoint ที่สำรวจได้)` เก็บ HTTP status · **ไม่รอออกจาก `/login`** (ใช้กับกรณีล็อกอินล้มเหลว) |
| **P-LOGIN-OK(u)** | P-LOGIN-FILL(u) → รอ URL ออกจาก `/login` (staff → `/submit` · reviewer → `/results` · admin → `/telemetry` ตาม EXPLORATION X-9) · `P-LOGIN(u)` ในทุก TC ที่ไม่ได้ระบุ = P-LOGIN-OK(u) |
| **P-API-LOGIN(u)** | `request.post` ด้วยข้อมูลเดียวกับฟอร์ม login เพื่อได้คุกกี้ `bc_session` ของ u ใน request context แยก (ไม่ใช้เบราว์เซอร์) · ใช้เตรียมข้อมูลและตรวจสิทธิ์ตรง |
| **P-SUBMIT(files, urgent)** | (ล็อกอิน staff) เปิด `/submit` → `setInputFiles([data-testid=submit-files], files)` → ถ้า urgent ติ๊ก `submit-urgent` → คลิก `submit-send` พร้อม `waitForResponse(POST /api/batches)` → เก็บ HTTP status · body · header |
| **P-API-SUBMIT(files, urgent)** | ใช้ `request` context ที่มีคุกกี้ `bc_session` ของ staff → `POST /api/batches` multipart ช่อง `files` (ซ้ำได้หลายไฟล์) + `urgent=true` (ใช้เตรียมข้อมูลจำนวนมากนอกช่วง GIF) |
| **P-WAIT-FINAL(n)** | เปิด/รีเฟรช `/results` แล้วรอจน `result-row` ทั้ง n แถวมี `data-status` ∈ {`OK`,`WARN`,`ALERT`,`INVALID`,`ERROR`} · หมดเวลา 60 วินาที (NFR-06) · ใช้ `expect.poll` ได้ (หน้า `/results` รีเฟรชทุก 1 วินาที · DESIGN §7.4) |
| **P-ROW(item)** | `[data-testid=result-row][data-item="<ชื่อไฟล์>"]` · อ่าน `data-status` `data-original-status` `data-urgent` `data-unit` `data-seq` `data-attempts` `data-upstream` `data-request-id` และจำนวน `rbc` `wbc` `plt` (แอตทริบิวต์ `data-rbc/-wbc/-plt` หรือข้อความในเซลล์) · ใช้ `data-id` เมื่อต้องเรียก API override |
| **P-STATUS(file)** | P-RESET → P-LOGIN(staff1) → P-SUBMIT([file], ปกติ) → P-WAIT-FINAL(1) → P-ROW(file) |
| **P-FILL(P)** | P-RESET → **P-API-LOGIN(staff1)** → P-PAUSE → P-API-SUBMIT ชุดปกติ (`urgent` **ไม่ส่ง** หรือ `false`) 30 ไฟล์ซ้ำจนรวม P รายการ (ชุดสุดท้ายเศษ) จากหน่วย U1 เท่านั้น · ส่ง `urgent=true` **เฉพาะ** ชุดด่วนที่ TC ระบุ → ยืนยันด้วย `telemetry-pending` (admin1) หรือ `GET /api/results` นับ `urgent=false` ∧ `QUEUED` = P (**ไม่ resume** · Dispatcher ยังหยุดอยู่) · TC ที่ต้องใช้สองหน่วยระบุเอง (TC-G6-5) |
| **P-OVERRIDE(item, status, reason)** | P-LOGIN(reviewer1) → `/results` → คลิก `override-open` ในแถวของ item → เลือก `override-status` = status → กรอก `override-reason` = reason → คลิก `override-submit` พร้อม `waitForResponse(POST /api/items/:id/override)` · **ทุก TC ที่เรียก override ตรงด้วย API ต้องใช้ `id` จริงที่ staff เก็บไว้ (P-ID) และส่ง body ถูกต้อง (`status` ∈ OK/WARN/ALERT · `reason` ≥ 10 ตัวหลัง trim)** |
| **P-ID(item)** | หลัง staff ส่งและ P-WAIT-FINAL → อ่าน `data-id` ของแถว item (หรือ `GET /api/results` ด้วย staff1) เก็บเป็นตัวแปร **ก่อนสลับ context/บัญชี** · ห้ามเรียก override ด้วย id ที่เดา/ยังไม่มี |
| **P-REPORT(unit, date?)** | P-LOGIN(reviewer1) → `/report` → (ถ้ามี date: กรอก `report-date`) → อ่าน `report-row[data-unit=unit]`: `data-total` `data-n-ok` `data-n-warn` `data-n-alert` `data-n-invalid` `data-n-error` `data-ok-rate` `data-alert` |
| **P-COMPOSE(cmd)** | `child_process.execSync` ของ `${COMPOSE:-docker compose -p bcd -f docker-compose.yml -f test/compose.d.yml} <cmd>` (เช่น `stop mock-ai-1`) · ทำใน `finally` ให้ `start mock-ai-1` เสมอ |

### 2.2 ข้อตกลงการ assert (จาก EXPLORATION X-1…X-9)

1. **การปฏิเสธทุกชนิด** (G1 · G2 · G3 · G6 · G8) assert 3 อย่าง: (ก) HTTP ของ API (`400` + `rule` ใน body / `429` + `Retry-After`) (ข) ข้อความใน `submit-error` / `override-error` มองเห็นและไม่ว่าง (ค) จำนวน `result-row` ไม่เพิ่ม / สถานะไม่เปลี่ยน (X-7: `setInputFiles` ข้าม `accept` จึงไปถึงเซิร์ฟเวอร์จริง)
2. **upstream** จับด้วยพอร์ตท้ายสตริง `:8101` / `:8201` ไม่เทียบ IP (X-5) · หลัง Failover `data-upstream` อาจเป็นรายการคั่นจุลภาค ใช้ที่อยู่ **สุดท้าย** (X-4)
3. **G5 `ERROR`** assert `data-status` และ `data-attempts` เป็นหลัก · ไม่ assert `data-original-status` ของแถว `ERROR` (X-3 สเปกกำกวม)
4. **build-stamp** ใช้ regex `^hw-41a-ycbr98 · mock · [0-9a-f]{7} · \d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$` (X-2 · commit `0000000` ในสภาพแวดล้อมนี้ยังผ่านรูปแบบ)
5. **ข้อมูล ≥ 300 แถว** เติมทีละชุด 30 และรอ `telemetry-pending` < 170 ก่อนชุดถัดไป ไม่ให้ชนเพดาน G6 (X-8)
6. **ชื่อไฟล์ไม่ซ้ำ** ในชุดเดียวกันเติม `_NN` (TEST-DATA §1 · §6)
7. **ช่วง GIF**: การเตรียมข้อมูล (P-RESET · P-FILL · P-API-SUBMIT จำนวนมาก · รอ 10 วินาทีของ Failover) ทำก่อนเริ่มอัดได้ · ขั้นที่เป็น "การกระทำที่ทดสอบ" และ "ผลที่คาด" ต้องอยู่ใน GIF · TC ที่ไม่มี UI (API/ไฟล์) ให้ `page.setContent()` แสดงตารางผลการตรวจ (คำขอ → ผลจริง → ผลที่คาด → ผ่าน/ไม่ผ่าน) แล้วอัด
8. **retry ของ Playwright = 0** ตอนรันเก็บผล (**รอบเก็บผลหลัก**) · รอบวัดความเสถียร (EC-8) แยกต่างหาก: รันชุดเต็มซ้ำ 2 รอบด้วย retry = 0 แล้ว retry = 1 เฉพาะนับ "ผ่านเมื่อ retry" (PR-13)
9. **แยก assertion 3 ประเภท (PR-2)**: (ก) **UI** = ข้อความ/ปุ่ม/URL (`login-error` · `submit-error` · redirect) (ข) **API ตรวจข้อมูล** = `rule` · `Retry-After` · จำนวนแถว ด้วยบัญชีที่เป็นเจ้าของข้อมูล (ค) **API ตรวจสิทธิ์** = 401/403 ด้วยคุกกี้ของบัญชีที่ถูกห้าม · ตรวจแถวเดิมว่าไม่เปลี่ยนด้วยผู้มีสิทธิ์เสมอ · ห้ามใช้การ "หาแถวไม่เจอ" แทนผลสิทธิ์
10. **สร้างแถวด้วย staff ก่อนแล้วเก็บ `data-id` (P-ID) ก่อนสลับ context** · การเรียก override เพื่อทดสอบสิทธิ์ใช้ body ถูกต้อง (status ใหม่ที่ต่างจากเดิม · reason ≥ 10 ตัว) เพื่อให้ผลปฏิเสธมาจากสิทธิ์ ไม่ใช่จาก body ผิด
11. **เวลาที่บันทึก**: ทุก TC ที่เกี่ยวกับเวลา (G1-1 · G5 · RES-2 · BOOT-1 · FO) บันทึกเวลาเริ่ม/จบจริง (ms) ลงตารางผลและ GIF · ความยาว GIF จำกัดเฉพาะส่วนที่ตัดมาแสดง ไม่ใช่เกณฑ์ผ่าน
12. **ก่อนรัน (preflight)**: ตรวจ Docker/`docker compose exec` เข้าถึงบริการภายในได้ · อ่านล็อก `logs/nginx_access.log` ได้ · มี `RESULTS_DIR` หรือไม่ · **ปิดบัง (mask) `X-Test-Key` · `AI_API_KEY` · Bearer ในคำสั่ง/ภาพ/trace/ตารางผลที่บันทึก** (แสดงเป็น `***`)

### 2.3 ข้อมูลทดสอบ

ใช้ตาม `ref/docs/TEST-DATA.md` ทุกค่า (รหัส `TD-…`) · ไฟล์สร้างด้วยสคริปต์ fixture ของ D04/D05 (JPG 64 × 48 สีเดียว · PNG · GIF จริง · `fake.jpg` ข้อความ · JPG ต่อ `0x00` หลัง `FF D9` ให้ได้ 5,242,879 / 5,242,880 / 5,242,881 ไบต์ ตรวจด้วย `fs.statSync().size` ก่อนใช้) · ภาพจริงเนื้อหาไม่มีผลในโหมดจำลอง

---

## 3. สรุปรายการ Test Case (100 ข้อ)

ลำดับความสำคัญ: **P1** = TC ขั้นต่ำของโจทย์ / ตรงกับข้อ V ของผู้สอน / Must · **P2** = ค่าขอบเสริม · Should · **P3** = ตรวจไฟล์ GPU (N/A ได้)

| กลุ่ม | รหัส | จำนวน | P | อ้าง |
|---|---|---|---|---|
| A · TC ขั้นต่ำของโจทย์ §9 | TC-R1-1…4 · TC-R2-1…3 · TC-R3-1…6 · TC-R4-1…5 · TC-PRI-1 · TC-MOCK-1 | 20 | P1 | FR-07 · FR-16 · BR-R1–R4 · BR-G7 |
| B · กติกาเสริม R/G7/mock | TC-R4-6 · TC-G7-1…4 · TC-MOCK-2 · TC-MOCK-3 · TC-ANS-1 | 8 | P2 | FR-07 · FR-16 · BR-R3 · BR-R4 · BR-G7 · BR-G2 |
| C · G1 ขนาดชุด | TC-G1-1…5 | 5 | P1 | FR-02 · FR-03 · FR-04 · BR-G1 · NFR-06 |
| D · G2 ขนาดรายการ | TC-G2-1…5 | 5 | P1 | FR-03 · BR-G2 |
| E · G3 งานด่วน | TC-G3-1…4 | 4 | P1 | FR-02 · FR-03 · BR-G3 |
| F · G4 ลำดับ 4 : 1 | TC-G4-1…3 | 3 | P1 | FR-05 · BR-G4 |
| G · G5 ลองซ้ำ | TC-G5-1…3 | 3 | P1 | FR-06 · FR-16 · BR-G5 |
| H · G6 เพดาน 429 | TC-G6-1…5 | 5 | P1 | FR-03 · FR-12 · BR-G6 |
| I · G8 แก้ผล | TC-G8-1…8 | 8 | P1 | FR-09 · BR-G8 · BR-G12 |
| J · G9 อัตราปกติ | TC-G9-1…7 | 7 | P1 | FR-10 · BR-G9 |
| K · G10 สีแดง | TC-G10-1…5 | 5 | P1 | FR-10 · BR-G9 · BR-G10 |
| L · G11 CSV | TC-G11-1…2 | 2 | P1 | FR-11 · BR-G11 |
| M · G12 สิทธิ์ | TC-G12-1…5 | 5 | P1 | FR-01 · FR-08 · BR-G12 |
| N · FR / ระบบ | TC-AUTH-1…2 · TC-SUB-1 · TC-RES-1…2 · TC-TEL-1 · TC-LB-1 · TC-FO-1…2 · TC-STAMP-1 · TC-API-1…3 · TC-NGX-1 · TC-SWEEP-1 · TC-BOOT-1 | 16 | P ต่อรหัส: **P1** = AUTH-1 · AUTH-2 · SUB-1 · RES-1 · RES-2 · TEL-1 · LB-1 · FO-1 · API-1 · SWEEP-1 · BOOT-1 (11) · **P2** = FO-2 · STAMP-1 · API-2 · API-3 · NGX-1 (5) | FR-01 · 04 · 05 · 08 · 12–18 · NFR-05 · 06 · 07 · 08 · 11 |
| O · ไฟล์ผล GPU | TC-GPU-1…4 | 4 | P3 | FR-19 · FR-20 · FR-21 · FR-22 |
| **รวม** | | **100** (ซ้ำรหัส 0) | ตัวหาร EC-3 = 100 · P1 = 20 + (C–M ที่ P1 = 5+5+4+3+3+5+8+7+5+2+5 = 52) + 11 = 83 · P2 = 8 + 5 = 13 · P3 = 4 → 83 + 13 + 4 = **100** | |

TC ของกติกากลาง G1–G12 (ไฟล์ README-hw หัวข้อ "กติกากลาง"): G1 → TC-G1-1…5 · G2 → TC-G2-1…5 · G3 → TC-G3-1…4 · G4 → TC-G4-1…3 · G5 → TC-G5-1…3 · G6 → TC-G6-1…5 · **G7 → TC-PRI-1 · TC-G7-1…4** · G8 → TC-G8-1…8 · G9 → TC-G9-1…7 · G10 → TC-G10-1…5 · G11 → TC-G11-1…2 · G12 → TC-G12-1…5 (รวม **57** ข้อ · TC-PRI-1 นับทั้งในกลุ่มขั้นต่ำและ G7)

---

## 4. Test Case รายข้อ

### 4.A TC ขั้นต่ำของโจทย์ (หัวข้อ 9 · รหัสเดิม · 20 ข้อ)

**ขั้นตอนร่วมของทุกข้อในตารางนี้ = P-STATUS(ไฟล์)** คือ (1) P-RESET (2) P-LOGIN(`staff1`) (3) เปิด `/submit` เลือกไฟล์ 1 ไฟล์ ไม่ติ๊กด่วน คลิก `submit-send` (4) รอ `POST /api/batches` = 201 (5) เปิด `/results` รอแถวได้สถานะสุดท้าย ≤ 60 วินาที (6) อ่านแอตทริบิวต์ของแถว

**ผลที่คาดร่วม:** HTTP 201 · มี `result-row` 1 แถว `data-item` = ชื่อไฟล์ · `data-unit="U1"` · `data-urgent="false"` · `data-status` = `data-original-status` = สถานะในตาราง · `data-attempts="1"` · `data-seq="1"` · จำนวน rbc/wbc/plt ตามคอลัมน์ข้อมูล

| รหัส | ทดสอบ (ค่าขอบ) | ข้อมูล (ไฟล์ · rbc/wbc/plt · T · TD) | ผลที่คาด `data-status` | อ้าง |
|---|---|---|---|---|
| TC-R1-1 | R1 wbc = 1 (ต่ำกว่าเส้น 2) | `r11_w1_p1.jpg` · 11/1/1 · T 13 · TD-R1-1 | `OK` | FR-07 · BR-R1 · US-09 |
| TC-R1-2 | R1 wbc = 2 (เท่ากับเส้น 2) | `r11_w2_p1.jpg` · 11/2/1 · T 14 · TD-R1-2 | `WARN` | FR-07 · BR-R1 |
| TC-R1-3 | R1 wbc = 3 (เท่ากับเส้น 3) | `r11_w3_p1.jpg` · 11/3/1 · T 15 · TD-R1-3 | `ALERT` | FR-07 · BR-R1 |
| TC-R1-4 | R1 wbc = 4 (สูงกว่าเส้น 3) | `r11_w4_p1.jpg` · 11/4/1 · T 16 · TD-R1-4 | `ALERT` | FR-07 · BR-R1 |
| TC-R2-1 | R2 plt = 3 (ต่ำกว่าเส้น 4) | `r11_w1_p3.jpg` · 11/1/3 · T 15 · TD-R2-1 | `OK` | FR-07 · BR-R2 · US-10 |
| TC-R2-2 | R2 plt = 4 (เท่ากับ) | `r11_w1_p4.jpg` · 11/1/4 · T 16 · TD-R2-2 | `WARN` | FR-07 · BR-R2 |
| TC-R2-3 | R2 plt = 5 (สูงกว่า) | `r11_w1_p5.jpg` · 11/1/5 · T 17 · TD-R2-3 | `WARN` | FR-07 · BR-R2 |
| TC-R3-1 | R3 rbc = 4 (ต่ำกว่าเส้น 5) | `r4_w1_p1.jpg` · 4/1/1 · T 6 · TD-R3-1 | `ALERT` | FR-07 · BR-R3 · US-11 |
| TC-R3-2 | R3 rbc = 5 (เท่ากับเส้น 5) | `r5_w1_p1.jpg` · 5/1/1 · T 7 · TD-R3-2 | `WARN` | FR-07 · BR-R3 |
| TC-R3-3 | R3 rbc = 6 (สูงกว่าเส้น 5) | `r6_w1_p1.jpg` · 6/1/1 · T 8 · TD-R3-3 | `WARN` | FR-07 · BR-R3 |
| TC-R3-4 | R3 rbc = 7 (ต่ำกว่าเส้น 8) | `r7_w1_p1.jpg` · 7/1/1 · T 9 · TD-R3-4 | `WARN` | FR-07 · BR-R3 |
| TC-R3-5 | R3 rbc = 8 (เท่ากับเส้น 8) | `r8_w1_p1.jpg` · 8/1/1 · T 10 · TD-R3-5 | `OK` | FR-07 · BR-R3 |
| TC-R3-6 | R3 rbc = 9 (สูงกว่าเส้น 8) | `r9_w1_p1.jpg` · 9/1/1 · T 11 · TD-R3-6 | `OK` | FR-07 · BR-R3 |
| TC-R4-1 | R4 T = 0 | `r0_w0_p0.jpg` · 0/0/0 · T 0 · TD-R4-1 | `INVALID` | FR-07 · BR-R4 · US-12 |
| TC-R4-2 | R4 T = 1 (ไม่ INVALID · R3 rbc 0 < 5) | `r0_w1_p0.jpg` · 0/1/0 · T 1 · TD-R4-2 | `ALERT` | FR-07 · BR-R4 · BR-R3 · BR-G7 |
| TC-R4-3 | R4 T = 39 (ต่ำกว่าเส้น 40) | `r37_w1_p1.jpg` · 37/1/1 · T 39 · TD-R4-4 | `OK` | FR-07 · BR-R4 |
| TC-R4-4 | R4 T = 40 (เท่ากับเส้น) | `r38_w1_p1.jpg` · 38/1/1 · T 40 · TD-R4-5 | `OK` | FR-07 · BR-R4 |
| TC-R4-5 | R4 T = 41 (สูงกว่าเส้น) | `r39_w1_p1.jpg` · 39/1/1 · T 41 · TD-R4-6 | `INVALID` | FR-07 · BR-R4 |
| TC-PRI-1 | G7 INVALID ชนะ ALERT (R4 + R1) | `r39_w3_p0.jpg` · 39/3/0 · T 42 · TD-PRI-1 | `INVALID` | FR-07 · BR-G7 · BR-R4 · BR-R1 |
| TC-MOCK-1 | ชื่อไฟล์ไม่ตรงรูปแบบ → ค่าตั้งต้น `r12_w1_p1` | `slide.jpg` · คาด 12/1/1 · T 14 · TD-MOCK-1 | `OK` (แสดง 12/1/1) | FR-16 · FR-07 · V1 |

### 4.B กติกาเสริม R / G7 / mock (8 ข้อ)

ขั้นตอน = P-STATUS(ไฟล์) และผลที่คาดร่วมเหมือน 4.A (ยกเว้นที่ระบุ)

| รหัส | ทดสอบ | ข้อมูล | ผลที่คาด | อ้าง |
|---|---|---|---|---|
| TC-R4-6 | R4 เส้นล่าง T = 2 (สูงกว่าเส้น 1) | `r0_w1_p1.jpg` · 0/1/1 · TD-R4-3 | `ALERT` (R3) ไม่ใช่ `INVALID` | FR-07 · BR-R4 · BR-R3 |
| TC-G7-1 | G7 ALERT (R1) ชนะ WARN (R3) | `r6_w3_p1.jpg` · 6/3/1 · TD-PRI-2 | `ALERT` | FR-07 · BR-G7 |
| TC-G7-2 | G7 WARN หลายข้อ (R2 + R3) ไม่ยกระดับ | `r6_w1_p4.jpg` · 6/1/4 · TD-PRI-3 | `WARN` | FR-07 · BR-G7 · BR-R2 |
| TC-G7-3 | G7 ALERT (R1) ชนะ WARN (R2) | `r11_w3_p4.jpg` · 11/3/4 · TD-PRI-4 | `ALERT` | FR-07 · BR-G7 |
| TC-G7-4 | G7 T = 40 พอดี + R3 ALERT (ยังไม่ INVALID) | `r4_w30_p6.jpg` · 4/30/6 · T 40 · TD-PRI-5 | `ALERT` | FR-07 · BR-G7 · BR-R4 |
| TC-MOCK-2 | ชื่อมีข้อความต่อท้าย | `r11_w2_p1_a.jpg` · TD-MOCK-2 | `WARN` · 11/2/1 · `data-item="r11_w2_p1_a.jpg"` | FR-16 · BR-R1 |
| TC-MOCK-3 | รับภาพ PNG | `r11_w1_p4.png` · TD-MOCK-3 | 201 · `WARN` · 11/1/4 | FR-02 · FR-16 · BR-G2 |
| TC-ANS-1 | เว็บคำนวณ `answer` จาก `raw.boxes` เอง: กรอบหลอก `conf` 0.12 (< `conf_threshold` 0.25) ไม่ถูกนับ | `r11_w1_p1.jpg` · TD-ANS-1 (mock ส่ง 13 กรอบ conf 0.9 + 3 กรอบ 0.12) | แสดง rbc 11 · wbc 1 · plt 1 (ไม่ใช่ 12/2/2) · `OK` · ข้อมูล `GET /api/results` ของแถวนี้ `rbc=11,wbc=1,plt=1` · **ข้อจำกัด (PR-8):** ถ้า TD-ANS-1 กำหนดให้ mock ส่ง `answer` ต่างจากผลนับ (เช่น 12/2/2) ให้ assert ว่าเว็บแสดงผลนับ 11/1/1 · และถ้าควบคุมคำตอบ mock ได้ ให้เพิ่มกรอบคลาสเดียวที่ `conf` 0.2499 / 0.2500 / 0.2501 (คาดนับ 0 / 1 / 1) พร้อม `answer` ที่ต่างจากผลนับ · ถ้าควบคุมไม่ได้ให้บันทึกข้อจำกัด L-10 | FR-07 · DESIGN §5.3 · §7.3 |

### 4.C G1 · ขนาดชุด (5 ข้อ)

| รหัส | ขั้นตอน | ข้อมูล | ผลที่คาด | อ้าง |
|---|---|---|---|---|
| TC-G1-1 | P-RESET → P-LOGIN(staff1) → P-SUBMIT(30 ไฟล์) เริ่มจับเวลา t0 ตอนคลิก → P-WAIT-FINAL(30) จับเวลา t1 | TD-G1-1: `r11_w1_p1_01.jpg` … `_30.jpg` | 201 · ข้อความรับ 30 รายการ · `result-row` = 30 · ทุกแถว `OK` · **t1 − t0 ≤ 60 วินาที** · `data-seq` เป็นชุด {1…30} ไม่ซ้ำ | FR-02 · FR-03 · FR-04 · BR-G1 (30 → รับ) · NFR-06 · V7 |
| TC-G1-2 | P-RESET → staff1 ส่ง 1 ไฟล์ (มีแถวตั้งต้น 1) → P-SUBMIT(31 ไฟล์) | TD-G1-2: `_01` … `_31` | `POST /api/batches` = **400** body `rule="G1"` · `submit-error` มองเห็น · `result-row` ยัง = 1 (ไม่มีแถวจากชุด 31) | FR-03 · BR-G1 (31 → ปฏิเสธ) · V7 |
| TC-G1-3 | P-RESET → P-LOGIN(staff1) → `/submit` ไม่เลือกไฟล์ → คลิก `submit-send` (และเรียก P-API-SUBMIT ด้วย 0 ไฟล์) | TD-G1-3: 0 ไฟล์ | `submit-error` มองเห็น (ชุดละ 1–30) · API 0 ไฟล์ → 400 `rule="G1"` · `result-row` = 0 | FR-03 · BR-G1 (0 → ปฏิเสธ) |
| TC-G1-4 | P-RESET → P-LOGIN(staff1) → P-SUBMIT(1 ไฟล์) → P-SUBMIT(2 ไฟล์) → P-WAIT-FINAL(3) | TD-G1-4: `r11_w1_p1_01.jpg` · แล้ว `_02` `_03` | 201 ทั้ง 2 ครั้ง · `result-row` = 3 · ทุกแถว `OK` | FR-02 · BR-G1 (1 · 2 → รับ) |
| TC-G1-5 | P-RESET → P-LOGIN(staff1) → P-SUBMIT(29 ไฟล์) → P-WAIT-FINAL(29) | `r11_w1_p1_01` … `_29.jpg` | 201 · `result-row` = 29 · ทุกแถว `OK` | FR-02 · BR-G1 (29 → รับ) |

### 4.D G2 · ขนาดและชนิดรายการ (5 ข้อ)

| รหัส | ขั้นตอน | ข้อมูล | ผลที่คาด | อ้าง |
|---|---|---|---|---|
| TC-G2-1 | P-STATUS(ไฟล์) | TD-G2-1 `r11_w1_p1_5mb.jpg` **5,242,880** ไบต์ | 201 · 1 แถว · `OK` | FR-03 · BR-G2 (เท่ากับ → รับ) · V7 |
| TC-G2-2 | P-RESET → P-LOGIN(staff1) → P-SUBMIT([5mb1, `r11_w1_p1_a.jpg`, `r11_w1_p1_b.jpg`]) | TD-G2-2 `r11_w1_p1_5mb1.jpg` **5,242,881** ไบต์ + ไฟล์ปกติ 2 | **400** `rule="G2"` · `submit-error` ระบุชื่อไฟล์ที่เกิน · `result-row` = 0 (ไฟล์ปกติ 2 ไฟล์ก็ไม่ถูกบันทึก) | FR-03 · BR-G2 (เกิน 1 ไบต์ → ปฏิเสธทั้งชุด) · V7 |
| TC-G2-3 | P-STATUS(ไฟล์) | TD-G2-3 `r11_w1_p1_4mb.jpg` **5,242,879** ไบต์ | 201 · `OK` | FR-03 · BR-G2 (ต่ำกว่า → รับ) |
| TC-G2-4 | P-RESET → P-LOGIN(staff1) → P-SUBMIT([GIF, JPG]) | TD-G2-4 `r11_w1_p1.gif` (GIF จริง) + `r11_w1_p1.jpg` | **400** `rule="G2"` · `submit-error` · `result-row` = 0 | FR-03 · BR-G2 (GIF → ปฏิเสธ) |
| TC-G2-5 | P-RESET → P-LOGIN(staff1) → P-SUBMIT([fake.jpg, `r11_w1_p1.jpg`]) | TD-G2-5 `fake.jpg` = ไฟล์ข้อความนามสกุล `.jpg` (magic bytes ไม่ใช่ `FF D8 FF`) | **400** `rule="G2"` · `submit-error` · `result-row` = 0 | FR-03 · BR-G2 (ตรวจ magic bytes) |

### 4.E G3 · งานด่วน (4 ข้อ)

| รหัส | ขั้นตอน | ข้อมูล | ผลที่คาด | อ้าง |
|---|---|---|---|---|
| TC-G3-1 | P-RESET → P-LOGIN(staff1) → P-SUBMIT(4 ไฟล์, urgent) → P-WAIT-FINAL(4) | TD-G3-1 `u_a1.jpg` … `u_a4.jpg` | 201 · 4 แถว `data-urgent="true"` · สถานะ `OK` (ค่าตั้งต้น) | FR-02 · FR-03 · BR-G3 (4 → รับ) |
| TC-G3-2 | เหมือน TC-G3-1 แต่ 5 ไฟล์ | TD-G3-2 `u_a1` … `u_a5.jpg` | 201 · 5 แถว `data-urgent="true"` ครบ | FR-02 · BR-G3 (5 → รับ) · V8 |
| TC-G3-3 | P-RESET → P-LOGIN(staff1) → P-SUBMIT(6 ไฟล์, urgent) | TD-G3-3 `u_a1` … `u_a6.jpg` | **400** `rule="G3"` · `submit-error` "ชุดด่วนส่งได้ไม่เกิน 5 ภาพ" (หรือข้อความที่มีเลข 5) · `result-row` = 0 | FR-03 · BR-G3 (6 → ปฏิเสธทั้งชุด) · V8 |
| TC-G3-4 | P-RESET → P-LOGIN(staff1) → P-SUBMIT(6 ไฟล์, **ไม่** ติ๊กด่วน) | `n_01` … `n_06.jpg` | 201 · 6 แถว `data-urgent="false"` (เพดาน 5 ใช้กับชุดด่วนเท่านั้น และ checkbox ที่ไม่ติ๊กไม่ทำให้เป็นด่วน) | FR-02 · BR-G3 |

### 4.F G4 · ลำดับ 4 : 1 (3 ข้อ)

`data-seq` อ่านจากทุกแถวหลัง P-WAIT-FINAL แล้วเรียงตาม seq · U = `data-urgent="true"` · N = `false`

| รหัส | ขั้นตอน | ข้อมูล | ผลที่คาด | อ้าง |
|---|---|---|---|---|
| TC-G4-1 | P-RESET → P-PAUSE → P-LOGIN(staff1) → P-SUBMIT(ปกติ 10) → P-SUBMIT(ด่วน 5 ชุด a) → P-SUBMIT(ด่วน 5 ชุด b) → ตรวจทุกแถว `QUEUED` · `data-seq` ว่าง · `data-attempts="0"` → P-RESUME → P-WAIT-FINAL(20) | TD-G4-1 `n_01`…`n_10` · `u_a1`…`u_a5` · `u_b1`…`u_b5` | ลำดับ seq 1–20 = **U U U U N U U U U N U U N N N N N N N N** (seq 1–4 ด่วน · 5 ปกติ · 6–9 ด่วน · 10 ปกติ · 11–12 ด่วน · 13–20 ปกติ) · ไม่มีด่วนติดกัน > 4 ขณะมีปกติรอ · ด่วนทุกรายการ seq < seq ของปกติรายการที่ 3 (`n_03` = 13) · ในกลุ่มเดียวกันเรียงตามเวลารับ (n_01 < n_02 < … · u_a1 < … < u_b5) · seq ไม่ซ้ำ ต่อเนื่อง 1–20 | FR-04 · FR-05 · BR-G4 (ด่วนติดกัน 4 → ถัดไปต้องเป็นปกติ) · V9 |
| TC-G4-2 | P-RESET → P-PAUSE → P-SUBMIT(ด่วน 5 a) → P-SUBMIT(ด่วน 5 b) → P-RESUME → P-WAIT-FINAL(10) | TD-G4-2 | seq 1–10 เป็นด่วนทั้งหมด ตามลำดับ u_a1…u_a5, u_b1…u_b5 (ไม่มีปกติรอ → ติดกันเกิน 4 ได้) | FR-05 · BR-G4 |
| TC-G4-3 | P-RESET → P-PAUSE → P-SUBMIT(ปกติ 2) → P-SUBMIT(ด่วน 3) → P-RESUME → P-WAIT-FINAL(5) | TD-G4-3 `n_01` `n_02` · `u_a1`…`u_a3` | seq 1–3 = ด่วน (ด่วนก่อนปกติแม้ส่งทีหลัง) · seq 4–5 = `n_01` `n_02` · **ข้อนี้ตรวจ "ด่วนหมดแล้วกลับไปหยิบปกติตาม FIFO" เท่านั้น** ไม่ใช้พิสูจน์สิทธิ์หยิบด่วนต่อหลังด่วนติดกัน 3 (ไม่มีด่วนที่ 4 ให้เลือก) · **จังหวะหลังด่วนที่ 3 และ 4 พิสูจน์ด้วย TC-G4-1** (seq 4 = ด่วน · seq 5 = ปกติ) (PR-15) | FR-05 · BR-G4 |

### 4.G G5 · ลองซ้ำ 3 ครั้ง (3 ข้อ)

| รหัส | ขั้นตอน | ข้อมูล | ผลที่คาด | อ้าง |
|---|---|---|---|---|
| TC-G5-1 | P-RESET → P-LOGIN(staff1) → P-SUBMIT(3 ไฟล์) → P-WAIT-FINAL(3) → อ่านแถว `fail2` และ `r11_w1_p1` | TD-G5-1 `r11_w2_p1_fail2.jpg` + `poison_x.jpg` + `r11_w1_p1.jpg` | `r11_w2_p1_fail2.jpg`: `WARN` · `data-attempts="3"` (ล้ม 2 ครั้ง ครั้งที่ 3 สำเร็จ → ผลปกติ) · `data-seq` มีค่าเดียว (seq ไม่เปลี่ยนเมื่อลองซ้ำ) · `r11_w1_p1.jpg`: `OK` · `data-attempts="1"` (รายการอื่นในชุดได้ผลครบ) · บันทึกเวลาเริ่มส่ง/เวลาแถวสุดท้ายของแถว fail2 (ms) ลงตารางผล (ไม่ใช้ตัดสินเกณฑ์ 60 วินาที · PR-7) | FR-06 · FR-16 · BR-G5 · V10 |
| TC-G5-2 | ต่อข้อมูลชุดเดียวกับ TC-G5-1 (ทำ P-RESET ใหม่ในสคริปต์) → รอแถว `poison_x.jpg` ได้ `ERROR` → เฝ้าดูต่อ 5 วินาที → P-LOGIN(reviewer1) เปิด `/results` | TD-G5-1 `poison_x.jpg` | `data-status="ERROR"` · `data-attempts="3"` และ **ไม่เพิ่มเป็น 4** หลังเฝ้าดู 5 วินาที · reviewer ไม่เห็น `override-open` ในแถว `ERROR` (DESIGN §7.4) · `POST /api/items/:id/override` ของแถวนี้ → 4xx และสถานะยัง `ERROR` | FR-06 · FR-09 · BR-G5 (ล้ม 3 ครั้ง → ERROR · ไม่มีครั้งที่ 4) · V10 |
| TC-G5-3 | P-RESET → staff1 ส่ง `poison_x.jpg` → รอ `ERROR` → ส่ง `poison_x.jpg` ใหม่อีกชุด (ผู้ส่งงานส่งใหม่ได้) → P-WAIT-FINAL(2) | `poison_x.jpg` × 2 ชุด | ชุดที่ส่งใหม่ได้ 201 (ไม่ถูกปฏิเสธเพราะเคย ERROR) · `result-row` = 2 · แถวเดิมยัง `ERROR` attempts 3 · แถวใหม่เป็นรายการใหม่ (`data-id` ต่างกัน) attempts นับใหม่ ≤ 3 | BR-G5 (ผู้ส่งงานส่งใหม่ได้) · FR-08 · US-23 |

### 4.H G6 · เพดาน 429 (4 ข้อ)

| รหัส | ขั้นตอน | ข้อมูล | ผลที่คาด | อ้าง |
|---|---|---|---|---|
| TC-G6-1 | P-FILL(180) → P-LOGIN(staff1) → P-SUBMIT(ปกติ 19) → P-SUBMIT(ปกติ 1) → admin1 อ่าน `telemetry-pending` · **ส่งครบแล้วไม่ใช้ P-RESUME ก่อนอ่านค่า** | TD-G6-3 (P + n = 199) · TD-G6-1 (P + n = 200) | ทั้ง 2 ครั้ง 201 · `telemetry-pending` = **200** · ข้อนี้พิสูจน์เฉพาะกรณีเติมจากหน่วยเดียว — กรณีสองหน่วยและ PROCESSING ดู TC-G6-5 | FR-03 · FR-12 · BR-G6 (199 · 200 → รับ) · V11 |
| TC-G6-2 | P-FILL(200) → P-LOGIN(staff1) → P-SUBMIT(ปกติ 1) → admin1 อ่าน `telemetry-pending` | TD-G6-2 (P + n = 201) | **429** · header `Retry-After: 60` · body `rule="G6"` · `submit-error` มองเห็น (มีเลข 60) · `telemetry-pending` ยัง = 200 · แถวไม่เพิ่ม | FR-03 · BR-G6 (201 → 429) · V11 |
| TC-G6-3 | P-FILL(200) → P-LOGIN(staff1) → P-SUBMIT(ด่วน 5) → admin1 อ่าน `telemetry-pending` | TD-G6-4 | 201 · 5 แถว `data-urgent="true"` `QUEUED` · `telemetry-pending` ยัง = 200 (ด่วนไม่นับ ไม่ถูกปฏิเสธ) | FR-03 · FR-12 · BR-G6 · V11 |
| TC-G6-4 | P-FILL(190) → P-API-SUBMIT ปกติ 18 · 19 · 30 (แต่ละครั้งไม่ถูกรับ P จึงยัง 190) → P-FILL(200) → P-API-SUBMIT ปกติ 30 → แสดงตารางผลด้วย `page.setContent` | P + n = 208 · 209 · 220 · 230 (TD-G6-5 + สูตร REQUIREMENTS BR-G6) | 429 ทุกครั้ง · `Retry-After` = **60 · 120 · 180 · 240** ตามลำดับ (= max(60, ⌈(P + n − 200) ÷ 8⌉ × 60)) · P ไม่เปลี่ยนหลังแต่ละครั้ง | FR-03 · BR-G6 (สูตร Retry-After) |
| TC-G6-5 | **G6 นับทั้งระบบรวม QUEUED + PROCESSING (PR-5)** · เฟส A: P-RESET → P-PAUSE → **U1 (staff1) P-API-SUBMIT ปกติ 199** (ชุด ≤ 30) → **U2 (staff2) ส่งปกติ 1** → staff2 ส่งปกติอีก 1 → admin1 อ่าน `telemetry-pending` · เฟส B (ถ้าตั้งได้): P-COMPOSE สร้าง `mock-ai-0`/`mock-ai-1` ใหม่ด้วย `MOCK_DELAY_MS=5000` → P-RESET → P-RESUME → staff1 ส่งปกติ 10 → ขณะยังไม่มีรายการจบ อ่าน `telemetry-pending` และ `GET /api/results` (นับ `QUEUED`+`PROCESSING` ของทั้ง staff1 และ staff2) → `finally` คืน `MOCK_DELAY_MS=200` · ถ้ากำหนดค่าหน่วยไม่ได้ ให้บันทึกข้อจำกัดและรายงานเฟส A เท่านั้น | เฟส A: `r11_w1_p1` ปกติ 199 (U1) + 1 (U2) + 1 (U2) · เฟส B: 10 ไฟล์ | เฟส A: ส่ง U2 ครั้งแรก 201 (รวม 200) · ครั้งที่สอง **429** · `Retry-After: 60` · `rule="G6"` · `telemetry-pending` = **200** (รวมทั้งสองหน่วย) · แถวไม่เพิ่ม · เฟส B: `telemetry-pending` = จำนวน `QUEUED` + `PROCESSING` ของทั้งระบบ (ต้องเห็น `PROCESSING` ≥ 1 แถวระหว่างหน่วง) ตรงกับผลรวมจาก `GET /api/results` | FR-03 · FR-12 · BR-G6 · V11 |

### 4.I G8 · การแก้ผล (6 ข้อ)

ข้อมูลตั้งต้นของกลุ่มนี้: P-RESET → staff1 ส่งชุด `r11_w1_p1_01.jpg` … `_03.jpg` (`OK`) + `r0_w0_p0_01.jpg` (`INVALID`) → P-WAIT-FINAL(4)

| รหัส | ขั้นตอน | ข้อมูล | ผลที่คาด | อ้าง |
|---|---|---|---|---|
| TC-G8-1 | P-OVERRIDE(`r11_w1_p1_01.jpg`, `WARN`, เหตุผล 9 ตัว) | TD-G8-1 `"blurry-09"` (9 code point) | API 400 · `override-error` มองเห็น · แถวยัง `data-status="OK"` `data-original-status="OK"` | FR-09 · BR-G8 (9 → ปฏิเสธ) · V12 |
| TC-G8-2 | P-OVERRIDE(`r11_w1_p1_01.jpg`, `WARN`, 10 ตัว) | TD-G8-2 `"blurry-010"` | API 200 · กล่องปิด · `data-status="WARN"` · `data-original-status="OK"` (สถานะเดิมยังอยู่) · `GET /api/results` แถวนี้มีข้อมูลการแก้: ผู้แก้ `reviewer1` · เวลา · เหตุผล · สถานะเดิม `OK` | FR-09 · BR-G8 (10 → รับ · เก็บสถานะเดิม ผู้แก้ เวลา) · V12 |
| TC-G8-3 | P-OVERRIDE(`r11_w1_p1_02.jpg`, `ALERT`, 11 ตัว) | TD-G8-3 `"blurry-0011"` | รับ · `data-status="ALERT"` · `data-original-status="OK"` | FR-09 · BR-G8 (11 → รับ) · V12 |
| TC-G8-4 | P-OVERRIDE(`r0_w0_p0_01.jpg`, `ALERT`, ภาษาไทย 10 code point) | TD-G8-4 `"ภาพเบลอมาก"` (10 code point · 30 ไบต์ UTF-8) | รับ · `data-status="ALERT"` · `data-original-status="INVALID"` (นับเป็น code point ไม่ใช่ไบต์) | FR-09 · BR-G8 |
| TC-G8-5 | P-OVERRIDE(`r11_w1_p1_03.jpg`, `WARN`, 9 ตัว + ช่องว่างหัวท้าย) | TD-G8-5 `"  abcdefghi  "` (13 ก่อน trim · 9 หลัง trim) | ปฏิเสธ · `override-error` · สถานะยัง `OK` (นับหลังตัดช่องว่าง) | FR-09 · BR-G8 |
| TC-G8-6 | (ข้อมูลตั้งต้น) → P-LOGIN(staff1) เปิด `/results` นับ `override-open` → เรียก `POST /api/items/:id/override` `{"status":"WARN","reason":"blurry-0010"}` ด้วยคุกกี้ staff1 → ทำซ้ำด้วย admin1 · **ก่อนสลับ context: P-ID เก็บ `data-id` ของ `r11_w1_p1_01.jpg` จาก staff1 · body ใช้ `{"status":"WARN","reason":"blurry-0010"}` (ถูกต้อง · ต่างจากสถานะเดิม)** · ตรวจแถวเดิมซ้ำด้วย reviewer1 หลังเรียก | TD-G8-6 · TD-G12-3 | staff1 เห็น `override-open` = 0 · API staff1 → **403** · admin1 → **403** · แถวยัง `OK` (ผู้ตรวจทานเท่านั้น) | FR-09 · BR-G8 · BR-G12 · V12 · V14 |
| TC-G8-7 | **นับเป็น code point ภาษาไทย (PR-9)** · ข้อมูลตั้งต้นเดียวกับกลุ่ม G8 → P-OVERRIDE(`r11_w1_p1_01.jpg`, `WARN`, `ภาพเบลอมา`) → (ถ้าถูกปฏิเสธ) P-OVERRIDE ซ้ำด้วย `ภาพเบลอมาก` | TD-G8 เสริม: `"ภาพเบลอมา"` = **9 code point** (27 ไบต์ UTF-8 · ระบบที่นับไบต์จะรับผิด) · `"ภาพเบลอมาก"` = 10 | 9 ตัว → API **400** · `override-error` มองเห็น · แถวยัง `OK`/`OK` · เติมอีก 1 ตัว (10 ตัว) → **200** · `data-status="WARN"` · `data-original-status="OK"` | FR-09 · BR-G8 · V12 |
| TC-G8-8 | **นับเป็น code point ไม่ใช่หน่วย UTF-16 (PR-9)** · P-OVERRIDE(`r11_w1_p1_02.jpg`, `ALERT`, `abcdefgh😀`) → (ถ้าถูกปฏิเสธ) P-OVERRIDE ซ้ำด้วย `abcdefgh😀i` | TD-G8 เสริม: `"abcdefgh😀"` = **9 code point แต่ 10 หน่วย UTF-16** (ระบบที่นับ `.length` จะรับผิด) · `"abcdefgh😀i"` = 10 code point | 9 code point → **400** · `override-error` · แถวยัง `OK`/`OK` (ตรวจแถวเดิมจาก reviewer1) · 10 code point → 200 · `data-status="ALERT"` · `data-original-status="OK"` | FR-09 · BR-G8 · V12 |

### 4.J G9 · อัตราปกติรายวัน (7 ข้อ)

ทุกข้อ: P-RESET ก่อน · ข้อมูลส่งด้วย staff1 (U1) เว้นที่ระบุ · ส่งเป็นชุดปกติ ≤ 30 ไฟล์ (ชื่อซ้ำเติม `_NN`) · P-WAIT-FINAL ครบก่อนเปิดรายงาน · วันที่ = วันนี้ Asia/Bangkok

| รหัส | ขั้นตอน | ข้อมูล | ผลที่คาด `report-row[data-unit=U1]` | อ้าง |
|---|---|---|---|---|
| TC-G9-1 | ส่งข้อมูล → P-WAIT-FINAL(17) → P-REPORT(U1) | TD-G9-1: `r11_w1_p1` × 7 · `r11_w3_p1` × 3 · `r0_w0_p0` × 5 · `poison_x` × 2 | `data-total="17"` · n-ok 7 · n-warn 0 · n-alert 3 · n-invalid 5 · n-error 2 · `data-ok-rate="70.0"` (ไม่นับ INVALID/ERROR: 7/10) · `data-alert="none"` · แถว U2 total 0 `NA` | FR-10 · BR-G9 · V13 |
| TC-G9-2 | ส่งข้อมูล → P-WAIT-FINAL(3) → P-REPORT(U1) | TD-G9-2: `r0_w0_p0` × 3 | total 3 · n-invalid 3 · `data-ok-rate="NA"` (ตัวหาร 0) · `data-alert="none"` | FR-10 · BR-G9 · BR-G10 (`NA` → ไม่แดง) |
| TC-G9-3 | ส่งข้อมูล → P-WAIT-FINAL(16) → P-REPORT(U1) | TD-G9-3: `r11_w1_p1` × 7 · `r11_w2_p1` × 9 | `data-ok-rate="43.8"` (43.75 ปัดครึ่งขึ้น) · `data-alert="red"` | FR-10 · BR-G9 (การปัด) |
| TC-G9-4 | ส่ง TD-G10-2 → P-WAIT-FINAL(10) → P-OVERRIDE(แถว `r11_w3_p1_01`, `OK`, `"recheck-ok-01"`) → P-REPORT(U1) | TD-G9-4: `r11_w1_p1` × 7 · `r11_w3_p1` × 3 แล้วแก้ ALERT → OK 1 แถว | n-ok 8 · n-alert 2 · `data-ok-rate="80.0"` (ใช้สถานะหลังแก้) · `none` | FR-09 · FR-10 · BR-G9 · V13 |
| TC-G9-5 | staff1 ส่ง U1 · staff2 ส่ง U2 → P-WAIT-FINAL → P-REPORT(U1) และ P-REPORT(U2) | U1: `r11_w1_p1` × 1 · `r11_w2_p1` × 15 (1/16) · U2: `r11_w1_p1` × 2 · `r11_w2_p1` × 1 (2/3) | U1 `data-ok-rate="6.3"` (6.25 ปัดขึ้น) `red` total 16 · U2 `data-ok-rate="66.7"` (66.666… ) `red` total 3 · 1 แถวต่อหน่วย (`report-row` = 2) | FR-10 · BR-G9 (การปัด · แยกหน่วย) |
| TC-G9-6 | ส่ง `r11_w1_p1` × 3 → P-WAIT-FINAL(3) → P-REPORT(U1) (ไม่แตะ `report-date`) → อ่าน `report-date.value` → `GET /api/results` แปลง `receivedAt` ทุกแถวเป็นวันที่ Asia/Bangkok → กรอก `report-date` = เมื่อวาน (Bangkok) → อ่าน U1 อีกครั้ง | `r11_w1_p1_01…03` | ค่าเริ่ม `report-date` = วันนี้ Asia/Bangkok (`Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'})`) · ทุกแถว `receivedAt` → วันที่ Bangkok = วันนี้ · U1 วันนี้ total 3 `100.0` · เมื่อวาน U1 total 0 `NA` `none` · **ข้อนี้ไม่พิสูจน์เส้น 17:00:00 UTC**: บันทึกเวลาส่งจริง (UTC) ของแถวทั้งหมด · ถ้ารันคร่อม 17:00:00 UTC จริงให้รายงานแถวก่อน/หลังเส้นตามตาราง L-1 มิฉะนั้นระบุ "ขอบวันยังไม่ถูกพิสูจน์" (PR-7) | FR-10 · BR-G9 (วันตาม Asia/Bangkok) |
| TC-G9-7 | P-RESET → P-PAUSE → staff1 ส่ง `r11_w1_p1` × 4 (ค้าง `QUEUED`) → P-REPORT(U1) → P-RESUME → P-WAIT-FINAL(4) → รีโหลด P-REPORT(U1) | `r11_w1_p1_01…04` | ขณะค้าง: `data-total="0"` · `NA` (รายการที่ยังไม่มีสถานะสุดท้ายไม่นับ) · หลังเสร็จ: total 4 · n-ok 4 · `100.0` | FR-10 · BR-G9 · DESIGN §7.4 (total) |

### 4.K G10 · สีแดง (4 ข้อ · เกณฑ์ 70.0)

| รหัส | ขั้นตอน | ข้อมูล | ผลที่คาด | อ้าง |
|---|---|---|---|---|
| TC-G10-1 | P-RESET → staff1 ส่ง 3 ชุด (30 · 30 · 13) → P-WAIT-FINAL(73) → P-REPORT(U1) | TD-G10-1: `r11_w1_p1` × 51 · `r11_w2_p1` × 22 | `data-ok-rate="69.9"` (51/73 = 69.863) · `data-alert="red"` · total 73 | FR-10 · BR-G10 (69.9 → แดง) · V13 |
| TC-G10-2 | P-RESET → ส่ง 1 ชุด 10 → P-WAIT-FINAL(10) → P-REPORT(U1) | TD-G10-2: `r11_w1_p1` × 7 · `r11_w3_p1` × 3 | `data-ok-rate="70.0"` · `data-alert="none"` | FR-10 · BR-G10 (70.0 → ไม่แดง) · V13 |
| TC-G10-3 | P-RESET → ส่ง 3 ชุด (30 · 30 · 7) → P-WAIT-FINAL(67) → P-REPORT(U1) | TD-G10-3: `r11_w1_p1` × 47 · `r5_w1_p1` × 20 | `data-ok-rate="70.1"` (47/67 = 70.149) · `data-alert="none"` | FR-10 · BR-G10 (70.1 → ไม่แดง) · V13 |
| TC-G10-4 | ข้อมูล TD-G10-1 → P-REPORT(U1) ยืนยัน `red` → P-OVERRIDE(แถว `r11_w2_p1_01`, `OK`, `"recheck-ok-01"`) → รีโหลด P-REPORT(U1) | TD-G9-5 | ก่อนแก้ `69.9` `red` → หลังแก้ n-ok 52 · n-warn 21 · `data-ok-rate="71.2"` · `data-alert="none"` (แดงหายเมื่อแก้ผล) | FR-09 · FR-10 · BR-G9 · BR-G10 · V13 |
| TC-G10-5 | **ลำดับปัดก่อนเทียบเกณฑ์ (PR-10)** · P-RESET → staff1 ส่งปกติเป็นชุด ≤ 30: `r11_w1_p1` × 142 (OK) และ `r11_w2_p1` × 61 (WARN) ในวัน/หน่วยเดียวกัน รวม 203 · รอ `telemetry-pending` < 170 ก่อนชุดถัดไป (G6 · X-8) → P-WAIT-FINAL(203) → P-REPORT(U1) | TD เสริมของแผน (ไม่มีใน TEST-DATA): OK 142 · WARN 61 · 142/203 × 100 = **69.9507…** → ปัด 1 ตำแหน่ง = **70.0** | `data-total="203"` · n-ok 142 · n-warn 61 · `data-ok-rate="70.0"` · **`data-alert="none"`** (ระบบที่เทียบ 69.9507 < 70 ก่อนปัดจะได้ `red` ผิด) | FR-10 · BR-G9 · BR-G10 · problem §1.1 |

### 4.L G11 · CSV (2 ข้อ)

| รหัส | ขั้นตอน | ข้อมูล | ผลที่คาด | อ้าง |
|---|---|---|---|---|
| TC-G11-1 | ข้อมูล TD-G9-1 → P-REPORT → คลิก `report-export-csv` พร้อม `page.waitForEvent('download')` → อ่านไฟล์ → เทียบกับแอตทริบิวต์ `report-row` ทุกแถว | TD-G11-1 | บรรทัดแรก **`date,unit,total,ok,warn,alert,invalid,error,ok_rate`** ตรงตัว · 1 แถวต่อหน่วย (U1 · U2) · `<วันนี้>,U1,17,7,0,3,5,2,70.0` · `<วันนี้>,U2,0,0,0,0,0,0,NA` · ทุกช่องเท่ากับ `data-total` `data-n-*` `data-ok-rate` ของ `report-row` หน่วยเดียวกัน | FR-11 · BR-G11 · V13 |
| TC-G11-2 | ข้อมูล TD-G9-3 (วันนี้) → P-REPORT → กรอก `report-date` = เมื่อวาน → ดาวน์โหลด CSV → กรอกกลับเป็นวันนี้ → ดาวน์โหลดอีกครั้ง | TD-G9-3 · วันที่ 2 ค่า | CSV เมื่อวาน: ช่อง `date` = วันเมื่อวาน · ทุกหน่วย 0 · `NA` · CSV วันนี้: U1 `…,16,7,9,0,0,0,43.8` (CSV เป็นของ "วันที่เลือก") · staff1 เรียก `GET /api/report.csv` → 403 | FR-11 · BR-G11 · BR-G12 |

### 4.M G12 · สิทธิ์ (5 ข้อ)

| รหัส | ขั้นตอน | ข้อมูล | ผลที่คาด | อ้าง |
|---|---|---|---|---|
| TC-G12-1 | P-RESET → staff1 ส่ง 2 ภาพ → staff2 ส่ง 1 ภาพ → P-WAIT-FINAL → P-LOGIN(staff2) `/results` นับ `data-unit` → `GET /api/results` และ `GET /api/results?unit=U1` ด้วยคุกกี้ staff2 | TD-G12-1 | staff2 เห็นเฉพาะ `data-unit="U2"` (1 แถว) · ไม่มีแถว U1 ทั้งหน้าเว็บและ API · `override-open` = 0 · staff1 เห็นเฉพาะ U1 (2 แถว) | FR-08 · BR-G12 · V14 · US-13 |
| TC-G12-2 | **เตรียม:** P-RESET → staff1 P-LOGIN-OK → ส่ง `r11_w1_p1_01.jpg` → P-WAIT-FINAL(1) → **P-ID** · จากนั้น P-LOGIN-OK(admin1) (context ใหม่) → (UI) เปิด `/submit` · `/results` · `/report` · (API สิทธิ์) ใช้คุกกี้ admin1: `POST /api/batches` (1 ไฟล์ถูกต้อง) · `POST /api/items/<id จริง>/override` body ถูกต้อง `{"status":"WARN","reason":"blurry-0010"}` · แล้ว reviewer1 ตรวจแถวเดิมว่ายัง `OK` | TD-G12-2 · TD-G12-3 | UI: ทั้งสามหน้า redirect `/login` (หรือ 403) · API: `POST /api/batches` → **403** · override → **403** · ไม่มีแถวใหม่ · แถวเดิมยัง `OK`/`OK` · `/telemetry` เปิดได้ | BR-G12 (admin: `/telemetry` อย่างเดียว) · V14 |
| TC-G12-3 | P-LOGIN(staff1) → เปิด `/telemetry` · `/report` → `GET /api/report.csv` | TD-G12-4 · TD-G12-5 | `/telemetry` และ `/report` → redirect `/login` หรือ 403 · report.csv → 403 | BR-G12 · V14 |
| TC-G12-4 | P-RESET → staff1 ส่ง 1 · staff2 ส่ง 1 → P-WAIT-FINAL → P-LOGIN(reviewer1) `/results` → เปิด `/submit` · `/telemetry` · `POST /api/batches` | TD-G12-6 | reviewer เห็นทั้ง `U1` และ `U2` · มี `override-open` ทุกแถวที่ไม่ใช่ `ERROR` · `/submit` `/telemetry` → redirect `/login` หรือ 403 · `POST /api/batches` → 403 | FR-08 · FR-09 · BR-G12 |
| TC-G12-5 | **เตรียม:** P-RESET → staff1 ส่ง 1 ภาพ → P-WAIT-FINAL(1) → **P-ID** · จากนั้น context ใหม่ไม่มีคุกกี้ → (UI) เปิด `/results` `/submit` `/report` `/telemetry` · (API สิทธิ์) `POST /api/batches` (ไฟล์ถูกต้อง) · `POST /api/items/<id จริง>/override` body ถูกต้อง · `GET /api/report.csv` · แล้ว reviewer1 ตรวจแถวเดิมว่ายัง `OK` | ไม่ได้เข้าสู่ระบบ · id จาก P-ID | UI: ทุกหน้า redirect `/login` (มี `next=`) · API: ทุกเส้น → **401** · ไม่มีแถวใหม่ · แถวเดิมยัง `OK`/`OK` | FR-01 · BR-G12 |

### 4.N FR และระบบ (15 ข้อ)

| รหัส | ทดสอบ | ขั้นตอน | ข้อมูล | ผลที่คาด | อ้าง |
|---|---|---|---|---|---|
| TC-AUTH-1 | ล็อกอินครบ 4 บัญชี · ปลายทางตามบทบาท · ออกจากระบบ | สำหรับแต่ละบัญชี: context ใหม่ → P-LOGIN-OK(u) → ตรวจ URL ปลายทาง + `build-stamp` มองเห็น → คลิกปุ่ม/ลิงก์ชื่อ `/ออกจากระบบ\|logout/i` → เปิด `/results` | `staff1` `staff2` `reviewer1` `admin1` · `Hw-test-pass` | ล็อกอินสำเร็จทั้ง 4 (ไม่มี `login-error`) · staff → `/submit` · reviewer → `/results` · admin → `/telemetry` · มีคุกกี้ `bc_session` · หลังออกจากระบบ `/results` → `/login` | FR-01 · BR-G12 · V1 · US-01 |
| TC-AUTH-2 | รหัสผ่านผิดเข้าไม่ได้ | **P-LOGIN-FILL** (ไม่รอออกจาก `/login`) ด้วยรหัสผิด · และชื่อผู้ใช้ที่ไม่มีอยู่ → รอ `login-error` | TD-LOGIN-1 `staff1`/`wrong-pass` · `nobody`/`Hw-test-pass` | (UI) `login-error` มองเห็น · URL **ยังเป็น `/login`** · (API) ตอบสถานะปฏิเสธ (ไม่ใช่ 2xx · บันทึกค่าจริง) · ไม่มีคุกกี้ `bc_session` · เปิด `/submit` ต่อ → redirect `/login` | FR-01 · V1 |
| TC-SUB-1 | Outbox บันทึก `QUEUED` ครบแอตทริบิวต์ แล้ว Dispatcher หยิบ | P-RESET → P-PAUSE → staff1 P-SUBMIT(ปกติ 3) → P-SUBMIT(ด่วน 2) → `/results` อ่าน 5 แถว → P-RESUME → P-WAIT-FINAL(5) | `n_01…n_03.jpg` · `u_a1 u_a2.jpg` | ขณะหยุด: 5 แถว `data-status="QUEUED"` · `data-seq=""` · `data-attempts="0"` · `data-unit="U1"` · `data-urgent` ตามชุด · `data-original-status=""` · หลังเปิด: ทุกแถว `OK` · seq {1…5} (ด่วน 1–2) · `data-attempts="1"` · `data-upstream` ลงท้าย `:8101`/`:8201` · `data-request-id` 32 hex | FR-04 · FR-05 · FR-06 · FR-08 · BR-G4 |
| TC-RES-1 | แอตทริบิวต์ `result-row` และลำดับใหม่อยู่บน | P-RESET → staff1 P-SUBMIT(ชุด A 2 ไฟล์) → P-SUBMIT(ชุด B 2 ไฟล์) → P-WAIT-FINAL(4) → อ่าน DOM ตามลำดับ | A: `r11_w1_p1_a1.jpg` `r11_w2_p1_a2.jpg` · B: `r11_w3_p1_b1.jpg` `slide_b2.jpg` | ทุกแถวมีครบ 9 แอตทริบิวต์ (`data-item` `data-unit` `data-urgent` `data-status` `data-original-status` `data-seq` `data-attempts` `data-upstream` `data-request-id`) + จำนวน rbc/wbc/plt · `data-request-id` ตรง `^[0-9a-f]{32}$` · แถวของชุด B อยู่บนชุด A ทั้งหมด · ในชุดเดียวกันไฟล์ที่ส่งหลังอยู่บน | FR-08 · FR-17 (X-Request-Id) · DESIGN §7.4 |
| TC-RES-2 | `/results` ≥ 300 แถวในหน้าเดียว โหลด ≤ 3 วินาที (PR-12) | P-RESET → P-API-SUBMIT ปกติ 30 × 11 ชุด (รอ `telemetry-pending` < 170 ก่อนชุดถัดไป · X-8) → P-WAIT-FINAL → P-LOGIN(staff1) → เริ่มจับเวลา t0 ทันทีก่อน `page.goto('/results')` → หยุดที่ t1 = เมื่อ DOM มี `result-row` = 330 **และ** แถวสุดท้ายแสดงข้อมูลครบ (`data-item` · `data-status` · rbc/wbc/plt) ในหน้าเดียว · บันทึก `load` event แยกเป็นข้อมูลเสริม | 330 ไฟล์ `r11_w1_p1_NNN.jpg` | `result-row` = **330** (≥ 300) · ไม่มีตัวแบ่งหน้า/ปุ่มหน้าถัดไป · **t1 − t0 ≤ 3,000 ms (ใช้ตัดสิน)** · เวลา `load` แสดงอย่างเดียว (หน้าเปล่าที่ load เร็วแล้วเติม 330 แถวช้ากว่า 3 วินาทีต้องไม่ผ่าน) | FR-08 · NFR-11 |
| TC-TEL-1 | `telemetry-pending` = ปกติ `QUEUED` + `PROCESSING` | P-RESET → **ตรวจตัวนับเริ่มศูนย์ทันที (ก่อนมีคำขอใด)** → P-LOGIN(admin1) `/telemetry` (อ่านค่า) → P-PAUSE → staff1 P-API-SUBMIT(ปกติ 7) + (ด่วน 3) → admin1 รีโหลด → P-RESUME → รอ | 7 ปกติ · 3 ด่วน | หลัง reset: `telemetry-pending` = 0 · `upstream-row` ไม่มีประวัติของเดิม / `data-count` = 0 ทุกแถว (สถิติถูกล้าง · แยกกรณี "ยังไม่มีประวัติ" ออกจากการตรวจหลังส่งงาน · PR-6) · ขณะหยุด: **7** (ด่วนไม่นับ) · หลังเปิด: 0 ภายใน 30 วินาที · `upstream-row` ≥ 1 แถว `data-count` รวม = 10 | FR-12 · FR-15 · BR-G6 · US-18 |
| TC-LB-1 | กระจายงานไปทั้ง 2 upstream (`least_conn`) และล็อก NGINX | P-RESET → จำจำนวนบรรทัด `logs/nginx_access.log` → staff1 P-SUBMIT(30) → P-WAIT-FINAL(30) → admin1 `/telemetry` → อ่านบรรทัดใหม่ของล็อก | TD-LB-1 `r11_w1_p1_01…30.jpg` | `upstream-row` = 2 แถว (`:8101` · `:8201`) `data-state="up"` · `data-count` > 0 ทั้งคู่ · ผลรวม `data-count` = 30 · บรรทัดใหม่ในล็อก ≥ 30 แต่ละบรรทัดมี 9 ช่องคั่น `\|` ช่องสุดท้าย `hw-41a-ycbr98` · มีทั้ง `:8101` และ `:8201` · `data-request-id` ของแถวพบในช่องที่ 1 ของล็อก | FR-12 · FR-17 · V15 |
| TC-FO-1 | Failover: upstream ล้ม 1 ตัว งานไม่ ERROR | P-RESET (**ตัวนับเริ่มศูนย์**) → P-COMPOSE(`stop mock-ai-1`) → รอ 10 วินาที (นอกช่วง GIF) → staff1 P-SUBMIT(20) → P-WAIT-FINAL(20) → admin1 `/telemetry` → **รอ (สูงสุด 60 วินาที) จนพบ `upstream-row` `:8201` เป็น `data-state="down"` หลังมีหลักฐานคำขอล้มเหลว** (หรือรอช่วงไม่มีคำตอบ 30 วินาทีขณะ `:8101` ตอบ) → finally P-COMPOSE(`start mock-ai-1`) **ทุกครั้ง** | TD-FO-1 `r11_w1_p1_01…20.jpg` | 20 แถวสถานะสุดท้าย **ไม่มี `ERROR`** (ทั้งหมด `OK`) · `data-attempts` ≤ 3 · ที่อยู่สุดท้ายของ `data-upstream` ทุกแถวลงท้าย `:8101` · **ต้องพบแถว `:8201` และ `data-state="down"`** (README-hw: 1 แถวต่อ upstream · TD-FO-1) — แถวหายไม่ผ่าน (ถ้ายังไม่มีหลักฐานคำขอล้มเหลวจน timeout ให้บันทึกว่าตรวจไม่ได้ ไม่ใช่ผ่าน) | FR-17 · NFR-05 (จำลอง) · V16 · US-22 |
| TC-FO-2 | upstream กลับมา → `up` และรับงาน | ต่อจาก TC-FO-1 หรือทำซ้ำ: stop → ส่ง 20 → P-COMPOSE(`start mock-ai-1`) → **poll `/api/health` + `/telemetry` ทุก 2 วินาที สูงสุด 120 วินาที จนพบ `:8201` เป็น `up`** (health เว็บ 200 อย่างเดียวไม่ยืนยัน upstream) → อ่าน `data-count` ของ `:8201` (c0) → staff1 P-SUBMIT(30) → P-WAIT-FINAL → admin1 `/telemetry` → `finally` ตรวจ `docker compose ps` ว่า `mock-ai-1` running | TD-FO-2 30 ไฟล์ | `:8201` `data-state="up"` · `data-count` **เพิ่มจาก c0 หลังเริ่มใหม่** · ทุกแถว `OK` · ถ้าไม่พบ `up` ภายใน 120 วินาที = ไม่ผ่าน (ไม่ใช่ข้าม) | FR-12 · FR-17 |
| TC-STAMP-1 | `build-stamp` ทุกหน้า | เปิด `/login` (ไม่ล็อกอิน) · `/submit` (staff1) · `/results` · `/report` (reviewer1) · `/telemetry` (admin1) → อ่าน `build-stamp` | — | ทุกหน้ามี `build-stamp` 1 ชิ้น ข้อความตรง regex §2.2 ข้อ 4 · `STUDENT_TAG` = `hw-41a-ycbr98` · `AI_MODE` = `mock` · เวลา UTC ต่างจากเวลาเครื่องทดสอบ ≤ 120 วินาที | FR-13 |
| TC-API-1 | health | `GET /api/health` (request context) | — | 200 · body JSON `{"status":"ok"}` | FR-14 · V1 |
| TC-API-2 | test API กั้นด้วย key และ reset ล้างข้อมูล + เปิด Dispatcher ที่หยุดไว้ (PR-11) | staff1 ส่ง 2 ภาพ → **P-PAUSE (หยุดไว้)** → `POST /api/test/reset` (ก) ไม่มี header (ข) `X-Test-Key: wrong` (ค) `GET /api/test/reset` (ง) dispatcher ด้วย key ผิด → (จ) reset key ถูก (**ไม่เรียก P-RESUME**) → ส่ง 1 ภาพ → P-WAIT-FINAL(1) | `hw-test-key` (mask ใน log) · `wrong` | (ก)(ข)(ง) → **404** (ตามที่สำรวจ X-9) และแถวยังอยู่ 2 · (ค) `GET` ไม่ใช่ 200 และข้อมูลไม่เปลี่ยน (FR-15 ระบุ POST · 404/405 ยอมรับ) · (จ) → 200 · `/results` เหลือ 0 แถว · ภาพหลัง reset ได้ `data-seq="1"` **และถูกประมวลผลเอง (reset เปิด Dispatcher ที่หยุดไว้)** · บัญชียังล็อกอินได้ | FR-15 |
| TC-API-3 | test API ปิดเมื่อ `ENABLE_TEST_API=0` (PR-11) | staff1 ส่ง 1 ภาพ → P-WAIT-FINAL(1) → P-COMPOSE: สร้าง `web` ใหม่ด้วย `ENABLE_TEST_API=0` → รอ health 200 → `POST /api/test/reset` และ `POST /api/test/dispatcher` ด้วย **key ถูก** → ตรวจแถวเดิม → `finally` คืน `ENABLE_TEST_API=1` และรอ health 200 | key ถูก (mask) | ทั้งสอง POST → **404** · แถวเดิมยังอยู่ 1 · ผู้ใช้ล็อกอินได้ · หลังคืนค่า reset key ถูก → 200 (รอบถัดไปของชุด) | FR-15 |
| TC-NGX-1 | contract ของ mock ผ่าน NGINX + ตรวจ API key | อ่าน `AI_API_KEY` จาก `.env` → P-COMPOSE(`exec -T web node -e "<fetch>"`) เรียก `POST http://nginx:8080/v1/detect` 3 แบบ: (ก) ไม่มี `Authorization` (ข) `Bearer wrong` (ค) key ถูก body `{"image_b64":<base64 r11_w2_p1.jpg>,"filename":"r11_w2_p1.jpg","model":"trained","attempt":1}` (ถ้า container `web` ไม่มี node ใช้ `wget`/`curl` ใน container `nginx` แทน) | `r11_w2_p1.jpg` | (ก)(ข) → **401** · (ค) → 200 · header `X-Request-Id` 32 hex · `X-Upstream` ลงท้าย `:8101`/`:8201` · `raw.conf_threshold` = 0.25 · `raw.boxes` ทุกกรอบ `conf` ≥ 0.10 · กรอบ conf ≥ 0.25 นับได้ RBC 11 · WBC 2 · Platelets 1 · มีกรอบ conf 0.12 อย่างน้อย 1 กรอบ · `answer` = `{"rbc":11,"wbc":2,"plt":1}` · **ข้อจำกัด (PR-8):** ผลนี้พิสูจน์เฉพาะ contract/ผลลัพธ์ของ mock ไม่ได้แยกว่า "เว็บนับเอง" หรือ "คัดลอก `answer`" (ดู L-10) · key ใน log ต้อง mask | FR-16 · FR-17 · FR-20 (contract) · NFR-08 (ไม่มี key → 401) · US-21 |
| TC-SWEEP-1 | กวาดค่าขอบทั้งหมดในชุดเดียว (`BUG_MODE=0` ต้องถูกทุกข้อ) | P-RESET → staff1 P-SUBMIT(27 ไฟล์ของ TEST-DATA §2 ในชุดเดียว) → P-WAIT-FINAL(27) → เทียบทุกแถวกับตารางคาดหวัง | TD-R1-1 … TD-MOCK-3 (27 ไฟล์ · ตาม EXPLORATION C1-a) | 27/27 แถว `data-status` = `data-original-status` = ค่าใน TEST-DATA §2 · จำนวน rbc/wbc/plt ตรงทุกแถว · ไม่มีแถว `ERROR` | FR-07 · FR-18 (`BUG_MODE=0` ถูกทุกข้อ) · BR-R1–R4 · BR-G7 |
| TC-BOOT-1 | เปิดระบบด้วยคำสั่งมาตรฐานแล้ว health ภายใน 600 วินาที (PR-3) | **สคริปต์แยก `test/scripts/fresh-up.sh` (นอก globalSetup)**: `docker compose down -v` → ตั้งค่า `.env` จาก `.env.example` → รัน **คำสั่งมาตรฐาน** `docker compose up -d --build` (พอร์ต **3430**) → บันทึก `t_cmd_end` (เวลาคำสั่งจบ) → poll `GET http://127.0.0.1:3430/api/health` ทุก 2 วินาที บันทึก `t_health200` (ครั้งแรกที่ 200) → `docker compose ps` บันทึกรายชื่อ service → เขียน `evidence/boot.json` · จากนั้น **Playwright spec `TC-BOOT-1`** อ่าน `boot.json` แล้วลงผลรายข้อพร้อมแสดงด้วย `page.setContent` และทำ GIF (ผลเป็น TC รายข้อในรายงาน ไม่ใช่ globalSetup) · ถัดมาจึงเปิดชุดทดสอบบน 3431 ตาม §6 | — | `t_health200` − `t_cmd_end` **≤ 600 วินาที** (README-hw: นับหลังคำสั่งจบ) · health 200 `{"status":"ok"}` · `docker compose ps` มี service `web` `db` `nginx` `mock-ai-0` `mock-ai-1` ครบ (ไม่มี service อื่น) · **ถ้าไม่มี `boot.json` (ระบบเปิดค้างอยู่ ไม่ได้เปิดใหม่) → ผลคือ "ยังไม่ได้วัดการเปิดใหม่" ไม่นับผ่าน** | FR-14 · NFR-07 · V1 |

### 4.O ไฟล์ผล GPU (4 ข้อ · P3 · N/A ได้ในโหมดจำลอง)

ทุกข้อเป็น Playwright Test ที่ไม่ใช้เบราว์เซอร์ตรวจ แต่แสดงผลผ่าน `page.setContent` เพื่อทำ GIF · ไดเรกทอรีผลจาก `RESULTS_DIR` (ค่าเริ่ม `../results` ของ `hw/`) · **ไฟล์ล็อกอาจเป็น `.gz` ตามโจทย์: ตัวอ่านต้องลอง `<ชื่อ>` แล้ว `<ชื่อ>.gz`** · **ห้าม `test.skip` และห้ามนับ "ไม่มีไฟล์" เป็นผ่าน (PR-1)**: ถ้าไฟล์ขาด TC รันจริง รายงาน `รอตรวจ-GPU` ระบุไฟล์ที่ขาดและยอดจริง + GIF ตารางไฟล์ที่ขาด · ปิด D4 ต้องจัดหาไฟล์ผลจริงมารันให้ผ่านทั้ง 4 ข้อ

| รหัส | ทดสอบ | ขั้นตอน | ข้อมูล | ผลที่คาด | อ้าง |
|---|---|---|---|---|---|
| TC-GPU-1 | ล็อกการเทรน | อ่าน `train/train-config.json` · `train-log.csv` · `val-log.csv` (รองรับ `.gz`) · ช่วงเวลา train = `ts_utc` แถวแรก → แถวสุดท้ายของ `train-log.csv` | ไฟล์ผล M2 | `seed` = **1785110214** · `base_model` มี `yolo11s` · `epochs` ≥ 10 · หัว `train-log.csv` = `tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb` และ step เพิ่มทีละ 1 · หัว `val-log.csv` = `tag,ts_utc,epoch,step,val_loss,val_metric` มี epoch ≥ 10 แถว · ทุกแถว `tag` = `hw-41a-ycbr98` · `model-card.json` มีไฟล์ `baseline.pt` · **เวลา train ≤ 3,600 วินาที (NFR-10 · เมื่อมีหลักฐานเวลา)** | FR-19 · NFR-10 |
| TC-GPU-2 | บริการโมเดลและพอร์ต | อ่าน `serving/nginx.conf` และ `serving/nginx_access.log` (รองรับ `.gz`) | ไฟล์ผล C | upstream มีเฉพาะ `127.0.0.1:8101–8104` และ `8201–8204` · ทุกบรรทัดล็อก `$upstream_addr` เป็น `127.0.0.1` พอร์ตในชุดนั้น | FR-20 · NFR-08 |
| TC-GPU-3 | ไฟล์ predictions (PR-4) | อ่าน `quality/predictions.jsonl` และ `quality/baseline_predictions.jsonl` (**ไฟล์ลับ 2 ไฟล์ ตรวจแยกกัน**) · `train/val_predictions.jsonl` (validation แยกตาม model: `trained` และ `baseline`) · เทียบ `manifest.csv` และ `split.val` · ตรวจ ORDER จากเวลาส่ง | ไฟล์ผล M3 | **ลับแต่ละไฟล์: 36 id ไม่ซ้ำตรงกับ manifest** · เรียงตามเวลาส่ง (ORDER) ถูกต้อง · **validation: 73 id ต่อ model ครบตาม `split.val`** พร้อม truth · แถวสำเร็จ: `answer` คำนวณซ้ำจาก `raw.boxes` (conf ≥ `conf_threshold`) ได้ตรงทุกแถว · แถว error: มี `error` และ `answer=null` (ไม่คำนวณซ้ำ) · `request_id` ทุกค่าอยู่ใน `nginx_access.log` · **ถ้าไม่มีเฉลยลับ ห้ามสรุปคะแนน NFR-03/04** (รายงาน "ตรวจ schema/จำนวนได้ แต่ไม่ตัดสินคะแนน") | FR-21 · NFR-03 · NFR-04 |
| TC-GPU-4 | loadgen และ summary (PR-14) | อ่าน `serving/loadgen_raw.jsonl` · `summary.json` · คำนวณตามนิยาม `hw_checker` (README-hw): ใช้ **รอบแรก** (`run` ต่ำสุด) ของแต่ละ `config`/ขั้น · คำขอที่นับ = `t_start` ∈ [เริ่มขั้น + 10, เริ่มขั้น + 70) วินาที (เริ่มในช่วงแล้วจบหลังช่วงยังนับ) · **p95** = nearest-rank `xs[ceil(0.95·len)−1]` จากคำขอที่นับและ **สำเร็จ** · **error rate** = error ÷ คำขอที่นับทั้งหมด × 100 · ตรวจ SLO ต่อขั้น: p95 ≤ **500 ms** และ error rate < **1 %** → **ความจุ** = N สูงสุดที่ผ่าน (ไม่มีขั้นผ่าน = 0) | ไฟล์ผล C3/C4 | `config` ∈ {c1,c2,c3,failover} ครบ · ค่า p95 / error rate / throughput ใน `summary.json` ต่างจากที่คำนวณ ≤ **1 %** ของค่าคำนวณ · **ความจุและจำนวน error ตรงกันพอดี (0 ต่าง)** · failover: นับ error ช่วง [0,30) · [30,40) · [40,90) ตรงพอดี และ `failover.errors_40_90` = 0 | FR-22 · NFR-01 · NFR-02 · NFR-05 |

---

## 5. ตาราง Traceability

### 5.1 FR → Test Case (22 / 22 ข้อมี TC)

| FR | เรื่อง | Test Case | จำนวน |
|---|---|---|---|
| FR-01 | ล็อกอิน · `login-error` · ออกจากระบบ | TC-AUTH-1 · TC-AUTH-2 · TC-G12-5 | 3 |
| FR-02 | ส่งหลายไฟล์เป็น 1 ชุด · ด่วน | TC-G1-1 · TC-G1-4 · TC-G1-5 · TC-G3-1 · TC-G3-2 · TC-G3-4 · TC-MOCK-3 | 7 |
| FR-03 | ตรวจ G1 G2 G3 G6 ก่อนบันทึก · ปฏิเสธทั้งชุด · 429 | TC-G1-1 · TC-G1-2 · TC-G1-3 · TC-G2-1…5 · TC-G3-1 · TC-G3-3 · TC-G6-1…5 | 15 |
| FR-04 | Outbox `QUEUED` + หน่วย + urgent | TC-SUB-1 · TC-G1-1 · TC-G4-1 | 3 |
| FR-05 | Dispatcher ลำดับ G4 · `seq` | TC-G4-1 · TC-G4-2 · TC-G4-3 · TC-SUB-1 | 4 |
| FR-06 | บันทึก request id / upstream / attempts · ลองซ้ำ G5 | TC-G5-1 · TC-G5-2 · TC-SUB-1 | 3 |
| FR-07 | คำนวณ answer จาก raw · R1–R4 · G7 | TC-R1-1…4 · TC-R2-1…3 · TC-R3-1…6 · TC-R4-1…6 · TC-PRI-1 · TC-G7-1…4 · TC-MOCK-1 · TC-ANS-1 · TC-SWEEP-1 | 27 |
| FR-08 | `/results` ทุกแถว ไม่แบ่งหน้า ใหม่อยู่บน แอตทริบิวต์ครบ | TC-RES-1 · TC-RES-2 · TC-SUB-1 · TC-G12-1 · TC-G12-4 · TC-G5-3 | 6 |
| FR-09 | แก้ผล · เก็บสถานะเดิม ผู้แก้ เวลา เหตุผล | TC-G8-1…8 · TC-G5-2 · TC-G9-4 · TC-G10-4 · TC-G12-4 | 12 |
| FR-10 | `/report` · วันนี้ Asia/Bangkok · ต่อหน่วย · อัตรา · สีแดง | TC-G9-1…7 · TC-G10-1…5 | 12 |
| FR-11 | CSV | TC-G11-1 · TC-G11-2 | 2 |
| FR-12 | `/telemetry` pending · upstream-row | TC-TEL-1 · TC-LB-1 · TC-FO-1 · TC-FO-2 · TC-G6-1 · TC-G6-3 · TC-G6-5 | 7 |
| FR-13 | `build-stamp` | TC-STAMP-1 · TC-AUTH-1 | 2 |
| FR-14 | `/api/health` | TC-API-1 · TC-BOOT-1 | 2 |
| FR-15 | test API + key · ปิดด้วย `ENABLE_TEST_API=0` | TC-API-2 · TC-API-3 · TC-TEL-1 (reset ล้างสถิติ) | 3 |
| FR-16 | mock: ชื่อไฟล์ · ค่าตั้งต้น · poison · fail2 · contract | TC-MOCK-1 · TC-MOCK-2 · TC-MOCK-3 · TC-G5-1 · TC-G5-2 · TC-NGX-1 | 6 |
| FR-17 | NGINX key · least_conn · Failover · header · ล็อก `hw` | TC-NGX-1 · TC-LB-1 · TC-FO-1 · TC-FO-2 · TC-RES-1 | 5 |
| FR-18 | `BUG_MODE=0` ถูกทุกข้อ (`BUG_MODE=1` ตรวจใน D05 Bug hunt ด้วยชุด TC เดียวกัน) | TC-SWEEP-1 · (ทั้งกลุ่ม A · C–H เมื่อรันที่ `BUG_MODE=1`) | 1 + |
| FR-19 | สคริปต์เทรน | TC-GPU-1 (ต้องมีไฟล์ผลจริง · ไม่มี = `รอตรวจ-GPU`) | 1 |
| FR-20 | บริการโมเดล FastAPI · พอร์ต · `boxes` conf ≥ 0.10 | TC-NGX-1 (contract เดียวกันผ่าน mock) · TC-GPU-2 | 2 |
| FR-21 | สคริปต์วัดผล predictions | TC-GPU-3 (ต้องมีไฟล์ผลจริง) | 1 |
| FR-22 | loadgen · summary.json | TC-GPU-4 (ต้องมีไฟล์ผลจริง) | 1 |

**ครอบคลุม: FR-01 … FR-22 ครบ 22 ข้อ** (FR-01–FR-18 ทดสอบได้จริงในโหมดจำลอง 18 ข้อ · FR-19 · FR-21 · FR-22 ตรวจจากไฟล์ผล GPU **ต้องมีไฟล์จริงจึงนับว่าผ่าน** · FR-20 ตรวจ contract ในโหมดจำลอง + ไฟล์ผล GPU)

### 5.2 BR → Test Case (16 / 16 ข้อมี TC · ค่าขอบ 3 จุดเฉพาะกติกาที่วัดได้ · G5 เวลา/G9 เที่ยงคืนยังไม่วัด · PR-7)

| BR | ค่าขอบตาม REQUIREMENTS §2 → TC | จำนวน |
|---|---|---|
| BR-G1 | 29 → TC-G1-5 · **30** → TC-G1-1 · **31** → TC-G1-2 · **0** → TC-G1-3 · 1 · 2 → TC-G1-4 | 5 |
| BR-G2 | 5,242,879 → TC-G2-3 · **5,242,880** → TC-G2-1 · **5,242,881** → TC-G2-2 · GIF → TC-G2-4 · magic bytes → TC-G2-5 · PNG → TC-MOCK-3 | 6 |
| BR-G3 | 4 → TC-G3-1 · **5** → TC-G3-2 · **6** → TC-G3-3 · ชุดปกติ 6 → TC-G3-4 | 4 |
| BR-G4 | ด่วนติดกัน **3** → TC-G4-3 · **4** → TC-G4-1 · ไม่มีปกติรอ → TC-G4-2 · FIFO → TC-G4-1 · TC-SUB-1 | 4 |
| BR-G5 | **ล้ม 2 สำเร็จครั้งที่ 3** → TC-G5-1 · **ล้ม 3 → ERROR · ไม่มีครั้งที่ 4** → TC-G5-2 · ส่งใหม่ได้ → TC-G5-3 · (ด้านเวลา: "เกิน 60 วินาที" vs "60 วินาที → ไม่สำเร็จ" ขัดกันในข้อความ BR → จุดเท่ากับ 60 รอยืนยัน OPEN-1 · ยังไม่วัด 59/60/61 → L-2) | 3 |
| BR-G6 | **199** · **200** → TC-G6-1 · **201 → 429 `Retry-After: 60`** → TC-G6-2 · ด่วนไม่นับ → TC-G6-3 · สูตร 208/209/220/230 → TC-G6-4 · นับรวมทั้งระบบ (2 หน่วย + PROCESSING) → TC-G6-5 | 5 |
| BR-G7 | `r39_w3_p0` → TC-PRI-1 · `r6_w3_p1` → TC-G7-1 · `r6_w1_p4` → TC-G7-2 · `r11_w3_p4` → TC-G7-3 · `r4_w30_p6` → TC-G7-4 · (และ TC-R4-2 · TC-R4-6 · TC-SWEEP-1) | 5 + 3 |
| BR-G8 | **9** → TC-G8-1 · **10** → TC-G8-2 · **11** → TC-G8-3 · ไทย 10 code point → TC-G8-4 · trim → TC-G8-5 · ผู้ตรวจทานเท่านั้น → TC-G8-6 · ไทย 9 → TC-G8-7 · emoji 9 code point/10 UTF-16 → TC-G8-8 | 8 |
| BR-G9 | ไม่นับ INVALID/ERROR → TC-G9-1 · ตัวหาร 0 → TC-G9-2 · 43.75 → TC-G9-3 · หลังแก้ → TC-G9-4 · TC-G10-4 · 6.25 · 66.67 → TC-G9-5 · วัน Asia/Bangkok → TC-G9-6 · total เฉพาะสถานะสุดท้าย → TC-G9-7 | 8 |
| BR-G10 | **69.9 แดง** → TC-G10-1 · **70.0 ไม่แดง** → TC-G10-2 · **70.1 ไม่แดง** → TC-G10-3 · NA ไม่แดง → TC-G9-2 · แดงหายหลังแก้ → TC-G10-4 · ปัดก่อนเทียบ (69.9507 → 70.0 → none) → TC-G10-5 | 6 |
| BR-G11 | หัวคอลัมน์ · 1 แถวต่อหน่วย · ตรงกับ `report-row` → TC-G11-1 · วันที่เลือก → TC-G11-2 | 2 |
| BR-G12 | staff เห็นเฉพาะหน่วย → TC-G12-1 · admin → TC-G12-2 · staff ไม่เข้า telemetry/report → TC-G12-3 · reviewer → TC-G12-4 · ไม่ล็อกอิน → TC-G12-5 · แก้ผลไม่ได้ → TC-G8-6 | 6 |
| BR-R1 | wbc 1 → TC-R1-1 · **2** → TC-R1-2 · **3** → TC-R1-3 · 4 → TC-R1-4 | 4 |
| BR-R2 | plt 3 → TC-R2-1 · **4** → TC-R2-2 · 5 → TC-R2-3 | 3 |
| BR-R3 | เส้น 5: rbc 4 → TC-R3-1 · **5** → TC-R3-2 · 6 → TC-R3-3 · เส้น 8: 7 → TC-R3-4 · **8** → TC-R3-5 · 9 → TC-R3-6 | 6 |
| BR-R4 | เส้น 1: T 0 → TC-R4-1 · **T 1** → TC-R4-2 · T 2 → TC-R4-6 · เส้น 40: T 39 → TC-R4-3 · **T 40** → TC-R4-4 · T 41 → TC-R4-5 | 6 |

**ครอบคลุม: BR-G1 … BR-G12 และ BR-R1 … BR-R4 ครบ 16 ข้อ**

### 5.3 NFR → Test Case (ที่วัดได้ในโหมดจำลอง)

| NFR | Test Case | หมายเหตุ |
|---|---|---|
| NFR-01 · NFR-02 | TC-GPU-4 | ต้องมีไฟล์ผลจริง |
| NFR-03 · NFR-04 | TC-GPU-3 | ต้องมีไฟล์ผลจริง + เฉลยลับ |
| NFR-05 | TC-FO-1 (จำลอง: ไม่มี ERROR) · TC-GPU-4 (`errors_40_90` = 0) | GPU ต้องมีไฟล์จริง |
| NFR-06 | TC-G1-1 (30 รายการ ≤ 60 วินาที) | |
| NFR-07 | TC-BOOT-1 (≤ 600 วินาที นับหลังคำสั่งมาตรฐานจบ · พอร์ต 3430) | |
| NFR-08 | TC-NGX-1 (ไม่มี key → 401) · TC-GPU-2 (`127.0.0.1` เท่านั้น) | ส่วนสแกนความลับอยู่นอกขอบเขต D |
| NFR-11 | TC-RES-2 (330 แถวครบใน DOM ≤ 3 วินาที นับจากเริ่มเปิดหน้า) | |
| NFR-09 · 10 · 12 | TC-GPU-1 (NFR-10 · train ≤ 3,600 วินาที) | นอกขอบเขตเว็บ |

### 5.4 User Story (Must) → Test Case (สำหรับ `DELIVERY.md` ระยะ E3)

| US | Test Case หลัก |
|---|---|
| US-01 เข้าสู่ระบบ | TC-AUTH-1 · TC-AUTH-2 · TC-G12-5 |
| US-02 ส่งหลายภาพ | TC-G1-1 · TC-G1-2 · TC-G1-3 · TC-G1-4 · TC-G1-5 · TC-SUB-1 |
| US-03 ปฏิเสธไฟล์ผิด | TC-G2-1 … TC-G2-5 |
| US-04 ชุดด่วน | TC-G3-1 … TC-G3-4 |
| US-05 ด่วนก่อนแต่ปกติไม่ค้าง | TC-G4-1 … TC-G4-3 |
| US-06 คิวเต็ม | TC-G6-1 … TC-G6-5 · TC-TEL-1 |
| US-07 ภาพไม่หาย | TC-G5-1 · TC-G5-2 · TC-FO-1 |
| US-08 จำนวนกับสถานะ | TC-ANS-1 · TC-RES-1 · TC-SWEEP-1 |
| US-09 เม็ดเลือดขาว | TC-R1-1 … TC-R1-4 |
| US-10 เกล็ดเลือด | TC-R2-1 … TC-R2-3 · TC-G7-2 · TC-G7-3 |
| US-11 เม็ดเลือดแดง | TC-R3-1 … TC-R3-6 |
| US-12 ภาพใช้ไม่ได้ | TC-R4-1 … TC-R4-6 · TC-PRI-1 · TC-G7-4 |
| US-13 เฉพาะหน่วยตัวเอง | TC-G12-1 · TC-G12-4 |
| US-14 แก้ผล | TC-G8-1 … TC-G8-8 |
| US-15 รายงานรายวัน | TC-G9-1 … TC-G9-7 |
| US-18 telemetry | TC-TEL-1 · TC-LB-1 · TC-STAMP-1 · TC-G12-2 · TC-G12-3 |
| US-21 API key และความลับ | TC-NGX-1 · TC-GPU-2 |
| (Should/Could) US-16 · 17 · 22 · 23 | TC-G10-1…5 · TC-G11-1…2 · TC-FO-1…2 · TC-G5-3 |

---

## 6. ลำดับการรันและเวลาโดยประมาณ

1. **รอบวัดเปิดระบบ (นอก globalSetup · PR-3)**: `test/scripts/fresh-up.sh` เปิดด้วยคำสั่งมาตรฐานที่พอร์ต 3430 บันทึก `boot.json` → spec TC-BOOT-1 ลงผล + GIF → ปิดแล้วเปิดชุดทดสอบบน 3431 (`test/compose.d.yml`) · `globalSetup` ทำเฉพาะ: สร้าง fixture · ตรวจขนาดไฟล์ขอบ G2 · preflight (§2.2 ข้อ 12)
2. กลุ่มไม่ทำลายสถานะ: TC-API-1 · TC-STAMP-1 · TC-AUTH-1 · TC-AUTH-2
3. กลุ่มสถานะ (A · B · TC-SWEEP-1) → G1 · G2 · G3 → G4 · G5 → G6 → G8 · G9 · G10 · G11 → G12 → TC-SUB-1 · TC-RES-1 · TC-TEL-1 · TC-LB-1 · TC-API-2 · TC-NGX-1
4. กลุ่มหนัก: TC-RES-2 (เติม 330 แถว ~40 วินาที) · **TC-API-3 (สร้าง `web` ใหม่ ปิด test API · `finally` คืนค่า)** · **TC-G6-5 เฟส B (สร้าง mock ใหม่ · `finally` คืน `MOCK_DELAY_MS=200`)** · TC-FO-1 · TC-FO-2 (มี stop/start container · finally ต้อง `start mock-ai-1`) — TC ที่ต้องสร้างบริการใหม่รันท้ายและคืนสภาพเดิมใน `finally` ทุกครั้ง
5. TC-GPU-1…4 (**รันจริงเสมอ** · ไม่มีไฟล์ = `รอตรวจ-GPU` ไม่ข้าม)

เวลารันรวมโดยประมาณ ≤ 20 นาที (TC ส่วนใหญ่ 3–8 วินาที) · GIF ทุกข้อ ≤ 20 วินาที (ช่วงเตรียมข้อมูลยาวให้อยู่นอกช่วงอัดตาม §2.2 ข้อ 7) · **ขนาดรวม GIF 100 TC + ฉาก GPU ทั้งสามไฟล์ตาม README-hw ต้อง ≤ 90 MB** (เฉลี่ย ≤ 0.8 MB/ข้อ) · ตรวจ 10 fps ด้วย `ffprobe` ทุกไฟล์

---

## 7. Entry · Suspension · Exit Criteria

### 7.1 Entry Criteria (ก่อนเริ่มรันเก็บผล)

| รหัส | เงื่อนไข |
|---|---|
| EN-1 | **(ตามรอบ TC-BOOT-1)** `GET http://127.0.0.1:3430/api/health` = 200 `{"status":"ok"}` ภายใน 600 วินาที **หลังคำสั่ง `docker compose up -d --build` จบ** (วัด `t_health200 − t_cmd_end` จาก `boot.json`) · `BUG_MODE=0` · `MOCK_DELAY_MS=200` · รอบรันชุดทดสอบบน 3431 ต้องมี health 200 ก่อนเริ่ม |
| EN-2 | ไฟล์ fixture ครบ และไฟล์ขอบ G2 มีขนาด 5,242,879 / 5,242,880 / 5,242,881 ไบต์พอดี (ตรวจอัตโนมัติ 3/3) |
| EN-3 | `POST /api/test/reset` ด้วย key ถูก = 200 · บัญชีทดสอบ 4 บัญชีล็อกอินได้ (4/4) |

### 7.2 Suspension Criteria (หยุดรันแล้วแก้สภาพแวดล้อมก่อน)

- `/api/health` ไม่ใช่ 200 ติดกัน ≥ 3 ครั้งระหว่างรัน · หรือ TC ที่ไม่ผ่านเพราะ timeout ของสภาพแวดล้อม ≥ 5 ข้อติดกัน
- container `mock-ai-1` ไม่กลับมา `up` หลัง TC-FO-* ภายใน 60 วินาที

### 7.3 Exit Criteria (ส่งมอบได้เมื่อครบ **ทุกข้อ** · วัดที่ `BUG_MODE=0`)

| รหัส | เงื่อนไข (ตัวเลข) | วิธีวัด |
|---|---|---|
| **EC-1** | TC ขั้นต่ำของโจทย์ §9 (TC-R1-1…4 · TC-R2-1…3 · TC-R3-1…6 · TC-R4-1…5 · TC-PRI-1 · TC-MOCK-1) ผ่าน **100 % (20 / 20)** | `TEST-REPORT.md` · ผล Playwright |
| **EC-2** | TC กติกากลาง G1–G12 (**57 ข้อ** ใน §3) ผ่าน **100 % (57 / 57)** | เช่นเดียวกัน |
| **EC-3** | ตัวหาร = **TC ทั้งหมด 100 ข้อ รวม TC-GPU-1…4** (ไม่มีการตัดออกจากตัวหาร · TC ที่ `รอตรวจ-GPU` นับเป็น "ไม่ผ่าน") ผ่าน **≥ 95 % (≥ 95 / 100)** และ TC P1 (83 ข้อ) ผ่าน **100 %** · **สถานะรายงาน:** ถ้า TC-GPU-1…4 ยัง `รอตรวจ-GPU` ให้ระบุว่า "ผ่านเฉพาะโหมดจำลอง (96/96) · GPU 4 ข้อรอตรวจ · ไฟล์ที่ขาด: …" และ **ห้ามประกาศว่า D4 ปิดสมบูรณ์** จนกว่าจะรันไฟล์ผลจริงผ่าน | `passed ÷ 100 × 100` · ตรวจรายชื่อ TC เทียบผลและ GIF แบบหนึ่งต่อหนึ่ง (รวมข้อที่ล้มเหลว) |
| **EC-4** | บั๊กรุนแรง **Critical / High ค้าง = 0** · Medium ค้าง **≤ 2** (แต่ละข้อมีวิธีเลี่ยงเขียนไว้) · Low ไม่จำกัดแต่ต้องบันทึก | `TEST-REPORT.md` หัวข้อบั๊ก |
| **EC-5** | ทุก TC ที่ไม่ผ่านถูกจัดสาเหตุเป็น เว็บผิด / แผนผิด / สคริปต์ผิด **100 %** และ TC ที่ "สคริปต์ผิด" หรือ "แผนผิด" ค้าง **= 0** (แก้แล้วรันซ้ำ) | `TEST-REPORT.md` |
| **EC-6** | Traceability: FR-01–FR-18 **18 / 18** และ BR **16 / 16** มี TC ที่ **รันแล้วผ่าน** ≥ 1 ข้อ · FR-19–FR-22 **4 / 4** มี TC และ **รันแล้วผ่านจากไฟล์ผลจริง** (`รอตรวจ-GPU` ไม่นับว่าครอบคลุม ต้องรายงานแยก) | ตาราง §5 เทียบผล |
| **EC-7** | หลักฐาน GIF ครบ **100 / 100** ของ TC ทุกข้อ (รวม TC-GPU-1…4 · รวมข้อที่ไม่ผ่าน/รอตรวจ · `evidence/gif/TC-*.gif`) · ทุกไฟล์ ≤ 20 วินาที · ≤ 3 MB · กว้าง 960 px · **10 fps** · **รวม (TC + ฉาก GPU ทั้งสามไฟล์) ≤ 90 MB** · รายชื่อ TC ↔ ผล ↔ GIF ตรงกัน 1:1 | สคริปต์ตรวจ `ffprobe` + ขนาดไฟล์ + เทียบรายชื่อ |
| **EC-8** | ความเสถียร: รันชุดเต็มซ้ำ **2 รอบ** (retry = 0) ผลตรงกัน ≥ **98 %** ของ TC (ตัวหาร = 100 · P คือรายการผลตรงกัน · ระบุจำนวนจริง) · TC ที่ผ่านเฉพาะเมื่อ retry = 1 **≤ 2 ข้อ** (รอบเก็บผลหลักแยกจากรอบนี้ · §2.2 ข้อ 8) | เทียบผล 2 รอบ |
| **EC-9** | ประสิทธิภาพในโหมดจำลอง: ชุด 30 รายการได้สถานะสุดท้ายครบ **≤ 60 วินาที** (TC-G1-1) · `/results` 330 แถว **ครบใน DOM ≤ 3 วินาที** (TC-RES-2 · t1 − t0 ไม่ใช่เวลา `load`) · Failover **0 ERROR / 20** (TC-FO-1) · เปิดระบบ **≤ 600 วินาที** (TC-BOOT-1) | ค่าที่ TC บันทึก |

**นิยามความรุนแรงของบั๊ก:** Critical = สถานะผิด (R1–R4 · G7) · ข้อมูลรั่วข้ามหน่วย/สิทธิ์ผิด (G12) · บันทึกบางส่วนของชุดที่ควรปฏิเสธ · ระบบเปิดไม่ขึ้น · High = ผิดกติกา G1–G11 ที่ค่าขอบ (รับ/ปฏิเสธผิด · seq ผิด · attempts > 3 · อัตรา/สี/CSV ผิด) · Medium = แอตทริบิวต์/ข้อความผิดรูปแบบแต่กติกาถูก (เช่น `submit-error` ไม่ระบุสาเหตุ · build-stamp ผิดรูป) · Low = เรื่องหน้าตา/ข้อความที่ไม่กระทบการตรวจ

### 7.4 เป้าหมายของ Bug hunt (D05 · `BUG_MODE=1` · ไม่ใช่ Exit Criteria)

รันชุด TC เดียวกันทั้งหมดที่ `BUG_MODE=1` (ยังไม่เปิด `BUGS-SECRET.md`) · ตามสเปก FR-18 บั๊กอยู่ที่ "ค่าขอบ 3 กติกา" และ V17 ระบุกลุ่ม R1–R4 · G3–G6 · TC ที่ออกแบบให้จับ off-by-one ที่ค่าขอบของกลุ่มนี้: TC-R1-1…4 · TC-R2-1…3 · TC-R3-1…6 · TC-R4-1…6 · TC-G3-1…3 · TC-G4-1…3 · TC-G5-1…2 · TC-G6-1…5 (+ TC-SWEEP-1 เป็นตัวกวาดรวม) · นับ "จับได้" ต่อกติกาเมื่อมี TC ของกติกานั้นไม่ผ่านที่ `BUG_MODE=1` แต่ผ่านที่ `BUG_MODE=0`

---

## 8. ความเสี่ยงและข้อจำกัด

| รหัส | เรื่อง | ผลกระทบ | การจัดการ |
|---|---|---|---|
| L-1 | ขอบวัน G9 (16:59:59 / 17:00:00 / 17:00:01 UTC) ควบคุมเวลาเซิร์ฟเวอร์ไม่ได้ · G9 ไม่ได้สร้างรายการคร่อมเที่ยงคืน | บั๊กใช้วันที่ UTC จะถูกจับได้เฉพาะเมื่อรันช่วง 00:00–06:59 เวลาไทย · ปรับนาฬิกาเบราว์เซอร์ไม่ควบคุมเวลาฝั่งเซิร์ฟเวอร์ | TC-G9-6 ตรวจทุกแถวว่าวันของรายงาน = วันที่ Bangkok ของ `receivedAt` · **ทดสอบเมื่อมีเวลาส่งจริงคร่อมเส้น: 16:59:59 → วันเดิม · 17:00:00 → วันถัดไป · 17:00:01 → วันถัดไป (UTC · Bangkok เปลี่ยนวัน 00:00 ICT)** · บันทึกเวลารันใน `TEST-REPORT.md` · ถ้าไม่ได้ส่งคร่อมเส้นให้ระบุ "ขอบวันยังไม่ถูกพิสูจน์" |
| L-2 | G5 timeout 59/60/61 วินาที | mock ไม่มีโหมดหน่วงต่อไฟล์ · BR-G5 ข้อความขัดกันที่จุดเท่ากับ 60 (OPEN-1) | TC-G5 ตรวจเฉพาะจำนวนครั้ง · บันทึกเวลาจริงของคำขอ/ผลทุกแถว · ใช้รอบหน่วงเฉพาะเมื่อควบคุมได้ · ระบุใน `TEST-REPORT.md` ว่าเวลา 59/60/61 ยังไม่ครอบคลุม และจุด = 60 รอยืนยันเกณฑ์ (ห้ามสรุปว่าผ่าน/ไม่ผ่าน) |
| L-3 | `data-original-status` ของแถว `ERROR` (X-3) | สเปกกำกวม | ไม่ assert (§2.2 ข้อ 3) |
| L-4 | IP ของ upstream เปลี่ยนตาม docker network (X-5) | assert ทั้งสตริงล้ม | จับพอร์ต · ใช้ที่อยู่สุดท้ายของรายการ (X-4) |
| L-5 | TC-FO-* หยุด container | ถ้าสคริปต์ล้มกลางทาง mock-ai-1 ค้าง down ทำให้ TC อื่นเพี้ยน | `finally` สั่ง `start mock-ai-1` และรันกลุ่มนี้ท้ายสุด |
| L-6 | สถานะร่วมทั้งระบบ (G6 P · seq · reset) | รันขนานแล้วผลเพี้ยน | `workers: 1` · P-RESET ต้นทุก TC |
| L-7 | เติมข้อมูลเร็วชนเพดาน G6 (X-8) | TC-RES-2 / TC-G10-* ได้ 429 | รอ `telemetry-pending` < 170 ก่อนชุดถัดไป |
| L-8 | TC-NGX-1 ต้องเข้าเครือข่ายภายใน docker | ถ้าใน container ไม่มี `node`/`wget` สคริปต์ใช้ไม่ได้ | ลองตามลำดับ `web: node` → `nginx: wget` → `nginx: curl` · ถ้าไม่ได้ทั้งหมดจัดเป็น "สคริปต์ผิด" และแก้ |
| L-9 | build-stamp commit `0000000` (X-2) | `app/` ไม่ใช่ git repo | ผ่านรูปแบบ · ระบุใน `TEST-REPORT.md` ให้ตรวจใน repo จริง |
| L-10 | TC-ANS-1 / TC-NGX-1 แยก "เว็บนับเอง" จาก "คัดลอก `answer`" ไม่ได้ถ้าควบคุมคำตอบ mock ไม่ได้ (PR-8) | ผลผ่านพิสูจน์เฉพาะผลลัพธ์ที่เห็น | ใช้กรอบคลาสเดียว 0.2499/0.2500/0.2501 + `answer` ที่ต่างจากผลนับเมื่อควบคุมได้ · ถ้าไม่ได้บันทึกข้อจำกัดใน `TEST-REPORT.md` |
| OPEN-1 | BR-G5 จุดเท่ากับ 60 วินาที ("เกิน 60" vs "60 วินาที → นับเป็นไม่สำเร็จ") | ตัดสินผ่าน/ไม่ผ่านไม่ได้ | รอยืนยันเกณฑ์จากผู้สอน/เจ้าของ BR ก่อนมี TC ที่ 60 วินาทีพอดี |

---

## 9. สิ่งที่ใช้จาก EXPLORATION.md

- 93 จุดตรวจที่ `BUG_MODE=0` ตรงทั้งหมด → ใช้เป็น baseline ผลที่คาด (ไม่มี TC ใดคาดผลขัดกับที่สังเกตได้ ยกเว้นข้อกำกวม X-3 ที่ไม่ assert)
- X-1 `BASE_URL` = `http://127.0.0.1:3431` · X-2 regex build-stamp · X-3 ไม่ assert original ของ ERROR · X-4/X-5 จับพอร์ต · X-6 `.JPG`/`.jpeg` ไม่บังคับ (ไม่มี TC) · X-7 assert HTTP + `rule` + `submit-error` + จำนวนแถว · X-8 เว้นระยะการเติมคิว · X-9 รูปแบบ API (`POST /api/batches` ช่อง `files` + `urgent=true` · `GET /api/results` · override JSON `{"status","reason"}` · `data-id` · คุกกี้ `bc_session` · ปลายทางล็อกอินตามบทบาท · 307 `/login?next=…&denied=1`)
- จุดที่ EXPLORATION ยังไม่สำรวจแต่แผนนี้เพิ่ม: G1 29 ไฟล์ (TC-G1-5) · G3 ชุดปกติ 6 (TC-G3-4) · G6 สูตร 230 → 240 (TC-G6-4) · G9 ปัด 6.25 / 66.67 และ U2 (TC-G9-5) · total ไม่นับ `QUEUED` (TC-G9-7) · G10 แดงหายหลังแก้ 71.2 (TC-G10-4) · CSV วันที่เลือก (TC-G11-2) · ส่งใหม่หลัง ERROR (TC-G5-3) · contract mock + NGINX 401 (TC-NGX-1) · ออกจากระบบ (TC-AUTH-1)
