# C5 · สรุปผล Serving (แทร็ก A · #9 BloodCount · `hw-41a-ycbr98`)

เครื่อง: Vast.ai instance `66490080` · 2 × RTX 3090 (24 GB) · โมเดล YOLO11s ที่เทรนแล้ว (`best.pt`) · imgsz 640 · conf 0.46
เกณฑ์ SLO (จาก `summary.json`): p95 ≤ 500 ms และ error < 1 % · warm-up 10 s + วัด 60 s ต่อระดับ · percentile แบบ nearest-rank · ระดับผู้ใช้ 1, 2, 4, 8, 16, 32, 48, 64, 96, … · หยุดเมื่อพลาด 2 ระดับติดกัน

## ค่าที่ตั้งจริง

| แบบ | process | `MAX_BATCH` | รอรวม batch | NGINX | `max_fails` / `fail_timeout` | `proxy_next_upstream_tries` |
|---|---|---|---|---|---|---|
| c1 | 1 (GPU0 · พอร์ต 8101) | 1 | 5 ms (ไม่มีผลเมื่อ batch = 1) | `nginx_c1.conf` · `least_conn` · 1 upstream | 1 / 10s | 0 |
| c2 | 1 (GPU0 · พอร์ต 8101) | 32 | 5 ms | `nginx_c2.conf` · `least_conn` · 1 upstream | 1 / 10s | 0 |
| c3 | 8 = 2 GPU × 4 (`8101–8104` · `8201–8204`) | 32 | 5 ms | `nginx.conf` (= `nginx_gpu.conf`) · `least_conn` · 8 upstream | 1 / 10s | 0 |

`max-num-seqs` ไม่ใช้ในแทร็ก A (เป็นค่าของ vLLM แทร็ก B) · ตอนวัด c1/c2/c3 ไฟล์ conf ตั้ง `proxy_next_upstream_tries 3` · เปลี่ยนเป็น `0` ก่อน failover รอบที่ 2 (ดูหัวข้อ Failover) · ระหว่างวัดโหลดไม่มี upstream ล้ม ค่านี้จึงไม่มีผลกับผล c1–c3

## ความจุ

| แบบ | ความจุ (ผู้ใช้พร้อมกันสูงสุดที่ผ่าน SLO) | throughput ที่ระดับความจุ | p50 / p95 ที่ระดับความจุ | ระดับแรกที่ไม่ผ่าน |
|---|---|---|---|---|
| c1 | **16** | 39.45 rps | 405 / 430 ms | 32: p95 852 ms |
| c2 | **16** | 58.63 rps | 271 / 287 ms | 32: p95 639 ms |
| c3 | **48** | 119.58 rps | 402 / 451 ms | 64: p95 589 ms |

- **c2 ÷ c1 = 16 ÷ 16 = 1.00** (ความจุเท่ากันเพราะความละเอียดของระดับ: c2 ที่ 32 ผู้ใช้ได้ p95 639 ms เกินเกณฑ์ · แต่ throughput ที่ระดับเดียวกันสูงขึ้น 58.63 ÷ 39.45 = 1.49 เท่า และ p95 ที่ 16 ผู้ใช้ลดจาก 430 เหลือ 287 ms)
- **c3 ÷ c2 = 48 ÷ 16 = 3.00** (throughput ที่ระดับความจุ 119.58 ÷ 58.63 = 2.04 เท่า)
- error เป็น 0 ทุกระดับของทั้ง 3 แบบ

## คอขวด

1. **c1 และ c2 ติดที่ process เดียว ไม่ใช่ GPU** — throughput ของ c1 นิ่งที่ประมาณ 39–40 rps ตั้งแต่ 2 ผู้ใช้ขึ้นไป (40.25 → 39.45 rps ที่ 16 ผู้ใช้) และ p50 โตตามจำนวนผู้ใช้เกือบเป็นเส้นตรง (49 → 100 → 203 → 405 ms ที่ 2/4/8/16) = คิวรอ process เดียว · heartbeat ช่วงเดียวกันบอกว่า GPU0 ใช้งานเฉลี่ยเพียง **20 %** (กำลังไฟ 123 W) · c2 ที่เปิด batch 32 ใช้ GPU0 เฉลี่ย **23 %** (สูงสุด 55 %) · งานส่วนที่ไม่ใช่ GPU ใน process (รับไฟล์ ถอดรหัส JPEG ย่อภาพ แปลงผลเป็น JSON) ทำทีละคำขอ batch จึงช่วยได้แค่ 1.49 เท่า
2. **c3 ติดที่ GPU** — ที่ 16 ผู้ใช้ขึ้นไป throughput นิ่งที่ 114–120 rps (114.42 → 116.60 → 119.58 → 120.28 rps ที่ 16/32/48/64) ขณะ heartbeat บอก GPU0 ใช้งานเฉลี่ย **98 %** และ GPU1 **96 %** (กำลังไฟ 186 / 187 W) · เพิ่ม process เป็น 4 ต่อ GPU แก้คอขวดข้อ 1 จนใช้ GPU เต็ม · ต้องเพิ่ม GPU หรือลดงานต่อภาพ (เช่น imgsz เล็กลง หรือ TensorRT/FP16 ตอน inference) จึงจะได้มากกว่านี้

ตัวเลข GPU มาจาก `evidence-live:evidence/live/heartbeat.jsonl` ค่าเฉลี่ยของ heartbeat ในช่วงเวลาที่ระบุ: c1 ช่วง n ≥ 2 (21:56:56–22:03:55Z · 81 แถว) · c2 ช่วง n ≥ 8 (22:07:41–22:12:20Z · 54 แถว) · c3 ช่วง n ≥ 16 (22:18:39–22:24:30Z · 68 แถว)

## Failover (C4)

- N_f = floor(48 × 0.5) = **24** ผู้ใช้ · 90 วินาที · หยุดกลุ่ม GPU1 (`8201–8204`) ที่วินาที 30 · เริ่มกลุ่มใหม่หลังวินาที 90
- **รอบที่ 2 (ผลที่ใช้): PASS** — error ช่วง [0,30) = 0 จาก 3402 คำขอ · [30,40) = 0 จาก 626 · [40,90) = 0 จาก 2896 (`summary.json` · `failover_timeline.json`) · heartbeat ช่วง 40–90 s: GPU1 ใช้งาน 0 % (22 W) GPU0 98 % = รับงานทั้งหมดไว้เอง
- รอบที่ 1 (22:25:40Z): FAIL — error [40,90) = 4 (HTTP 502 ที่วินาที 40.95 · 51.97 · 62.95 · 84.95) · `x_upstream` ของแต่ละคำขอแสดงว่าลอง 3 upstream แล้วทั้ง 3 ตัวอยู่ในกลุ่ม GPU1 ที่หยุดแล้ว (`proxy_next_upstream_tries 3` · `fail_timeout=10s` ทำให้ upstream ที่ตายกลับมาถูกเลือกใหม่ทุก 10 วินาที ตรงกับระยะห่างประมาณ 11 วินาทีของ error) · แก้เป็น `proxy_next_upstream_tries 0` (ลองได้ทุก upstream) แล้วรันใหม่ด้วย `--force` · ข้อมูลรอบที่ 1 ยังอยู่ใน `loadgen_raw.jsonl` (`run` = 1)

## ไฟล์

`loadgen_raw.jsonl` · `summary.json` · `failover_timeline.json` · `nginx_access.log` · `nginx_error.log` · `nginx.conf` · `nginx_c1.conf` · `nginx_c2.conf` · GIF: `evidence/gif/gpu-load.gif` (c3 ระหว่างวัด · `/telemetry`) · `evidence/gif/gpu-failover.gif` (`/telemetry` ช่วงประมาณวินาที 24–44 ของ failover รอบที่ 2)
