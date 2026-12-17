# B10 progress (yolo1)
- 01:58 read README-hw (Serving / predictions schema / result files), problem §5 §6 §8, rules.ts, answer.ts, serve/app.py, mock-ai/main.py
- plan: single stdlib-only ai/loadgen/loadgen.py with subcommands load|failover|summary|eval|score|selftest + `--emit eval.py|summary.py|failover.py|rules.py` (only loadgen.py may be written)
- test: mock-ai x2 (uvicorn, ports 8101/8201) + nginx (docker, host net) inside app/.b10-smoke-*, removed afterwards
- 02:15 (resume) loadgen.py not yet on disk; re-read specs. Writing single stdlib file now: subcommands eval|score|load|failover|summary|selftest + --emit
- 02:20 loadgen.py written (stdlib, ~900 lines); `python3 loadgen.py selftest` = OK (rules table, §6 example, nearest-rank, windows, failover buckets, fake-NGINX e2e)
- next: real mock-ai x2 + nginx:1.27-alpine (host net) smoke in app/.b10-smoke
- 02:24 real nginx:1.27-alpine (B09 conf, host net) + 2× mock-ai/main.py: eval hidden/val OK (ORDER, 36 unique, answer from raw, request_id/x_upstream == nginx log); short load c2 stop rule OK; failover 90s real SIGTERM of 8201 group at +30.000s, 0 errors, nginx_error.log connect() failed at +31s; summary == independent recompute (ALL MATCH); --emit wrappers run
- 02:25 full-protocol c3 (10s+60s × levels) running in background
- 02:27 fixes: fake-NGINX Nagle (selftest only), stopper records failures, unused import; selftest OK again. Waiting for full-protocol c3 run, then summary + independent recompute, then cleanup of .b10-smoke / b10-nginx / mock pids
