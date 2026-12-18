import fs from 'node:fs';
import path from 'node:path';
import { test } from './support/fixture';
import { APP_DIR, BOOT_JSON } from './support/env';

// TC-BOOT-1 · ผลจาก scripts/fresh-up.sh (รันก่อนชุดทดสอบ · คำสั่งมาตรฐานที่พอร์ต 3430) · TEST-PLAN §4.N · PR-3
test('TC-BOOT-1 เปิดระบบด้วยคำสั่งมาตรฐานแล้ว health 200 ภายใน 600 วินาที', async ({ rec }) => {
  const { ck } = rec;
  const exists = fs.existsSync(BOOT_JSON);
  ck.ok('มี boot.json จาก fresh-up.sh (ถ้าไม่มี = ยังไม่ได้วัดการเปิดใหม่)', exists, 'มีไฟล์', exists ? path.relative(APP_DIR, BOOT_JSON) : 'ไม่มี');
  if (exists) {
    const b = JSON.parse(fs.readFileSync(BOOT_JSON, 'utf8'));
    ck.eq('คำสั่ง', b.command, 'docker compose up -d --build');
    ck.eq('พอร์ต', b.port, 3430);
    ck.eq('exit code ของคำสั่ง', b.exit_code, 0);
    ck.note('เวลาคำสั่ง up --build (s)', b.cmd_seconds);
    const sec = b.t_health200 && b.t_cmd_end ? (b.t_health200 - b.t_cmd_end) / 1000 : null;
    ck.ok('t_health200 − t_cmd_end ≤ 600 s', sec !== null && sec <= 600, '≤ 600', sec);
    ck.eq('health body', b.health_body, '{"status":"ok"}');
    ck.eq('service ใน docker compose ps (ครบ · ไม่มีอื่น)', [...(b.services ?? [])].sort(), ['db', 'mock-ai-0', 'mock-ai-1', 'nginx', 'web']);
    ck.ok('ทุก service running', (b.states ?? []).every((s: string) => s.endsWith('=running')), 'running', b.states);
    ck.note('BUG_MODE (.env)', b.bug_mode);
    ck.note('.env', b.env_note);
    ck.note('วัดเมื่อ', b.measured_at);
  }
  const page = await rec.start();
  await ck.show(page, { hold: 3000 });
  ck.done();
});
