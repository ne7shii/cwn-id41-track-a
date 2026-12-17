# B10 progress
- 02:5x read specs (README-hw serving/schema/result formats, problem §6 §8, rules.ts, serve/app.py, mock-ai, nginx)
- plan: ai/eval/{hwcommon.py,rules.py,eval.py} · ai/loadgen/{loadgen.py,summary.py,failover.py} · ai/requirements-eval.txt (aiohttp, PyYAML)
- rules port lives at ai/eval/rules.py (ai/common/ is outside B10 file scope)
- 03:0x written: ai/eval/{rules.py,hwcommon.py,eval.py} ai/loadgen/{closedloop.py,loadgen.py,summary.py,failover.py} ai/requirements-eval.txt
- selftests pass (eval: R1-R4/G7 table + §6 worked example 50.0/7.1/20.0/42.9/75.0; summary: nearest-rank, window, failover buckets)
- mock stack (project b10test, nginx on 127.0.0.1:18310, logs in .tmp-B10/logs): eval val/hidden OK, error paths OK, loadgen smoke to 256 users OK, independent recomputation of summary = 0 mismatches
- running: protocol-length stop-rule test (delay 600ms), then c3 pass test + failover test
- 03:0x DONE: protocol-length tests in mock mode passed (stop after 2 failed levels; c3 1/8/64 pass, capacity 64; failover N_f=32, stop +30.000s, errors 0/0/0, restart after 90s; GPU-mode pgid stop + SIGKILL escalation verified); summary == independent recomputation; all request_ids present in nginx_access.log. Test stack/images/.tmp-B10 removed.
