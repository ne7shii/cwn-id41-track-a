# PROMPTS

พรอมต์ทุกขั้นที่ใช้จริง (เรียงตามรหัสขั้น A1 → E3)

เครื่องมือ: Claude Code (Claude Opus 5.5) · ทำงานใน repository นี้ · ไฟล์อ้างอิงที่ให้ AI อ่าน: `05_Final_Homework/README.md` (โจทย์กลาง) · `05_Final_Homework/problems/09_bloodcount.md` (ไฟล์โจทย์) · `05_Final_Homework/example/A_sitefleet/docs/` (รูปแบบเอกสารตัวอย่าง)

## ระยะ A · Requirement และ Design (2026-12-18)

### A0 · พรอมต์เริ่มระยะ

```text
start phase a
```

(ต่อจากแผนที่ตกลงไว้ก่อนหน้า: ทำ Phase A ของ BloodCount ก่อน แล้ว InvoiceFlow · ตรวจทุกค่าขอบกับไฟล์โจทย์ · ใช้ example/A_sitefleet/docs เป็นแม่แบบรูปแบบ · เก็บพรอมต์ใน hw/PROMPTS.md)

### A1 · User Story

```text
อ่านบทสัมภาษณ์ลูกค้าหัวข้อ 1.1 ของ problems/09_bloodcount.md แล้วเขียน hw/docs/USER-STORIES.md
- อย่างน้อย 15 เรื่อง (ตั้งเป้า 18+) ทุกเรื่องมี Must / Should / Could
- ผู้ใช้ในเรื่องต้องเป็น 1 ใน 3 บทบาทของโจทย์เท่านั้น: ผู้ส่งงาน · ผู้ตรวจทาน · ผู้ดูแลระบบ
- ทุกเรื่องอ้างบทพูดจริงพร้อมเลขบรรทัดของไฟล์โจทย์ และมีเกณฑ์ยอมรับที่เป็นตัวเลขตรงกับโจทย์
- ระบุสิ่งที่อยู่นอกขอบเขตตามบทสัมภาษณ์
```

### A2 · Requirement

```text
เขียน hw/docs/REQUIREMENTS.md จาก USER-STORIES.md โจทย์กลาง และไฟล์โจทย์
- FR ครอบคลุมเว็บ · Outbox · Dispatcher · mock · NGINX · สคริปต์เทรน/serve/eval/loadgen
- BR ครบ 16 ข้อ: G1–G12 และ R1–R4 · กติกาที่มีตัวเลขทุกข้อมีค่าขอบ 3 จุด (ต่ำกว่า · เท่ากับ · สูงกว่า) ตรงกับตารางค่าขอบของโจทย์
- NFR ≥ 6 ข้อ มี SLO (p95 ≤ 500 ms · error < 1%) และเกณฑ์คุณภาพ (status_agreement ≥ 70.0 · ดีกว่า Baseline ≥ 5.0) ตัวเลขเดียวกับไฟล์โจทย์
- ตาราง User Story → Requirement ที่ทุกเรื่อง Must มี Requirement ≥ 1 ข้อ
- คำนวณตัวอย่างค่าขอบของ G9/G10 ด้วยสคริปต์ ไม่คิดในหัว
```

### A3 · Design

```text
เขียน hw/docs/DESIGN.md
- Mermaid 4 ภาพ (Architecture · ER · Sequence · State) ที่ GitHub แสดงผลได้ (ทดสอบ parse ก่อน commit)
- API contract Dispatcher ↔ NGINX ↔ upstream: request/response/error · header X-Request-Id · X-Upstream · NGINX config รูปแบบล็อก hw ของ hw-41a-ycbr98 โดยไม่มี key จริง
- การออกแบบ Outbox / Dispatcher ของ G3 · G4 · G5 · G6 แบบที่ลงมือเขียนโค้ดได้ (SQL · การล็อก · ลำดับ data-seq · การลองซ้ำ)
- ข้อกำหนดของเว็บเพื่อการตรวจครบ 5 ส่วน (การเปิดระบบ · บัญชี · mock + test API · data-testid · V1–V17)
- fail2 ต้องทำงานถูกแม้คำขอลองซ้ำไปตก mock คนละตัว
```

### A4 · Test Data และ BUG_MODE

```text
เขียน hw/docs/TEST-DATA.md: ข้อมูลของค่าขอบทุกจุดของ R1–R4 · G7 · ค่าตั้งต้นของ mock และกติกากลาง G1–G12 (รวมชุดข้อมูลรายงานที่ได้ 69.9 · 70.0 · 70.1)
ใส่ ORDER 10 รายการแรกของชุดวัดผลลับ (คำนวณจาก manifest.csv บนเครื่องเรา) และ SEED
เขียน hw/docs/BUGS-SECRET.md: BUG_MODE=1 ทำให้ผิด 3 กติกาที่ค่าขอบ (R1 เส้น wbc 3 · R3 เส้น rbc 5 · G3 เส้น 5)
ตรวจด้วยสคริปต์ว่า BUG_MODE=0 ผ่านตารางค่าขอบทั้งหมด และ BUG_MODE=1 ผิดเฉพาะจุดที่ตั้งใจ
```
