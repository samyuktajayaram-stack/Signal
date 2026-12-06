# signal-ai-resemblance

Signal's own trained model. It gives a score for **how much a picture resembles images that X Community Notes described as AI-made**. It is a resemblance, not an AI detector: Signal shows it as a faint or medium cue, never as strong, and never as a verdict.

| | |
|---|---|
| File | `signal-ai-resemblance.json` (all weights, about 4 MB; base64 float32 arrays) |
| Input | a picture → CLIP ViT-B/32 image embeddings (`Xenova/clip-vit-base-patch32`, quantized), L2-normalised: the standard view (512) + the mean of five native-resolution 224 px crops (the four corners and the centre; 512) = 1024 numbers. If the picture is smaller than 224 px, the standard view is repeated. |
| Model | StandardScaler → SVM with RBF kernel (C = 3.0, gamma = 0.000977, class_weight = balanced), 791 support vectors, Platt-scaled to a probability |
| Training data | 845 images from posts that got X Community Notes (CONVEX dataset): 307 noted as AI-made, 538 noted as edited or miscaptioned. |
| Evaluation | nested cross-validation, 5 folds × 3, **grouped by account** (no account is in both training and test). AUC 0.803 ± 0.038 (logistic regression: 0.794) |
| Thresholds | faint from 0.3863 (precision 0.65, recall 0.7 on noted posts, out-of-fold) · medium from 0.6351 (precision 0.801, recall 0.446) |
| Runs in | plain JavaScript in Signal's helper (`helper/lib/ai-model.mjs`), about 1 ms per picture after CLIP. Matches scikit-learn's decision values exactly; its probabilities agree within 0.002. |

**What it learned, and what it didn't.** All the training images are from posts that got a Community Note. Some were noted as AI-made; the rest were noted as edited or miscaptioned. So the model separates "looks like the AI-made ones people noted" from "looks like other noted images". It has not seen ordinary photos, so it will sometimes score them high. That is why it's never shown as strong, and why Signal always says where the cue comes from.

**Retraining.** See `training/README.md`. `training/export_model.py` writes this file.
