# Training Signal's image model

Everything needed to reproduce `models/signal-ai-resemblance.json`.

| File | What |
|---|---|
| `data/posts.csv` | the 845 noted posts with a picture: label (`ai_generated`, or edited / miscaptioned), note text, date, follower counts. Handles of accounts with fewer than 100,000 followers are removed, and `account_key` is a hashed id, used only to keep each account's posts in one cross-validation fold. |
| `data/feats_b32.jsonl` | CLIP ViT-B/32 features for each first picture: `v0` the standard view, `vn` the mean of five native-resolution crops (base64 float32) |
| `data/feats_l14.jsonl` | the same with CLIP ViT-L/14 (tried; B/32 did as well, and it is much smaller to run) |
| `feats.mjs` | makes those features from a folder of pictures |
| `train_ai.py` | compares logistic regression and an RBF SVM by nested cross-validation grouped by account, picks thresholds from out-of-fold scores, and writes `ai_scores.json` |
| `export_model.py` | refits the chosen model on all posts and writes `models/signal-ai-resemblance.json`, checking its maths against scikit-learn |
| `ai_scores.json` | the evaluation and the out-of-fold score of every noted post |

```
pip install scikit-learn numpy
python3 training/train_ai.py --feats training/data/feats_b32.jsonl --real training/data/posts.csv
python3 training/export_model.py training/data/feats_b32.jsonl training/data/posts.csv training/ai_scores.json models/signal-ai-resemblance.json
```

To make features from new pictures: `npm run models -- --large` (if you want ViT-L/14), then
`node training/feats.mjs Xenova/clip-vit-base-patch32 q8 training/data/feats_new.jsonl <folder of pictures>`.
