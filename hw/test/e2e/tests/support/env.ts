import path from 'node:path';
import { execSync } from 'node:child_process';

/** โฟลเดอร์ app/ (test/e2e/tests/support → ../../../..) */
export const APP_DIR = path.resolve(__dirname, '../../../..');
export const E2E_DIR = path.resolve(__dirname, '../..');
export const DEFAULT_BASE_URL = 'http://host.docker.internal:3431';
export const FALLBACK_BASE_URL = 'http://127.0.0.1:3431';

function healthOk(url: string): boolean {
  try {
    const code = execSync(`curl -s -m 3 -o /dev/null -w "%{http_code}" ${url}/api/health`, { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
    return code === '200';
  } catch {
    return false;
  }
}

/**
 * BASE_URL: ใช้ env ถ้าตั้งไว้ · ไม่ตั้ง → ค่าตั้งต้น host.docker.internal:3431
 * (board/EXPLORATION X-1: เครื่องนี้ host.docker.internal เป็น IPv6 ที่ต่อไม่ได้ → ถ้าค่าตั้งต้นไม่ตอบ ลอง 127.0.0.1:3431)
 * ค่าที่เลือกเก็บลง process.env.BASE_URL เพื่อให้ worker ใช้ค่าเดียวกัน
 */
function resolveBaseUrl(): string {
  if (process.env.BASE_URL) return process.env.BASE_URL.replace(/\/$/, '');
  let url = DEFAULT_BASE_URL;
  if (!healthOk(url) && healthOk(FALLBACK_BASE_URL)) {
    // eslint-disable-next-line no-console
    console.log(`[env] ${DEFAULT_BASE_URL} ต่อไม่ได้ → ใช้ ${FALLBACK_BASE_URL} (EXPLORATION X-1)`);
    url = FALLBACK_BASE_URL;
  }
  process.env.BASE_URL = url;
  process.env.BASE_URL_NOTE = url === DEFAULT_BASE_URL ? 'default' : 'fallback-127.0.0.1';
  return url;
}

export const BASE_URL = resolveBaseUrl();
export const TEST_KEY = process.env.TEST_KEY ?? 'hw-test-key';
export const PASSWORD = 'Hw-test-pass';
export const STUDENT_TAG = 'hw-41a-ycbr98';
export const COMPOSE = process.env.COMPOSE ?? 'docker compose -p bcd -f docker-compose.yml -f test/compose.d.yml';
export const E2E_TMP = process.env.E2E_TMP ?? path.join(APP_DIR, '.tmp-D05');
export const VIDEO_DIR = process.env.VIDEO_DIR ?? path.join(E2E_TMP, 'videos');
export const GIF_DIR = process.env.GIF_DIR ?? path.join(APP_DIR, 'evidence', 'gif');
export const RUN_DIR = process.env.RUN_DIR ?? path.join(APP_DIR, 'test', 'evidence', 'run');
export const FIXTURE_DIR = process.env.FIXTURE_DIR ?? path.join(E2E_DIR, '.fixtures');
export const RESULTS_DIR = process.env.RESULTS_DIR ?? path.resolve(APP_DIR, '..', 'results');
export const BOOT_JSON = process.env.BOOT_JSON ?? path.join(RUN_DIR, 'boot.json');
export const NGINX_LOG = path.join(APP_DIR, 'logs', 'nginx_access.log');

/** ปิดบังความลับในข้อความที่บันทึก/แสดงใน GIF (TEST-PLAN §2.2 ข้อ 12) */
export function mask(s: string): string {
  return String(s)
    .replaceAll(TEST_KEY, '***')
    .replace(/mock-key-not-secret/g, '***')
    .replace(/Bearer\s+[^\s"'`]+/g, 'Bearer ***');
}
