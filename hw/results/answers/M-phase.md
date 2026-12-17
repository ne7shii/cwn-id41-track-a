# คำตอบของ AI · ระยะ M (BloodCount · Vast.ai 66490080 · 2 × RTX 3090)

| ขั้น | ไฟล์ | สรุป |
|---|---|---|
| M1 | `results/train/DATA-CARD.md` · `split.json` | train 255 · validation 73 · ไม่ซ้อนกับ manifest ของชุดลับ |
| M2 | `train-config.json` · `train-log.csv` (960 step) · `val-log.csv` (60 epoch) · `curves.png` · `model-card.json` | YOLO11s fine-tune 60 epoch 220 วินาที · best epoch 47 · mAP50 0.93 · conf 0.46 · รอบแรกล้มเพราะ AMP (val loss non-finite) แก้เป็น `amp=False` |
| M3 | `val_predictions.jsonl` · `val_scores.json` | status_agreement Baseline 63.0 → เทรน 89.0 (+26.0) · error 0 · ยิงผ่าน NGINX ครบ 8 upstream |
| M4 | `COMPARE.md` | ผิดบน validation 8 ภาพ (rbc ในเฉลยต่ำ 6 · plt 3→4 2) · ชุดลับที่เห็นว่าผิด 3 id (`3f8f62d8` · `47ec7949` · `6f22b179`) · ไม่พบ overfitting ที่มีนัย (val_loss ต่ำสุด epoch 44 ทรงตัวถึง 60) |
