-- 002_seed_users.sql · บัญชีทดสอบ 4 บัญชีตาม ref/docs/DESIGN.md §7.2
-- รหัสผ่านทุกบัญชี: Hw-test-pass (เก็บเป็น bcrypt cost 10 · สร้างด้วย bcryptjs.hashSync('Hw-test-pass', 10))
-- idempotent: ถ้ามีบัญชีอยู่แล้วไม่เขียนทับ

INSERT INTO users (username, password_hash, role, unit) VALUES
  ('staff1',    '$2b$10$u6icJZ5NBnindJHSn5FUae2RJ3r/KTPtBT2AOXYr1uXmosEBzwGRi', 'staff',    'U1'),
  ('staff2',    '$2b$10$u6icJZ5NBnindJHSn5FUae2RJ3r/KTPtBT2AOXYr1uXmosEBzwGRi', 'staff',    'U2'),
  ('reviewer1', '$2b$10$u6icJZ5NBnindJHSn5FUae2RJ3r/KTPtBT2AOXYr1uXmosEBzwGRi', 'reviewer', NULL),
  ('admin1',    '$2b$10$u6icJZ5NBnindJHSn5FUae2RJ3r/KTPtBT2AOXYr1uXmosEBzwGRi', 'admin',    NULL)
ON CONFLICT (username) DO NOTHING;
