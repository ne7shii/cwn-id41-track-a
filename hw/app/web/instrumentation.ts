/**
 * web/instrumentation.ts · เริ่มระบบฝั่งเซิร์ฟเวอร์ครั้งเดียวต่อ process (B05 · DESIGN §1)
 * 1. ensureDb(): รอ db → migration → seed บัญชี (lib/db.ts ของ B03)
 * 2. startDispatcher(): loop หยิบงานตาม G4 + worker pool (lib/dispatcher.ts)
 * ถ้า db ยังไม่พร้อม เว็บยังเปิดได้ · Dispatcher ลอง ensureDb ซ้ำเองทุก 1 วินาที
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  const { ensureDb } = await import('./lib/db');
  const { startDispatcher } = await import('./lib/dispatcher');
  try {
    await ensureDb();
  } catch (e) {
    console.error('[instrumentation] database not ready yet:', (e as Error).message);
  }
  startDispatcher();
}
