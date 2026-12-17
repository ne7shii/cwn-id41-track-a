# B07 tests: web pages and API (login · submit · results + override · report + CSV · telemetry · build-stamp)

`web.http.test.ts` needs a running web server with the test API turned on (it calls `POST /api/test/reset`, which **deletes items**) and a working upstream (mock-ai through nginx, or B05's `fake-upstream.ts`). The filenames it uses: `r12_w1_p1*` (OK), `r11_w2_p1` (WARN), `r11_w3_p1` (ALERT), `r0_w0_p0` (INVALID), `poison_1` (ERROR after 3 attempts).

```bash
cd web
BASE_URL=http://127.0.0.1:3430 TEST_KEY=hw-test-key \
  npx tsx --test --test-concurrency=1 test/b07/web.http.test.ts
```

What it checks: every `data-testid` and attribute from DESIGN §7.4 · `build-stamp` format on every page · `/results` newest first, unit scope, `override-open` only for reviewer and only on final non-ERROR rows · override returns 401/403 by role, rejects `[...reason.trim()].length < 10` (code points, after trim) with 400 and saves nothing, returns 409 for ERROR, keeps `data-original-status` · `/report` opens on today's date in Asia/Bangkok · CSV header and rows match `report-row` (G11) · `/telemetry` pending count and `upstream-row`.

Note: `POST /api/batches` needs the `middleware.ts` matcher to exclude `api/batches` (see the board, B05). With the old matcher, multipart uploads from browsers and `fetch` sometimes fail with a 500.
