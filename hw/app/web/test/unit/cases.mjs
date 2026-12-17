// ข้อมูลทดสอบจาก ref/docs/TEST-DATA.md §2 (สถานะที่คาดเมื่อ BUG_MODE=0)
export const RULE_CASES = [
  ["TD-R1-1", "r11_w1_p1.jpg", "OK"],
  ["TD-R1-2", "r11_w2_p1.jpg", "WARN"],
  ["TD-R1-3", "r11_w3_p1.jpg", "ALERT"],
  ["TD-R1-4", "r11_w4_p1.jpg", "ALERT"],
  ["TD-R2-1", "r11_w1_p3.jpg", "OK"],
  ["TD-R2-2", "r11_w1_p4.jpg", "WARN"],
  ["TD-R2-3", "r11_w1_p5.jpg", "WARN"],
  ["TD-R3-1", "r4_w1_p1.jpg", "ALERT"],
  ["TD-R3-2", "r5_w1_p1.jpg", "WARN"],
  ["TD-R3-3", "r6_w1_p1.jpg", "WARN"],
  ["TD-R3-4", "r7_w1_p1.jpg", "WARN"],
  ["TD-R3-5", "r8_w1_p1.jpg", "OK"],
  ["TD-R3-6", "r9_w1_p1.jpg", "OK"],
  ["TD-R4-1", "r0_w0_p0.jpg", "INVALID"],
  ["TD-R4-2", "r0_w1_p0.jpg", "ALERT"],
  ["TD-R4-3", "r0_w1_p1.jpg", "ALERT"],
  ["TD-R4-4", "r37_w1_p1.jpg", "OK"],
  ["TD-R4-5", "r38_w1_p1.jpg", "OK"],
  ["TD-R4-6", "r39_w1_p1.jpg", "INVALID"],
  ["TD-PRI-1", "r39_w3_p0.jpg", "INVALID"],
  ["TD-PRI-2", "r6_w3_p1.jpg", "ALERT"],
  ["TD-PRI-3", "r6_w1_p4.jpg", "WARN"],
  ["TD-PRI-4", "r11_w3_p4.jpg", "ALERT"],
  ["TD-PRI-5", "r4_w30_p6.jpg", "ALERT"],
  ["TD-MOCK-1", "slide.jpg", "OK"],
  ["TD-MOCK-2", "r11_w2_p1_a.jpg", "WARN"],
  ["TD-MOCK-3", "r11_w1_p4.png", "WARN"],
];

// แถวที่ต้องผิด (และผิดเฉพาะแถวเหล่านี้) เมื่อ BUG_MODE=1 · ระบุด้วยรูปแบบ r<rbc>_w<wbc>_p<plt>
export const BUG_ROWS = { r11_w2_p1: "ALERT", r5_w1_p1: "ALERT" };

/** แปลงชื่อไฟล์เป็นจำนวน ตามกติกา mock (DESIGN §7.3) · ไม่ตรง → r12_w1_p1 */
export function countsFromName(name) {
  const stem = name.replace(/\.[^.]*$/, "");
  const m = /^r(\d+)_w(\d+)_p(\d+)/.exec(stem);
  if (!m) return { rbc: 12, wbc: 1, plt: 1, key: "r12_w1_p1" };
  return { rbc: +m[1], wbc: +m[2], plt: +m[3], key: m[0] };
}

/** กรอบแบบที่ mock สร้าง: conf 0.9 ตามจำนวน + กรอบหลอก conf 0.12 คลาสละ 1 */
export function mockBoxes({ rbc, wbc, plt }) {
  const boxes = [];
  const add = (cls, n) => {
    for (let i = 0; i < n; i++) boxes.push({ cls, conf: 0.9, xyxy: [i, i, i + 10, i + 10] });
    boxes.push({ cls, conf: 0.12, xyxy: [0, 0, 5, 5] });
  };
  add("RBC", rbc);
  add("WBC", wbc);
  add("Platelets", plt);
  return { boxes, conf_threshold: 0.25, imgsz: 640 };
}

export const libUrl = (name) => new URL(`../../lib/${name}.ts`, import.meta.url).href;
