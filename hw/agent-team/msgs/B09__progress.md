อ่าน board, docker-compose.yml, DESIGN §5 และ mock แล้ว กำลังทำ FastAPI แยกคิว trained/baseline และชุด process + NGINX สำหรับ c1–c3 ในเครื่องที่ไม่มี GPU
สร้าง FastAPI, run_group.sh และ config NGINX ทั้งสามแบบแล้ว กำลังทดสอบด้วย YOLO11s checkpoint ชั่วคราวบน CPU และ NGINX 1.27
ผ่าน API บน CPU ด้วย YOLO11s 8.3.228 และ checkpoint ทดสอบ, nginx -t ทั้งสามแบบ, 401, 500 ไม่ retry, ตรวจ 8 upstream และการ kill กลุ่มแล้ว กำลังตรวจซ้ำหลังปรับ max_det
B09 เสร็จครบ 6 ไฟล์ ผ่าน CPU smoke test, c1/c2 batching, setsid/PGID และ NGINX retry เมื่อ upstream ปิด หยุด process/container และลบ .tmp-B09 แล้ว ยังไม่ได้ทดสอบ CUDA จริง
