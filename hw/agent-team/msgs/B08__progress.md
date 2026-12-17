อ่าน board, compose, problem §2–3 และ schema แล้ว กำลังเตรียมสภาพแวดล้อม CPU เฉพาะ .tmp-B08 และแยก smoke จากผล GPU จริง (เครื่องนี้ไม่มี ROBOFLOW_API_KEY)
เขียน bccd.py แล้ว ตรวจจำนวนและ sha256 ตาม manifest, ดึงเฉพาะ ZIP ranges ของ train/valid, สร้าง data.yaml, DATA-CARD และ split.json กำลังทำ callback กับ pick_conf.py
ผ่าน CPU smoke (1 epoch 8 ภาพฝึก 2 val) และทดสอบเพิ่ม 10 epochs บนภาพสังเคราะห์ ตรวจ hash baseline ตรงจบ epoch 3, CSV 20 steps / 10 แถว val, ZIP จำลอง 255/73 ไม่ร้องขอ test และปฏิเสธ manifest ซ้ำทั้งสอง split แล้ว
ตรวจซ้ำคำสั่ง train.py --smoke กับ pick_conf.py ผ่าน, ตรวจ guard เวลาหยุดและ epochs < 10 แล้ว ลบ .tmp-B08 และปิดงานทดสอบครบ เหลือการดาวน์โหลด Roboflow จริงและ GPU ซึ่งไม่มีในเครื่องนี้
