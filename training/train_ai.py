"""Retrains Signal's "resembles images noted as AI-made" model and scores the feed.

  python3 training/train_ai.py --feats training/data/feats_b32.jsonl --real training/data/posts.csv [--extra public_posts.csv]

Features: CLIP image embeddings of each post's first image, the standard view plus the mean of five native-resolution
crops (made by feats.mjs). Labels: CONVEX's Community-Noted posts, AI-made (1) vs edited or miscaptioned (0).
Optional extra negatives: ordinary photos from large public accounts that are NOT in the feed.

Honesty rules: model choice and the reported AUC come from nested cross-validation grouped by account (no account is in
both train and test), on the noted posts only. Every noted post is scored out-of-fold, by a model that never saw it.
Writes training/ai_scores.json (evaluation, thresholds and out-of-fold scores); then training/export_model.py
writes the model Signal runs (models/signal-ai-resemblance.json).
"""
import argparse, json, csv, base64, os, numpy as np, warnings
warnings.filterwarnings('ignore')
from sklearn.linear_model import LogisticRegression
from sklearn.svm import SVC
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import StratifiedGroupKFold, GridSearchCV, StratifiedKFold
from sklearn.metrics import roc_auc_score

ap = argparse.ArgumentParser()
ap.add_argument('--feats', nargs='+', required=True); ap.add_argument('--tag', nargs='+', default=None)
ap.add_argument('--real', required=True); ap.add_argument('--feed', default=''); ap.add_argument('--extra', default=None)
ap.add_argument('--out', default=os.path.join(os.path.dirname(__file__), 'ai_scores.json'))
ap.add_argument('--reps', type=int, default=3)
a = ap.parse_args()
dec = lambda s: np.frombuffer(base64.b64decode(s), dtype=np.float32)
def load(f):
    F = {}
    for l in open(f):
        x = json.loads(l)
        if x.get('v0'): F[x['f']] = np.concatenate([dec(x['v0']), dec(x['vn']) if x.get('vn') else dec(x['v0'])])
    return F
FS = [load(f) for f in a.feats]
feat = lambda img: np.concatenate([F[img] for F in FS]) if all(img in F for F in FS) else None

R = {r['id'].lstrip('X'): r for r in csv.DictReader(open(a.real))}
ids = [i for i in R if feat(f'{i}_0.jpg') is not None]
X = np.array([feat(f'{i}_0.jpg') for i in ids]); y = np.array([R[i]['label'] == 'ai_generated' for i in ids]).astype(int)
g = np.array([R[i]['account_key'] or i for i in ids])
src = lambda p: list(csv.DictReader(open(p))) if os.path.exists(p) else []
feed_rows = src(os.path.join(a.feed, 'flagged.csv')) + src(os.path.join(a.feed, 'ordinary.csv')) + src(os.path.join(a.feed, 'public.csv'))
feed_ids = [r['id'].lstrip('X') for r in feed_rows]
E = [r for r in (src(a.extra) if a.extra else []) if r['id'].lstrip('X') not in feed_ids]
XE = np.array([v for v in (feat(r['images'].split('|')[0]) for r in E) if v is not None]) if E else np.zeros((0, X.shape[1]))
print(f'{len(ids)} noted posts ({y.sum()} AI-made) from {len(set(g))} accounts · {len(XE)} extra ordinary photos · {X.shape[1]} features')

CANDS = {
  'logistic regression': (lambda: make_pipeline(StandardScaler(), LogisticRegression(max_iter=5000, class_weight='balanced')), {'logisticregression__C': [0.0005, 0.001, 0.002, 0.005, 0.01]}),
  'SVM (RBF)': (lambda: make_pipeline(StandardScaler(), SVC(class_weight='balanced', probability=True, random_state=0)), {'svc__C': [0.3, 1, 3]}),
}
def fit_on(est, grid, Xtr, ytr, seed):
    Xa = np.vstack([Xtr, XE]) if len(XE) else Xtr; ya = np.concatenate([ytr, np.zeros(len(XE), int)]) if len(XE) else ytr
    return GridSearchCV(est(), grid, cv=StratifiedKFold(4, shuffle=True, random_state=seed), scoring='roc_auc', n_jobs=-1).fit(Xa, ya)

res = {}
for name, (est, grid) in CANDS.items():
    sc = []
    for r in range(a.reps):
        for tr, te in StratifiedGroupKFold(5, shuffle=True, random_state=r).split(X, y, g):
            m = fit_on(est, grid, X[tr], y[tr], r); sc.append(roc_auc_score(y[te], m.predict_proba(X[te])[:, 1]))
    res[name] = (np.mean(sc), np.std(sc)); print(f'  {name:22s} AUC {np.mean(sc):.3f} ± {np.std(sc):.3f} (nested, grouped by account)')
best = max(res, key=lambda k: res[k][0]); est, grid = CANDS[best]

# out-of-fold scores for every noted post
oof = np.zeros(len(ids)); eoof = []
for tr, te in StratifiedGroupKFold(5, shuffle=True, random_state=11).split(X, y, g):
    m = fit_on(est, grid, X[tr], y[tr], 11); oof[te] = m.predict_proba(X[te])[:, 1]
print(f'  out-of-fold AUC {roc_auc_score(y, oof):.3f}')
def at(t):
    f = oof >= t; tp = int((f & (y == 1)).sum()); return {'t': round(float(t), 4), 'precision': round(tp / max(1, f.sum()), 3), 'recall': round(tp / y.sum(), 3), 'flagged': int(f.sum())}
ts = np.unique(np.round(oof, 4))
def first(prec):
    for t in ts:
        s = at(t)
        if s['flagged'] >= 15 and s['precision'] >= prec: return s
    return at(ts[-15])
med, low = first(0.80), first(0.65)
print(f'  medium from {med}  ·  faint from {low}')

final = fit_on(est, grid, X, y, 11)
scores = {i: {'p': round(float(p), 3), 'how': 'out-of-fold'} for i, p in zip(ids, oof)}
for r in feed_rows:
    i = r['id'].lstrip('X')
    if i in scores: continue
    imgs = [x for x in (r.get('images') or '').split('|') if x] or [f'{i}_0.jpg']
    v = feat(imgs[0])
    if v is not None: scores[i] = {'p': round(float(final.predict_proba(v[None])[0, 1]), 3), 'how': 'full model'}
fp = None
if len(XE):  # how often ordinary public photos cross the thresholds, scored out-of-fold as well
    pe = np.zeros(len(XE)); idx = np.arange(len(XE))
    for k in range(5):
        te = idx[k::5]; keep = np.setdiff1d(idx, te)
        Xa = np.vstack([X, XE[keep]]); ya = np.concatenate([y, np.zeros(len(keep), int)])
        mm = GridSearchCV(est(), grid, cv=StratifiedKFold(4, shuffle=True, random_state=1), scoring='roc_auc', n_jobs=-1).fit(Xa, ya); pe[te] = mm.predict_proba(XE[te])[:, 1]
    fp = {'faint': round(float((pe >= low['t']).mean()), 3), 'medium': round(float((pe >= med['t']).mean()), 3), 'n': int(len(XE))}
    print(f'  ordinary public photos over the thresholds: faint {fp["faint"]:.1%}, medium {fp["medium"]:.1%} (n={len(XE)})')
names = a.tag or [os.path.basename(f).replace('feats_', '').replace('.jsonl', '') for f in a.feats]
out = {'model': {'name': f'CLIP {"+".join(names)} (standard view + native crops) · {best}', 'auc': round(res[best][0], 3), 'auc_sd': round(res[best][1], 3),
                 'all': {k: round(v[0], 3) for k, v in res.items()}, 'cv': f'nested 5-fold × {a.reps}, grouped by account', 'n': len(ids), 'extra_negatives': int(len(XE)),
                 'low': low['t'], 'medium': med['t'], 'at_low': low, 'at_medium': med, 'ordinary_over': fp}, 'scores': scores}
json.dump(out, open(a.out, 'w'), indent=None)
print(f'Wrote {a.out}: {len(scores)} scores')
