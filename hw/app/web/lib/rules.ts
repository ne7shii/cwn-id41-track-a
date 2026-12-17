// R1–R4 · G7 · BUG_MODE — ไฟล์เดียวที่อ่าน BUG_MODE (DESIGN §8 · BUGS-SECRET)
// ใช้เฉพาะ syntax ที่ลบชนิดได้ (รันด้วย node --experimental-strip-types ได้)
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

// ---- ส่วนเสริมสำหรับโมดูลอื่น (ไม่อ่าน BUG_MODE เพิ่ม) ----

/** สถานะผลตรวจ (G7: INVALID > ALERT > WARN > OK) */
export type Status = S;
/** สถานะสุดท้ายของรายการ รวม ERROR (G5) ซึ่งไม่ได้มาจาก rules engine */
export type FinalStatus = S | "ERROR";
export type Counts = { rbc: number; wbc: number; plt: number };

/** ลำดับจากต่ำไปสูง (ใช้เป็นตัวเลือก override-status ได้) */
export const STATUSES: readonly S[] = ["OK", "WARN", "ALERT", "INVALID"];
export const STATUS_RANK = RANK;

/** G7: คืนสถานะที่สูงกว่า · รับหลายค่าได้ · ไม่มีค่า → OK */
export function maxStatus(...xs: S[]): S {
  return xs.reduce<S>((a, b) => max(a, b), "OK");
}

export function isStatus(x: unknown): x is S {
  return typeof x === "string" && Object.prototype.hasOwnProperty.call(RANK, x);
}
