import { defineConfig } from '@playwright/test';
import path from 'node:path';
import { BASE_URL, RUN_DIR, E2E_TMP } from './tests/support/env';

/**
 * BloodCount · D4 · Playwright ทุก Test Case ใน test/TEST-PLAN.md (v2 · 100 TC)
 * - BASE_URL จาก env (ค่าตั้งต้น http://host.docker.internal:3431 · ถ้าเครื่องนี้ต่อไม่ได้จะลอง http://127.0.0.1:3431 ให้เอง)
 * - workers 1 · ไม่ขนาน · retry 0 (รอบเก็บผลหลัก · TEST-PLAN §2.2 ข้อ 8)
 * - วิดีโออัดเองใน fixture `rec` (เริ่มอัดหลังเตรียมข้อมูล) แล้ว globalTeardown แปลงเป็น evidence/gif/TC-<รหัส>.gif
 * - ผลดิบ JSON → test/evidence/run/results.json
 */
export default defineConfig({
  testDir: './tests',
  testMatch: /.*\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: Number(process.env.PW_RETRIES ?? 0),
  timeout: 240_000,
  expect: { timeout: 10_000 },
  outputDir: path.join(E2E_TMP, 'test-results'),
  globalSetup: './tests/support/global-setup.ts',
  globalTeardown: './tests/support/global-teardown.ts',
  reporter: [
    ['list'],
    ['json', { outputFile: path.join(RUN_DIR, process.env.RESULTS_JSON ?? 'results.json') }],
  ],
  use: {
    baseURL: BASE_URL,
    channel: 'chrome',
    headless: true,
    launchOptions: { chromiumSandbox: false },
    viewport: { width: 960, height: 600 },
    locale: 'th-TH',
    timezoneId: 'Asia/Bangkok',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off', // อัดเองใน fixture `rec` เพื่อให้ GIF ครอบเฉพาะช่วงการกระทำที่ทดสอบ + ผลที่คาด
  },
});
