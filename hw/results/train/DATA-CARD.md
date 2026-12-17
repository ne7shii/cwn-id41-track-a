# BloodCount dataset

[Roboflow 100 BCCD v2](https://universe.roboflow.com/roboflow-100/bccd-ouzjz/dataset/2) · CC BY 4.0

Official split membership is preserved.
IDs are image filename stems. SHA-256 covers the original image bytes.
Only train and valid are loaded. Validation selects the checkpoint and confidence threshold.

| Split | Images | Class | ID | Images containing class | Boxes |
|---|---:|---|---:|---:|---:|
| train | 255 | Platelets | 0 | 139 | 249 |
| train | 255 | RBC | 1 | 243 | 2938 |
| train | 255 | WBC | 2 | 252 | 263 |
| val | 73 | Platelets | 0 | 42 | 76 |
| val | 73 | RBC | 1 | 72 | 819 |
| val | 73 | WBC | 2 | 71 | 72 |

Total images: 328.
All image hashes checked against the 36-row hidden manifest. No overlap.
