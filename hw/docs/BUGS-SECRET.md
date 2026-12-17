# Secret Bugs (`BUG_MODE=1`) · BloodCount (โจทย์ 9 · แทร็ก A)

> [!CAUTION]
> เอกสารนี้ใช้กับขั้น D5 (Bug Hunt) และ V17 · ห้ามเปิดอ่านก่อนรันชุดทดสอบของ D5 เสร็จ · ห้ามมีคำใบ้ในหน้าเว็บ ล็อก หรือข้อความตอบกลับของ API

- `BUG_MODE=0` (ค่าใน `.env.example`) → ระบบถูกทุกกติกา
- `BUG_MODE=1` → ผิด **3 กติกา** ที่ **ค่าขอบ** จุดเดียวต่อกติกา ค่าอื่นยังถูก
- ค่า `BUG_MODE` อ่านในไฟล์เดียว `web/lib/rules.ts` เป็นค่าคงที่ `BUG = process.env.BUG_MODE === "1"` แล้วใช้กับค่าเส้นของกติกา (ไม่มี `if (BUG)` กระจายหลายที่)

## ตาราง 3 บั๊ก

| # | กติกา | ค่าในโค้ด | ถูก (`BUG_MODE=0`) | ผิด (`BUG_MODE=1`) | ค่าขอบที่ผิด | ค่ารอบข้างที่ยังถูก | Test Case ที่จับได้ · ชุดผู้สอน |
|---|---|---|---|---|---|---|---|
| BUG-1 | **R1** เส้น `wbc` = 3 | `WBC_ALERT_MIN = BUG ? 2 : 3` | `wbc` 2 → `WARN` | `wbc` ≥ 2 → `ALERT` | `r11_w2_p1` ได้ `ALERT` (ควรเป็น `WARN`) | `r11_w1_p1` → `OK` · `r11_w3_p1` → `ALERT` · `r11_w4_p1` → `ALERT` | TC-R1-2 · V2 |
| BUG-2 | **R3** เส้น `rbc` = 5 | `RBC_ALERT_BELOW = BUG ? 6 : 5` | `rbc` 5 → `WARN` | `rbc` < 6 → `ALERT` | `r5_w1_p1` ได้ `ALERT` (ควรเป็น `WARN`) | `r4_w1_p1` → `ALERT` · `r6_w1_p1` → `WARN` · `r7_w1_p1` → `WARN` · `r8_w1_p1` → `OK` | TC-R3-2 · V4 |
| BUG-3 | **G3** เส้น 5 รายการ | `URGENT_MAX = BUG ? 6 : 5` | ชุดด่วน 6 → ปฏิเสธ | ชุดด่วน 6 → รับ | ชุดด่วน 6 ภาพถูกรับและเข้าคิว 6 แถว | ด่วน 5 → รับ · ด่วน 7 → ปฏิเสธ | TC-G3-3 · V8 |

## รูปแบบในโค้ด (`web/lib/rules.ts`)

```ts
const BUG = process.env.BUG_MODE === "1";

export const WBC_WARN_EQ     = 2;
export const WBC_ALERT_MIN   = BUG ? 2 : 3;   // BUG-1
export const PLT_WARN_MIN    = 4;
export const RBC_WARN_MAX    = 7;
export const RBC_ALERT_BELOW = BUG ? 6 : 5;   // BUG-2
export const T_MAX           = 40;
export const URGENT_MAX      = BUG ? 6 : 5;   // BUG-3 (ใช้ใน POST /api/batches)

const RANK = { OK: 0, WARN: 1, ALERT: 2, INVALID: 3 } as const;
type S = keyof typeof RANK;
const max = (a: S, b: S): S => (RANK[b] > RANK[a] ? b : a);

export function statusOf(c: { rbc: number; wbc: number; plt: number }): S {
  const t = c.rbc + c.wbc + c.plt;
  if (t === 0 || t > T_MAX) return "INVALID";                    // R4
  let s: S = "OK";
  if (c.wbc >= WBC_ALERT_MIN) s = max(s, "ALERT");               // R1
  else if (c.wbc === WBC_WARN_EQ) s = max(s, "WARN");
  if (c.plt >= PLT_WARN_MIN) s = max(s, "WARN");                 // R2
  if (c.rbc < RBC_ALERT_BELOW) s = max(s, "ALERT");              // R3
  else if (c.rbc <= RBC_WARN_MAX) s = max(s, "WARN");
  return s;                                                      // G7 ด้วย max()
}
```

- ชุดวัดผล (`ai/eval`) ใช้สูตรเดียวกันแต่ไม่อ่าน `BUG_MODE` (ค่าคงที่ของ `BUG_MODE=0` เสมอ) เพื่อไม่ให้ตัวชี้วัดบน GPU เพี้ยน
- `BUG-1` ไม่กระทบ `r6_w3_p1` (ยัง `ALERT`) · `BUG-2` ไม่กระทบ TC-R4-2 `r0_w1_p0` (ยัง `ALERT`) · จึงผิดที่ค่าขอบจุดเดียวต่อกติกาตามที่ออกแบบ

## การตรวจว่าใช้ได้ (V17 · D5)

1. `BUG_MODE=0`: ชุดทดสอบ D4 ผ่านทุกข้อ
2. `BUG_MODE=1` (`docker compose up -d --build` หลังแก้ `.env`): ต้องไม่ผ่านอย่างน้อย TC-R1-2 · TC-R3-2 · TC-G3-3 → ชุดผู้สอนไม่ผ่าน V2 · V4 · V8 = 3 กติกา
3. D5 สรุปใน `test/BUG-HUNT.md` ว่าจับได้กี่ข้อจาก 3 โดยรันก่อนเปิดอ่านไฟล์นี้
