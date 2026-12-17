# คำตอบของ AI · ระยะ A (BloodCount)

ผลงานของแต่ละขั้นคือไฟล์ใน `hw/docs/` · ไฟล์นี้เก็บสรุปที่ AI ตอบกลับและการตรวจที่ AI รันเอง

| ขั้น | ไฟล์ | สรุป |
|---|---|---|
| A1 | `docs/USER-STORIES.md` | 23 เรื่อง (Must 16 · Should 6 · Could 1) · 3 บทบาท · อ้างบทพูดพร้อมเลขบรรทัด · นอกขอบเขต 2 เรื่อง |
| A2 | `docs/REQUIREMENTS.md` | FR 22 ข้อ · BR 16 ข้อพร้อมค่าขอบ 3 จุด · NFR 12 ข้อ · ตาราง US → Requirement |
| A3 | `docs/DESIGN.md` | Mermaid 4 ภาพ · API `POST /v1/detect` · NGINX config · Outbox/Dispatcher G3–G6 · ข้อกำหนดเว็บ 5 ส่วน · โครงโค้ด |
| A4 | `docs/TEST-DATA.md` · `docs/BUGS-SECRET.md` | ค่าขอบ R1–R4 28 แถว · กติกากลาง · รายงาน · ORDER 10 แรก · 3 บั๊ก (R1 · R3 · G3) |

## การตรวจที่รัน

1. ORDER และ SEED (Node.js `crypto`, nonce `ycbr98tlbhlf`, ids จาก `manifest.csv` ของ zip ชุดวัดผลลับ 36 รายการ)
   - SEED = 1785110214
   - ORDER[0:10] = 477e00e1 98c6dfe7 bf06609b 47ec7949 3f8f62d8 4a75b2f9 28512ff7 32ef167a 47c19a32 c173a7fd
2. จำนวนรายการน้อยที่สุดที่ให้อัตราปกติ 69.9 · 70.0 · 70.1 ด้วยสูตร `floor((2000·ok + d) / (2d))`: 51/73 · 7/10 · 47/67
3. นับ code point ของเหตุผลแก้ผล: `blurry-09` 9 · `blurry-010` 10 · `blurry-0011` 11 · `ภาพเบลอมาก` 10 · `"  abcdefghi  "` 9 (พบว่าค่าภาษาไทยที่ร่างไว้แรกนับผิด จึงแก้)
4. rules engine เทียบตารางค่าขอบ 25 กรณี: `BUG_MODE=0` ผ่านทั้งหมด · `BUG_MODE=1` ผิดเฉพาะ `r11_w2_p1` (WARN→ALERT) และ `r5_w1_p1` (WARN→ALERT) ตามที่ออกแบบ (บั๊กที่ 3 อยู่ที่ G3)
