# Test Report · BloodCount (โจทย์ 9 · แทร็ก A · `hw-41a-ycbr98`)

ระยะ D4 · ผลรัน Playwright ของ **ทุก TC ใน [TEST-PLAN.md](TEST-PLAN.md) (v2 · 100 TC)** แบบ black-box (อ่านเฉพาะ `ref/` + แผน · ไม่เปิดซอร์ส `web/` `mock-ai/` `nginx/`) · โปรเจกต์ทดสอบ [`test/e2e/`](e2e/README.md) · ผลดิบ [`test/evidence/run/`](evidence/run/) · GIF [`evidence/gif/`](../evidence/gif/)

| หัวข้อ | ค่า |
|---|---|
| รอบเก็บผลหลัก | 2026-12-18 08:59–09:15 (ICT) · `startTime` 2026-12-18T01:59:00Z · 940.9 วินาที (รวมแปลง GIF) · `retries: 0` · `workers: 1` · ผลดิบ [`results.json`](evidence/run/results.json) |
| ระบบที่ทดสอบ | `docker compose -p bcd -f docker-compose.yml -f test/compose.d.yml up -d --build` · `.env` = `.env.example` (`AI_MODE=mock` · **`BUG_MODE=0`** · `MOCK_DELAY_MS=200` · `ENABLE_TEST_API=1`) · service `web` `db` `nginx` `mock-ai-0` `mock-ai-1` running (ดู [`preflight.json`](evidence/run/preflight.json)) |
| `BASE_URL` | ค่าตั้งต้นใน config = `http://host.docker.internal:3431` · เครื่องนี้ต่อไม่ได้ (EXPLORATION X-1) → config ใช้ `http://127.0.0.1:3431` ให้เอง (`baseURLNote: fallback-127.0.0.1`) · ตั้งเองได้ด้วย env `BASE_URL` |
| เครื่องมือ | `@playwright/test` 1.66.1 · Google Chrome 159 (`channel: 'chrome'` · `chromiumSandbox: false` · headless) · ffmpeg (GIF) · Node 22 |
| build-stamp | `hw-41a-ycbr98 · mock · 0000000 · <UTC>` (commit `0000000` เพราะ `app/` ไม่ใช่ git repo · L-9 · ต้องตรวจซ้ำใน repo จริง) |
| Preflight (EN-1…3) | health 200 `{"status":"ok"}` · reset 200 · ล็อกอิน 4/4 = 200 · ไฟล์ขอบ G2 = 5,242,879 / 5,242,880 / 5,242,881 ไบต์ (3/3) · `docker compose exec web node` ได้ · อ่าน `logs/nginx_access.log` ได้ · `RESULTS_DIR` (`../results`) **ไม่มี** |

## 1. สรุปผล

> **อัปเดตหลังระยะ M/C:** TC-GPU-1…4 รันกับไฟล์ผลจริงแล้วผ่าน 4/4 → ผลรวมสุดท้าย **100/100** (ดู [รอบเติม TC-GPU](#รอบเติม-tc-gpu-ไฟล์ผลจริงจากเครื่อง-gpu)) · ตัวเลข 96/100 ในข้อ 1 และข้อ 4 ด้านล่างเป็นผลของรอบหลักก่อนมีไฟล์ผลจาก GPU

| ตัวชี้วัด | ผล |
|---|---|
| TC ทั้งหมด (ตัวหาร EC-3) | **100** (ชื่อ test ขึ้นต้นด้วยรหัส TC ตรงกับแผน 100/100 · ไม่มี `test.skip`) |
| ผ่าน | **96 / 100** = 96 % · **โหมดจำลอง 96 / 96** |
| ไม่ผ่าน | **4** = TC-GPU-1…4 สถานะ **`รอตรวจ-GPU`** (ไม่มีไฟล์ผลจากเครื่อง GPU ใน `RESULTS_DIR`) |
| TC ขั้นต่ำของโจทย์ (EC-1) | **20 / 20** |
| TC กติกากลาง G1–G12 (EC-2) | **57 / 57** |
| TC P1 (EC-3) | **83 / 83** |
| บั๊กของเว็บที่พบ (`BUG_MODE=0`) | **0** (ไม่มี TC ใดไม่ผ่านเพราะเว็บผิด) |
| GIF | **100 / 100** · 10 fps · กว้าง 960 px · ยาวสูงสุด 19.5 s · ใหญ่สุด 914 KB · รวม **34.13 MB** (≤ 60 MB) ([`gif-check.json`](evidence/run/gif-check.json)) |

> **สถานะ D4: ผ่านเฉพาะโหมดจำลอง (96/96) · GPU 4 ข้อรอตรวจ** · ไฟล์ที่ขาด: `train/train-config.json` `train/train-log.csv` `train/val-log.csv` `train/model-card.json` `serving/nginx.conf` `serving/nginx_access.log` `serving/loadgen_raw.jsonl` `serving/summary.json` `quality/predictions.jsonl` `quality/baseline_predictions.jsonl` `quality/manifest.csv` `train/val_predictions.jsonl` `train/split.json` · **ยังประกาศว่า D4 ปิดสมบูรณ์ไม่ได้** จนกว่าจะนำไฟล์ผลจริงมารัน TC-GPU-1…4 ผ่าน (TEST-PLAN §1 · EC-3 · PR-1)


> **อัปเดต 2026-12-18 09:55 (ICT) · รอบเติม TC-GPU (โฮสต์):** นำไฟล์ผลจริงจากเครื่อง GPU (Track A · `results/` ระยะ M/C) มาวางที่ `RESULTS_DIR` แล้วรัน TC-GPU-1…4 → **4/4 ผ่าน** → รวม **100 / 100** · ดู [§รอบเติม TC-GPU](#รอบเติม-tc-gpu-ไฟล์ผลจริงจากเครื่อง-gpu)

## 2. ผลรายข้อ (รอบเก็บผลหลัก)

เวลา = `duration` ของ Playwright ต่อ TC (รวมเตรียมข้อมูลนอกช่วง GIF และแสดงตารางผลท้าย GIF) · คอลัมน์ GIF = ไฟล์ `evidence/gif/TC-<รหัส>.gif` · รายละเอียดผลที่คาด ↔ ผลจริงของทุก check อยู่ใน attachment `checks.json` ของแต่ละ TC ใน [`results.json`](evidence/run/results.json) และ [`results-summary.json`](evidence/run/results-summary.json) · ตารางนี้สร้างด้วย `node test/e2e/scripts/make-report.mjs`

<!-- RESULTS-TABLE:BEGIN -->
| # | TC | P | ผล | เวลา (s) | GIF | ขนาด GIF (KB) · ยาว (s) | ข้อที่ไม่ตรง (ผลที่คาด ↔ ผลจริง) |
|---|---|---|---|---|---|---|---|
| 1 | TC-R1-1 | P1 | ✅ ผ่าน | 5.2 | [TC-R1-1.gif](../evidence/gif/TC-R1-1.gif) | 260 · 5.5 | — |
| 2 | TC-R1-2 | P1 | ✅ ผ่าน | 5.3 | [TC-R1-2.gif](../evidence/gif/TC-R1-2.gif) | 271 · 5.5 | — |
| 3 | TC-R1-3 | P1 | ✅ ผ่าน | 5.4 | [TC-R1-3.gif](../evidence/gif/TC-R1-3.gif) | 277 · 6.8 | — |
| 4 | TC-R1-4 | P1 | ✅ ผ่าน | 5.2 | [TC-R1-4.gif](../evidence/gif/TC-R1-4.gif) | 236 · 5.3 | — |
| 5 | TC-R2-1 | P1 | ✅ ผ่าน | 5.2 | [TC-R2-1.gif](../evidence/gif/TC-R2-1.gif) | 268 · 5.4 | — |
| 6 | TC-R2-2 | P1 | ✅ ผ่าน | 5.3 | [TC-R2-2.gif](../evidence/gif/TC-R2-2.gif) | 249 · 5.4 | — |
| 7 | TC-R2-3 | P1 | ✅ ผ่าน | 5.2 | [TC-R2-3.gif](../evidence/gif/TC-R2-3.gif) | 252 · 5.3 | — |
| 8 | TC-R3-1 | P1 | ✅ ผ่าน | 5.2 | [TC-R3-1.gif](../evidence/gif/TC-R3-1.gif) | 241 · 5.4 | — |
| 9 | TC-R3-2 | P1 | ✅ ผ่าน | 5.2 | [TC-R3-2.gif](../evidence/gif/TC-R3-2.gif) | 246 · 5.3 | — |
| 10 | TC-R3-3 | P1 | ✅ ผ่าน | 5.2 | [TC-R3-3.gif](../evidence/gif/TC-R3-3.gif) | 235 · 5.3 | — |
| 11 | TC-R3-4 | P1 | ✅ ผ่าน | 5.2 | [TC-R3-4.gif](../evidence/gif/TC-R3-4.gif) | 236 · 5.3 | — |
| 12 | TC-R3-5 | P1 | ✅ ผ่าน | 5.2 | [TC-R3-5.gif](../evidence/gif/TC-R3-5.gif) | 233 · 5.3 | — |
| 13 | TC-R3-6 | P1 | ✅ ผ่าน | 5.2 | [TC-R3-6.gif](../evidence/gif/TC-R3-6.gif) | 252 · 5.2 | — |
| 14 | TC-R4-1 | P1 | ✅ ผ่าน | 5.3 | [TC-R4-1.gif](../evidence/gif/TC-R4-1.gif) | 266 · 5.5 | — |
| 15 | TC-R4-2 | P1 | ✅ ผ่าน | 5.2 | [TC-R4-2.gif](../evidence/gif/TC-R4-2.gif) | 269 · 5.5 | — |
| 16 | TC-R4-3 | P1 | ✅ ผ่าน | 5.2 | [TC-R4-3.gif](../evidence/gif/TC-R4-3.gif) | 280 · 5.4 | — |
| 17 | TC-R4-4 | P1 | ✅ ผ่าน | 5.2 | [TC-R4-4.gif](../evidence/gif/TC-R4-4.gif) | 288 · 5.4 | — |
| 18 | TC-R4-5 | P1 | ✅ ผ่าน | 5.2 | [TC-R4-5.gif](../evidence/gif/TC-R4-5.gif) | 225 · 5.3 | — |
| 19 | TC-PRI-1 | P1 | ✅ ผ่าน | 5.2 | [TC-PRI-1.gif](../evidence/gif/TC-PRI-1.gif) | 270 · 5.5 | — |
| 20 | TC-MOCK-1 | P1 | ✅ ผ่าน | 5.1 | [TC-MOCK-1.gif](../evidence/gif/TC-MOCK-1.gif) | 219 · 5.3 | — |
| 21 | TC-R4-6 | P2 | ✅ ผ่าน | 5.2 | [TC-R4-6.gif](../evidence/gif/TC-R4-6.gif) | 235 · 5.4 | — |
| 22 | TC-G7-1 | P2 | ✅ ผ่าน | 5.2 | [TC-G7-1.gif](../evidence/gif/TC-G7-1.gif) | 270 · 5.5 | — |
| 23 | TC-G7-2 | P2 | ✅ ผ่าน | 5.2 | [TC-G7-2.gif](../evidence/gif/TC-G7-2.gif) | 233 · 5.3 | — |
| 24 | TC-G7-3 | P2 | ✅ ผ่าน | 5.2 | [TC-G7-3.gif](../evidence/gif/TC-G7-3.gif) | 266 · 5.5 | — |
| 25 | TC-G7-4 | P2 | ✅ ผ่าน | 5.3 | [TC-G7-4.gif](../evidence/gif/TC-G7-4.gif) | 237 · 5.2 | — |
| 26 | TC-MOCK-2 | P2 | ✅ ผ่าน | 5.3 | [TC-MOCK-2.gif](../evidence/gif/TC-MOCK-2.gif) | 237 · 5.3 | — |
| 27 | TC-MOCK-3 | P2 | ✅ ผ่าน | 5.2 | [TC-MOCK-3.gif](../evidence/gif/TC-MOCK-3.gif) | 251 · 5.3 | — |
| 28 | TC-ANS-1 | P2 | ✅ ผ่าน | 5.4 | [TC-ANS-1.gif](../evidence/gif/TC-ANS-1.gif) | 297 · 5.8 | — |
| 29 | TC-G1-1 | P1 | ✅ ผ่าน | 6.6 | [TC-G1-1.gif](../evidence/gif/TC-G1-1.gif) | 433 · 6.9 | — |
| 30 | TC-G1-2 | P1 | ✅ ผ่าน | 7 | [TC-G1-2.gif](../evidence/gif/TC-G1-2.gif) | 290 · 6.8 | — |
| 31 | TC-G1-3 | P1 | ✅ ผ่าน | 6.4 | [TC-G1-3.gif](../evidence/gif/TC-G1-3.gif) | 281 · 6.1 | — |
| 32 | TC-G1-4 | P1 | ✅ ผ่าน | 5.8 | [TC-G1-4.gif](../evidence/gif/TC-G1-4.gif) | 313 · 7.1 | — |
| 33 | TC-G1-5 | P1 | ✅ ผ่าน | 6.5 | [TC-G1-5.gif](../evidence/gif/TC-G1-5.gif) | 428 · 7.1 | — |
| 34 | TC-G2-1 | P1 | ✅ ผ่าน | 7.4 | [TC-G2-1.gif](../evidence/gif/TC-G2-1.gif) | 290 · 7.7 | — |
| 35 | TC-G2-2 | P1 | ✅ ผ่าน | 7.8 | [TC-G2-2.gif](../evidence/gif/TC-G2-2.gif) | 297 · 7.8 | — |
| 36 | TC-G2-3 | P1 | ✅ ผ่าน | 7.3 | [TC-G2-3.gif](../evidence/gif/TC-G2-3.gif) | 285 · 7.8 | — |
| 37 | TC-G2-4 | P1 | ✅ ผ่าน | 6.8 | [TC-G2-4.gif](../evidence/gif/TC-G2-4.gif) | 294 · 6.8 | — |
| 38 | TC-G2-5 | P1 | ✅ ผ่าน | 6.8 | [TC-G2-5.gif](../evidence/gif/TC-G2-5.gif) | 298 · 6.8 | — |
| 39 | TC-G3-1 | P1 | ✅ ผ่าน | 5.3 | [TC-G3-1.gif](../evidence/gif/TC-G3-1.gif) | 292 · 5.4 | — |
| 40 | TC-G3-2 | P1 | ✅ ผ่าน | 5.2 | [TC-G3-2.gif](../evidence/gif/TC-G3-2.gif) | 304 · 5.3 | — |
| 41 | TC-G3-3 | P1 | ✅ ผ่าน | 6.9 | [TC-G3-3.gif](../evidence/gif/TC-G3-3.gif) | 325 · 7 | — |
| 42 | TC-G3-4 | P1 | ✅ ผ่าน | 5.2 | [TC-G3-4.gif](../evidence/gif/TC-G3-4.gif) | 281 · 5.1 | — |
| 43 | TC-G4-1 | P1 | ✅ ผ่าน | 10.3 | [TC-G4-1.gif](../evidence/gif/TC-G4-1.gif) | 662 · 10.9 | — |
| 44 | TC-G4-2 | P1 | ✅ ผ่าน | 7.4 | [TC-G4-2.gif](../evidence/gif/TC-G4-2.gif) | 535 · 8.1 | — |
| 45 | TC-G4-3 | P1 | ✅ ผ่าน | 7.4 | [TC-G4-3.gif](../evidence/gif/TC-G4-3.gif) | 500 · 7.8 | — |
| 46 | TC-G5-1 | P1 | ✅ ผ่าน | 7.5 | [TC-G5-1.gif](../evidence/gif/TC-G5-1.gif) | 356 · 7.8 | — |
| 47 | TC-G5-2 | P1 | ✅ ผ่าน | 14.4 | [TC-G5-2.gif](../evidence/gif/TC-G5-2.gif) | 659 · 14.7 | — |
| 48 | TC-G5-3 | P1 | ✅ ผ่าน | 10.7 | [TC-G5-3.gif](../evidence/gif/TC-G5-3.gif) | 513 · 11.1 | — |
| 49 | TC-G6-1 | P1 | ✅ ผ่าน | 7.7 | [TC-G6-1.gif](../evidence/gif/TC-G6-1.gif) | 392 · 6.9 | — |
| 50 | TC-G6-2 | P1 | ✅ ผ่าน | 7.7 | [TC-G6-2.gif](../evidence/gif/TC-G6-2.gif) | 385 · 6.8 | — |
| 51 | TC-G6-3 | P1 | ✅ ผ่าน | 8.7 | [TC-G6-3.gif](../evidence/gif/TC-G6-3.gif) | 432 · 7.7 | — |
| 52 | TC-G6-4 | P1 | ✅ ผ่าน | 5.3 | [TC-G6-4.gif](../evidence/gif/TC-G6-4.gif) | 72 · 3.9 | — |
| 53 | TC-G6-5 | P1 | ✅ ผ่าน | 26.9 | [TC-G6-5.gif](../evidence/gif/TC-G6-5.gif) | 760 · 19.5 | — |
| 54 | TC-G8-1 | P1 | ✅ ผ่าน | 8.3 | [TC-G8-1.gif](../evidence/gif/TC-G8-1.gif) | 581 · 7.9 | — |
| 55 | TC-G8-2 | P1 | ✅ ผ่าน | 7.8 | [TC-G8-2.gif](../evidence/gif/TC-G8-2.gif) | 456 · 8.7 | — |
| 56 | TC-G8-3 | P1 | ✅ ผ่าน | 7.7 | [TC-G8-3.gif](../evidence/gif/TC-G8-3.gif) | 388 · 8.4 | — |
| 57 | TC-G8-4 | P1 | ✅ ผ่าน | 7.7 | [TC-G8-4.gif](../evidence/gif/TC-G8-4.gif) | 383 · 8.4 | — |
| 58 | TC-G8-5 | P1 | ✅ ผ่าน | 8.4 | [TC-G8-5.gif](../evidence/gif/TC-G8-5.gif) | 593 · 8 | — |
| 59 | TC-G8-6 | P1 | ✅ ผ่าน | 7.6 | [TC-G8-6.gif](../evidence/gif/TC-G8-6.gif) | 458 · 7.2 | — |
| 60 | TC-G8-7 | P1 | ✅ ผ่าน | 10.5 | [TC-G8-7.gif](../evidence/gif/TC-G8-7.gif) | 776 · 11.2 | — |
| 61 | TC-G8-8 | P1 | ✅ ผ่าน | 10.5 | [TC-G8-8.gif](../evidence/gif/TC-G8-8.gif) | 737 · 11.1 | — |
| 62 | TC-G9-1 | P1 | ✅ ผ่าน | 8.3 | [TC-G9-1.gif](../evidence/gif/TC-G9-1.gif) | 305 · 5.2 | — |
| 63 | TC-G9-2 | P1 | ✅ ผ่าน | 5.7 | [TC-G9-2.gif](../evidence/gif/TC-G9-2.gif) | 254 · 5.1 | — |
| 64 | TC-G9-3 | P1 | ✅ ผ่าน | 5.8 | [TC-G9-3.gif](../evidence/gif/TC-G9-3.gif) | 268 · 5.3 | — |
| 65 | TC-G9-4 | P1 | ✅ ผ่าน | 7.8 | [TC-G9-4.gif](../evidence/gif/TC-G9-4.gif) | 494 · 7.3 | — |
| 66 | TC-G9-5 | P1 | ✅ ผ่าน | 6.8 | [TC-G9-5.gif](../evidence/gif/TC-G9-5.gif) | 284 · 5.3 | — |
| 67 | TC-G9-6 | P1 | ✅ ผ่าน | 7.7 | [TC-G9-6.gif](../evidence/gif/TC-G9-6.gif) | 361 · 6.9 | — |
| 68 | TC-G9-7 | P1 | ✅ ผ่าน | 7 | [TC-G9-7.gif](../evidence/gif/TC-G9-7.gif) | 325 · 7 | — |
| 69 | TC-G10-1 | P1 | ✅ ผ่าน | 8.3 | [TC-G10-1.gif](../evidence/gif/TC-G10-1.gif) | 244 · 5.3 | — |
| 70 | TC-G10-2 | P1 | ✅ ผ่าน | 5.9 | [TC-G10-2.gif](../evidence/gif/TC-G10-2.gif) | 310 · 5.2 | — |
| 71 | TC-G10-3 | P1 | ✅ ผ่าน | 7.7 | [TC-G10-3.gif](../evidence/gif/TC-G10-3.gif) | 306 · 5.5 | — |
| 72 | TC-G10-4 | P1 | ✅ ผ่าน | 11.9 | [TC-G10-4.gif](../evidence/gif/TC-G10-4.gif) | 822 · 8.6 | — |
| 73 | TC-G10-5 | P1 | ✅ ผ่าน | 11.6 | [TC-G10-5.gif](../evidence/gif/TC-G10-5.gif) | 284 · 5.4 | — |
| 74 | TC-G11-1 | P1 | ✅ ผ่าน | 9.2 | [TC-G11-1.gif](../evidence/gif/TC-G11-1.gif) | 377 · 5 | — |
| 75 | TC-G11-2 | P1 | ✅ ผ่าน | 8.3 | [TC-G11-2.gif](../evidence/gif/TC-G11-2.gif) | 456 · 7.4 | — |
| 76 | TC-G12-1 | P1 | ✅ ผ่าน | 8 | [TC-G12-1.gif](../evidence/gif/TC-G12-1.gif) | 412 · 8.2 | — |
| 77 | TC-G12-2 | P1 | ✅ ผ่าน | 9.6 | [TC-G12-2.gif](../evidence/gif/TC-G12-2.gif) | 347 · 8.8 | — |
| 78 | TC-G12-3 | P1 | ✅ ผ่าน | 6.5 | [TC-G12-3.gif](../evidence/gif/TC-G12-3.gif) | 228 · 6.1 | — |
| 79 | TC-G12-4 | P1 | ✅ ผ่าน | 10.1 | [TC-G12-4.gif](../evidence/gif/TC-G12-4.gif) | 310 · 7.8 | — |
| 80 | TC-G12-5 | P1 | ✅ ผ่าน | 7.9 | [TC-G12-5.gif](../evidence/gif/TC-G12-5.gif) | 191 · 6.3 | — |
| 81 | TC-AUTH-1 | P1 | ✅ ผ่าน | 8.4 | [TC-AUTH-1.gif](../evidence/gif/TC-AUTH-1.gif) | 519 · 8 | — |
| 82 | TC-AUTH-2 | P1 | ✅ ผ่าน | 5.8 | [TC-AUTH-2.gif](../evidence/gif/TC-AUTH-2.gif) | 211 · 5.7 | — |
| 83 | TC-SUB-1 | P1 | ✅ ผ่าน | 10 | [TC-SUB-1.gif](../evidence/gif/TC-SUB-1.gif) | 542 · 10 | — |
| 84 | TC-RES-1 | P1 | ✅ ผ่าน | 7.8 | [TC-RES-1.gif](../evidence/gif/TC-RES-1.gif) | 384 · 7.6 | — |
| 85 | TC-RES-2 | P1 | ✅ ผ่าน | 18.7 | [TC-RES-2.gif](../evidence/gif/TC-RES-2.gif) | 586 · 6.9 | — |
| 86 | TC-TEL-1 | P1 | ✅ ผ่าน | 10.4 | [TC-TEL-1.gif](../evidence/gif/TC-TEL-1.gif) | 362 · 9.1 | — |
| 87 | TC-LB-1 | P1 | ✅ ผ่าน | 10.9 | [TC-LB-1.gif](../evidence/gif/TC-LB-1.gif) | 646 · 11 | — |
| 88 | TC-FO-1 | P1 | ✅ ผ่าน | 23.3 | [TC-FO-1.gif](../evidence/gif/TC-FO-1.gif) | 636 · 11.4 | — |
| 89 | TC-FO-2 | P2 | ✅ ผ่าน | 36.6 | [TC-FO-2.gif](../evidence/gif/TC-FO-2.gif) | 914 · 19.5 | — |
| 90 | TC-STAMP-1 | P2 | ✅ ผ่าน | 8 | [TC-STAMP-1.gif](../evidence/gif/TC-STAMP-1.gif) | 474 · 7.9 | — |
| 91 | TC-API-1 | P1 | ✅ ผ่าน | 4.3 | [TC-API-1.gif](../evidence/gif/TC-API-1.gif) | 28 · 5.1 | — |
| 92 | TC-API-2 | P2 | ✅ ผ่าน | 9.6 | [TC-API-2.gif](../evidence/gif/TC-API-2.gif) | 397 · 9.4 | — |
| 93 | TC-API-3 | P2 | ✅ ผ่าน | 21 | [TC-API-3.gif](../evidence/gif/TC-API-3.gif) | 381 · 12.4 | — |
| 94 | TC-NGX-1 | P2 | ✅ ผ่าน | 6 | [TC-NGX-1.gif](../evidence/gif/TC-NGX-1.gif) | 163 · 4 | — |
| 95 | TC-SWEEP-1 | P1 | ✅ ผ่าน | 7.8 | [TC-SWEEP-1.gif](../evidence/gif/TC-SWEEP-1.gif) | 511 · 8.3 | — |
| 96 | TC-BOOT-1 | P1 | ✅ ผ่าน | 4 | [TC-BOOT-1.gif](../evidence/gif/TC-BOOT-1.gif) | 170 · 3.5 | — |
| 97 | TC-GPU-1 | P3 | ❌ ไม่ผ่าน (รอตรวจ-GPU) | 4 | [TC-GPU-1.gif](../evidence/gif/TC-GPU-1.gif) | 49 · 5.1 | ขาดไฟล์: train/train-config.json, train/train-log.csv, train/val-log.csv, train/model-card.json |
| 98 | TC-GPU-2 | P3 | ❌ ไม่ผ่าน (รอตรวจ-GPU) | 4.4 | [TC-GPU-2.gif](../evidence/gif/TC-GPU-2.gif) | 43 · 5.2 | ขาดไฟล์: serving/nginx.conf, serving/nginx_access.log |
| 99 | TC-GPU-3 | P3 | ❌ ไม่ผ่าน (รอตรวจ-GPU) | 4.2 | [TC-GPU-3.gif](../evidence/gif/TC-GPU-3.gif) | 124 · 5.1 | ขาดไฟล์: quality/predictions.jsonl, quality/baseline_predictions.jsonl, quality/manifest.csv, train/val_predictions.jsonl, train/split.json, serving/nginx_access.log |
| 100 | TC-GPU-4 | P3 | ❌ ไม่ผ่าน (รอตรวจ-GPU) | 4 | [TC-GPU-4.gif](../evidence/gif/TC-GPU-4.gif) | 77 · 5.1 | ขาดไฟล์: serving/loadgen_raw.jsonl, serving/summary.json |
<!-- RESULTS-TABLE:END -->

### 2.1 ค่าที่วัดได้ (เวลาจริง · TEST-PLAN §2.2 ข้อ 11)

| TC | ค่า | เกณฑ์ |
|---|---|---|
| TC-BOOT-1 | คำสั่ง `docker compose up -d --build` (พอร์ต 3430) จบใน 10.65 s · health 200 หลังคำสั่งจบ **2.505 s** · service ครบ 5 ตัว running ([`boot.json`](evidence/run/boot.json) · วัด 2026-12-18T01:28:13Z) | ≤ 600 s |
| TC-G1-1 | ชุด 30 รายการ: t0 คลิกส่ง 02:02:08.667Z → t1 ครบ 30 แถว 02:02:10.890Z = **2,223 ms** | ≤ 60,000 ms |
| TC-RES-2 | 330 แถวครบใน DOM (แถวสุดท้ายมี item · status · rbc/wbc/plt) **1,004 ms** นับจาก `goto` · `load` event 721 ms (แสดงอย่างเดียว) · ไม่มีตัวแบ่งหน้า | ≤ 3,000 ms |
| TC-G5-1 | ส่ง 02:04:04.874Z → แถว `fail2` สถานะสุดท้าย 02:04:07.471Z = 2,597 ms (ไม่ใช้ตัดสิน · L-2) | — |
| TC-TEL-1 | หลังเปิด Dispatcher pending 7 → 0 ใน 1,438 ms | ≤ 30 s |
| TC-FO-1 | หยุด `mock-ai-1` → ส่ง 20 → ครบ 3,392 ms · 0 ERROR · attempts = 1 ทุกแถว · 4 แถวมี `data-upstream` = `…:8201, …:8101` · `:8201` = `down` | 0 ERROR / 20 |
| TC-FO-2 | ก่อนส่งงาน `:8201` = `down` · count 0 → ส่ง 30 → `:8201` = `up` · count 12 | `up` · count เพิ่ม |
| TC-G6-5 เฟส B | mock หน่วง 5,000 ms → ระหว่างหน่วง `telemetry-pending` 10 = QUEUED 7 + PROCESSING 3 (จาก `GET /api/results` ของ staff1 + staff2) | pending = Q + P ทั้งระบบ |
| TC-API-3 | สร้าง `web` ใหม่ด้วย `ENABLE_TEST_API=0` → health 200 หลัง 3,995 ms · reset/dispatcher (key ถูก) → 404 · คืนค่าแล้ว reset → 200 | — |
| TC-G9-6 | เวลาส่งจริง 2026-12-18T02:06:49.569Z (09:06 ICT) · **ขอบวัน 17:00:00 UTC ยังไม่ถูกพิสูจน์** (ไม่ได้ส่งคร่อมเส้น · L-1) | — |

## 3. การจัดสาเหตุของข้อที่ไม่ผ่าน (EC-5)

### 3.1 รอบเก็บผลหลัก (`results.json`)

| TC | ผล | จัดเป็น | หลักฐาน |
|---|---|---|---|
| TC-GPU-1 | ไม่ผ่าน | **รอตรวจ-GPU** — ไม่ใช่ เว็บผิด / แผนผิด / สคริปต์ผิด: เว็บโหมดจำลองไม่เกี่ยว · แผน (§1 · §4.O · PR-1) กำหนดสถานะนี้ไว้ · สคริปต์อ่าน `RESULTS_DIR` ได้ถูกต้องแต่ **ไม่มีโฟลเดอร์ผล GPU** (`/root/ai-accounts/plans/bloodcount-d/results` ไม่มีอยู่) | ขาด 4/4: `train/train-config.json` `train/train-log.csv` `train/val-log.csv` `train/model-card.json` (ลอง `.gz` แล้ว) · [TC-GPU-1.gif](../evidence/gif/TC-GPU-1.gif) |
| TC-GPU-2 | ไม่ผ่าน | รอตรวจ-GPU (เหตุเดียวกัน) | ขาด 2/2: `serving/nginx.conf` `serving/nginx_access.log` · [TC-GPU-2.gif](../evidence/gif/TC-GPU-2.gif) |
| TC-GPU-3 | ไม่ผ่าน | รอตรวจ-GPU (เหตุเดียวกัน) | ขาด 6/6: `quality/predictions.jsonl` `quality/baseline_predictions.jsonl` `quality/manifest.csv` `train/val_predictions.jsonl` `train/split.json` `serving/nginx_access.log` · [TC-GPU-3.gif](../evidence/gif/TC-GPU-3.gif) |
| TC-GPU-4 | ไม่ผ่าน | รอตรวจ-GPU (เหตุเดียวกัน) | ขาด 2/2: `serving/loadgen_raw.jsonl` `serving/summary.json` · [TC-GPU-4.gif](../evidence/gif/TC-GPU-4.gif) |

**ทางปิด:** คัดลอกผลจากเครื่อง GPU (`~/hw/results/`) มาไว้ที่ `RESULTS_DIR` แล้วรัน `npx playwright test -g "TC-GPU-"` · โค้ดตรวจของ TC-GPU-1…4 (`tests/11-gpu.spec.ts`) **ยังไม่เคยรันกับไฟล์จริง** — ชื่อช่องของ `loadgen_raw.jsonl` (`config` · `users`/`n` · `run` · `t_start` · `t_end` · `status`) และโครง `summary.json` ตั้งตาม README-hw ถ้าไฟล์จริงต่างจากนี้ต้องปรับสคริปต์ (จัดเป็นสคริปต์ผิดในรอบนั้น)

### 3.2 ประวัติระหว่างพัฒนาสคริปต์ (รอบ debug · [`debug1.json`](evidence/run/debug1.json) · 95 ผ่าน / 5 ไม่ผ่าน)

| TC | จัดเป็น | หลักฐาน | การแก้ · ผลรันซ้ำ |
|---|---|---|---|
| TC-G11-2 | **สคริปต์ผิด** | check "CSV เมื่อวาน: ทุกหน่วย 0 · NA" ใช้ regex `,0,0,0,0,0,0,0,NA$` (ศูนย์ 7 ช่อง) แต่ CSV ตามสเปกมีช่องตัวเลข 6 ช่อง (`total,ok,warn,alert,invalid,error`) · ค่าจริง `2026-12-17,U1,0,0,0,0,0,0,NA` ถูกต้องตาม BR-G11 | แก้ regex เป็น `^[^,]+,U\d+,0,0,0,0,0,0,NA$` → รอบเก็บผลหลัก **ผ่าน** |
| TC-GPU-1…4 | รอตรวจ-GPU | เหมือน §3.1 | — |

**สคริปต์ผิดค้าง = 0 · แผนผิดค้าง = 0** (ข้อสังเกตต่อแผนใน §5 ไม่ทำให้ TC ใดไม่ผ่าน)

## 4. เทียบ Exit Criteria (TEST-PLAN §7.3 · วัดที่ `BUG_MODE=0`)

| รหัส | เกณฑ์ | ผลจริง | สถานะ |
|---|---|---|---|
| EC-1 | TC ขั้นต่ำ 20/20 | **20/20** | ✅ |
| EC-2 | กติกากลาง G1–G12 57/57 | **57/57** | ✅ |
| EC-3 | ≥ 95/100 และ P1 100 % | **96/100** · P1 **83/83** · โหมดจำลอง 96/96 · GPU 0/4 (`รอตรวจ-GPU`) | ✅ ตามตัวเลข · ⚠️ **ห้ามประกาศ D4 ปิดสมบูรณ์** (GPU 4 ข้อรอไฟล์ผลจริง) |
| EC-4 | Critical/High ค้าง 0 · Medium ≤ 2 | ไม่พบบั๊กของเว็บที่ `BUG_MODE=0` (0 / 0 / 0 / 0) | ✅ |
| EC-5 | ทุกข้อไม่ผ่านจัดสาเหตุ 100 % · สคริปต์ผิด/แผนผิดค้าง 0 | จัดครบ 4/4 (รอตรวจ-GPU) · สคริปต์ผิด 1 ข้อในรอบ debug แก้แล้วรันซ้ำผ่าน · ค้าง 0 | ✅ |
| EC-6 | FR-01–18 18/18 · BR 16/16 มี TC ที่ผ่าน · FR-19–22 ผ่านจากไฟล์จริง | FR-01–18 **18/18** · BR-G1–G12 + BR-R1–R4 **16/16** (ทุก TC โหมดจำลองผ่าน) · FR-19 · FR-21 · FR-22 **0/3** (รอตรวจ-GPU) · FR-20 มี TC-NGX-1 ผ่าน (contract ผ่าน mock) แต่ TC-GPU-2 รอตรวจ | ⚠️ ส่วน GPU ไม่ครอบคลุม (รายงานแยกตามแผน) |
| EC-7 | GIF 100/100 · ≤ 20 s · ≤ 3 MB · 960 px · 10 fps · รวม ≤ 90 MB (แผน) / ≤ 60 MB (เกณฑ์ D4) | **100/100** · ยาวสูงสุด 19.5 s · ใหญ่สุด 914 KB · 960 px · `r_frame_rate` 10/1 ทุกไฟล์ · รวม 34.13 MB · รายชื่อ TC ↔ ผล ↔ GIF ตรงกัน 1:1 (ไม่มีไฟล์เกิน/ขาด) | ✅ (ฉาก GPU 3 ไฟล์ของ README-hw อยู่นอกขอบเขตบล็อกนี้) |
| EC-8 | รันซ้ำ 2 รอบ ผลตรงกัน ≥ 98 % · ผ่านเฉพาะ retry ≤ 2 | รอบหลัก (`results.json` · retry 0) เทียบรอบที่ 2 (`results-stability.json` · ผลครั้งแรก retry 0 · เริ่ม 2026-12-18T02:15:18Z · 837 วินาที): ผลตรงกัน **100/100 = 100 %** (96 ผ่าน + 4 รอตรวจ-GPU ทั้งสองรอบ) · ผ่านเฉพาะเมื่อ retry = 1: **0 ข้อ** ([`stability.json`](evidence/run/stability.json)) | ✅ |
| EC-9 | 30 รายการ ≤ 60 s · 330 แถว ≤ 3 s · Failover 0 ERROR/20 · เปิดระบบ ≤ 600 s | 2,223 ms · 1,004 ms · 0/20 · 2.505 s | ✅ |

## 5. ข้อสังเกตและการตีความแผนในสคริปต์ (ไม่ได้แก้ผลให้ผ่าน)

| # | เรื่อง | สิ่งที่สคริปต์ทำ | เหตุผล |
|---|---|---|---|
| S-1 | ตำแหน่ง `fresh-up.sh` และ `boot.json` | แผนเขียน `test/scripts/fresh-up.sh` → `evidence/boot.json` · ใช้ **`test/e2e/scripts/fresh-up.sh` → `test/evidence/run/boot.json`** | ไฟล์ของบล็อก D05 จำกัดที่ `test/e2e/**` · `test/evidence/run/**` · สคริปต์ไม่เขียนทับ `.env` (เทียบแล้วเท่ากับ `.env.example`) |
| S-2 | TC-BOOT-1 ใช้ image ที่มี cache | `--build` ใช้ layer cache จากรอบสำรวจ (คำสั่งจบ 10.65 s) | การ build ครั้งแรกบนเครื่องสะอาดยังไม่ได้วัด · เกณฑ์นับหลังคำสั่งจบจึงยังผ่าน แต่ควรวัดซ้ำบน runner สะอาด |
| S-3 | TC-FO-2 ขั้น "poll จนพบ `:8201` = `up` ก่อนส่ง 30" | poll `/api/health` + `/telemetry` ทุก 2 s (≤ 120 s) จนพบ `up` **หรือ** container `mock-ai-1` running ≥ 10 s → ส่ง 30 → ต้องพบ `up` และ count เพิ่มภายใน 120 s (ไม่พบ = ไม่ผ่าน) | DESIGN §6.5 ให้ `data-state` เปลี่ยนจากคำตอบของงานเท่านั้น (`last_result`) ก่อนมีงานจึงยัง `down` เสมอ (บันทึกจริง: `down · 0`) · **เสนอ D04/เจ้าของแผนแก้ข้อความขั้นตอน** (แผนคลาดเคลื่อนเล็กน้อย ไม่ทำให้ TC ไม่ผ่าน) |
| S-4 | TC-G6-4 "→ P-FILL(200)" | ต่อจาก P = 190 เติมปกติอีก 10 ให้ P = 200 แล้วยืนยันด้วย `telemetry-pending` = 200 ก่อนส่ง 30 | สถานะเท่ากับ P-FILL(200) ใหม่ (Dispatcher ยังหยุด) โดยไม่ต้อง reset ซ้ำ |
| S-5 | TC-G6-5 เฟส B | `MOCK_DELAY_MS=5000 compose up -d --no-deps mock-ai-0 mock-ai-1` + `restart nginx` → reset → ส่ง 10 → อ่านค่า · `finally` คืน 200 ms + restart nginx + reset | ตั้งค่าหน่วงได้ จึงรายงานทั้งเฟส A และ B |
| S-6 | การสลับบัญชีใน GIF | ใช้ browser context เดียวต่อ TC (ล้างคุกกี้แล้วล็อกอินใหม่) ให้ได้วิดีโอต่อเนื่อง 1 ไฟล์ · การตรวจสิทธิ์ API ใช้ request context แยก (P-API-LOGIN) และ id จริงจาก P-ID | ตาม §2.2 ข้อ 9–10 |
| S-7 | ช่วงอัด GIF | เตรียมข้อมูล (P-RESET · P-FILL · ส่งข้อมูลรายงาน · stop container + รอ 10 s) ก่อนเริ่มอัด · ทุก GIF จบด้วยตาราง "ผลที่คาด ↔ ผลจริง ✔/✘" | §2.2 ข้อ 7 · TC ที่ไม่มี UI (API/ไฟล์) แสดงด้วย `page.setContent` |
| S-8 | GIF ยาวเกิน 20 s | เร่งความเร็ว (time-lapse) ให้เหลือ 19.5 s: TC-FO-2 (22.5 s × 1.16) · TC-G6-5 (25.5 s × 1.31) · ไม่ตัดทิ้ง ไม่ลด fps | เกณฑ์ ≤ 20 s · 10 fps |
| S-9 | TC-G12-3 | เพิ่ม P-RESET ต้น TC | §2.1 P-RESET ทำต้นทุก TC |
| S-10 | ข้อสังเกตเดิมจากการสำรวจ | X-3: แถว `ERROR` มี `data-original-status="ERROR"` (ไม่ assert ตาม §2.2 ข้อ 3) · X-4/X-5 จับพอร์ตท้ายสตริง | สเปกกำกวม · ไม่ถือเป็นบั๊ก |

## 6. ข้อจำกัดที่ยังไม่ครอบคลุม (TEST-PLAN §8)

- **L-1 · G9 ขอบวัน 16:59:59 / 17:00:00 / 17:00:01 UTC ยังไม่ถูกพิสูจน์** — รอบนี้ส่งงาน 01:59–02:15 UTC (08:59–09:15 ICT) ไม่คร่อมเส้น · TC-G9-6 ยืนยันได้เฉพาะ "วันของรายงาน = วันที่ Bangkok ของ `receivedAt`" และค่าเริ่ม `report-date` = วันนี้ (Asia/Bangkok)
- **L-2 · OPEN-1 · G5 timeout 59/60/61 วินาที ยังไม่ได้วัด** — TC-G5-1/2 พิสูจน์จำนวนครั้ง (ล้ม 2 → ครั้งที่ 3 สำเร็จ · ล้ม 3 → `ERROR` · ไม่มีครั้งที่ 4 หลังเฝ้าดู 5 s) · จุดเท่ากับ 60 วินาทีรอยืนยันเกณฑ์ (ไม่สรุปผ่าน/ไม่ผ่าน)
- **L-10 · TC-ANS-1 / TC-NGX-1** — mock ส่ง `answer` = ผลนับกรอบ conf ≥ 0.25 (11/2/1 ใน TC-NGX-1) และควบคุมคำตอบ mock ไม่ได้ จึงแยก "เว็บนับเองจาก `raw.boxes`" กับ "คัดลอก `answer`" ไม่ได้ · ไม่ได้ทดสอบ conf 0.2499/0.2500/0.2501
- **L-9** — commit ใน build-stamp = `0000000` (ไม่ใช่ git repo) ผ่านรูปแบบ regex · ต้องตรวจค่า SHA จริงใน repo
- **GPU** — TC-GPU-1…4 รอไฟล์ผลจริง (§3.1)

## 7. คำสั่งรันซ้ำ (จาก `app/`)

```bash
# TC-BOOT-1: วัดการเปิดระบบด้วยคำสั่งมาตรฐาน (พอร์ต 3430) → test/evidence/run/boot.json แล้ว down -v
bash test/e2e/scripts/fresh-up.sh

# เปิดระบบชุดทดสอบ (BUG_MODE=0 · พอร์ต 3431)
docker compose -p bcd -f docker-compose.yml -f test/compose.d.yml up -d --build

# รันทุก TC (retry 0 · workers 1) → test/evidence/run/results.json + evidence/gif/TC-*.gif (globalTeardown แปลงด้วย ffmpeg)
cd test/e2e && npm install
BASE_URL=http://127.0.0.1:3431 npx playwright test

# ตรวจ GIF (EC-7) + สร้างตารางผลลงรายงานนี้ (แทนที่ช่วง RESULTS-TABLE)
node scripts/check-gifs.mjs && node scripts/make-report.mjs

# EC-8: รอบความเสถียร (retry 1 · ไม่ทำ GIF) แล้วเทียบกับรอบหลัก
PW_RETRIES=1 NO_GIF=1 RESULTS_JSON=results-stability.json VIDEO_DIR=/tmp/bc-videos npx playwright test
node scripts/compare-runs.mjs ../evidence/run/results.json ../evidence/run/results-stability.json

# รันเฉพาะกลุ่ม: npx playwright test -g "TC-G6-"   ·   ไฟล์ผล GPU: RESULTS_DIR=/path/to/results npx playwright test -g "TC-GPU-"
# Bug hunt (BUG_MODE=1): BUG_MODE=1 docker compose -p bcd ... up -d --build แล้ว RESULTS_JSON=results-bug1.json GIF_DIR=<ที่อื่น> npx playwright test

# ปิดระบบ
cd ../.. && docker compose -p bcd -f docker-compose.yml -f test/compose.d.yml down -v
```

## 8. ไฟล์หลักฐาน

| ไฟล์ | เนื้อหา |
|---|---|
| [`test/evidence/run/results.json`](evidence/run/results.json) | ผลดิบ JSON reporter รอบเก็บผลหลัก (100 TC · attachment `checks.json` ต่อ TC · annotation เวลา) |
| [`test/evidence/run/results-stability.json`](evidence/run/results-stability.json) · [`stability.json`](evidence/run/stability.json) | รอบความเสถียร EC-8 (retry 1) และผลเทียบ |
| [`test/evidence/run/debug1.json`](evidence/run/debug1.json) | รอบ debug ก่อนแก้สคริปต์ (หลักฐาน "สคริปต์ผิด" TC-G11-2) |
| [`test/evidence/run/boot.json`](evidence/run/boot.json) · [`preflight.json`](evidence/run/preflight.json) | TC-BOOT-1 · Entry Criteria (key ถูก mask) |
| [`test/evidence/run/gif-make.json`](evidence/run/gif-make.json) · [`gif-check.json`](evidence/run/gif-check.json) | พารามิเตอร์แปลง GIF ต่อ TC · ผลตรวจ ffprobe |
| [`test/evidence/run/results-summary.json`](evidence/run/results-summary.json) · [`results-table.md`](evidence/run/results-table.md) | สรุป EC และตารางผล (สร้างจาก `results.json`) |
| [`evidence/gif/TC-*.gif`](../evidence/gif/) | 100 ไฟล์ · หนึ่งไฟล์ต่อ TC |
| [`test/e2e/`](e2e/README.md) | โปรเจกต์ Playwright (`package.json` · `playwright.config.ts` · `tests/*.spec.ts` · `scripts/`) |


## รอบเติม TC-GPU (ไฟล์ผลจริงจากเครื่อง GPU)

| หัวข้อ | ค่า |
|---|---|
| เวลา | 2026-12-18 09:55 (ICT) · `startTime` 2026-12-18T02:55:33Z · 21.7 s · `retries: 0` |
| ข้อมูล | `RESULTS_DIR` = สำเนา `hw/results/` ของ repo (ไม่รวม `weights/`) จากเครื่องเช่า 2×RTX 3090 (instance 66490080) |
| คำสั่ง | `cd test/e2e && BASE_URL=http://127.0.0.1:3431 RESULTS_JSON=results-gpu.json npx playwright test -g "TC-GPU"` |
| ผลดิบ | [`evidence/run/results-gpu.json`](evidence/run/results-gpu.json) (`expected 4 · unexpected 0`) · GIF [`TC-GPU-1…4.gif`](../evidence/gif/) |
| ผล | **TC-GPU-1 · 2 · 3 · 4 ผ่าน 4/4** → รวมทั้งแผน **100 / 100** (EC-3 ผ่าน) |

**รอบแรกไม่ผ่าน 3 ข้อ (TC-GPU-2/3/4) · จัดสาเหตุเป็น `สคริปต์ผิด` ทั้ง 3 ข้อ (โค้ดทดสอบตีความรูปแบบไฟล์ผลผิด · ไม่ใช่เว็บผิดหรือแผนผิด)** · ตรวจกับ README-hw §รูปแบบของไฟล์ผลแล้วแก้ที่ `test/e2e/tests/11-gpu.spec.ts` (ทำเครื่องหมาย `host fix` ในโค้ด):

| TC | อาการรอบแรก | สาเหตุ | การแก้ |
|---|---|---|---|
| TC-GPU-2 | upstream มีค่า `{` ปน | regex `server\s+…` จับบรรทัดบล็อก `server {` ด้วย | นับเฉพาะ directive `server <addr> …;` |
| TC-GPU-3 | id validation ไม่ครบ 73 | README-hw กำหนด `split.json` เป็นรายการ `{id, sha256}` แต่โค้ดเทียบเป็นสตริง | ใช้ `x.id` เมื่อเป็นออบเจกต์ |
| TC-GPU-4 | ความจุคำนวณได้ 0 ทั้ง c1–c3 | เวลาใน `loadgen_raw.jsonl` เป็น UTC ISO string และชื่อช่องคือ `level_start` แต่โค้ดคำนวณเป็นตัวเลขและหา `stage_start` | แปลงเวลาเป็นวินาทีด้วย `Date.parse` · ใช้ `level_start` → ได้ 16/16/48 ตรง `summary.json` |
