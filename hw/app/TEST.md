# TEST.md · BloodCount: รวมระบบและทดสอบโหมดจำลอง (B12)

**ป้ายเครื่อง:** `hw-41a-ycbr98` · **วันที่ทดสอบ:** 2026-12-18 (Asia/Bangkok) · **เครื่อง:** WSL2 · Docker 29.10 · Compose v5.8 · Node 22.23 · Python 3.12
**อ้างอิง:** `ref/docs/DESIGN.md` §7 · `ref/docs/TEST-DATA.md` §2–§4 · `ref/docs/REQUIREMENTS.md` · `ref/docs/BUGS-SECRET.md`

## สรุปตามเกณฑ์เสร็จ

| เกณฑ์ | ผล | หลักฐาน |
|---|---|---|
| `cp .env.example .env && docker compose up -d --build` แล้ว `/api/health` = 200 ภายใน 600 วินาที (NFR-07 · V1) | **ผ่าน** | ครั้งแรก 125 วินาที (รวม build) · ไม่มี cache ไม่มี volume (`NO_CACHE=1 sh scripts/fresh-up.sh`) **120 วินาที** · ตอบ `{"status":"ok"}` · ไม่ต้องแก้ไฟล์ใด |
| ล็อกอิน 4 บัญชี | **ผ่าน** | staff1 · staff2 · reviewer1 · admin1 ได้ 200 และบทบาทถูกต้อง · รหัสผิดได้ 401 (TD-LOGIN-1) |
| ค่าขอบ R1–R4 ใน TEST-DATA §2 (V2–V6) | **ผ่าน 28/28** | 27 แถวใน §2 รวม PRI และ MOCK ให้ `status` และ `modelStatus` ตรงกับค่าที่คาด และ TD-ANS-1 นับ 11/1/1 โดยไม่นับกรอบหลอกที่ conf 0.12 |
| G3 (V8) | **ผ่าน** | ด่วน 4 → 201 · ด่วน 5 → 201 (`urgent=true` ครบ 5 แถว) · ด่วน 6 → 400 และไม่มีแถวใหม่ |
| G4 ตามตัวอย่าง V9 | **ผ่าน** | seq 1..20 = `UUUUNUUUUNUUNNNNNNNN` ตรงตามที่คาด · TD-G4-2 และ TD-G4-3 ผ่านด้วย |
| G5 (fail2/poison · V10) | **ผ่าน** | `fail2` → WARN attempts 3 · `poison` → ERROR attempts 3 · ปกติ → OK attempts 1 |
| G6 (200/201 · V11) | **ผ่าน** | P=199+1 → 201 · P=200+1 → 429 `Retry-After: 60` และ P ยังเป็น 200 · ด่วน 5 ตอน P=200 → 201 และ pending ยัง 200 · P=180+19 → 201 · P=190+30 → 429 `Retry-After: 180` |
| upstream 2 ตัว (V15) | **ผ่าน** | 30 ภาพ: `:8101` count 15 และ `:8201` count 15 สถานะ up ทั้งคู่ · `logs/nginx_access.log` เป็นรูปแบบ `hw` และมีทั้ง `:8101` และ `:8201` |
| stop mock-ai-1 แล้ว 20 รายการไม่มี ERROR (V16) | **ผ่าน** | 20/20 ได้สถานะสุดท้ายใน 2.6 วินาที ไม่มี ERROR · `:8201` เป็น `down` · start กลับแล้ว `:8201` เป็น `up` และ count เพิ่ม 15 → 26 (TD-FO-2) |
| `BUG_MODE=1` ผิด 3 กติกา (V17) | **ผ่าน** | ชุดทดสอบปกติไม่ผ่านเฉพาะ TC-R1-2 (`r11_w2_p1` → ALERT ทั้งแบบมีและไม่มีข้อความท้ายชื่อ) · TC-R3-2 (`r5_w1_p1` → ALERT) · TC-G3-3 (ด่วน 6 ถูกรับ 6 แถว) = **3 กติกา** (R1 · R3 · G3) ค่ารอบข้างยังถูกทั้งหมด (ด่วน 7 → 400) · เปลี่ยนกลับเป็น `BUG_MODE=0` แล้วผ่านทุกข้อ |
| TEST.md บันทึกผลทุกข้อ | **ผ่าน** | ไฟล์นี้ |

**ผลรวม:** `scripts/smoke.py` ผ่าน **86/86** ข้อใน 51 วินาที บนระบบที่เปิดใหม่โดยไม่ใช้ cache (หลังจากนั้นเพิ่ม TD-G9-4 และ TD-G9-5 แล้วรันชุดเต็มซ้ำ) · ชุดทดสอบของบล็อกอื่นที่รันกับระบบจริงผ่านทั้งหมด (ดูหัวข้อด้านล่าง)

## วิธีรันซ้ำ

```sh
cd hw/app
sh scripts/fresh-up.sh                 # cp .env.example .env && docker compose up -d --build · รอ health 200 (≤ 600 s)
python3 scripts/smoke.py               # BUG_MODE=0 · 86 ข้อ (ล้างข้อมูลด้วย /api/test/reset · รัน docker compose stop/start mock-ai-1)
sh scripts/bug-mode.sh 1               # V17: ตั้ง BUG_MODE=1 แล้ว build ใหม่
python3 scripts/smoke.py --expect-bug --only rules,g3,g5   # ต้องเห็น 3 บั๊กตาม BUGS-SECRET
python3 scripts/smoke.py --only rules,g3                   # ชุดปกติ: FAIL เฉพาะ TD-R1-2 · TD-R3-2 · TD-MOCK-2 (R1 เดียวกัน) · TD-G3-3
sh scripts/bug-mode.sh 0               # คืนค่า
docker compose down -v                 # หยุดและล้าง volume
```

ต้องมี Python 3.10 ขึ้นไปพร้อม `requests` สคริปต์สร้างไฟล์ทดสอบในหน่วยความจำ (JPG/PNG จริง · GIF · ไฟล์ขนาด 5,242,879/880/881 ไบต์ · ไฟล์ข้อความที่ตั้งนามสกุลเป็น .jpg) จึงไม่ต้องใช้ Pillow ส่วน `--no-docker` ใช้ข้ามขั้น failover และ `--json PATH` ใช้บันทึกผลเป็นไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `scripts/smoke.py` | ชุดทดสอบ HTTP แยก 13 ส่วน: health · login · rules · g1g2 · g3 · g4 · g5 · g6 · g8 · report · g12 · lb · failover |
| `scripts/fresh-up.sh` | ทดสอบ NFR-07 จับเวลาจากเริ่มจน health ได้ 200 |
| `scripts/bug-mode.sh` | สลับ `BUG_MODE` ใน `.env` แล้ว build ใหม่ |

## การแก้ไฟล์ของบล็อกอื่น (B12)

| ไฟล์ (บล็อก) | การแก้ | เหตุผล |
|---|---|---|
| `web/middleware.ts` (B03) | `matcher` เป็น `'/((?!_next/static\|_next/image\|favicon.ico\|api/batches).*)'` | B05 และ B07 แจ้งบนกระดานว่า Next 15.5 ตอบ 500 แบบสุ่ม (`Response body object should not be disturbed or locked`) เมื่อ middleware ครอบ multipart ที่ส่งเป็น stream และตัด body ที่เกิน 10 MB route `/api/batches` ยังตรวจ `requireRole('staff')` เอง ผลหลังแก้: fetch+FormData 15/15 ได้ 201 · body 15 MB ได้ 201 · ไม่ล็อกอินได้ 401 · admin ได้ 403 |
| `docker-compose.yml` (B01) | เพิ่ม `GIT_SHA: ${GIT_SHA:-}` และ `BUILD_TIME: ${BUILD_TIME:-}` ให้ service `web` | B07 แจ้งว่า Docker build context ไม่มี `.git` ถ้าตั้ง `GIT_SHA` ใน `.env` หรือ shell แล้ว build-stamp จะแสดง sha จริง ถ้าไม่ตั้งจะใช้ `0000000` ตามเดิม (โฟลเดอร์นี้ยังไม่เป็น git repo) |

ไม่มีการแก้ไฟล์อื่น ไม่ต้องเพิ่มแพ็กเกจใน `web/package.json`

## ผลรายข้อ · `scripts/smoke.py` (BUG_MODE=0 · ระบบเปิดใหม่ไม่ใช้ cache)

| รหัส | ผล | รายละเอียด |
|---|---|---|
| V1-health | ผ่าน | 200 {"status":"ok"} |
| FR-15-no-key-404 | ผ่าน | POST /api/test/reset without key → 404 |
| FR-13-build-stamp | ผ่าน | build-stamp on /login |
| LOGIN-staff1 | ผ่าน | 200 role=staff |
| LOGIN-staff2 | ผ่าน | 200 role=staff |
| LOGIN-reviewer1 | ผ่าน | 200 role=reviewer |
| LOGIN-admin1 | ผ่าน | 200 role=admin |
| TD-LOGIN-1 | ผ่าน | wrong-pass → 401 |
| TD-R1-1 | ผ่าน | r11_w1_p1.jpg → status=OK original=OK counts=11/1/1 expect=OK |
| TD-R1-2 | ผ่าน | r11_w2_p1.jpg → status=WARN original=WARN counts=11/2/1 expect=WARN |
| TD-R1-3 | ผ่าน | r11_w3_p1.jpg → status=ALERT original=ALERT counts=11/3/1 expect=ALERT |
| TD-R1-4 | ผ่าน | r11_w4_p1.jpg → status=ALERT original=ALERT counts=11/4/1 expect=ALERT |
| TD-R2-1 | ผ่าน | r11_w1_p3.jpg → status=OK original=OK counts=11/1/3 expect=OK |
| TD-R2-2 | ผ่าน | r11_w1_p4.jpg → status=WARN original=WARN counts=11/1/4 expect=WARN |
| TD-R2-3 | ผ่าน | r11_w1_p5.jpg → status=WARN original=WARN counts=11/1/5 expect=WARN |
| TD-R3-1 | ผ่าน | r4_w1_p1.jpg → status=ALERT original=ALERT counts=4/1/1 expect=ALERT |
| TD-R3-2 | ผ่าน | r5_w1_p1.jpg → status=WARN original=WARN counts=5/1/1 expect=WARN |
| TD-R3-3 | ผ่าน | r6_w1_p1.jpg → status=WARN original=WARN counts=6/1/1 expect=WARN |
| TD-R3-4 | ผ่าน | r7_w1_p1.jpg → status=WARN original=WARN counts=7/1/1 expect=WARN |
| TD-R3-5 | ผ่าน | r8_w1_p1.jpg → status=OK original=OK counts=8/1/1 expect=OK |
| TD-R3-6 | ผ่าน | r9_w1_p1.jpg → status=OK original=OK counts=9/1/1 expect=OK |
| TD-R4-1 | ผ่าน | r0_w0_p0.jpg → status=INVALID original=INVALID counts=0/0/0 expect=INVALID |
| TD-R4-2 | ผ่าน | r0_w1_p0.jpg → status=ALERT original=ALERT counts=0/1/0 expect=ALERT |
| TD-R4-3 | ผ่าน | r0_w1_p1.jpg → status=ALERT original=ALERT counts=0/1/1 expect=ALERT |
| TD-R4-4 | ผ่าน | r37_w1_p1.jpg → status=OK original=OK counts=37/1/1 expect=OK |
| TD-R4-5 | ผ่าน | r38_w1_p1.jpg → status=OK original=OK counts=38/1/1 expect=OK |
| TD-R4-6 | ผ่าน | r39_w1_p1.jpg → status=INVALID original=INVALID counts=39/1/1 expect=INVALID |
| TD-PRI-1 | ผ่าน | r39_w3_p0.jpg → status=INVALID original=INVALID counts=39/3/0 expect=INVALID |
| TD-PRI-2 | ผ่าน | r6_w3_p1.jpg → status=ALERT original=ALERT counts=6/3/1 expect=ALERT |
| TD-PRI-3 | ผ่าน | r6_w1_p4.jpg → status=WARN original=WARN counts=6/1/4 expect=WARN |
| TD-PRI-4 | ผ่าน | r11_w3_p4.jpg → status=ALERT original=ALERT counts=11/3/4 expect=ALERT |
| TD-PRI-5 | ผ่าน | r4_w30_p6.jpg → status=ALERT original=ALERT counts=4/30/6 expect=ALERT |
| TD-MOCK-1 | ผ่าน | slide.jpg → status=OK original=OK counts=12/1/1 expect=OK |
| TD-MOCK-2 | ผ่าน | r11_w2_p1_a.jpg → status=WARN original=WARN counts=11/2/1 expect=WARN |
| TD-MOCK-3 | ผ่าน | r11_w1_p4.png → status=WARN original=WARN counts=11/1/4 expect=WARN |
| TD-ANS-1 | ผ่าน | r11_w1_p1 counts=11/1/1 (decoy conf 0.12 not counted) |
| TD-G1-1 | ผ่าน | 30 files → 201 |
| NFR-06-30-in-60s | ผ่าน | 30/30 OK in 1.0s |
| TD-G1-2 | ผ่าน | 31 files → 400 |
| TD-G1-3 | ผ่าน | 0 files → 400 |
| TD-G2-1 | ผ่าน | 5,242,880 B → 201 |
| TD-G2-3 | ผ่าน | 5,242,879 B → 201 |
| TD-G2-2 | ผ่าน | 5,242,881 B + 2 → 400 |
| TD-G2-4 | ผ่าน | gif + jpg → 400 |
| TD-G2-5 | ผ่าน | text as .jpg → 400 |
| TD-G3-1 | ผ่าน | urgent 4 → 201 |
| TD-G3-2 | ผ่าน | urgent 5 → 201 urgent=[True, True, True, True, True] |
| TD-G3-3 | ผ่าน | urgent 6 → 400 (+0 rows) |
| TD-G4-1(V9) | ผ่าน | seq 1..20 = UUUUNUUUUNUUNNNNNNNN (expect UUUUNUUUUNUUNNNNNNNN) |
| TD-G4-2 | ผ่าน | seq 1..10 = UUUUUUUUUU (expect UUUUUUUUUU) |
| TD-G4-3 | ผ่าน | seq 1..5 = UUUNN (expect UUUNN) |
| TD-G5-1 r11_w2_p1_fail2.jpg | ผ่าน | status=WARN attempts=3 expect WARN/3 |
| TD-G5-1 poison_x.jpg | ผ่าน | status=ERROR attempts=3 expect ERROR/3 |
| TD-G5-1 r11_w1_p1.jpg | ผ่าน | status=OK attempts=1 expect OK/1 |
| TD-G6-1 | ผ่าน | P=199 +1 → 201 |
| TD-G6-2 | ผ่าน | P=200 +1 → 429 Retry-After=60 P=200 |
| TD-G6-4 | ผ่าน | P=200 urgent 5 → 201 telemetry-pending=200 |
| TD-G6-3 | ผ่าน | P=180 +19 → 201 |
| TD-G6-5 | ผ่าน | P=190 +30 → 429 Retry-After=180 |
| TD-G8-1 | ผ่าน | 9 chars → 400 |
| TD-G8-5 | ผ่าน | 9 chars after trim → 400 |
| TD-G8-2 | ผ่าน | 10 chars → 200 status=WARN original=OK |
| TD-G8-3 | ผ่าน | 11 chars → 200 |
| TD-G8-4 | ผ่าน | Thai 10 code points → 200 |
| TD-G8-6 | ผ่าน | staff1 override → 403 |
| TD-G12-3 | ผ่าน | admin1 override → 403 |
| TD-G10-1 | ผ่าน | U1 ok_rate=69.9 alert=red total=73 (expect 69.9/red) |
| TD-G9-5 | ผ่าน | override WARN→OK 200 · U1 ok_rate=71.2 alert=none (expect 71.2/none) |
| TD-G10-2 | ผ่าน | U1 ok_rate=70.0 alert=none total=10 (expect 70.0/none) |
| TD-G9-4 | ผ่าน | override ALERT→OK 200 · U1 ok_rate=80.0 alert=none (expect 80.0/none) |
| TD-G10-3 | ผ่าน | U1 ok_rate=70.1 alert=none total=67 (expect 70.1/none) |
| TD-G9-2 | ผ่าน | U1 ok_rate=NA alert=none total=3 (expect NA/none) |
| TD-G9-3 | ผ่าน | U1 ok_rate=43.8 alert=red total=16 (expect 43.8/red) |
| TD-G9-1 | ผ่าน | U1 ok_rate=70.0 alert=none total=17 (expect 70.0/none) |
| TD-G11-1 | ผ่าน | date,unit,total,ok,warn,alert,invalid,error,ok_rate / 2026-12-18,U1,17,7,0,3,5,2,70.0 / 2026-12-18,U2,0,0,0,0,0,0,NA |
| TD-G12-1 | ผ่าน | staff2 sees units ['U2'] |
| TD-G12-2 | ผ่าน | admin1 /submit → 307 /login?next=%2Fsubmit&denied=1 · POST /api/batches → 403 |
| TD-G12-4 | ผ่าน | staff1 /telemetry → 307 |
| TD-G12-5 | ผ่าน | staff1 /report → 307 |
| TD-G12-6 | ผ่าน | reviewer1 sees ['U1', 'U2'] |
| G12-anon-401 | ผ่าน | anonymous POST /api/batches → 401 |
| TD-LB-1(V15) | ผ่าน | upstream-row :8101 count=15 up, :8201 count=15 up |
| TD-LB-1-log | ผ่าน | logs/nginx_access.log has :8101 and :8201 (1420 lines) |
| TD-FO-1(V16) | ผ่าน | mock-ai-1 stopped · 20 items final=20 ERROR=0 in 2.6s |
| TD-FO-1-down | ผ่าน | :8201 state=down |
| TD-FO-2 | ผ่าน | :8201 state=up count 15→27 |

## ผล V17 · `BUG_MODE=1`

`.env` → `BUG_MODE=1` · `docker compose up -d --build` · `docker compose exec web printenv BUG_MODE` = `1`

| ชุดที่รัน | ผล |
|---|---|
| `smoke.py --expect-bug --only rules,g3,g5` | 35/35 ตรงกับที่คาดในโหมดบั๊ก: `r11_w2_p1` → ALERT · `r11_w2_p1_a` → ALERT · `r5_w1_p1` → ALERT · ด่วน 6 → 201 (+6 แถว) · ด่วน 7 → 400 · `r11_w2_p1_fail2` → ALERT attempts 3 · ค่าขอบอื่นของ R1–R4 · PRI · MOCK ถูกทั้งหมด (`r6_w3_p1` ยัง ALERT · `r0_w1_p0` ยัง ALERT · `r4_w1_p1` ALERT · `r6_w1_p1` WARN) |
| `smoke.py --only rules,g3` (ค่าที่ถูก) | 27/31 · ไม่ผ่าน TD-R1-2 · TD-MOCK-2 (ทั้งสองข้อเป็นกติกา R1 ที่ `wbc` = 2) · TD-R3-2 (R3 ที่ `rbc` = 5) · TD-G3-3 (G3 ที่ 6 รายการ) → **ผิด 3 กติกา** ตรงกับ V2 · V4 · V8 |
| คืนเป็น `BUG_MODE=0` แล้วรัน `rules,g3` | 31/31 |

## ชุดทดสอบของบล็อกอื่นที่รันกับระบบที่รวมแล้ว

| คำสั่ง (ใน `web/`) | ผล |
|---|---|
| `node --test test/unit/*.test.mjs` (B04 rules · answer · report · bugmode) | 55/55 |
| `BASE_URL=http://127.0.0.1:3430 TEST_KEY=hw-test-key npx tsx --test --test-concurrency=1 test/b07/web.http.test.ts` (B07 หน้าเว็บ · data-testid · build-stamp · override · report · CSV · telemetry) | 8/8 |
| `BASE_URL=… npx tsx --test test/b03/g12.http.test.ts` (B03 G12) | 5/5 |
| `npx tsx --test test/b05/unit.test.ts` (B05) | 11/11 |
| `BASE_URL=… npx tsx --test test/b05/http.test.ts` (B05) | ผ่าน 3 · ข้าม 7 ข้อที่ต้องใช้ `DATABASE_URL` เพราะ compose ไม่เปิดพอร์ต 5432 ออกมาที่เครื่อง (ตั้งใจไว้) · ข้อที่ข้ามมีใน `smoke.py` แล้ว (G1–G6 · V9 · upstream 2 ตัว · 30 ภาพใน 60 วินาที) |
| ไม่ได้รัน: `test/b05/dispatcher.db.test.ts` · `test/b03/db.test.ts` | ต้องใช้ฐานข้อมูลที่ไม่มีเว็บทำงานอยู่ด้วย (B05 แจ้งว่า Dispatcher 2 ตัวจะแย่งคิวกัน) |

## ตรวจเพิ่มเติม

- **NGINX key (FR-17 · NFR-08):** เรียกจากใน container `web` ไปที่ `http://nginx:8080/healthz`: ไม่มี key → 401 · `Bearer mock-key-not-secret` → 200 · `bearer` ตัวเล็ก → 401 · คำตอบมี `X-Upstream` และ `X-Request-Id` (32 hex) · nginx ไม่เปิดพอร์ตออกนอก compose (`expose` เท่านั้น)
- **ล็อก `hw`:** ตัวอย่างบรรทัด `37dfee7a…|1797540512.035|172.18.0.3:8101|0.205|0.205|200|POST|/v1/detect|hw-41a-ycbr98` · upstream ในล็อกและ `X-Upstream` เป็น IP ของ container ตามด้วยพอร์ต (`:8101` / `:8201`) เพราะ nginx resolve ชื่อ service ตอนเริ่มทำงาน การตรวจ `data-upstream` จึงควรเทียบเฉพาะพอร์ต
- **build-stamp:** `hw-41a-ycbr98 · mock · 0000000 · 2026-12-17T20:46:30Z` · ใช้ `0000000` เพราะโฟลเดอร์ยังไม่เป็น git repo ตั้ง `GIT_SHA=$(git rev-parse HEAD)` ก่อน `docker compose up` เพื่อให้แสดง sha จริง
- **NFR-06:** ชุด 30 รายการได้สถานะสุดท้ายครบใน 1.0–1.6 วินาที (`MOCK_DELAY_MS=200` · 8 worker)
- **อัปโหลดจากเบราว์เซอร์/fetch:** fetch+FormData 15 ชุดติดกันได้ 201 ทุกชุดหลังแก้ matcher
- `nginx_error.log` มีเพียง warn `client request body is buffered to a temporary file` สำหรับภาพขนาด 5 MB ซึ่งเป็นเรื่องปกติ

## ข้อสังเกต / สิ่งที่ยังไม่ได้ทดสอบ

- ชุด AI บน GPU (`ai/train` · `ai/serve` · `ai/eval` · `ai/loadgen`) และ `dashboard/` ต้องใช้เครื่องที่เช่า จึงไม่อยู่ในขอบเขตการทดสอบโหมดจำลองนี้
- ไม่ได้รันชุด Playwright e2e ผ่าน UI ทุกหน้า แต่ data-testid และแอตทริบิวต์ใน HTML ถูกตรวจโดย B07 `web.http.test.ts`

## การเก็บกวาด

หลังทดสอบเสร็จได้ `docker compose down -v` (หยุดทุก container และลบ volume `pgdata`) · ลบ `.tmp-B12/` · ลบ `.env` ที่สร้างตอนทดสอบ และล้าง `logs/nginx_*.log` (คง `logs/.gitkeep`)

## แก้บนเครื่อง host หลัง B12 (ไม่ใช่ agent · 2026-12-18)

| ไฟล์ | แก้อะไร | เหตุผล | ตรวจ |
|---|---|---|---|
| `web/components/server/build-stamp.ts` · `web/components/BuildStamp.tsx` · `web/components/LiveStamp.tsx` (ใหม่) | `build-stamp` แสดง **เวลา UTC ปัจจุบันของเซิร์ฟเวอร์** เดินทุกวินาที แทนเวลา build | README หัวข้อข้อกำหนดของเว็บ §4 ("เวลา UTC ของเซิร์ฟเวอร์") และขั้นที่ 6 ("เวลา UTC ปัจจุบัน") · DESIGN §7.4 เขียนตัวอย่างไว้กำกวม agent จึงใช้เวลา build | `curl /login` 2 ครั้งห่าง 2 วินาทีได้เวลาต่างกัน · `scripts/smoke.py` 86/86 |
| `dashboard/capture.py` | ถ้าจับภาพแถว instance ของ Vast.ai ไม่ได้ (layout เปลี่ยน/โหลดช้า) ให้ใช้ภาพล่าสุดแล้ว reload แทนการหยุดทั้งสคริปต์ | timelapse ต้องจับต่อเนื่องตลอดช่วง `train`/`eval` · ภาพที่หายทำให้โซ่หลักฐานขาด | รัน `capture.py train --count 1 --storage-state …` ตอนยังไม่มี instance → ได้ภาพ 64 KB ไม่ล้ม |
| `dashboard/capture.py` (รอบ 2 · ระหว่างเช่า GPU) | อัปโหลดภาพทาง ssh ลองซ้ำ 2 ครั้ง (`ConnectTimeout=10` · `timeout=30`) แล้วข้ามภาพนั้นแทนการหยุด | ช่วง `train` ssh ไป Vast รอบหนึ่งช้าเกิน 15 วินาที สคริปต์หยุดหลังภาพ `train_0028` | ช่วง `eval` จับได้ 4 ภาพไม่ล้ม |
| `ai/train/train.py` | `amp=False` (เดิม `amp=not smoke`) | RTX 3090 + AMP ทำให้ val loss เป็น non-finite ตั้งแต่ epoch 1 (รอบเทรนที่ 1 ล้ม · log ของรอบนั้นเก็บแยกไว้ที่ `/root/hw/run/failed_attempt1/` บนเครื่องเช่า ไม่ใช่ผลที่ส่ง) | รอบที่ 2: 60 epoch ครบ · mAP50 0.93 · val status_agreement 89.0 |
| `ai/serve/nginx_gpu.conf` · `nginx_c1.conf` · `nginx_c2.conf` | `proxy_next_upstream_tries 0` (เดิม 3) | failover รอบที่ 1: หยุดกลุ่ม GPU1 (4 จาก 8 upstream) แล้ว 3 ครั้งที่ลองซ้ำบางคำขอตกที่ upstream ที่ตายหมด → 502 จำนวน 4 คำขอในช่วง [40,90) วินาที | failover รอบที่ 2 (`--force`): error 0/0/0 → PASS · รอบที่ 1 ยังอยู่ใน `loadgen_raw.jsonl` (`run` 1) |
