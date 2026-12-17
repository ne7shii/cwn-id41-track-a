-- 001_init.sql · BloodCount schema ตาม ref/docs/DESIGN.md §2 (ER Diagram)
-- รันอัตโนมัติตอนเว็บเริ่ม (web/lib/db.ts · migrate()) ภายใน transaction เดียวต่อไฟล์
-- ตาราง: users · batches · items (= Outbox) · attempts · overrides · dispatcher_state · upstream_stats

-- ---------------------------------------------------------------- users
CREATE TABLE IF NOT EXISTS users (
  id             serial PRIMARY KEY,
  username       text NOT NULL UNIQUE,
  password_hash  text NOT NULL,                                   -- bcrypt
  role           text NOT NULL CHECK (role IN ('staff', 'reviewer', 'admin')),
  unit           text CHECK (unit IN ('U1', 'U2')),               -- staff = U1/U2 · reviewer/admin = NULL
  CONSTRAINT users_staff_has_unit CHECK (role <> 'staff' OR unit IS NOT NULL)
);

-- ---------------------------------------------------------------- batches
CREATE TABLE IF NOT EXISTS batches (
  id           serial PRIMARY KEY,
  user_id      int NOT NULL REFERENCES users(id),
  unit         text NOT NULL,
  urgent       boolean NOT NULL DEFAULT false,
  size         int NOT NULL CHECK (size BETWEEN 1 AND 30),       -- G1
  received_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS batches_user ON batches (user_id);

-- ---------------------------------------------------------------- items (Outbox)
CREATE TABLE IF NOT EXISTS items (
  id               bigserial PRIMARY KEY,
  batch_id         int NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  unit             text NOT NULL,
  urgent           boolean NOT NULL DEFAULT false,               -- data-urgent
  filename         text NOT NULL,                                -- data-item
  image            bytea NOT NULL,
  size_bytes       int NOT NULL CHECK (size_bytes BETWEEN 0 AND 5242880),  -- G2
  status           text NOT NULL DEFAULT 'QUEUED'
                   CHECK (status IN ('QUEUED', 'PROCESSING', 'OK', 'WARN', 'ALERT', 'INVALID', 'ERROR')),
  model_status     text CHECK (model_status IN ('OK', 'WARN', 'ALERT', 'INVALID', 'ERROR')),  -- data-original-status
  seq              int,                                          -- data-seq · NULL จนกว่าจะถูกหยิบครั้งแรก
  attempt_count    int NOT NULL DEFAULT 0 CHECK (attempt_count BETWEEN 0 AND 3),  -- data-attempts (G5)
  next_attempt_at  timestamptz NOT NULL DEFAULT now(),
  raw              jsonb,
  rbc              int,
  wbc              int,
  plt              int,
  upstream         text,                                         -- data-upstream
  request_id       text,                                         -- data-request-id
  received_at      timestamptz NOT NULL DEFAULT now(),
  finished_at      timestamptz
);
-- ดัชนีที่ใช้หยิบงาน (G4) ตาม DESIGN §2
CREATE INDEX IF NOT EXISTS items_pick ON items (urgent DESC, received_at, id) WHERE status = 'QUEUED';
-- ดัชนีรายงาน (G9–G11) และการกรองผลตามหน่วย (G12)
CREATE INDEX IF NOT EXISTS items_report ON items (unit, received_at);
-- /results ใหม่อยู่บน (ORDER BY received_at DESC, id DESC)
CREATE INDEX IF NOT EXISTS items_results ON items (received_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS items_batch ON items (batch_id);
-- seq ไม่ซ้ำกัน (ได้ครั้งเดียวตอนหยิบครั้งแรก)
CREATE UNIQUE INDEX IF NOT EXISTS items_seq_unique ON items (seq) WHERE seq IS NOT NULL;

-- ---------------------------------------------------------------- attempts
CREATE TABLE IF NOT EXISTS attempts (
  id           bigserial PRIMARY KEY,
  item_id      bigint NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  n            int NOT NULL CHECK (n BETWEEN 1 AND 3),
  http_status  int NOT NULL DEFAULT 0,                           -- 0 = timeout หรือเชื่อมต่อไม่ได้
  upstream     text,
  request_id   text,
  latency_ms   int,
  error        text,
  at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS attempts_item ON attempts (item_id, n);

-- ---------------------------------------------------------------- overrides
CREATE TABLE IF NOT EXISTS overrides (
  id           bigserial PRIMARY KEY,
  item_id      bigint NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  reviewer_id  int NOT NULL REFERENCES users(id),
  old_status   text NOT NULL CHECK (old_status IN ('OK', 'WARN', 'ALERT', 'INVALID')),
  new_status   text NOT NULL CHECK (new_status IN ('OK', 'WARN', 'ALERT', 'INVALID')),
  reason       text NOT NULL CHECK (char_length(btrim(reason)) >= 10),  -- G8 (แอปตรวจด้วย [...reason.trim()].length)
  at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS overrides_item ON overrides (item_id);

-- ---------------------------------------------------------------- dispatcher_state (แถว id = 1 เสมอ)
CREATE TABLE IF NOT EXISTS dispatcher_state (
  id             int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  paused         boolean NOT NULL DEFAULT false,
  seq_counter    int NOT NULL DEFAULT 0,
  urgent_streak  int NOT NULL DEFAULT 0
);
INSERT INTO dispatcher_state (id, paused, seq_counter, urgent_streak)
VALUES (1, false, 0, 0)
ON CONFLICT (id) DO NOTHING;

-- ห้ามลบแถว id = 1 (reset ให้ใช้ UPDATE ... SET seq_counter = 0, urgent_streak = 0, paused = false)
CREATE OR REPLACE FUNCTION dispatcher_state_keep_row() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'dispatcher_state row id=1 must always exist; use UPDATE instead of DELETE';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS dispatcher_state_no_delete ON dispatcher_state;
CREATE TRIGGER dispatcher_state_no_delete
  BEFORE DELETE ON dispatcher_state
  FOR EACH ROW EXECUTE FUNCTION dispatcher_state_keep_row();

DROP TRIGGER IF EXISTS dispatcher_state_no_truncate ON dispatcher_state;
CREATE TRIGGER dispatcher_state_no_truncate
  BEFORE TRUNCATE ON dispatcher_state
  FOR EACH STATEMENT EXECUTE FUNCTION dispatcher_state_keep_row();

-- ---------------------------------------------------------------- upstream_stats
CREATE TABLE IF NOT EXISTS upstream_stats (
  upstream      text PRIMARY KEY,                                -- data-upstream (จาก X-Upstream)
  ok_count      int NOT NULL DEFAULT 0,                          -- data-count
  last_result   text CHECK (last_result IN ('ok', 'fail')),
  last_ok_at    timestamptz,
  last_seen_at  timestamptz
);
