# BloodCount

## เปิดระบบจำลอง

ใช้ Docker Engine และ Docker Compose จากโฟลเดอร์ที่มี `docker-compose.yml` เมื่อรวมโค้ดเว็บและตัวจำลองแล้ว ให้สร้าง `.env` ครั้งแรกและเปิดระบบ

```sh
cp .env.example .env
docker compose up -d --build
docker compose ps
curl -fsS http://127.0.0.1:3430/api/health
```

เมื่อพร้อมใช้งาน API จะตอบ `{"status":"ok"}` เปิดเว็บที่ http://127.0.0.1:3430 และดูบันทึกคำขอที่ `logs/nginx_access.log` หากเริ่มระบบไม่สำเร็จให้ตรวจ `docker compose logs web db nginx`

- เว็บ Next.js ใช้ Node 22 รอ PostgreSQL 16 ผ่าน healthcheck แล้วเริ่มด้วย `npm start` ขั้นตอนเริ่มเว็บต้องเรียก migration และ seed ก่อนเปิด Dispatcher ใน process เดียวกัน
- PostgreSQL เก็บ Outbox ใน volume `pgdata` ใช้ `docker compose down` เพื่อหยุดระบบโดยเก็บข้อมูลไว้
- NGINX รับคำขอจากเว็บที่ `http://nginx:8080` และส่งต่อไปยัง `mock-ai-0:8101` กับ `mock-ai-1:8201` ภายในเครือข่าย Compose

## ตั้งค่า

ค่าทดสอบใน `.env.example` และรหัสฐานข้อมูลใน Compose ใช้สำหรับเครื่องทดสอบเท่านั้น ห้าม commit `.env` หรือ key จริง ตั้ง `SESSION_SECRET` หากต้องการให้เซสชันใช้กุญแจเดิมหลังรีสตาร์ต

ก่อนใช้ GPU ให้เตรียมบัญชีในฐานข้อมูลเดิม ตั้ง `AI_MODE=gpu`, `AI_BASE_URL` และ `AI_API_KEY` ใน `.env` ปิด API ทดสอบด้วย `ENABLE_TEST_API=0` แล้วรัน `docker compose up -d` อีกครั้ง
