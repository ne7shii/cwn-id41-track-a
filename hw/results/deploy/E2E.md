# C1 · E2E ผ่านเว็บบนเครื่องเรา → tunnel → NGINX บน Vast.ai (แบบที่ 3)

- เวลา: 2026-12-17 ~21:53Z (phase `serve`) · instance `66490080` · tag `hw-41a-ycbr98`
- เว็บ: `docker compose` บนเครื่องเรา `AI_MODE=gpu` · `AI_BASE_URL=http://host.docker.internal:18080` (ssh tunnel 18080 → NGINX :8080 บนเครื่องเช่า) · `build-stamp` = `hw-41a-ycbr98 · gpu · ad50b21 · 2026-12-17T21:53:40Z · vast:66490080`
- ขั้นตอน: staff1 อัปโหลด 10 รายการแรกของ `ORDER` (nonce `ycbr98tlbhlf`) ที่ `/submit` ในครั้งเดียว → `/results` ครบ 10 สถานะ → admin1 เปิด `/telemetry` · วิดีโอ `evidence/gif/gpu-e2e.gif`
- NGINX: ระบบแบบที่ 3 = 2 กลุ่ม GPU × 4 process (`8101–8104` บน GPU0 · `8201–8204` บน GPU1) · `least_conn`

| # | id (ORDER) | สถานะ | x_upstream | request_id | ครั้งที่ส่ง | พบใน nginx_access.log (status · upstream) |
|---|---|---|---|---|---|---|
| 1 | `477e00e1` | OK | `127.0.0.1:8104` | `4771761fdea8159fb345afe9c9eff859` | 1 | ✅ 200 · 127.0.0.1:8104 |
| 2 | `98c6dfe7` | OK | `127.0.0.1:8102` | `2b6d30abe8a06cc289390c1243cb118a` | 1 | ✅ 200 · 127.0.0.1:8102 |
| 3 | `bf06609b` | OK | `127.0.0.1:8204` | `5c0a9684e8078755deccc2934b8984f9` | 1 | ✅ 200 · 127.0.0.1:8204 |
| 4 | `47ec7949` | WARN | `127.0.0.1:8201` | `5e794f4bd23a7812cfe147818fcf2af2` | 1 | ✅ 200 · 127.0.0.1:8201 |
| 5 | `3f8f62d8` | OK | `127.0.0.1:8103` | `264f387b61c6a0d25bb9a4726d1044e6` | 1 | ✅ 200 · 127.0.0.1:8103 |
| 6 | `4a75b2f9` | OK | `127.0.0.1:8202` | `48b867824f9b88caa5431d091806c7dc` | 1 | ✅ 200 · 127.0.0.1:8202 |
| 7 | `28512ff7` | OK | `127.0.0.1:8101` | `16d6d2e1945c12cce141291d06f7d5ac` | 1 | ✅ 200 · 127.0.0.1:8101 |
| 8 | `32ef167a` | OK | `127.0.0.1:8204` | `7c2608cb35e863b7a48bbf4827d5ff79` | 1 | ✅ 200 · 127.0.0.1:8204 |
| 9 | `47c19a32` | OK | `127.0.0.1:8203` | `0885aa0480cd258e6a2ab5d8b965f3e6` | 1 | ✅ 200 · 127.0.0.1:8203 |
| 10 | `c173a7fd` | WARN | `127.0.0.1:8101` | `02055acd18c800ecb29cb5b4983acfeb` | 1 | ✅ 200 · 127.0.0.1:8101 |

สรุป: พบ `request_id` ใน `results/serving/nginx_access.log` **10/10** · upstream ครอบคลุมกลุ่ม GPU GPU0 (81xx), GPU1 (82xx) · ไม่มีการลองซ้ำ (ครั้งที่ส่ง = 1 ทุกรายการ)

ตรวจซ้ำ: `grep -c '^<request_id>|' results/serving/nginx_access.log` ต่อรายการ (รูปแบบ log `hw`: request_id|เวลา|upstream|upstream_time|request_time|status|method|uri|tag)
