# ค่าใช้จ่าย GPU · แทร็ก A (`hw-41a-ycbr98`)

ที่มา: `evidence-live:evidence/live/vast_billing.csv` (Billing → Transaction History → Export CSV · export ประมาณ 23:45Z วันที่ 2026-12-17 คือหลังลบเครื่อง 1 ชั่วโมงขึ้นไป) · แถวของ instance `66490080` ทั้งหมด

| รายการ | จำนวน | อัตรา | ยอด (USD) |
|---|---|---|---|
| GPU (2 × RTX 3090) | 1.213 ชม. | $0.3200/ชม. | 0.388 |
| Disk (storage 40 GB) | 1.217 ชม. | $0.0481/ชม. | 0.059 |
| รับส่งข้อมูล (download) | 0.461 GB | $0.016/GB | 0.007 |
| **รวม** | | | **0.454** |

ยอดในหน้า Billing (Transaction History · instance 66490080): −$0.45 · รวมกับ Credit Usage ของหน้าเดียวกัน (Instance $0.46 ปัดแสดง) ตรงกัน

## ตรวจกับ heartbeat (คำเตือน K12 ถ้าต่างเกิน 20 %)

- เช่า 21:22:03Z → ลบ 22:34Z (`instances_empty.txt`) · heartbeat แรก 21:26:24Z · heartbeat สุดท้าย 22:33:43Z = 1.122 ชม.
- ราคารวมต่อชั่วโมงตอนเช่า (`dph_total` ใน `vast_instance_start.json`) $0.368 → 1.122 × 0.368 = **$0.413** · ต่างจากบิล $0.454 = 9.0 % (ต่ำกว่า 20 %) · ส่วนต่างมาจากช่วงก่อน heartbeat แรก (ติดตั้งเครื่อง ~4 นาที) และค่ารับส่งข้อมูลที่ไม่อยู่ใน `dph_total`

งบที่ตั้งไว้ $5.00 · ใช้ไป $0.454 (9.1 %) · ไม่มี instance หรือ volume เหลือ (`instances_empty.txt`)
