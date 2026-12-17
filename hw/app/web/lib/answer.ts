// นับ answer จาก raw.boxes (DESIGN §5.3 · problem §4)
// - นับเฉพาะกรอบที่ conf >= conf_threshold (ค่าเริ่ม 0.25)
// - ยึดชื่อคลาส: RBC → rbc · WBC → wbc · Platelets → plt (ไม่ยึดเลขคลาส)
// - ไม่ใช้ answer ที่ upstream ส่งมา

export type Box = { cls: string; conf: number; xyxy?: number[] };
export type Raw = { boxes: Box[]; conf_threshold?: number; imgsz?: number };
export type Answer = { rbc: number; wbc: number; plt: number };

export const DEFAULT_CONF_THRESHOLD = 0.25;

const CLASS_KEY: Record<string, keyof Answer> = {
  rbc: "rbc",
  wbc: "wbc",
  platelets: "plt",
  platelet: "plt",
  plt: "plt",
};

/** ชื่อคลาส → ช่องของ answer (ไม่สนตัวพิมพ์เล็กใหญ่) · ไม่รู้จัก → null */
export function classKey(cls: unknown): keyof Answer | null {
  if (typeof cls !== "string") return null;
  return CLASS_KEY[cls.trim().toLowerCase()] ?? null;
}

/**
 * คำนวณ answer จาก raw · threshold ใช้ค่าที่ส่งมาเอง > raw.conf_threshold > 0.25
 * raw ผิดรูปแบบ (ไม่มี boxes เป็น array) → throw Error
 */
export function countAnswer(raw: unknown, threshold?: number): Answer {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as Raw).boxes)) {
    throw new Error("invalid raw: boxes must be an array");
  }
  const r = raw as Raw;
  const th =
    typeof threshold === "number" && Number.isFinite(threshold)
      ? threshold
      : typeof r.conf_threshold === "number" && Number.isFinite(r.conf_threshold)
        ? r.conf_threshold
        : DEFAULT_CONF_THRESHOLD;
  const out: Answer = { rbc: 0, wbc: 0, plt: 0 };
  for (const b of r.boxes) {
    if (!b || typeof b !== "object") continue;
    const k = classKey(b.cls);
    if (k === null) continue;
    const conf = Number(b.conf);
    if (!Number.isFinite(conf) || conf < th) continue;
    out[k] += 1;
  }
  return out;
}

/** เหมือน countAnswer แต่คืน null แทนการ throw */
export function tryCountAnswer(raw: unknown, threshold?: number): Answer | null {
  try {
    return countAnswer(raw, threshold);
  } catch {
    return null;
  }
}
