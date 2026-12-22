"""3B insan figürünü üretir: src/components/body3d/human.bin

Kaynak: MakeHuman temel modeli (CC0 1.0, https://github.com/makehumancommunity/makehuman, data/ klasörü):
  base.obj, default.mhskel, default_weights.mhw, caucasian-male-young.target,
  universal-male-young-maxmuscle-averageweight.target
Bu dosyalar depoda tutulmaz; indirildikleri klasör ilk parametre olarak verilir:
  python -I scripts/body/generate.py <klasör>

Yapılanlar: vücut oranı + kas biçimi uygulanır, 163 kemik 24'e indirilir, yüzey bir kez Catmull-Clark ile
incelterek kas bölgeleri, kas oluğu kabartması ve gölge (AO) hesaplanır. İstemci aynı incelteyi kendisi yapar
(dosyada yalnızca kaba yüzey durur); köşe sırası iki tarafta aynı olmalıdır: köşeler, yüz noktaları, kenar noktaları.
"""
import json, sys
from pathlib import Path
import numpy as np

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parents[2] / 'src/components/body3d/human.bin'
REGIONS = ['trapez', 'omuz', 'gogus', 'biceps', 'triceps', 'onkol', 'karin', 'yan_karin', 'sirt_ust', 'bel',
           'kalca', 'on_bacak', 'arka_bacak', 'baldir']  # utils/bodyRegions.ts REGIONS ile aynı sıra
R = {k: i for i, k in enumerate(REGIONS)}
OTHER, SKIN, EYE, SHORTS = 200, 201, 202, 203
HEIGHT = 1.80

# ─── Oku ─────────────────────────────────────────────────────────
V, F, g = [], {}, None
for l in open(SRC / 'base.obj'):
    if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '): g = l.split()[1]
    elif l.startswith('f '): F.setdefault(g, []).append([int(p.split('/')[0]) - 1 for p in l.split()[1:]])
V = np.array(V)
for fn in ('caucasian-male-young.target', 'universal-male-young-maxmuscle-averageweight.target'):
    for l in open(SRC / fn):
        if l[0] == '#' or not l.strip(): continue
        i, *d = l.split()
        V[int(i)] += [float(x) for x in d]
quads = np.array(F['body'] + F['helper-l-eye'] + F['helper-r-eye'])
floor, top = V[:13380, 1].min(), V[:13380, 1].max()
s = HEIGHT / (top - floor)
V = (V - [0, floor, 0]) * s

# ─── İskelet: 163 → 24 kemik ─────────────────────────────────────
skel = json.load(open(SRC / 'default.mhskel'))
def joint(name): return V[skel['joints'][name]].mean(0)
def head(b): return joint(skel['bones'][b]['head'])
def tail(b): return joint(skel['bones'][b]['tail'])
bones = [('hips', None, (head('upperleg01.L') + head('upperleg01.R')) / 2),
         ('spine', 'hips', head('spine04')), ('chest', 'spine', head('spine02')),
         ('neck', 'chest', head('neck01')), ('head', 'neck', head('head'))]
for S, x in (('L', '.L'), ('R', '.R')):
    bones += [('clav' + S, 'chest', head('clavicle' + x)), ('arm' + S, 'clav' + S, head('upperarm01' + x)),
              ('fore' + S, 'arm' + S, head('lowerarm01' + x)), ('hand' + S, 'fore' + S, head('wrist' + x)),
              ('fing' + S, 'hand' + S, (head('finger2-1' + x) + head('finger5-1' + x)) / 2),
              ('tips' + S, 'fing' + S, (head('finger2-2' + x) + head('finger5-2' + x)) / 2)]
for S, x in (('L', '.L'), ('R', '.R')):
    bones += [('thigh' + S, 'hips', head('upperleg01' + x)), ('shin' + S, 'thigh' + S, head('lowerleg01' + x)),
              ('foot' + S, 'shin' + S, head('foot' + x)), ('toes' + S, 'foot' + S, head('toe2-1' + x))]
BI = {b[0]: i for i, b in enumerate(bones)}
def target_bone(n):
    base, side = (n[:-2], n[-1]) if n[-2:] in ('.L', '.R') else (n, '')
    for pre, to in (('spine05', 'hips'), ('root', 'hips'), ('pelvis', 'hips'), ('spine04', 'spine'), ('spine03', 'spine'),
                    ('spine', 'chest'), ('breast', 'chest'), ('neck', 'neck'), ('clavicle', 'clav'), ('shoulder', 'clav'),
                    ('upperarm', 'arm'), ('lowerarm', 'fore'), ('wrist', 'hand'), ('metacarpal', 'hand'), ('finger1', 'hand'),
                    ('upperleg', 'thigh'), ('lowerleg', 'shin'), ('foot', 'foot'), ('metatarsal', 'foot'), ('toe', 'toes')):
        if base.startswith(pre): return to + side if to + side in BI else to
    if base.startswith('finger'): return ('fing' if base.endswith('-1') else 'tips') + side
    return 'head'
W = np.zeros((len(V), len(bones)))
for name, lst in json.load(open(SRC / 'default_weights.mhw'))['weights'].items():
    b = BI[target_bone(name)]
    for i, w in lst: W[i, b] += w

# Kullanılan köşelere indir; gözler başa bağlı
used = np.unique(quads); remap = -np.ones(len(V), int); remap[used] = np.arange(len(used))
quads = remap[quads]; P = V[used]; W = W[used]
eye = used >= 13380
W[eye] = 0; W[eye, BI['head']] = 1
top4 = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, top4, 1); w4 /= w4.sum(1, keepdims=True)
W = np.zeros_like(W); np.put_along_axis(W, top4, w4, 1)

# ─── Catmull-Clark (bir kez) ──────────────────────────────────────
def subdivide(q, n):
    """Köşe sırası: eski köşeler, yüz noktaları, kenar noktaları (ilk görülme sırası)."""
    ed, efaces, qe = {}, [], np.zeros((len(q), 4), int)
    for f, vs in enumerate(q.tolist()):
        for k in range(4):
            a, b = vs[k], vs[(k + 1) % 4]; key = (a, b) if a < b else (b, a)
            e = ed.get(key)
            if e is None: e = ed[key] = len(efaces); efaces.append([])
            efaces[e].append(f); qe[f, k] = e
    ev = np.array(list(ed.keys()))
    return ev, efaces, qe
ev, efaces, qe = subdivide(quads, len(P))
nv, nf, ne = len(P), len(quads), len(ev)
def refine(A, smooth=True):
    fp = A[quads].mean(1)
    ep = A[ev].mean(1)
    if not smooth: return np.concatenate([A, fp, ep])
    inner = np.array([len(x) == 2 for x in efaces]); two = np.array([x if len(x) == 2 else [x[0], x[0]] for x in efaces])
    e2 = np.where(inner[:, None], (A[ev].sum(1) + fp[two].sum(1)) / 4, ep)
    n = np.zeros(nv); Fs = np.zeros_like(A); Es = np.zeros_like(A); m = np.zeros(nv)
    for k in range(4): np.add.at(n, quads[:, k], 1); np.add.at(Fs, quads[:, k], fp)
    for k in range(2): np.add.at(Es, ev[:, k], ep); np.add.at(m, ev[:, k], 1)
    border = np.zeros(nv, bool); border[ev[~inner].ravel()] = True
    vp = (Fs / n[:, None] + 2 * Es / m[:, None] + (n[:, None] - 3) * A) / n[:, None]
    vp[border] = A[border]
    return np.concatenate([vp, fp, e2])
X = refine(P); SW = refine(W, False)
Q = np.stack([np.stack([quads[:, k], nv + nf + qe[:, k], nv + np.arange(nf), nv + nf + qe[:, (k + 3) % 4]], 1) for k in range(4)], 1).reshape(-1, 4)
N = len(X); is_eye = np.concatenate([eye, eye[quads[:, 0]], eye[ev[:, 0]]])
def normals(X):
    fn = np.cross(X[Q[:, 2]] - X[Q[:, 0]], X[Q[:, 3]] - X[Q[:, 1]]); n = np.zeros_like(X)
    for k in range(4): np.add.at(n, Q[:, k], fn)
    return n / np.linalg.norm(n, axis=1, keepdims=True)
E = np.unique(np.sort(np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]]), 1), axis=0)
deg = np.bincount(E.ravel(), minlength=N)[:, None]
def blur(A, times):
    A = A.reshape(N, -1).astype(float)
    for _ in range(times):
        B = np.zeros_like(A); np.add.at(B, E[:, 0], A[E[:, 1]]); np.add.at(B, E[:, 1], A[E[:, 0]]); A = (A + B / deg) / 2
    return A
Nrm = normals(X)

# ─── Kas bölgeleri: iskelete göre konumdan ───────────────────────
dom = np.array([b[0] for b in bones])[SW.argmax(1)]
J = {b[0]: b[2] for b in bones}
unit = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True)
tag = np.full(N, OTHER); sub = np.zeros(N, int)  # sub: aynı bölge içindeki kas başları (oluk çizmek için)
x, y, z = np.abs(X[:, 0]), X[:, 1], X[:, 2]
sgn = np.where(X[:, 0] >= 0, 1, -1)
front = Nrm[:, 2] > 0
def limb(S, a, b, ref):
    A, B = J[a + S], J[b + S]; ax = unit(B - A); L = np.linalg.norm(B - A)
    r = unit(ref - ax * (ref @ ax)); d = X - A; t = d @ ax / L; p = unit(d - np.outer(d @ ax, ax))
    return t, p @ r, p @ np.cross(ax, r) * (1 if S == 'L' else -1)
torso = np.isin(dom, ['hips', 'spine', 'chest', 'clavL', 'clavR', 'armL', 'armR', 'thighL', 'thighR', 'neck'])
# Gövde
c = torso & front
tag[torso & (y < 1.27) & (y > 0.9)] = R['yan_karin']
tag[c & (y > 0.93) & (y < 1.235) & (x < 0.078 - np.clip(1.02 - y, 0, 1) * 0.35)] = R['karin']
chest_low = 1.262 - 0.03 * np.sin(np.clip(x / 0.15, 0, 1) * np.pi) + 0.35 * np.clip(x - 0.125, 0, 1)
tag[c & (y >= chest_low) & (y < 1.455 - 0.12 * np.clip(0.06 - x, 0, 1)) & (x < 0.215)] = R['gogus']
bk = torso & ~front
tag[bk & (y > 1.0) & (y < 1.43)] = R['sirt_ust']
tag[bk & (y > 0.985) & (y < 1.17) & (x < 0.035 + 0.055 * np.clip((1.17 - y) / 0.13, 0, 1))] = R['bel']
tag[bk & (y > 0.985) & (y < 1.12) & (x >= 0.092)] = R['yan_karin']
tag[torso & ~front & (y > 1.17) & (y < 1.56) & (x < np.interp(y, [1.17, 1.33, 1.44, 1.56], [0.0, 0.062, 0.16, 0.06]))] = R['trapez']
tag[torso & (z < J['armL'][2] + 0.012) & (y > 1.435) & (y < 1.56) & (x < 0.165)] = R['trapez']
tag[bk & (y <= 0.985 + 0.35 * np.clip(x - 0.05, 0, 0.1)) & (y > 0.8)] = R['kalca']
for S, sg in (('L', 1), ('R', -1)):
    side = sgn == sg
    arm, fore, hand = J['arm' + S], J['fore' + S], J['hand' + S]
    t, bi, lat = limb(S, 'arm', 'fore', hand - fore)
    m = side & np.isin(dom, ['arm' + S, 'fore' + S, 'clav' + S]) & (x > 0.165)
    up = m & (t > -0.35) & (t < 1.0)
    tag[up & (bi >= 0.0)] = R['biceps']; tag[up & (bi < 0.0)] = R['triceps']
    out = (X - arm) @ unit(np.array([sg * 0.75, 0.66, 0])); lim = 0.36 + 0.16 * np.clip(out / 0.05, -1.5, 1)
    d = m & (t < lim) & (y > 1.33) & (x > np.where(front, 0.178, 0.17)); tag[d] = R['omuz']
    sub[d] = np.where(bi[d] > 0.55, 1, np.where(bi[d] < -0.5, 2, 0)); tr = tag == R['triceps']
    sub[side & tr] = np.where(lat[side & tr] > 0, 1, 0)
    t2, a2, b2 = limb(S, 'fore', 'hand', np.array([0, 1.0, 0]))
    f = side & np.isin(dom, ['fore' + S, 'hand' + S, 'arm' + S]) & (t2 > 0.02) & (t2 < 0.93) & (t >= 0.9)
    tag[f] = R['onkol']; sub[f] = np.where(a2[f] > 0.1, 1, 0)
    tag[side & np.isin(dom, ['hand' + S, 'fing' + S, 'tips' + S]) & (t2 >= 0.93)] = SKIN
    # Bacak
    t, fr, la = limb(S, 'thigh', 'shin', np.array([0, 0, 1.0]))
    leg = side & np.isin(dom, ['thigh' + S, 'shin' + S, 'hips'])
    q1 = leg & (t > 0.02) & (t < 0.93) & (y < 0.93)
    ant = q1 & (fr > -0.28) & ((y < 0.86) | front); tag[ant] = R['on_bacak']
    # vastus lateralis / rektus / vastus medialis / iç bacak
    ln = la * np.sign(1.0)
    sub[ant] = np.select([fr[ant] < 0.25, np.abs(ln[ant]) < 0.38], [np.where(ln[ant] > 0, 3, 4), 1], np.where(ln[ant] > 0, 2, 5))
    post = q1 & ~ant & (y < 0.815); tag[post] = R['arka_bacak']; sub[post] = np.where(la[post] > 0, 1, 0)
    t, fr, la = limb(S, 'shin', 'foot', np.array([0, 0, 1.0]))
    lo = side & np.isin(dom, ['shin' + S, 'foot' + S, 'thigh' + S]) & (y < J['shin' + S][1] - 0.012)
    cal = lo & (t < 0.8) & (fr < 0.42); tag[cal] = R['baldir']
    sub[cal] = np.where(t[cal] > 0.52, 3, np.where(np.abs(fr[cal]) < 0.35, 2, np.where(la[cal] > 0, 1, 0)))
    tag[side & np.isin(dom, ['foot' + S, 'toes' + S])] = SKIN
ab = tag == R['karin']; sub[ab] = np.digitize(y[ab], [1.045, 1.105, 1.165])
tag[(dom == 'head') | ((dom == 'neck') & (y > 1.5) & (tag == OTHER))] = SKIN
tag[is_eye] = EYE

# ─── Boya: saç, kaş, dudak, göz, şort ────────────────────────────
# Göz parçaları köşe koduyla; saç, kaş ve şort işaretli uzaklıkla verilir (kenar shader'da keskin çizilir)
SCLERA, IRIS, PUPIL = 1, 2, 3
paint = np.zeros(N, int)
el_ = eye & (P[:, 0] > 0); ec = P[el_].mean(0); er = np.ptp(P[el_], 0)[1] / 2
hz = z - ec[2]; hy = y - ec[1]  # göz merkezine göre
line = np.interp(hz, [-0.16, -0.112, -0.1, -0.07, -0.055, -0.046, -0.035, 0.0, 0.03], [-0.05, -0.04, 0.012, 0.016, -0.012, 0.03, 0.044, 0.058, 0.064])
hair = np.where((dom == 'head') & ~is_eye, np.clip(hy - line, -0.03, 0.03), -0.03)
bx = (x - ec[0] - 0.002) / 0.025
brow = 1 - np.maximum(np.abs(hy - (0.0195 + 0.0015 * bx - 0.0035 * bx * bx)) / (0.0042 - 0.0014 * bx), np.abs(bx) * 1.02)
brow = np.where((dom == 'head') & (hz > -0.03) & ~is_eye, np.clip(brow, -1, 1), -1)
paint[is_eye] = SCLERA
r = np.hypot(x - ec[0], y - ec[1]); f = is_eye & (z > ec[2]); paint[f & (r < er * 0.68)] = IRIS; paint[f & (r < er * 0.3)] = PUPIL
cloth = np.clip(np.minimum(0.985 - y, y - 0.69 - 0.12 * np.clip(x - 0.1, -0.1, 0.1)), -0.05, 0.05)

# ─── Kas kabartması: aynı kasın kenarından uzaklık → dolgun göbek, kenarda oluk ─
key = tag * 100 + sub * 2 + (sgn > 0); muscle = tag < 100
edge = np.zeros(N, bool); diff = key[E[:, 0]] != key[E[:, 1]]; edge[E[diff].ravel()] = True
el = np.linalg.norm(X[E[:, 0]] - X[E[:, 1]], axis=1); dist = np.where(edge, 0, 1.0)
for _ in range(60):
    old = dist.copy(); np.minimum.at(dist, E[:, 0], old[E[:, 1]] + el); np.minimum.at(dist, E[:, 1], old[E[:, 0]] + el)
AMP = {'karin': .0055, 'gogus': .006, 'omuz': .005, 'on_bacak': .006, 'arka_bacak': .005, 'baldir': .005, 'biceps': .005,
       'triceps': .005, 'onkol': .003, 'sirt_ust': .005, 'trapez': .005, 'bel': .004, 'kalca': .003, 'yan_karin': .0015}
amp = np.array([1.5 * AMP[REGIONS[t]] if t < 100 else 0 for t in tag])
relief = np.where(muscle, amp * (np.sqrt(np.clip(dist / 0.028, 0, 1)) - 0.45), 0)
relief = blur(relief, 3)[:, 0]; relief[is_eye] = 0
soft = blur(cloth > 0, 4)[:, 0]
flat = ((blur(X, 25) - X) * Nrm).sum(1)  # kumaş: çukurları köprüler
relief = np.clip(relief * (1 - 0.75 * soft) + soft * (0.0035 + np.clip(flat, 0, 0.006)), -0.01, 0.01)
relief = np.clip(relief + 0.004 * blur(hair > 0, 2)[:, 0], -0.01, 0.01)

# ─── Gölge: yüzeyin çukurluğu (birkaç ölçekte) ───────────────────
Y = X + Nrm * relief[:, None]; Yn = normals(Y); occ = np.zeros(N)
for times, gain in ((3, 120), (14, 48), (50, 15)): occ += np.clip(((blur(Y, times) - Y) * Yn).sum(1) * gain, -0.15, 0.6)
ao = blur(np.clip(1 - occ, 0.25, 1), 1)[:, 0]
print('bölge köşe sayısı', {r: int((tag == i).sum()) for r, i in R.items()}, 'köşe', N, 'kaba', nv)

# ─── Paketle ─────────────────────────────────────────────────────
mn, sz = P.min(0), np.ptp(P, 0)
top4 = np.argsort(-W, 1)[:, :4]; w4 = np.round(np.take_along_axis(W, top4, 1) * 255).astype(int)
w4[:, 0] += 255 - w4.sum(1)
meta = {'nv': nv, 'nf': nf, 'n': N, 'min': mn.round(6).tolist(), 'size': sz.round(6).tolist(), 'relief': 0.01,
        'across': [np.round(unit(head('finger2-1.' + S) - head('finger5-1.' + S)), 4).tolist() for S in 'LR'],
        'bones': [[n, BI[p] if p else -1, *np.round(h, 5).tolist()] for n, p, h in bones]}
j = json.dumps(meta, separators=(',', ':')).encode(); j += b' ' * (-(len(j) + 4) % 4)
flat = quads.ravel().astype(np.int64); delta = np.diff(flat, prepend=0) & 0xffff
OUT.write_bytes(b''.join([np.uint32(len(j)).tobytes(), j,
    np.round((P - mn) / sz * 65535).astype('<u2').tobytes(), delta.astype('<u2').tobytes(),
    top4.astype('u1').tobytes(), w4.astype('u1').tobytes(), tag.astype('u1').tobytes(),
    np.clip(np.round(relief / 0.01 * 127), -127, 127).astype('i1').tobytes(), np.round(ao * 255).astype('u1').tobytes(), paint.astype('u1').tobytes(),
    *[np.round(a * 127).astype('i1').tobytes() for a in (hair / 0.03, brow, cloth / 0.05)]]))
print(f'{OUT.name}: {OUT.stat().st_size / 1024:.0f} KB')
