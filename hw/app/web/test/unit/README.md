# Unit tests · B04 (rules · answer · report)

ไม่ต้องติดตั้งแพ็กเกจเพิ่ม (Node ≥ 22.18 ถอดชนิด TypeScript เองได้ · Node 22 รุ่นก่อนหน้าเติม `--experimental-strip-types`)

```bash
cd web
node --test test/unit/*.test.mjs              # BUG_MODE=0 → ผ่านทุกข้อ
BUG_MODE=1 node --test test/unit/*.test.mjs   # ผิดเฉพาะ r11_w2_p1 (TD-R1-2 · TD-MOCK-2) และ r5_w1_p1 (TD-R3-2)
```

- `rules.test.mjs` — TEST-DATA §2 ทุกแถว (raw.boxes แบบ mock + กรอบหลอก → `countAnswer` → `statusOf`) · G7
- `answer.test.mjs` — TD-ANS-1 · ขอบ `conf` = `conf_threshold` · ยึดชื่อคลาส
- `report.test.mjs` — TEST-DATA §3.1 (G9 · G10 · G11) · สูตร `floor((2000·ok + d) / (2d))` · วัน Asia/Bangkok
- `bugmode.test.mjs` — รัน rules.ts ในโปรเซสลูกทั้ง `BUG_MODE=0/1` (ผ่านทั้งสองโหมด) · `URGENT_MAX` 5/6 · BUG_MODE อ่านที่ `lib/rules.ts` ไฟล์เดียว
- ไฟล์ทดสอบเป็น `.mjs` เพื่อไม่ให้ `tsc`/`next build` ตรวจ (tsconfig ไม่อนุญาต import ที่ลงท้าย `.ts`)
