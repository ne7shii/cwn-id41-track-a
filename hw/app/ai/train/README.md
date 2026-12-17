# เทรน BloodCount

ใช้ Python 3.10 ขึ้นไปบน Linux และติดตั้ง PyTorch กับ torchvision ที่ตรงกับ CUDA ของเครื่องก่อน รันคำสั่งจากโฟลเดอร์ `app/`

## ตรวจบน CPU

```sh
python3 -m pip install -r ai/requirements-train.txt
python3 ai/train/train.py --smoke
```

ครั้งแรกจะโหลดน้ำหนัก COCO `yolo11s.pt` และตรวจ SHA-256 จากนั้นเทรน 1 epoch บนภาพสังเคราะห์ 8 ภาพและตรวจด้วยภาพแยก 2 ภาพ ผลอยู่ที่ `~/hw/smoke/train/` ไม่มี baseline เพราะยังไม่ถึง epoch 3

## รันบนเครื่องเช่า

เปิด recorder ก่อนเริ่มงาน ตั้ง `ROBOFLOW_API_KEY` ผ่าน environment ในช่วง setup และวาง manifest ที่ `~/hw/hidden_eval/manifest.csv` หรือระบุ `--manifest` ทั้งตอนเตรียมและตอนเทรน

```sh
echo setup > ~/hw/PHASE
python3 -m pip install -r ai/requirements-train.txt
python3 ai/train/train.py --prepare-only
unset ROBOFLOW_API_KEY
```

ตัวดาวน์โหลดขอเฉพาะช่วงไบต์ของข้อมูลที่อนุญาตใน ZIP ถ้าเซิร์ฟเวอร์ไม่รองรับ HTTP Range ให้ใช้ `--data-dir` ชี้ไปยังโฟลเดอร์ BCCD v2 รูปแบบ YOLO ที่เตรียมไว้ มี `data.yaml`, `train/{images,labels}` และ `valid/{images,labels}` ค่าเริ่มต้นคือ `~/hw/data/bccd-ouzjz-2/` ชื่อไฟล์ภาพตัดเฉพาะนามสกุลท้ายสุดเป็น `id` ใน `split.json`

เริ่มระบบจับภาพ dashboard ให้ตรงช่วง train แล้วรัน

```sh
echo train > ~/hw/PHASE
python3 ai/train/train.py --device 0 --epochs 100 --batch 16 --imgsz 640
```

สคริปต์ตรวจข้อมูลซ้ำก่อนเทรน ใช้ GPU หนึ่งใบ และหยุดตามเวลาที่เหลือโดยเผื่อเวลาประเมินรอบสุดท้าย มีเพดานบังคับ 54 นาที 45 วินาที หากจบไม่ถึง 10 epoch จะรายงานความล้มเหลว เมื่อทำงานสำเร็จให้เปลี่ยน PHASE ตามขั้นตอนงานถัดไปทันที สคริปต์ไม่แก้ PHASE เอง

ผลอยู่ที่ `~/hw/results/train/` โดย `val_metric` คือ mAP50 และ `weights/best.pt` เลือกจาก mAP50–95 บน validation ทั้ง 73 ภาพ ส่วน `weights/baseline.pt` คัดลอกจาก checkpoint ตอนจบ epoch 3 ในการเทรนครั้งเดียวกัน

การเทรนเรียก `pick_conf.py` อัตโนมัติ ใช้ผลจาก best.pt บน validation เลือกค่า 0.10 ถึง 0.90 ทีละ 0.01 ที่ให้สถานะตรงมากที่สุด ถ้าเสมอเลือกค่าที่มีผลรวมความคลาดเคลื่อนสัมบูรณ์ของจำนวนแต่ละคลาสน้อยที่สุด แล้วเลือก threshold ต่ำกว่า ทั้งสองโมเดลใช้ `conf_threshold` และ `image_size` เดียวกันจาก `train-config.json` ตรวจซ้ำได้ด้วย `python3 ai/train/pick_conf.py --device 0` ก่อนเริ่ม eval
