## 2026-12-18 08:42 · D05@yolo1
- TC-BOOT-1 วัดแล้ว (fresh-up.sh → test/evidence/run/boot.json · health 2.5 s หลังคำสั่งจบ) · ชุด bcd ขึ้นที่ 3431
- โครง Playwright (config · fixture อัดวิดีโอหลังเตรียมข้อมูล · Checker ตารางผล · make-gifs mpdecimate 64 สี) smoke 5/5 ผ่าน
- กำลังเขียน spec ที่เหลือ (G1–G12 · ระบบ · หนัก · GPU)
## 2026-12-18 09:05 · D05@yolo1
- spec ครบ 100 TC (ชื่อ test ตรงรหัสในแผน 100/100) · debug run: 95 ผ่าน · TC-G11-2 สคริปต์ผิด (regex CSV) แก้แล้ว · TC-GPU-1…4 รอตรวจ-GPU (ไม่มี RESULTS_DIR)
- กำลังรันรอบเก็บผลหลัก (retry 0 + GIF) แล้วจะรันรอบความเสถียร EC-8 (retry 1) ต่อ
## 2026-12-18 09:35 · D05@yolo1 · เสร็จ
- รอบหลัก 96/100 ผ่าน (โหมดจำลอง 96/96) · TC-GPU-1…4 รอตรวจ-GPU · GIF 100/100 รวม 34.13 MB · EC-8 รอบที่ 2 ตรงกัน 100 % ผ่านเฉพาะ retry 0 ข้อ
- เขียน test/TEST-REPORT.md · ผลดิบ test/evidence/run/ · ปิดระบบ down -v · ลบ .tmp-D05 แล้ว
