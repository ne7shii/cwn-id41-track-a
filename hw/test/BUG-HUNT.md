# Bug Hunt · BloodCount (โจทย์ 9 · แทร็ก A · `hw-41a-ycbr98`) · ระยะ D5

รันชุดทดสอบ Playwright **ทั้งชุด 100 TC** ของ D05 ([`test/e2e/`](e2e/README.md) · ไม่แก้ไฟล์ใด) กับเว็บที่เปิด **`BUG_MODE=1`** แล้วเทียบกับรอบ `BUG_MODE=0` ของ D05 ([TEST-REPORT.md](TEST-REPORT.md))
ทดสอบแบบ black-box ล้วน: **ไม่ได้เปิดหรือค้น `BUGS-SECRET.md`** และ**ไม่ได้อ่านซอร์สใน `web/` `mock-ai/` `nginx/`** · ใช้แค่พฤติกรรมของเว็บ (UI + HTTP) กับเอกสารใน `ref/`

## 0. ผลสรุป

> ## จับได้ **3 ข้อจาก 3**: **R1** · **R3** · **G3**
>
> | บั๊ก | กติกา | TC ที่จับได้ (ตรงจุด) | TC อื่นที่ล้มเพราะบั๊กเดียวกัน |
> |---|---|---|---|
> | B-1 | **R1** (`wbc` = 2 ต้องเป็น `WARN`) | **TC-R1-2** · TC-MOCK-2 · TC-SWEEP-1 | TC-G5-1 · TC-G9-3 · TC-G9-5 · TC-G10-1 · TC-G10-4 · TC-G10-5 · TC-G11-2 |
> | B-2 | **R3** (`rbc` = 5 ต้องเป็น `WARN`) | **TC-R3-2** · TC-SWEEP-1 | TC-G10-3 |
> | B-3 | **G3** (ชุดด่วน 6 รายการต้องถูกปฏิเสธ) | **TC-G3-3** | — |
>
> ตัวเลขตรวจได้จากไฟล์: [`compare-bug0-bug1.json`](evidence/bughunt/compare-bug0-bug1.json) (`passBug0FailBug1` = 13 TC) · ผลดิบ [`results-bug1.json`](evidence/bughunt/results-bug1.json)

| ตัวชี้วัด | `BUG_MODE=0` (D05) | `BUG_MODE=1` (D06) |
|---|---|---|
| ไฟล์ผลดิบ | [`run/results.json`](evidence/run/results.json) | [`bughunt/results-bug1.json`](evidence/bughunt/results-bug1.json) · log [`run-bug1.log`](evidence/bughunt/run-bug1.log) |
| ผ่าน / ทั้งหมด (รอบเต็ม · `retries 0` · `workers 1`) | 96 / 100 | **81 / 100** (ไม่ผ่าน 19) |
| ไม่ผ่านทั้ง 2 โหมด (ไม่ใช่บั๊กของ BUG_MODE) | TC-GPU-1…4 (`รอตรวจ-GPU`) | TC-GPU-1…4 (เหมือนเดิม) |
| ไม่ผ่านเฉพาะรอบเต็ม `BUG_MODE=1` แต่**รันซ้ำเดี่ยวผ่าน** (สาเหตุจากการตั้งค่ารัน · §3) | — | TC-NGX-1 · TC-API-3 → [`results-bug1-rerun.json`](evidence/bughunt/results-bug1-rerun.json) 2/2 ผ่าน |
| **ผ่านใน `BUG_MODE=0` แต่ไม่ผ่านใน `BUG_MODE=1`** | — | **13 TC** (§2) |

ตรวจสภาพระบบ: `docker compose -p bcd exec web printenv BUG_MODE` = `1` ([`printenv-BUG_MODE.txt`](evidence/bughunt/printenv-BUG_MODE.txt)) · preflight ([`preflight.json`](evidence/bughunt/preflight.json)): health 200 · reset 200 · ล็อกอิน 4/4 · service `db` `mock-ai-0` `mock-ai-1` `nginx` `web` running

## 1. วิธีรัน (ทำซ้ำได้ · จากโฟลเดอร์ `app/`)

```bash
sed -i 's/^BUG_MODE=0$/BUG_MODE=1/' .env
# TC-BOOT-1: วัดการเปิดระบบด้วยคำสั่งมาตรฐาน (พอร์ต 3430) → bughunt/boot.json (bug_mode "1")
BOOT_JSON=$PWD/test/evidence/bughunt/boot.json bash test/e2e/scripts/fresh-up.sh
docker compose -p bcd -f docker-compose.yml -f test/compose.d.yml up -d --build --force-recreate
docker compose -p bcd exec web printenv BUG_MODE            # → 1
cd test/e2e
B=$PWD/../evidence/bughunt
BASE_URL=http://127.0.0.1:3431 RUN_DIR=$B RESULTS_JSON=results-bug1.json GIF_DIR=$B/gif \
  E2E_TMP=$B/.tmp FIXTURE_DIR=$B/.tmp/fixtures BOOT_JSON=$B/boot.json GIF_LOG=gif-make-bug1.json \
  npx playwright test                                       # 100 TC · 14.8 นาที · exit 1
# รันซ้ำเดี่ยว 2 ข้อที่ล้มเพราะการตั้งค่ารัน (§3) · FIXTURE_DIR ค่าตั้งต้น
BASE_URL=http://127.0.0.1:3431 RUN_DIR=$B RESULTS_JSON=results-bug1-rerun.json GIF_DIR=$B/gif-rerun \
  E2E_TMP=$B/.tmp BOOT_JSON=$B/boot.json GIF_LOG=gif-make-bug1-rerun.json npx playwright test -g "TC-NGX-1|TC-API-3"
cd ../.. && node test/evidence/bughunt/compare-bug0-bug1.mjs # → compare-bug0-bug1.json
sed -i 's/^BUG_MODE=1$/BUG_MODE=0/' .env                     # คืนค่า (.env == .env.example)
docker compose -p bcd -f docker-compose.yml -f test/compose.d.yml down -v
```

- รอบเต็มเริ่ม `2026-12-18T02:31:14Z` (09:31 ICT) · 885 วินาที · ไม่ทับหลักฐานของ D05 (`RUN_DIR` · `GIF_DIR` · `BOOT_JSON` ชี้ไปที่ `test/evidence/bughunt/`)
- `fresh-up.sh` เขียน log ไปที่ `app/.tmp-D05/` (ตอนนั้นยังไม่มีโฟลเดอร์นี้) · D06 จึงสร้างโฟลเดอร์ชั่วคราว คัดลอก log ไปเป็น [`fresh-up-build.log`](evidence/bughunt/fresh-up-build.log) แล้วลบทิ้ง · วิดีโอ webm และ fixture ชั่วคราว (`bughunt/.tmp`) ลบหลังแปลง GIF แล้ว
- `preflight.json` ในโฟลเดอร์นี้เป็นของรอบรันซ้ำ (เขียนทับรอบเต็ม · ค่าเหมือนกัน · ค่าของรอบเต็มอยู่ต้น [`run-bug1.log`](evidence/bughunt/run-bug1.log))

## 2. TC ที่ผ่านใน `BUG_MODE=0` แต่ไม่ผ่านใน `BUG_MODE=1` (13 ข้อ)

ทุกข้อใน `BUG_MODE=0` = ✅ ผ่าน ([run/results.json](evidence/run/results.json)) · คอลัมน์ "ผลที่คาด ↔ ผลจริง" คัดมาจาก `errors` ใน `results-bug1.json` · GIF ทุกข้อจบด้วยตารางผลที่คาด ↔ ผลจริง (✘ สีแดงตรงข้อที่ไม่ตรง)

| # | TC | บั๊ก / กติกา | ไฟล์ทดสอบ | ผลที่คาด ↔ ผลจริง (`BUG_MODE=1`) | GIF (KB · s) |
|---|---|---|---|---|---|
| 1 | **TC-R1-2** | **B-1 · R1** ตรงจุด | `r11_w2_p1.jpg` (11/2/1) | `data-status` คาด `WARN` · จริง `ALERT` · `data-original-status` คาด `WARN` · จริง `ALERT` | [TC-R1-2.gif](evidence/bughunt/gif/TC-R1-2.gif) 270 · 6.4 |
| 2 | TC-MOCK-2 | B-1 · R1 | `r11_w2_p1_a.jpg` (11/2/1) | `data-status` คาด `WARN` · จริง `ALERT` (×2 คอลัมน์) · rbc/wbc/plt อ่านถูก 11/2/1 | [TC-MOCK-2.gif](evidence/bughunt/gif/TC-MOCK-2.gif) 236 · 6.2 |
| 3 | TC-SWEEP-1 | B-1 · R1 + B-2 · R3 | 27 ไฟล์ค่าขอบในชุดเดียว | ไม่ตรง 3/27: `r11_w2_p1` คาด WARN · จริง ALERT · `r5_w1_p1` คาด WARN · จริง ALERT · `r11_w2_p1_a` คาด WARN · จริง ALERT · **อีก 24 ไฟล์ (R2 R4 G7 ฯลฯ) ถูกหมด** | [TC-SWEEP-1.gif](evidence/bughunt/gif/TC-SWEEP-1.gif) 493 · 9.0 |
| 4 | **TC-R3-2** | **B-2 · R3** ตรงจุด | `r5_w1_p1.jpg` (5/1/1) | `data-status` คาด `WARN` · จริง `ALERT` · `data-original-status` คาด `WARN` · จริง `ALERT` | [TC-R3-2.gif](evidence/bughunt/gif/TC-R3-2.gif) 274 · 6.3 |
| 5 | **TC-G3-3** | **B-3 · G3** ตรงจุด | ชุดด่วน 6 ไฟล์ (UI) | `POST /api/batches` คาด 400 · จริง **201** · `body.rule` คาด `G3` · จริง ไม่มี · `submit-error` ไม่แสดง · `result-row` คาด 0 · จริง **6** | [TC-G3-3.gif](evidence/bughunt/gif/TC-G3-3.gif) 416 · 8.0 |
| 6 | TC-G5-1 | B-1 · R1 (ผลข้างเคียง) | `r11_w2_p1_fail2.jpg` | `fail2: data-status` คาด `WARN` · จริง `ALERT` · ส่วน G5 (`data-attempts` = 3 · ได้ผลในครั้งที่ 3) **ถูก** | [TC-G5-1.gif](evidence/bughunt/gif/TC-G5-1.gif) 400 · 8.6 |
| 7 | TC-G9-3 | B-1 · R1 (ผลข้างเคียง) | ok 7 + `r11_w2_p1` 9 | `data-n-warn` คาด 9 · จริง **0** (9 รายการเป็น ALERT) · `data-ok-rate` 43.8 · `red` **ถูก** | [TC-G9-3.gif](evidence/bughunt/gif/TC-G9-3.gif) 324 · 6.1 |
| 8 | TC-G9-5 | B-1 · R1 (ผลข้างเคียง) | U1: 1 + 15 · U2: 2 + 1 (`r11_w2_p1`) | `data-n-warn` U1 คาด 15 · จริง 0 · U2 คาด 1 · จริง 0 · อัตรา 6.3 / 66.7 **ถูก** | [TC-G9-5.gif](evidence/bughunt/gif/TC-G9-5.gif) 292 · 6.1 |
| 9 | TC-G10-1 | B-1 · R1 (ผลข้างเคียง) | 51 + `r11_w2_p1` 22 | `data-n-warn` คาด 22 · จริง 0 · 69.9 · `red` **ถูก** | [TC-G10-1.gif](evidence/bughunt/gif/TC-G10-1.gif) 321 · 6.2 |
| 10 | TC-G10-3 | B-2 · R3 (ผลข้างเคียง) | 47 + `r5_w1_p1` 20 | `data-n-warn` คาด 20 · จริง 0 · 70.1 · `none` **ถูก** | [TC-G10-3.gif](evidence/bughunt/gif/TC-G10-3.gif) 316 · 6.1 |
| 11 | TC-G10-4 | B-1 · R1 (ผลข้างเคียง) | 51 + `r11_w2_p1` 22 → override 1 รายการเป็น OK | ก่อน/หลังแก้ `data-n-warn` คาด 22 / 21 · จริง 0 / 0 · อัตรา 69.9 red → 71.2 none และ override (G8) **ถูก** | [TC-G10-4.gif](evidence/bughunt/gif/TC-G10-4.gif) 881 · 9.6 |
| 12 | TC-G10-5 | B-1 · R1 (ผลข้างเคียง) | 142 + `r11_w2_p1` 61 | `data-n-warn` คาด 61 · จริง 0 · 70.0 · `none` **ถูก** | [TC-G10-5.gif](evidence/bughunt/gif/TC-G10-5.gif) 301 · 6.1 |
| 13 | TC-G11-2 | B-1 · R1 (ผลข้างเคียง) | 7 + `r11_w2_p1` 9 · CSV | แถว U1 คาด `…,16,7,9,0,…,43.8` · จริง `…,16,7,0,9,…,43.8` (warn → alert) · ลำดับคอลัมน์และสิทธิ์ 403 **ถูก** | [TC-G11-2.gif](evidence/bughunt/gif/TC-G11-2.gif) 430 · 8.2 |

## 3. จัดกลุ่มเป็นบั๊กของกติกา

### B-1 · R1 เม็ดเลือดขาวมาก: `wbc` = 2 ได้ `ALERT` แทน `WARN`
- **สเปก** (ref/problem.md §5): `wbc` = 2 → `WARN` · `wbc` ≥ 3 → `ALERT`
- **พฤติกรรมใน `BUG_MODE=1`**: wbc 1 → OK ✅ (TC-R1-1) · **wbc 2 → ALERT ❌** (TC-R1-2) · wbc 3 → ALERT ✅ (TC-R1-3) · wbc 4 → ALERT ✅ (TC-R1-4)
- ข้อสันนิษฐาน (black-box): เส้น `ALERT` ของ R1 เลื่อนจาก `wbc ≥ 3` ไปเป็น `wbc ≥ 2` (ค่าขอบผิดไป 1) จึงไม่มีช่วง WARN ของ R1 เหลือ · ค่า rbc/wbc/plt ที่เว็บอ่านได้ยังถูก (11/2/1) แปลว่าผิดที่การจัดสถานะ ไม่ใช่การนับ
- TC ที่จับได้: **TC-R1-2** (ตรงจุด) · TC-MOCK-2 · TC-SWEEP-1 · ผลข้างเคียงอีก 7 ข้อ (ใช้ `r11_w2_p1` เป็นรายการ WARN): TC-G5-1 · TC-G9-3 · TC-G9-5 · TC-G10-1 · TC-G10-4 · TC-G10-5 · TC-G11-2

### B-2 · R3 เม็ดเลือดแดงน้อย: `rbc` = 5 ได้ `ALERT` แทน `WARN`
- **สเปก**: 5 ≤ `rbc` ≤ 7 → `WARN` · `rbc` < 5 → `ALERT`
- **พฤติกรรม**: rbc 4 → ALERT ✅ (TC-R3-1) · **rbc 5 → ALERT ❌** (TC-R3-2) · rbc 6 → WARN ✅ · rbc 7 → WARN ✅ · rbc 8 → OK ✅ · rbc 9 → OK ✅ (TC-R3-3…6)
- ข้อสันนิษฐาน: เงื่อนไข ALERT เปลี่ยนจาก `rbc < 5` เป็น `rbc ≤ 5` (off-by-one ที่เส้นล่าง) · เส้นบน (rbc = 8) ยังถูก
- TC ที่จับได้: **TC-R3-2** (ตรงจุด) · TC-SWEEP-1 · ผลข้างเคียง: TC-G10-3 (ใช้ `r5_w1_p1` เป็นรายการ WARN)

### B-3 · G3 งานด่วน: ชุดด่วน 6 รายการถูกรับ (ต้องปฏิเสธทั้งชุด)
- **สเปก** (ref/README-hw.md G3): ชุดด่วนมีได้ไม่เกิน 5 รายการ · 5 → รับ · 6 → ปฏิเสธทั้งชุด
- **พฤติกรรม**: 4 → รับ ✅ (TC-G3-1) · 5 → รับ ✅ (TC-G3-2) · **6 → HTTP 201 รับครบ 6 แถว ❌** (TC-G3-3) · ชุดปกติ 6 → รับ ✅ (TC-G3-4)
- สำรวจเพิ่มด้วย API (black-box · [`probe-g3.txt`](evidence/bughunt/probe-g3.txt)): ด่วน 5 → `ok:true` · **6 → `ok:true` count 6** · 7 / 8 / 10 → 400 `{"rule":"G3","error":"ชุดด่วนส่งได้ไม่เกิน 5 ภาพ"}` ⇒ เพดานจริงเลื่อนเป็น ≤ 6 (ผิดไป 1) ทั้งที่ข้อความ error ยังบอก "ไม่เกิน 5"
- TC ที่จับได้: **TC-G3-3**

### กติกาที่อยู่ในขอบเขตบั๊ก (R1–R4 · G3–G6 · ref/README-hw.md A4) แต่**ไม่พบบั๊ก** ใน `BUG_MODE=1`
| กติกา | TC ที่ผ่านใน `BUG_MODE=1` |
|---|---|
| R2 | TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-G7-2 · TC-G7-3 · TC-MOCK-3 (+ ไฟล์ R2 ใน TC-SWEEP-1 ถูกหมด) |
| R4 | TC-R4-1…6 · TC-PRI-1 · TC-G7-4 |
| G4 | TC-G4-1 · TC-G4-2 · TC-G4-3 |
| G5 | TC-G5-2 · TC-G5-3 · ส่วน G5 ของ TC-G5-1 (`data-attempts` 3 · ได้ผล) ถูก · ล้มเฉพาะการตรวจสถานะของ `r11_w2_p1` (B-1) |
| G6 | TC-G6-1…5 |

กติกานอกขอบเขต (G1 G2 G7 G8 G9 G10 G11 G12 · ระบบ) ผ่านทุกข้อ ยกเว้นข้อที่ได้รับผลข้างเคียงจาก B-1/B-2 ตามตาราง §2 · ในข้อเหล่านั้น **อัตราปกติ สีแดง CSV ลำดับคอลัมน์ override และสิทธิ์ยังถูกทั้งหมด** ที่ผิดมีแค่จำนวน `warn`/`alert` ซึ่งมาจากการจัดสถานะ R1/R3 จึงไม่นับเป็นบั๊กของ G5/G9/G10/G11

### ข้อที่ไม่นับ (ล้มในรอบเต็มเพราะการตั้งค่ารัน · รันซ้ำเดี่ยวผ่าน)
| TC | สาเหตุ | รันซ้ำ (`BUG_MODE=1`) |
|---|---|---|
| TC-NGX-1 | `ENOENT …/test/e2e/.fixtures/base.jpg`: สคริปต์อ่าน fixture จาก path ตายตัว ไม่ใช้ `FIXTURE_DIR` · รอบเต็มของ D06 ตั้ง `FIXTURE_DIR` ไปที่ `bughunt/.tmp` (กันไม่ให้เขียนลง `test/e2e/`) | ✅ ผ่าน · [GIF](evidence/bughunt/gif-rerun/TC-NGX-1.gif) (รันซ้ำด้วยค่าตั้งต้นแล้วลบ `test/e2e/.fixtures` ที่เกิดขึ้นทิ้ง) |
| TC-API-3 | `P-LOGIN-OK staff1 → HTTP 303` ทันทีหลังสร้าง container `web` ใหม่ (`ENABLE_TEST_API=0`) · เป็นจังหวะ (timing) หลังรีสตาร์ต ไม่เกี่ยวกับกติกา | ✅ ผ่าน · [GIF](evidence/bughunt/gif-rerun/TC-API-3.gif) |

## 4. "จับได้ 3 ข้อจาก 3"

- REQUIREMENTS FR-18 / README-hw A4: `BUG_MODE=1` เปิดบั๊กที่ค่าขอบ **3 กติกา** (เลือกจาก R1–R4 · G3–G6)
- ชุดทดสอบพบกติกาที่ผิดที่ค่าขอบ **3 กติกาแยกกัน** ตรงตามรูปแบบนั้น: **R1** (TC-R1-2) · **R3** (TC-R3-2) · **G3** (TC-G3-3) · แต่ละข้อมี TC ตรงจุดที่ล้ม 1 ข้อพร้อม GIF และ R1/R3 ยืนยันซ้ำด้วย TC-SWEEP-1
- ⇒ **จับได้ 3 ข้อจาก 3** (นับจากพฤติกรรม · ยังไม่ได้เทียบกับ `BUGS-SECRET.md` ตามข้อห้ามของระยะนี้ · บล็อกที่เปิดเฉลยได้ควรเทียบรหัส R1 / R3 / G3)
- เนื่องจากจับได้ครบ 3 จึงไม่มีบั๊กที่พลาด · ข้อเสนอด้านล่างเป็นการทำให้ชุดทดสอบ "ชี้บั๊กได้ตรงขึ้น" ไม่ใช่การอุดช่องที่พลาด

## 5. ข้อเสนอ TC / ปรับชุดทดสอบ (ไม่ได้แก้ `test/e2e/` · ให้ D05 หรือบล็อกถัดไปพิจารณา)

| # | ข้อเสนอ | เหตุผล |
|---|---|---|
| P-1 | **TC-G3-5 (ใหม่)**: ชุดด่วน 7 รายการ → 400 `rule G3` · ตรวจข้อความ error ต้องตรงกับเพดานที่บังคับจริง | ใน `BUG_MODE=1` เพดานเลื่อนเป็น 6 แต่ข้อความยังบอก 5 · TC ที่ 7 แยกได้ว่าเป็นเพดานเลื่อน (off-by-one) หรือปิดการตรวจทั้งหมด |
| P-2 | ข้อมูลของ TC-G5-1 · TC-G9-* · TC-G10-* · TC-G11-2 ควรใช้รายการ WARN ที่**ไม่อยู่บนเส้นขอบ** (เช่น `r6_w1_p1` · `r11_w1_p5`) แทน `r11_w2_p1` / `r5_w1_p1` | ตอนนี้บั๊ก R1/R3 ทำให้ TC ของ G5/G9/G10/G11 ล้มไปด้วย 8 ข้อ ทั้งที่ตรรกะของกติกาเหล่านั้นถูก ทำให้ตีความว่า "G9/G10 มีบั๊ก" ผิดได้ |
| P-3 | TC-G7-5 (ใหม่): `r5_w2_p4` (R3 WARN + R1 WARN + R2 WARN) → `WARN` | ใน `BUG_MODE=0` ใช้ยืนยันว่า WARN หลายข้อไม่ยกระดับเป็น ALERT ที่ค่าขอบทั้งสองกติกาพร้อมกัน · ใน `BUG_MODE=1` จะล้มพร้อมกับ B-1/B-2 |
| P-4 | TC-NGX-1 ควรอ่าน `base.jpg` จาก `FIXTURE_DIR` (env.ts) แทน path ตายตัว `test/e2e/.fixtures` | ให้รันชุดทดสอบได้โดยไม่เขียนลง `test/e2e/` (เหตุที่ล้มในรอบเต็ม §3) |
| P-5 | TC-API-3 ควรรอ `/login` ตอบ 200 (หรือ retry ล็อกอิน 1 ครั้ง) หลัง `waitHealth` | ล็อกอินได้ 303 ทันทีหลังสร้าง `web` ใหม่ · เป็นความไม่เสถียรของสคริปต์ ไม่ใช่ของเว็บ |

## 6. หลักฐาน (`test/evidence/bughunt/`)

| ไฟล์ | เนื้อหา |
|---|---|
| [`results-bug1.json`](evidence/bughunt/results-bug1.json) · [`run-bug1.log`](evidence/bughunt/run-bug1.log) | ผลดิบ Playwright รอบเต็ม 100 TC (`BUG_MODE=1`) · 81 ผ่าน · 19 ไม่ผ่าน |
| [`results-bug1-rerun.json`](evidence/bughunt/results-bug1-rerun.json) · [`run-bug1-rerun.log`](evidence/bughunt/run-bug1-rerun.log) | รันซ้ำ TC-NGX-1 · TC-API-3 → 2/2 ผ่าน |
| [`compare-bug0-bug1.json`](evidence/bughunt/compare-bug0-bug1.json) · [`compare-bug0-bug1.mjs`](evidence/bughunt/compare-bug0-bug1.mjs) | เทียบรายข้อกับ `run/results.json` (D05) · `passBug0FailBug1` (13) · `failBug1FirstRunOnly` (2) · `failBoth` (GPU 4) |
| [`gif/`](evidence/bughunt/gif/) | GIF ของรอบเต็มครบ 100 ไฟล์ (รวม 13 ข้อในตาราง §2 · 4 ข้อ GPU · 2 ข้อที่รันซ้ำ) · [`gif-make-bug1.json`](evidence/bughunt/gif-make-bug1.json) |
| [`gif-rerun/`](evidence/bughunt/gif-rerun/) | GIF ของรอบรันซ้ำ (TC-NGX-1 · TC-API-3) |
| [`probe-g3.txt`](evidence/bughunt/probe-g3.txt) | สำรวจเพดานชุดด่วน 5/6/7/8/10 ผ่าน API |
| [`boot.json`](evidence/bughunt/boot.json) · [`fresh-up-build.log`](evidence/bughunt/fresh-up-build.log) | TC-BOOT-1 ที่ `BUG_MODE=1` (cmd 10.5 s · health 200 หลังคำสั่ง 2.2 s) |
| [`preflight.json`](evidence/bughunt/preflight.json) · [`printenv-BUG_MODE.txt`](evidence/bughunt/printenv-BUG_MODE.txt) | สภาพระบบก่อนรัน · `printenv BUG_MODE` = 1 |

สถานะหลังจบงาน: `.env` คืนเป็น `BUG_MODE=0` (ตรงกับ `.env.example` ทั้งไฟล์) · `docker compose -p bcd … down -v` แล้ว (ไม่มี container `bcd` ค้าง)

> **หมายเหตุการเก็บไฟล์ (โฮสต์ · 2026-12-18):** รอบ `BUG_MODE=1` สร้าง GIF ครบ 100 ไฟล์ (35 MB) · ใน repo เก็บเฉพาะ GIF ของ **13 TC ที่ผ่านใน `BUG_MODE=0` แต่ไม่ผ่านใน `BUG_MODE=1`** (`passBug0FailBug1` ใน [`compare-bug0-bug1.json`](evidence/bughunt/compare-bug0-bug1.json)) ไว้ที่ [`evidence/bughunt/gif/`](evidence/bughunt/gif/) พร้อม [`gif-rerun/`](evidence/bughunt/gif-rerun/) เพื่อให้ GIF ทั้ง repo อยู่ใต้เพดาน 90 MB · ผลดิบของทั้ง 100 TC ยังอยู่ครบใน [`results-bug1.json`](evidence/bughunt/results-bug1.json)
