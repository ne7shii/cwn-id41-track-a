# B08 review (yolo1) progress
- read train.py, problem.md §2-3,5-6, README-hw (ไฟล์ผล, nonce, K2/K5/K6)
- Roboflow Bearer auth verified with dummy key (401 key-not-exist, so header accepted)
- installing CPU torch + ultralytics==8.3.228 in /tmp/b08-venv to run --smoke
- smoke CPU PASS (1 epoch, 8 imgs, 4 steps); CPU harness 10 epochs PASS (baseline.pt = ckpt epoch idx 2 = epoch 3); time-stop PASS; manifest overlap reject PASS; ZIP range extract excludes test PASS
- verdict: APPROVED; temp venv/test dirs removed
