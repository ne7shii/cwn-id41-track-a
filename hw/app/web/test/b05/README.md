# B05 tests: batch submission, Outbox and Dispatcher

| File | Needs | Covers |
|---|---|---|
| `unit.test.ts` | nothing (starts `fake-upstream.ts` in-process) | G1–G3 boundaries, magic bytes, G6 `Retry-After` formula, splitting `X-Upstream` into `upstream_stats` actions · `callDetect`: 200 counted from `raw` · 401 · **3xx (301/302/303/307/308) not followed** → one request per attempt, status and `X-Request-Id`/`X-Upstream` of the 3xx itself |
| `dispatcher.db.test.ts` | PostgreSQL for testing (**deletes items**) | G4 (V9 · TD-G4-1..3) · seq assigned on first pick only · G5 (fail2 · poison · timeout · HTTP 307 not followed · `attempt` in body) · G6 (TD-G6-1..5 · advisory lock) · `upstream_stats` and `data-state` · worker pool of 8 · reset · paused · reclaiming items stuck over 90 s |
| `http.test.ts` | running web + nginx + mock-ai (calls `/api/test/reset`) | `/api/health` · test API (404 without the key) · G12 on `/api/batches` · G1 G2 G3 G4(V9) G5 G6 over HTTP · `upstream_stats` across both mocks · a 30-item batch finishing within 60 s |
| `fake-upstream.ts` | — | Fake NGINX + mock-ai server used by `unit.test.ts` and `dispatcher.db.test.ts` (filename `redirNNN` → 3xx to `/v1/detect-redirected`, which counts `redirectHits`) |

```bash
cd web
npx tsx --test test/b05/unit.test.ts
B05_DB_TEST=1 DATABASE_URL=postgres://bloodcount:bloodcount-local@127.0.0.1:5432/bloodcount \
  npx tsx --test --test-concurrency=1 test/b05/dispatcher.db.test.ts      # stop the web server first (two Dispatchers would compete for the queue)
BASE_URL=http://127.0.0.1:3430 TEST_KEY=hw-test-key \
  DATABASE_URL=postgres://bloodcount:bloodcount-local@127.0.0.1:5432/bloodcount \
  npx tsx --test --test-concurrency=1 test/b05/http.test.ts
```

Note: when `middleware.ts` covers `/api/batches`, Next 15.5 sometimes returns 500 "Response body object should not be disturbed or locked" for multipart bodies that are sent as a stream (browsers and `fetch` + `FormData`). It also truncates bodies over 10 MB. Excluding `api/batches` from the matcher fixes both. The route checks `requireRole('staff')` itself, so the 401/403 responses stay the same.
