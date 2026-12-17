# คำตอบของ AI · ระยะ C (BloodCount)

| ขั้น | ไฟล์ | สรุป |
|---|---|---|
| C1 | `results/deploy/E2E.md` · `evidence/gif/gpu-e2e.gif` | 10/10 รายการ OK/WARN · request_id พบใน nginx_access.log 10/10 · upstream ทั้ง GPU0 (81xx) และ GPU1 (82xx) |
| C2 | `results/quality/baseline_predictions.jsonl` · `predictions.jsonl` | 36/36 ทั้ง 2 โมเดล · error 0 |
| C3 | `results/serving/*` · `evidence/gif/gpu-load.gif` | ความจุ c1 16 · c2 16 · c3 48 · error 0 ทุกระดับ |
| C4 | `failover_timeline.json` · `evidence/gif/gpu-failover.gif` | รอบ 2 PASS (error 0/0/0 · N_f 24) · รอบ 1 FAIL 4 error เพราะ `proxy_next_upstream_tries 3` → แก้เป็น 0 |
| C5 | `results/serving/SERVING.md` | c2÷c1 1.00 · c3÷c2 3.00 · คอขวด c1/c2 = process เดียว (GPU 20–23 %) · c3 = GPU (96–98 %) |
