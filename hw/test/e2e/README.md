# BloodCount · Playwright E2E (D4)

ชุดทดสอบ black-box ของทุก TC ใน [`test/TEST-PLAN.md`](../TEST-PLAN.md) (v2 · 100 TC) · ชื่อ test ขึ้นต้นด้วยรหัส TC · ผลรายข้อใน [`test/TEST-REPORT.md`](../TEST-REPORT.md)

## รันซ้ำ (จากโฟลเดอร์ `app/`)

```bash
# 1) TC-BOOT-1: วัดการเปิดระบบด้วยคำสั่งมาตรฐาน (พอร์ต 3430) → test/evidence/run/boot.json แล้วปิด
bash test/e2e/scripts/fresh-up.sh

# 2) เปิดระบบชุดทดสอบ (BUG_MODE=0 · พอร์ต 3431)
docker compose -p bcd -f docker-compose.yml -f test/compose.d.yml up -d --build

# 3) ติดตั้งและรันทุก TC (workers 1 · retry 0) → test/evidence/run/results.json + evidence/gif/TC-*.gif
cd test/e2e && npm install
BASE_URL=http://127.0.0.1:3431 npx playwright test

# 4) ตรวจ GIF + สร้างตารางผล
node scripts/check-gifs.mjs          # → test/evidence/run/gif-check.json
node scripts/make-report.mjs         # → test/evidence/run/results-table.md · results-summary.json

# 5) ปิดระบบ
cd ../.. && docker compose -p bcd -f docker-compose.yml -f test/compose.d.yml down -v
```

- `BASE_URL` ค่าตั้งต้น `http://host.docker.internal:3431` · ถ้าเครื่องต่อไม่ได้ (EXPLORATION X-1) config จะลอง `http://127.0.0.1:3431` ให้เอง
- รันบางข้อ: `npx playwright test -g "TC-G6-"` · รอบความเสถียร (EC-8): `PW_RETRIES=1 RESULTS_JSON=results-stability.json GIF_LOG=gif-stability.json NO_GIF=1 npx playwright test`
- รันกับ `BUG_MODE=1` (Bug hunt): เปิดระบบด้วย `BUG_MODE=1 docker compose -p bcd ... up -d --build` แล้ว `RESULTS_JSON=results-bug1.json GIF_DIR=<โฟลเดอร์อื่น> npx playwright test`
- ตัวแปรอื่น: `RESULTS_DIR` (ไฟล์ผล GPU · ค่าเริ่ม `../results`) · `COMPOSE` (คำสั่ง compose ของ TC-FO/API-3/G6-5) · `E2E_TMP` (ไฟล์ชั่วคราว · ค่าเริ่ม `app/.tmp-D05`) · `NO_GIF=1`

## โครง

| ไฟล์ | หน้าที่ |
|---|---|
| `playwright.config.ts` | workers 1 · retry 0 · channel `chrome` · `chromiumSandbox: false` · JSON reporter → `test/evidence/run/` |
| `tests/support/fixture.ts` | fixture `rec`: เริ่มอัดวิดีโอ **หลังเตรียมข้อมูล** (TEST-PLAN §2.2 ข้อ 7) · `Checker` ตารางผลที่คาด ↔ ผลจริง แสดงท้าย GIF ทุกข้อ (รวมข้อที่ไม่ผ่าน) |
| `tests/support/{api,ui,data,fill}.ts` | ขั้นตอนมาตรฐาน P-RESET · P-PAUSE · P-LOGIN · P-SUBMIT · P-WAIT-FINAL · P-ROW · P-OVERRIDE · P-REPORT · P-FILL · P-COMPOSE · fixture ภาพ (ffmpeg) |
| `tests/00…11-*.spec.ts` | TC ตามกลุ่มและลำดับ §6 (กลุ่มที่สร้าง container ใหม่อยู่ท้าย · `finally` คืนสภาพ) |
| `scripts/fresh-up.sh` | TC-BOOT-1 (คำสั่งมาตรฐาน · พอร์ต 3430) |
| `scripts/make-gifs.mjs` | webm → GIF 10 fps · กว้าง 960 · ≤ 20 s (ยาวเกิน = เร่งความเร็ว) · ≤ 3 MB (ลดสี) |
| `scripts/check-gifs.mjs` · `scripts/make-report.mjs` | ตรวจ GIF (EC-7) · ตารางผลรายข้อ |
