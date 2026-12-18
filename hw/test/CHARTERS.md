# Test Charters · BloodCount (โจทย์ 9 · แทร็ก A · `hw-41a-ycbr98`)

ระยะ D1 · ทดสอบแบบ black-box จาก `ref/README-hw.md` · `ref/problem.md` · `ref/docs/*.md` เท่านั้น (ไม่เปิดซอร์ส `web/` `mock-ai/` `nginx/`)
สภาพแวดล้อม: โหมดจำลอง `BUG_MODE=0` · `docker compose -p bcd -f docker-compose.yml -f test/compose.d.yml up -d --build` · เว็บ `http://127.0.0.1:3431` (พอร์ตในคอนเทนเนอร์ 3430) · reset ด้วย `POST /api/test/reset` + `X-Test-Key: hw-test-key`
เครื่องมือ: `playwright-cli -s=<ชื่อ charter>` (config `.playwright/cli.config.json` · headless) · ภาพทดสอบสร้างเองตามรูปแบบชื่อไฟล์ใน TEST-DATA §1 (JPG/PNG 64 × 48 สีเดียว)
ผลการสำรวจ: [EXPLORATION.md](EXPLORATION.md) · หลักฐาน: `test/evidence/exploration/<ชื่อ charter>/`

| ชื่อ session | Charter | เวลา | ผู้ใช้ |
|---|---|---|---|
| `C1-submit-status` | ส่งชุดและสถานะ R1–R4 / G7 (+ G1 · G2) | 45 นาที | `staff1` · `staff2` |
| `C2-queue-urgent` | ลำดับคิวและงานด่วน G3–G6 | 45 นาที | `staff1` · `admin1` |
| `C3-override-auth-report` | แก้ผล · สิทธิ์ · รายงาน G8–G12 | 45 นาที | `reviewer1` · `staff1` · `staff2` · `admin1` |
| `C4-telemetry-upstream` | telemetry · upstream · ความล้มเหลว (G5 · FR-12 · FR-16/17 · Failover) | 40 นาที | `admin1` · `staff1` |

---

## Charter C1 · `C1-submit-status` — ส่งชุดและสถานะ R1–R4 / G7

**Explore** หน้า `/submit` และ `/results` (ส่งชุด → `result-row`)
**With** `staff1` (U1) · ภาพจำลองตามค่าขอบ TEST-DATA §2 ทั้ง 27 ไฟล์ (`r11_w1_p1.jpg` … `r4_w30_p6.jpg` · `slide.jpg` · `r11_w2_p1_a.jpg` · `r11_w1_p4.png`) ในชุดเดียว · ชุดขอบ G1 (0 · 1 · 30 · 31 ไฟล์) · ไฟล์ขอบ G2 (5,242,879 · 5,242,880 · 5,242,881 ไบต์ · GIF จริง · `fake.jpg`)
**To discover** ว่าสถานะที่เว็บคิด (`data-status` · `data-original-status`) และจำนวน `rbc` · `wbc` · `plt` ตรงกับ R1–R4 + G7 ทุกค่าขอบหรือไม่ · กรอบหลอก `conf` 0.12 ถูกตัดออกหรือไม่ · การปฏิเสธทั้งชุดตาม G1/G2 ไม่ทิ้งแถวค้าง และ `submit-error` อธิบายสาเหตุ

| หัวข้อ | ค่า |
|---|---|
| เวลา (time-box) | 45 นาที |
| ผู้ใช้ | `staff1` (ส่ง) · `staff2` (ตรวจว่าแถวไม่รั่วข้ามหน่วย) |
| ข้อมูล | TEST-DATA §2 (TD-R1-1…TD-ANS-1) · §3 TD-G1-1…4 · TD-G2-1…5 |
| อ้างอิง | REQUIREMENTS FR-02 · FR-03 · FR-07 · FR-08 · BR-G1 · BR-G2 · BR-G7 · BR-R1–R4 · DESIGN §6.1 · §7.3 · §7.4 |
| ความเสี่ยงที่มุ่งหา | off-by-one ที่ค่าขอบ (`≥` vs `>`) · ลำดับความสำคัญ G7 ผิด · นับกรอบ conf < 0.25 · ชุดผิดบางส่วนถูกบันทึกบางไฟล์ |

## Charter C2 · `C2-queue-urgent` — ลำดับคิวและงานด่วน (G3–G6)

**Explore** คิว Outbox / Dispatcher ผ่าน `/submit` · `/results` (`data-seq` · `data-urgent`) และ `POST /api/batches`
**With** `staff1` · `POST /api/test/dispatcher {"paused":true|false}` · ชุดด่วน 4/5/6 ไฟล์ · ลำดับ TD-G4-1 (ปกติ 10 → ด่วน 5 → ด่วน 5) · TD-G4-2 · TD-G4-3 · การเติมคิวจนถึง P = 199/200/201 และ P = 190 + 30
**To discover** ว่าเพดานด่วน 5 รายการ · กติกา 4 : 1 · การไม่ทำให้ปกติค้าง · เพดาน 200 กับค่า `Retry-After` ทำงานตามสูตร และงานด่วนไม่ถูกนับ/ปฏิเสธด้วย G6

| หัวข้อ | ค่า |
|---|---|
| เวลา (time-box) | 45 นาที |
| ผู้ใช้ | `staff1` (ส่ง) · `admin1` (อ่าน `telemetry-pending`) |
| ข้อมูล | TEST-DATA §3 TD-G3-1…3 · TD-G4-1…3 · TD-G6-1…5 |
| อ้างอิง | REQUIREMENTS FR-03 · FR-04 · FR-05 · BR-G3 · BR-G4 · BR-G6 · DESIGN §6.1–§6.3 |
| ความเสี่ยงที่มุ่งหา | นับ streak ผิด (3 vs 4) · ปกติอดตาย · `Retry-After` ปัดผิด · ด่วนถูกนับรวม P · ส่งชุดซ้อนกันแล้วเกินเพดาน |

## Charter C3 · `C3-override-auth-report` — แก้ผล · สิทธิ์ · รายงาน (G8–G12)

**Explore** กล่องแก้ผลใน `/results` · หน้า `/report` · `GET /api/report.csv` · การกั้นสิทธิ์ทุกหน้า/API
**With** `reviewer1` · `staff1` · `staff2` · `admin1` · เหตุผลยาว 9/10/11 ตัว · ภาษาไทย 10 code point · ช่องว่างหัวท้าย · ชุดรายงาน TD-G10-2 (7 OK + 3 ALERT) · TD-G9-1 (+ INVALID 5 + ERROR 2) · TD-G9-3 (43.75)
**To discover** ว่าเกณฑ์เหตุผล ≥ 10 code point · `data-original-status` คงเดิม · อัตราปกติ/สีแดง/CSV ใช้สถานะหลังแก้และปัดครึ่งขึ้นถูก · ผู้ใช้แต่ละบทบาทเห็น/ทำได้เฉพาะที่ G12 อนุญาต

| หัวข้อ | ค่า |
|---|---|
| เวลา (time-box) | 45 นาที |
| ผู้ใช้ | `reviewer1` · `staff1` · `staff2` · `admin1` · ผู้ใช้รหัสผิด (`wrong-pass`) |
| ข้อมูล | TEST-DATA §3 TD-G8-1…6 · §3.1 TD-G9-1…5 · TD-G10-1…3 · TD-G11-1 · §3.2 TD-G12-1…6 · TD-LOGIN-1 |
| อ้างอิง | REQUIREMENTS FR-01 · FR-09 · FR-10 · FR-11 · BR-G8–G12 · DESIGN §4 · §7.4 |
| ความเสี่ยงที่มุ่งหา | นับความยาวเป็น byte/UTF-16 · ไม่ trim · override ทับ original · รายงานใช้ model_status · ปัดแบบ banker · staff เห็นข้ามหน่วย · API ไม่กั้นสิทธิ์แม้หน้าเว็บกั้น |

## Charter C4 · `C4-telemetry-upstream` — telemetry · upstream · ความล้มเหลว

**Explore** หน้า `/telemetry` (`telemetry-pending` · `upstream-row`) · `build-stamp` · `/api/health` · API ทดสอบ · พฤติกรรมเมื่อ upstream ล้ม
**With** `admin1` · `staff1` · ไฟล์ `r11_w2_p1_fail2.jpg` · `poison_x.jpg` · `r11_w1_p1_NN.jpg` × 30 · `docker compose stop/start mock-ai-1` · test API ที่ key ผิด
**To discover** ว่าการลองซ้ำ G5 ไม่เกิน 3 ครั้ง · `ERROR` เมื่อครบ · กระจายงาน `least_conn` ไปทั้ง 2 upstream · Failover ไม่ทำให้เกิด `ERROR` · `data-state` เปลี่ยน `down`/`up` · `telemetry-pending` = P · test API ตอบ 404 เมื่อ key ผิด · `build-stamp` ครบทุกหน้า

| หัวข้อ | ค่า |
|---|---|
| เวลา (time-box) | 40 นาที |
| ผู้ใช้ | `admin1` (telemetry) · `staff1` (ส่ง) |
| ข้อมูล | TEST-DATA §3 TD-G5-1 · §4 TD-LB-1 · TD-FO-1 · TD-FO-2 |
| อ้างอิง | REQUIREMENTS FR-06 · FR-12–FR-17 · BR-G5 · NFR-05/06 · DESIGN §5.4 · §5.5 · §6.4 · §6.5 · §7.3 |
| ความเสี่ยงที่มุ่งหา | ลองซ้ำครั้งที่ 4 · `fail2` จบเป็น ERROR · upstream ล่มแล้ว item ERROR · telemetry ไม่อัปเดตสถานะ down · test API เปิดโดยไม่มี key |
