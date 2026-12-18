import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { request } from '@playwright/test';
import { APP_DIR, BASE_URL, COMPOSE, NGINX_LOG, PASSWORD, RESULTS_DIR, RUN_DIR, TEST_KEY, VIDEO_DIR, BOOT_JSON, mask } from './env';
import { makeFixtures, SIZE_5MB } from './data';

/**
 * globalSetup (TEST-PLAN §6 ข้อ 1): สร้าง fixture · ตรวจขนาดไฟล์ขอบ G2 (EN-2) · preflight (§2.2 ข้อ 12 · EN-1 · EN-3)
 * ไม่ทำ TC-BOOT-1 ที่นี่ (เป็น TC รายข้อจาก boot.json ของ scripts/fresh-up.sh)
 */
export default async function globalSetup() {
  process.env.E2E_RUN_START = new Date().toISOString();
  fs.mkdirSync(RUN_DIR, { recursive: true });
  fs.mkdirSync(VIDEO_DIR, { recursive: true });
  const sizes = makeFixtures();
  const pre: Record<string, unknown> = { at: process.env.E2E_RUN_START, baseURL: BASE_URL, baseURLNote: process.env.BASE_URL_NOTE ?? 'env' };
  pre.EN2_sizes = {
    'r11_w1_p1_4mb.jpg': sizes['r11_w1_p1_4mb.jpg'] === SIZE_5MB - 1,
    'r11_w1_p1_5mb.jpg': sizes['r11_w1_p1_5mb.jpg'] === SIZE_5MB,
    'r11_w1_p1_5mb1.jpg': sizes['r11_w1_p1_5mb1.jpg'] === SIZE_5MB + 1,
  };
  const api = await request.newContext({ baseURL: BASE_URL });
  try {
    const h = await api.get('/api/health');
    pre.EN1_health = { status: h.status(), body: await h.text() };
    pre.EN3_reset = (await api.post('/api/test/reset', { headers: { 'X-Test-Key': TEST_KEY } })).status();
    const logins: Record<string, number> = {};
    for (const u of ['staff1', 'staff2', 'reviewer1', 'admin1']) {
      const c = await request.newContext({ baseURL: BASE_URL });
      logins[u] = (await c.post('/api/auth/login', { data: { username: u, password: PASSWORD } })).status();
      await c.dispose();
    }
    pre.EN3_logins = logins;
  } finally {
    await api.dispose();
  }
  try {
    pre.compose_ps = execSync(`${COMPOSE} ps --format "{{.Service}}={{.State}}"`, { cwd: APP_DIR, timeout: 30_000 }).toString().trim().split('\n');
    pre.compose_exec_web_node = execSync(`${COMPOSE} exec -T web node -e "console.log(process.version)"`, { cwd: APP_DIR, timeout: 30_000 }).toString().trim();
  } catch (e) {
    pre.compose_error = String((e as Error).message).slice(0, 300);
  }
  pre.nginx_log_readable = (() => { try { fs.accessSync(NGINX_LOG, fs.constants.R_OK); return true; } catch { return false; } })();
  pre.results_dir = { path: RESULTS_DIR, exists: fs.existsSync(RESULTS_DIR) };
  pre.boot_json = { path: path.relative(APP_DIR, BOOT_JSON), exists: fs.existsSync(BOOT_JSON) };
  fs.writeFileSync(path.join(RUN_DIR, 'preflight.json'), mask(JSON.stringify(pre, null, 2)));
  // eslint-disable-next-line no-console
  console.log('[preflight]', mask(JSON.stringify(pre)));
}
