# python3 training/export_model.py training/data/feats_b32.jsonl training/data/posts.csv training/ai_scores.json models/signal-ai-resemblance.json
#
# Refit Signal's image model exactly as train_ai.py does (CLIP B/32 standard view + native crops, SVM RBF chosen by
# nested CV), then export everything needed to run it anywhere: scaler, support vectors, dual coefficients, Platt.
import json, csv, base64, sys, numpy as np, warnings
warnings.filterwarnings('ignore')
from sklearn.svm import SVC
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import GridSearchCV, StratifiedKFold
feats, real, scores_path, out = sys.argv[1:5]
dec = lambda s: np.frombuffer(base64.b64decode(s), dtype=np.float32)
F = {}
for l in open(feats):
    x = json.loads(l)
    if x.get('v0'): F[x['f']] = np.concatenate([dec(x['v0']), dec(x['vn']) if x.get('vn') else dec(x['v0'])])
R = {r['id'].lstrip('X'): r for r in csv.DictReader(open(real))}
ids = [i for i in R if f'{i}_0.jpg' in F]
X = np.array([F[f'{i}_0.jpg'] for i in ids]); y = np.array([R[i]['label'] == 'ai_generated' for i in ids]).astype(int)
print(len(ids), 'noted posts,', y.sum(), 'noted as AI-made,', X.shape[1], 'features')
est = lambda: make_pipeline(StandardScaler(), SVC(class_weight='balanced', probability=True, random_state=0))
g = GridSearchCV(est(), {'svc__C': [0.3, 1, 3]}, cv=StratifiedKFold(4, shuffle=True, random_state=11), scoring='roc_auc', n_jobs=-1).fit(X, y)
m = g.best_estimator_; sc, svc = m.named_steps['standardscaler'], m.named_steps['svc']
print('C =', g.best_params_, 'support vectors', svc.support_vectors_.shape)
A = json.load(open(scores_path))['model']
b64 = lambda a: base64.b64encode(np.asarray(a, dtype=np.float32).tobytes()).decode()
model = {
  'name': 'signal-ai-resemblance', 'version': 1,
  'what': 'How much an image resembles images that X Community Notes described as AI-made. A resemblance, not a detector.',
  'features': 'CLIP ViT-B/32 (Xenova/clip-vit-base-patch32, quantized) image embedding, L2-normalised: [standard view (512), mean of five native-resolution 224px crops: four corners and centre (512)]; if the image is smaller than 224px the standard view is repeated.',
  'classifier': 'StandardScaler + SVC(kernel=rbf, class_weight=balanced, probability=True); C chosen by 4-fold CV',
  'C': float(svc.C), 'gamma': float(svc._gamma), 'n_features': int(X.shape[1]),
  'mean': b64(sc.mean_), 'scale': b64(sc.scale_),
  'sv': b64(svc.support_vectors_), 'n_sv': int(svc.support_vectors_.shape[0]),
  'coef': b64(svc.dual_coef_[0]), 'intercept': float(svc.intercept_[0]),
  'probA': float(svc.probA_[0]), 'probB': float(svc.probB_[0]),
  'thresholds': {'faint': A['low'], 'medium': A['medium']},
  'evaluation': {k: A[k] for k in ['auc', 'auc_sd', 'all', 'cv', 'n', 'at_low', 'at_medium']},
  'trained_on': f'{len(ids)} images from posts that got X Community Notes (CONVEX dataset): {int(y.sum())} noted as AI-made, {int(len(y)-y.sum())} noted as edited or miscaptioned.',
}
json.dump(model, open(out, 'w'))
# parity check by hand, the way the JavaScript does it
Z = (X - sc.mean_) / sc.scale_
K = np.exp(-svc._gamma * ((Z[:, None, :] - svc.support_vectors_[None]) ** 2).sum(-1))
d = K @ svc.dual_coef_[0] + svc.intercept_[0]
p = 1 / (1 + np.exp(svc.probA_[0] * d + svc.probB_[0]))
pk = m.predict_proba(X)[:, 1]
print('by-hand vs sklearn, max diff', np.abs(p - pk).max(), ' sign check', np.corrcoef(p, pk)[0, 1])
print('decision diff', np.abs(d - m.decision_function(X)).max())
