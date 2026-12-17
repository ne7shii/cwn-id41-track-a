# Design · BloodCount (โจทย์ 9 · แทร็ก A)

**ป้ายเครื่อง:** `hw-41a-ycbr98` · **อ้างอิง:** [REQUIREMENTS.md](REQUIREMENTS.md) · [USER-STORIES.md](USER-STORIES.md)

หลักการออกแบบ
- **2 ฝั่ง คุยกันด้วย HTTP ตรง ไม่มีโบรกเกอร์:** เครื่องเรา (เว็บ · PostgreSQL · Dispatcher) เรียกเครื่องที่เช่า (NGINX · โมเดล) ทางเดียว เครื่องที่เช่าไม่เรียกกลับ
- **PostgreSQL เป็นทั้งที่เก็บข้อมูลและคิว (Outbox):** รายการที่รับแล้วอยู่ในตาราง `items` ทันทีใน transaction เดียวกับการตรวจ จึงไม่มีภาพที่ "รับแล้วแต่หาย"
- **กติกาคิดที่เว็บที่เดียว:** ฝั่งโมเดลส่งกลับเฉพาะกรอบ (`raw.boxes`) · เว็บนับ `answer` และคิดสถานะด้วย rules engine ชุดเดียวทั้งโหมดจำลองและโหมด GPU
- **สลับโหมดด้วย `.env` อย่างเดียว:** `AI_MODE` · `AI_BASE_URL` · `AI_API_KEY` · โค้ดไม่เปลี่ยน

---

## 1. Architecture (Mermaid 1/4)

```mermaid
flowchart LR
    subgraph PC["เครื่องเรา · docker compose"]
        B["เบราว์เซอร์<br/>staff · reviewer · admin"]
        W["web · Next.js :3430<br/>หน้าเว็บ + API + rules engine"]
        D["Dispatcher<br/>loop ใน process ของ web"]
        DB[("db · PostgreSQL 16<br/>users · items = Outbox · overrides")]
        MN["nginx :8080<br/>โหมดจำลอง"]
        M0["mock-ai-0 :8101"]
        M1["mock-ai-1 :8201"]
    end
    subgraph VAST["เครื่องที่เช่า Vast.ai · 1 โหนด × 2 GPU"]
        GN["NGINX :8080<br/>API key · least_conn · failover<br/>X-Request-Id · X-Upstream"]
        subgraph G0["GPU 0 · CUDA_VISIBLE_DEVICES=0"]
            A1["FastAPI :8101"]
            A2["FastAPI :8102"]
            A3["FastAPI :8103"]
            A4["FastAPI :8104"]
        end
        subgraph G1["GPU 1 · CUDA_VISIBLE_DEVICES=1"]
            B1["FastAPI :8201"]
            B2["FastAPI :8202"]
            B3["FastAPI :8203"]
            B4["FastAPI :8204"]
        end
        REC["recorder.py<br/>heartbeat → evidence-live"]
    end
    B -->|HTTP| W
    W <-->|SQL| DB
    D <-->|"SKIP LOCKED"| DB
    D -->|"AI_MODE=mock"| MN
    MN --> M0
    MN --> M1
    D -->|"AI_MODE=gpu · Bearer AI_API_KEY"| GN
    GN --> A1 & A2 & A3 & A4
    GN --> B1 & B2 & B3 & B4
```

| ส่วน | เทคโนโลยี | หน้าที่ |
|---|---|---|
| `web` | Next.js 15 (App Router) · Node 22 | หน้าเว็บ · API · ตรวจ G1–G3 · G6 · rules engine R1–R4 + G7 · รายงาน · เริ่ม Dispatcher ใน `instrumentation.ts` |
| Dispatcher | TypeScript ใน process ของ `web` · worker pool ขนาด `DISPATCH_CONCURRENCY` (ค่าเริ่ม 8) | หยิบรายการตาม G4 · เรียก NGINX · ลองซ้ำ G5 · บันทึกผล |
| `db` | PostgreSQL 16 | ข้อมูลทั้งหมดและ Outbox |
| `nginx` (โหมดจำลอง) | nginx 1.27 | config เดียวกับโหมด GPU ยกเว้นรายการ upstream · ล็อกที่ `hw/app/logs/nginx_access.log` |
| `mock-ai-0` · `mock-ai-1` | Python FastAPI ขนาดเล็ก | API contract เดียวกับโมเดลจริง · ผลจากชื่อไฟล์ |
| NGINX (GPU) | `apt install nginx` (≥ 1.18) | พอร์ตเดียวที่เปิดออกอินเทอร์เน็ต |
| โมเดล | Ultralytics YOLO11s + FastAPI · micro-batching (`MAX_BATCH=32` · รอ 5 ms) | 4 process ต่อ GPU · โหลด `best.pt` และ `baseline.pt` |

---

## 2. ER Diagram (Mermaid 2/4)

```mermaid
erDiagram
    users ||--o{ batches : submits
    batches ||--|{ items : contains
    items ||--o{ attempts : "sent as"
    items ||--o{ overrides : "corrected by"
    users ||--o{ overrides : makes
    users {
        int id PK
        text username UK
        text password_hash
        text role "staff, reviewer, admin"
        text unit "U1, U2 or null"
    }
    batches {
        int id PK
        int user_id FK
        text unit
        bool urgent
        int size
        timestamptz received_at
    }
    items {
        bigint id PK
        int batch_id FK
        text unit
        bool urgent
        text filename "data-item"
        bytea image
        int size_bytes
        text status "QUEUED PROCESSING OK WARN ALERT INVALID ERROR"
        text model_status "data-original-status"
        int seq "data-seq, null until first pick"
        int attempt_count "data-attempts 0-3"
        timestamptz next_attempt_at
        jsonb raw
        int rbc
        int wbc
        int plt
        text upstream "data-upstream"
        text request_id "data-request-id"
        timestamptz received_at
        timestamptz finished_at
    }
    attempts {
        bigint id PK
        bigint item_id FK
        int n "1-3"
        int http_status "0 = timeout or connect error"
        text upstream
        text request_id
        int latency_ms
        text error
        timestamptz at
    }
    overrides {
        bigint id PK
        bigint item_id FK
        int reviewer_id FK
        text old_status
        text new_status
        text reason "at least 10 code points"
        timestamptz at
    }
    dispatcher_state {
        int id PK "always 1"
        bool paused
        int seq_counter
        int urgent_streak
    }
    upstream_stats {
        text upstream PK
        int ok_count "data-count"
        text last_result "ok or fail"
        timestamptz last_ok_at
        timestamptz last_seen_at
    }
```

ดัชนีที่ใช้หยิบงาน: `CREATE INDEX items_pick ON items (urgent DESC, received_at, id) WHERE status = 'QUEUED';` · ดัชนีรายงาน: `items (unit, received_at)`

ตาราง `dispatcher_state` · `upstream_stats` ไม่มีความสัมพันธ์กับตารางอื่น (แถวสถานะของระบบ)

---

## 3. Sequence (Mermaid 3/4)

```mermaid
sequenceDiagram
    autonumber
    actor S as ผู้ส่งงาน staff1
    participant W as web /api/batches
    participant DB as PostgreSQL
    participant D as Dispatcher
    participant N as NGINX :8080
    participant U as upstream GPU0/GPU1
    actor R as ผู้ตรวจทาน reviewer1
    S->>W: POST multipart files[] + urgent
    W->>W: ตรวจ G1 · G2 · G3
    W->>DB: BEGIN · pg_advisory_xact_lock · นับ P (G6)
    alt ผิด G1-G3
        W-->>S: 400 + ข้อความใน submit-error
    else ชุดปกติ และ P + n เกิน 200
        W-->>S: 429 + Retry-After
    else ผ่าน
        W->>DB: INSERT batch + items (QUEUED) · COMMIT
        W-->>S: 201 รับแล้ว n รายการ
    end
    loop ทุก 100 ms หรือเมื่อมีงานใหม่
        D->>DB: SELECT ... FOR UPDATE SKIP LOCKED ตาม G4 · ตั้ง PROCESSING · seq
        D->>N: POST /v1/detect + Bearer key (timeout 60 s)
        N->>U: least_conn (ต่อไม่ได้ → ตัวถัดไป)
        U-->>N: 200 raw.boxes
        N-->>D: 200 + X-Request-Id + X-Upstream
        alt 200
            D->>D: นับ answer จาก boxes ที่ผ่าน conf_threshold แล้วคิด R1-R4 + G7
            D->>DB: บันทึก raw · counts · status · attempts
        else ไม่ใช่ 200 หรือ timeout
            D->>DB: attempt_count + 1 แล้ว QUEUED หรือ ERROR เมื่อครบ 3
        end
    end
    R->>W: GET /results · POST override (reason ≥ 10)
    W->>DB: INSERT overrides · UPDATE items.status
```

---

## 4. State ของรายการ (Mermaid 4/4)

```mermaid
stateDiagram-v2
    [*] --> QUEUED: ชุดผ่าน G1 G2 G3 G6
    QUEUED --> PROCESSING: Dispatcher หยิบตาม G4
    PROCESSING --> OK: 200 และไม่เข้า R1-R4
    PROCESSING --> WARN: 200 และสถานะสูงสุดเป็น WARN
    PROCESSING --> ALERT: 200 และสถานะสูงสุดเป็น ALERT
    PROCESSING --> INVALID: 200 และ T เป็น 0 หรือเกิน 40
    PROCESSING --> QUEUED: ไม่สำเร็จ และส่งไม่ถึง 3 ครั้ง
    PROCESSING --> ERROR: ไม่สำเร็จครบ 3 ครั้ง
    OK --> WARN: reviewer แก้ผล
    WARN --> OK: reviewer แก้ผล
    ALERT --> WARN: reviewer แก้ผล
    INVALID --> ALERT: reviewer แก้ผล
    OK --> [*]
    WARN --> [*]
    ALERT --> [*]
    INVALID --> [*]
    ERROR --> [*]: ผู้ส่งงานส่งภาพใหม่เป็นชุดใหม่
```

- ผู้ตรวจทานแก้ได้ระหว่างสถานะสุดท้าย `OK` · `WARN` · `ALERT` · `INVALID` ทุกคู่ (ภาพแสดงบางคู่เป็นตัวอย่าง) · `ERROR` แก้ไม่ได้เพราะไม่มีผลของโมเดล
- `model_status` (= `data-original-status`) ตั้งครั้งเดียวตอนได้ผลจากโมเดล และไม่เปลี่ยนเมื่อแก้ผล
- ถ้า Dispatcher ล่มระหว่าง `PROCESSING` ตอนเริ่มใหม่จะคืนรายการที่ค้างเกิน 90 วินาทีเป็น `QUEUED` โดยนับเป็นครั้งที่ไม่สำเร็จ 1 ครั้ง

---

## 5. API Contract · Dispatcher ↔ NGINX ↔ upstream

### 5.1 Endpoint

| Method · Path | ผู้เรียก | หน้าที่ |
|---|---|---|
| `POST /v1/detect` | Dispatcher · `ai/eval` · `ai/loadgen` | นับเซลล์ในภาพ 1 ภาพ |
| `GET /healthz` | ผู้ดูแล · runbook | upstream พร้อมหรือไม่ (ผ่าน NGINX ต้องมี key) |

### 5.2 Request

```http
POST /v1/detect HTTP/1.1
Host: <AI_BASE_URL>
Authorization: Bearer <AI_API_KEY>
Content-Type: application/json

{"image_b64": "<base64 ของไฟล์ JPG/PNG>", "filename": "r11_w2_p1.jpg", "model": "trained", "attempt": 1}
```

| ช่อง | ชนิด | ความหมาย |
|---|---|---|
| `image_b64` | string | ไฟล์ภาพเต็ม เข้ารหัส base64 (ภาพ 5 MB → ~6.7 MB จึงตั้ง `client_max_body_size 32m`) |
| `filename` | string | ชื่อไฟล์เดิม · โหมดจำลองใช้คิดผล · โมเดลจริงไม่ใช้ |
| `model` | `"trained"` \| `"baseline"` | เลือก `best.pt` หรือ `baseline.pt` · ค่าเริ่ม `trained` (เว็บใช้ `trained` เสมอ) |
| `attempt` | integer 1–3 | ครั้งที่ส่งของรายการนี้ · mock ใช้ทำ `fail2` แบบไม่ต้องเก็บสถานะ (ไม่ว่าคำขอจะไปตกที่ `mock-ai-0` หรือ `mock-ai-1`) |

### 5.3 Response `200`

```json
{"model": "trained",
 "raw": {"boxes": [{"cls": "RBC", "conf": 0.9134, "xyxy": [12, 40, 78, 101]},
                   {"cls": "WBC", "conf": 0.8820, "xyxy": [300, 210, 402, 318]},
                   {"cls": "Platelets", "conf": 0.1720, "xyxy": [520, 33, 541, 55]}],
         "conf_threshold": 0.25, "imgsz": 640},
 "answer": {"rbc": 1, "wbc": 1, "plt": 0},
 "infer_ms": 7.4, "batch_size": 12}
```

header ที่ NGINX แนบ: `X-Request-Id: <32 hex>` · `X-Upstream: 127.0.0.1:8203` (เมื่อ NGINX ลองซ้ำจะเป็น `127.0.0.1:8201, 127.0.0.1:8104`)

- `raw.boxes` มี **ทุกกรอบที่ `conf` ≥ 0.10** · `conf` ปัดทศนิยม 4 ตำแหน่ง · `xyxy` เป็นพิกเซลของภาพต้นฉบับ
- `answer` ที่ upstream ส่งมาใช้เพื่อตรวจทานเท่านั้น · เว็บและสคริปต์วัดผล **คำนวณ `answer` ใหม่จาก `raw`** (นับกรอบที่ `conf` ≥ `conf_threshold`) แล้วใช้ค่าที่คำนวณเอง
- คลาส `RBC` → `rbc` · `WBC` → `wbc` · `Platelets` → `plt` (ยึดชื่อคลาส ไม่ยึดเลขคลาส)

### 5.4 Error

| HTTP | ผู้ตอบ | เมื่อ | Dispatcher ทำ |
|---|---|---|---|
| 401 | NGINX | ไม่มีหรือผิด `Authorization` | นับเป็นไม่สำเร็จ (G5) |
| 413 | NGINX | body > 32 MB | ไม่เกิดเพราะเว็บกันที่ 5 MB แล้ว |
| 422 | upstream | ถอดภาพไม่ได้ | ไม่สำเร็จ (G5) |
| 500 | upstream | ข้อผิดพลาดภายใน · mock `poison` / `fail2` | ไม่สำเร็จ (G5) |
| 502 · 504 | NGINX | ต่อ upstream ไม่ได้ทุกตัว · upstream ช้าเกิน `proxy_read_timeout` | ไม่สำเร็จ (G5) |
| (timeout) | Dispatcher | ไม่ได้คำตอบใน 60 วินาที | ไม่สำเร็จ (G5) `http_status = 0` |

### 5.5 NGINX config (โครงเดียวกันทั้ง 2 โหมด)

```nginx
log_format hw '$request_id|$msec|$upstream_addr|$upstream_response_time|$request_time|$status|$request_method|$uri|hw-41a-ycbr98';

upstream yolo {
    least_conn;
    server 127.0.0.1:8101 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8102 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8103 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8104 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8201 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8202 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8203 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8204 max_fails=1 fail_timeout=10s;
}

include /etc/nginx/hw_key.conf;   # ไม่ commit: map $http_authorization $hw_auth_ok { "Bearer <AI_API_KEY>" 1; default 0; }

server {
    listen 8080;
    access_log /root/hw/results/serving/nginx_access.log hw;
    error_log  /root/hw/results/serving/nginx_error.log warn;
    add_header X-Request-Id $request_id always;
    add_header X-Upstream   $upstream_addr always;
    client_max_body_size 32m;

    location / {
        if ($hw_auth_ok = 0) { return 401; }
        proxy_pass http://yolo;
        proxy_next_upstream error timeout non_idempotent;
        proxy_next_upstream_tries 3;
        proxy_connect_timeout 2s;
        proxy_read_timeout 55s;
        proxy_set_header X-Request-Id $request_id;
    }
}
```

- โหมดจำลอง: upstream เป็น `mock-ai-0:8101` และ `mock-ai-1:8201` · log ไปที่ `/var/log/hw/nginx_access.log` ซึ่ง mount เป็น `hw/app/logs/` · `hw_key.conf` สร้างตอน container เริ่มจากตัวแปร `AI_API_KEY` ใน `.env` (ค่าจำลอง)
- `proxy_next_upstream` ไม่มี `http_500` จึง **ไม่** ลองซ้ำคำตอบ 500 ของแอป (ให้ G5 ที่ Dispatcher เป็นคนนับ) แต่ลองตัวถัดไปเมื่อเชื่อมต่อไม่ได้ (Failover)
- `nginx_c1.conf`: มีเฉพาะ `127.0.0.1:8101` (process นั้นเปิด `MAX_BATCH=1`) · `nginx_c2.conf`: เฉพาะ `127.0.0.1:8101` (`MAX_BATCH=32`) · process ของกลุ่ม GPU 1 ยังเปิดค้างไว้ระหว่าง c1 และ c2 เพื่อให้ GPU 1 มีหน่วยความจำ ≥ 500 MB ในช่วง `load` (K4)
- ไฟล์ที่ commit ใน `results/serving/` แทนค่า key เป็น `<AI_API_KEY>`

---

## 6. Outbox และ Dispatcher (G3 · G4 · G5 · G6)

### 6.1 G3 · ชุดด่วน (ตรวจที่ `POST /api/batches`)

1. ตรวจ G1 (1 ≤ n ≤ 30) และ G2 (ทุกไฟล์ขึ้นต้นด้วย `FF D8 FF` หรือ `89 50 4E 47 0D 0A 1A 0A` นามสกุล `.jpg` `.jpeg` `.png` ขนาด ≤ 5,242,880 ไบต์) ก่อน
2. ถ้า `urgent = true` และ n > 5 (`URGENT_MAX = 5`) → 400 `"ชุดด่วนส่งได้ไม่เกิน 5 ภาพ"` ไม่บันทึกอะไร
3. ชุดด่วนที่ผ่าน → ทุกรายการ `urgent = true` → `data-urgent="true"`

### 6.2 G6 · เพดาน 200 และ 429

ทำใน transaction เดียวกับ INSERT เพื่อกันสองชุดเข้าพร้อมกันแล้วเกินเพดาน

```sql
BEGIN;
SELECT pg_advisory_xact_lock(4106);                       -- คิวเดียว ล็อกเดียว
SELECT count(*) AS p FROM items
 WHERE urgent = false AND status IN ('QUEUED','PROCESSING');
-- ถ้า urgent = false และ p + n > 200:
--   ROLLBACK; ตอบ 429, Retry-After = max(60, ceil((p + n - 200) / 8) * 60)
INSERT INTO batches ...; INSERT INTO items ... status = 'QUEUED';
COMMIT;
```

- ชุดด่วนข้ามการตรวจนี้ทั้งหมด (ไม่นับ ไม่ปฏิเสธ)
- คำนวณ `Retry-After` ด้วยจำนวนเต็ม: `Math.max(60, Math.ceil((p + n - 200) / 8) * 60)`
- หน้า `/submit` แสดงข้อความใน `submit-error` เช่น `"คิวเต็ม (ค้าง 200 ภาพ) ลองใหม่ในอีก 60 วินาที"`

### 6.3 G4 · ลำดับ 4 : 1 และ `data-seq`

การหยิบทำทีละรายการใน transaction ที่ล็อกแถว `dispatcher_state` ไว้ จึงได้ลำดับที่แน่นอนแม้ worker ทำงานขนานกัน (การหยิบเรียงกัน การเรียก HTTP ขนานกัน)

```sql
BEGIN;
SELECT paused, seq_counter, urgent_streak FROM dispatcher_state WHERE id = 1 FOR UPDATE;
-- paused → COMMIT แล้วรอ
-- has_normal = EXISTS(QUEUED, urgent = false, next_attempt_at <= now())
-- want_urgent = NOT has_normal OR urgent_streak < 4
SELECT * FROM items
 WHERE status = 'QUEUED' AND next_attempt_at <= now()
   AND urgent = :want_urgent            -- ถ้าไม่มีแถวในกลุ่มที่ต้องการ ใช้อีกกลุ่ม
 ORDER BY received_at, id
 LIMIT 1 FOR UPDATE SKIP LOCKED;
UPDATE items SET status = 'PROCESSING',
       seq = COALESCE(seq, :seq_counter + 1)            -- seq ให้เฉพาะการหยิบครั้งแรก
 WHERE id = :id;
UPDATE dispatcher_state SET
       seq_counter = seq_counter + (CASE WHEN :first_pick THEN 1 ELSE 0 END),
       urgent_streak = CASE WHEN :picked_urgent THEN urgent_streak + 1 ELSE 0 END;
COMMIT;
```

- `urgent_streak` นับการหยิบด่วนติดกัน · หยิบปกติแล้วกลับเป็น 0 · เมื่อไม่มีปกติรอ ด่วนติดกันได้ไม่จำกัด
- ตัวอย่าง V9 (หยุด → ปกติ 10 + ด่วน 5 + 5 → เปิด): seq 1–4 ด่วน · 5 ปกติ · 6–9 ด่วน · 10 ปกติ · 11–12 ด่วน · 13–20 ปกติ → ด่วนทุกรายการถูกหยิบก่อนปกติรายการที่ 3 (seq 13)
- `POST /api/test/reset` ตั้ง `seq_counter = 0` · `urgent_streak = 0` · `paused = false` และลบ `items` · `batches` · `attempts` · `overrides` · `upstream_stats`
- `POST /api/test/dispatcher {"paused": true}` ตั้ง `paused` · worker ที่กำลังส่งอยู่ทำต่อจนจบ แต่ไม่หยิบรายการใหม่

### 6.4 G5 · ลองซ้ำไม่เกิน 3 ครั้ง

| เหตุการณ์ | การบันทึก |
|---|---|
| ทุกครั้งที่ส่ง | `attempt_count += 1` · INSERT `attempts` (http_status · upstream · request_id · error) |
| 200 | คำนวณ counts และสถานะ → `status = model_status = <สถานะ>` · บันทึก `upstream` และ `request_id` ของครั้งที่สำเร็จ |
| ไม่ใช่ 200 / timeout 60 วินาที และ `attempt_count < 3` | `status = 'QUEUED'` · `next_attempt_at = now() + 0.5 s × attempt_count` · `seq` คงเดิม |
| ไม่ใช่ 200 / timeout และ `attempt_count = 3` | `status = 'ERROR'` · ไม่ส่งอีก |

- ใช้ `AbortController` ตั้ง 60 วินาทีต่อคำขอ
- รายการที่ลองซ้ำกลับเข้าคิวในกลุ่มเดิมตาม `received_at` เดิม จึงไม่แซงหรือตกท้ายคิวผิดลำดับ
- `fail2`: ครั้งที่ 1 · 2 ได้ 500 → ครั้งที่ 3 ได้ผล → `data-attempts="3"` · `poison`: 500 ทั้ง 3 ครั้ง → `ERROR` `data-attempts="3"`

### 6.5 `upstream-row` บนหน้า `/telemetry`

- หลังทุกคำตอบ Dispatcher แยก `X-Upstream` ด้วยจุลภาค: ที่อยู่ **สุดท้าย** คือตัวที่ตอบ · ที่อยู่ก่อนหน้าคือตัวที่ NGINX ต่อไม่ได้ → `last_result = 'fail'`
- ตัวที่ตอบ: HTTP 200 → `ok_count += 1` · `last_result = 'ok'` · `last_ok_at = now()` · 502/504 → `fail` · 500 ของแอปไม่ถือว่า upstream ล่ม (process ยังตอบได้)
- `data-state = "down"` เมื่อ `last_result = 'fail'` หรือ (`last_ok_at` เก่ากว่า 30 วินาที และมี upstream อื่นที่ `last_ok_at` อยู่ใน 30 วินาทีล่าสุด) · นอกนั้น `up`
- `data-count = ok_count` (ตั้งแต่ reset) · `data-upstream` = ที่อยู่ตามที่ได้จาก `X-Upstream`
- `telemetry-pending` = `count(*) WHERE urgent = false AND status IN ('QUEUED','PROCESSING')` (ค่าเดียวกับ P ของ G6)

---

## 7. ข้อกำหนดของเว็บเพื่อการตรวจ (5 ส่วน)

### 7.1 การเปิดระบบ

```bash
cd hw/app
cp .env.example .env
docker compose up -d --build
```

- `GET http://127.0.0.1:3430/api/health` → 200 `{"status":"ok"}` ภายใน 600 วินาที โดยไม่แก้ไฟล์ใด (web รอ db ด้วย healthcheck · migration และ seed บัญชีรันอัตโนมัติตอนเริ่ม)
- `.env.example`:

```dotenv
AI_MODE=mock
ENABLE_TEST_API=1
TEST_KEY=hw-test-key
BUG_MODE=0
MOCK_DELAY_MS=200
STUDENT_TAG=hw-41a-ycbr98
AI_BASE_URL=http://nginx:8080
AI_API_KEY=mock-key-not-secret
VAST_INSTANCE_ID=
```

- service ใน `docker-compose.yml`: `web` · `db` · `nginx` · `mock-ai-0` · `mock-ai-1` (ไม่มี service อื่น · Dispatcher อยู่ใน `web`)
- NGINX โหมดจำลองใช้ `least_conn` + Failover และรูปแบบล็อก `hw` · ล็อกที่ `hw/app/logs/nginx_access.log`
- ชุด 30 รายการได้สถานะสุดท้ายครบภายใน 60 วินาที: 30 × 200 ms ÷ 8 worker ≈ 1 วินาที

### 7.2 บัญชีทดสอบ

รหัสผ่านทุกบัญชี `Hw-test-pass` (seed เฉพาะ `AI_MODE=mock` · โหมด GPU ใช้บัญชีเดียวกันบนเครื่องเรา)

| ชื่อผู้ใช้ | บทบาท | หน่วยงาน |
|---|---|---|
| `staff1` | ผู้ส่งงาน | `U1` |
| `staff2` | ผู้ส่งงาน | `U2` |
| `reviewer1` | ผู้ตรวจทาน | ทุกหน่วยงาน |
| `admin1` | ผู้ดูแลระบบ | — |

รหัสผ่านเก็บเป็น bcrypt · เซสชันเป็นคุกกี้ HttpOnly ที่ลงนามด้วย `SESSION_SECRET` (สุ่มตอนเริ่มถ้าไม่ตั้ง)

### 7.3 ตัวประมวลผลจำลองและ API สำหรับทดสอบ

- `mock-ai-0` (พอร์ต 8101) · `mock-ai-1` (พอร์ต 8201) ใช้ contract ใน §5 · หน่วง `MOCK_DELAY_MS` ต่อรายการ
- ผลจากชื่อไฟล์: regex `^r(\d+)_w(\d+)_p(\d+)` บนชื่อไฟล์ไม่รวมนามสกุล · มีข้อความต่อท้ายได้ (`r11_w1_p2_a.jpg`) · ไม่ตรง → `r12_w1_p1`
- mock สร้าง `boxes` ตามจำนวน: `conf` 0.9 สำหรับกรอบที่นับ และเพิ่ม **กรอบหลอก 1 กรอบต่อคลาส `conf` 0.12** ที่ต่ำกว่า `conf_threshold` 0.25 (ทดสอบว่าเว็บนับเฉพาะกรอบที่ผ่านเกณฑ์)
- ชื่อไฟล์มี `poison` → 500 ทุกครั้ง · มี `fail2` → 500 เมื่อ `attempt` ≤ 2 แล้วตอบปกติเมื่อ `attempt` = 3
- API ทดสอบ (เมื่อ `ENABLE_TEST_API=1` และ `X-Test-Key: hw-test-key` · ไม่เช่นนั้น 404)

| API | ผล |
|---|---|
| `POST /api/test/reset` | ล้างรายการ ผล ประวัติแก้ผล และสถิติ upstream · คงบัญชี · Dispatcher ทำงาน · `data-seq` กลับเป็น 0 |
| `POST /api/test/dispatcher` `{"paused": true\|false}` | หยุดหรือเปิด Dispatcher |

### 7.4 หน้าเว็บและ `data-testid`

| หน้า | เส้นทาง | สิทธิ์ | `data-testid` |
|---|---|---|---|
| เข้าสู่ระบบ | `/login` | ทุกคน | `login-username` · `login-password` · `login-submit` · `login-error` |
| ส่งงาน | `/submit` | staff | `submit-files` (input type=file multiple accept=".jpg,.jpeg,.png") · `submit-urgent` (checkbox) · `submit-send` · `submit-error` |
| ผล | `/results` | staff (หน่วยตัวเอง) · reviewer (ทุกหน่วย) | `result-row` · `override-open` (เฉพาะ reviewer และแถวที่มีสถานะสุดท้ายที่ไม่ใช่ `ERROR`) |
| แก้ผล | กล่องโต้ตอบใน `/results` | reviewer | `override-status` (select: OK · WARN · ALERT · INVALID) · `override-reason` · `override-submit` · `override-error` |
| รายงานรายวัน | `/report` | reviewer | `report-date` (input type=date) · `report-row` · `report-export-csv` |
| สถานะระบบ | `/telemetry` | admin | `telemetry-pending` · `upstream-row` |
| ทุกหน้า | — | — | `build-stamp`: `hw-41a-ycbr98 · mock · <git sha 7 ตัว> · 2026-12-19T03:15:30Z` (โหมด GPU ต่อท้าย `· vast:<instance id>`) |

| องค์ประกอบ | แอตทริบิวต์ |
|---|---|
| `result-row` | `data-item` (ชื่อไฟล์) · `data-unit` · `data-urgent` (`true`/`false`) · `data-status` · `data-original-status` (ว่างจนกว่าจะได้ผล) · `data-seq` (ว่างเมื่อยังไม่ถูกหยิบ) · `data-attempts` (0–3) · `data-upstream` · `data-request-id` |
| `report-row` | `data-unit` · `data-ok-rate` (`90.0` หรือ `NA`) · `data-alert` (`red`/`none`) · `data-total` · `data-n-ok` · `data-n-warn` · `data-n-alert` · `data-n-invalid` · `data-n-error` |
| `upstream-row` | `data-upstream` · `data-state` (`up`/`down`) · `data-count` |

- `/results` ไม่แบ่งหน้า (≥ 300 แถว) ใหม่อยู่บน (`ORDER BY received_at DESC, id DESC`) · รีเฟรชข้อมูลทุก 1 วินาที
- `/report` เปิดมาเป็นวันนี้ตาม Asia/Bangkok · `total` = OK + WARN + ALERT + INVALID + ERROR (รายการที่ยัง `QUEUED`/`PROCESSING` ไม่นับ)
- อัตราปกติด้วยจำนวนเต็ม: `d = ok + warn + alert` · `d = 0 → "NA"` · `r10 = floor((2000 × ok + d) / (2 × d))` · แสดง `(r10 / 10).toFixed(1)` · `red` เมื่อ `r10 < 700`
- คำขอที่ถูกปฏิเสธแสดงข้อความใน `submit-error` หรือ `override-error` และไม่บันทึกรายการใด · G6 ตอบ 429 + `Retry-After` ที่ `POST /api/batches`
- ไม่มีสิทธิ์: หน้าเว็บ redirect ไป `/login` · API ตอบ 403 (ไม่ได้เข้าสู่ระบบ 401)

### 7.5 การรองรับชุดทดสอบของผู้สอน (V1–V17)

| รหัส | ส่วนที่รองรับ |
|---|---|
| V1 | §7.1 · §7.2 · `r12_w1_p1` ค่าตั้งต้น → `OK` |
| V2–V5 | rules engine `lib/rules.ts` · ค่าขอบตาม TEST-DATA §2 |
| V6 | `maxStatus()` ตาม G7 |
| V7 | §6.1 G1 · G2 |
| V8 | §6.1 G3 |
| V9 | §6.3 G4 |
| V10 | §6.4 G5 · mock `attempt` |
| V11 | §6.2 G6 · test API หยุด Dispatcher |
| V12 | `POST /api/items/:id/override` · ตรวจ `role = reviewer` · `[...reason.trim()].length >= 10` |
| V13 | §7.4 สูตรอัตราปกติ · CSV จาก query เดียวกับ `report-row` |
| V14 | middleware ตรวจบทบาท · query ผลกรองด้วย `unit` ของ staff |
| V15 | `least_conn` บน 2 mock · `upstream_stats` |
| V16 | `proxy_next_upstream error timeout` + `max_fails=1` |
| V17 | `BUG_MODE=1` ตาม `BUGS-SECRET.md` |

---

## 8. โครงโค้ดเป้าหมายใต้ `hw/app/`

```text
hw/app/
├── docker-compose.yml · .env.example
├── web/            Next.js · app/(login|submit|results|report|telemetry) · app/api/*
│   ├── lib/rules.ts         R1–R4 · G7 · BUG_MODE (ไฟล์เดียวที่อ่าน BUG_MODE)
│   ├── lib/answer.ts        นับ answer จาก raw.boxes
│   ├── lib/dispatcher.ts    G4 · G5 · upstream_stats
│   ├── lib/report.ts        G9 · G10 · G11
│   └── db/migrations/       schema ตาม §2 · seed 4 บัญชี
├── nginx/          nginx.conf.template (โหมดจำลอง) · entrypoint สร้าง hw_key.conf
├── mock-ai/        main.py (FastAPI) · Dockerfile
├── dashboard/      หน้า dashboard สดสำหรับ timelapse (loss · util · ค่าเช่าสะสม)
├── logs/           nginx_access.log (mount)
└── ai/
    ├── train/      train.py (ultralytics · seed · baseline.pt เมื่อจบ epoch 3 · logs)
    ├── serve/      app.py (FastAPI micro-batching) · run_group.sh · nginx_gpu.conf
    ├── eval/       eval.py (val + hidden · baseline + trained · ผ่าน NGINX)
    └── loadgen/    loadgen.py · summary.py · failover.py
```
