"""3B insan figürlerini üretir: src/components/body3d/human.bin (erkek) ve woman.bin (kadın)

Kaynak: MakeHuman temel modeli (CC0 1.0, https://github.com/makehumancommunity/makehuman, data/ klasörü):
  base.obj, default.mhskel, default_weights.mhw, caucasian-male-young.target,
  universal-male-young-maxmuscle-averageweight.target; kadın için caucasian-female-young.target,
  universal-female-young-averagemuscle-averageweight.target, universal-female-young-maxmuscle-averageweight.target,
  female-young-averagemuscle-averageweight-averagecup-maxfirmness.target
Bu dosyalar depoda tutulmaz; indirildikleri klasör ilk parametre olarak verilir:
  python -I scripts/body/generate.py <klasör>

Yapılanlar: vücut oranı + kas biçimi uygulanır, 163 kemik 28'e indirilir, yüzey bir kez Catmull-Clark ile
incelterek kas bölgeleri, kas oluğu kabartması ve gölge (AO) hesaplanır. İstemci aynı incelteyi kendisi yapar
(dosyada yalnızca kaba yüzey durur); köşe sırası iki tarafta aynı olmalıdır: köşeler, yüz noktaları, kenar noktaları.
Kadın figüründe kas bölgeleri ve boya erkekten köşe numarasıyla alınır; eklemler erkeğinkiyle hizalanır ki
moves.ts'teki aynı pozlar iki gövdede de ayak yere basarak ve el barı tutarak çalışsın.
"""
import json, sys
from pathlib import Path
import numpy as np

SRC = Path(sys.argv[1])
OUT_DIR = Path(__file__).resolve().parents[2] / 'src/components/body3d'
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
V0 = np.array(V)
skel = json.load(open(SRC / 'default.mhskel'))
weights = json.load(open(SRC / 'default_weights.mhw'))['weights']

def morph(targets):
    V = V0.copy()
    for fn, k in targets:
        for l in open(SRC / fn):
            if l[0] == '#' or not l.strip(): continue
            i, *d = l.split()
            V[int(i)] += [k * float(x) for x in d]
    return V

def align(bones, P, W, JM):
    """Eklemleri erkeğinkiyle aynı yüksekliğe ve uzuv boyuna getirir; omuz ve kalça genişliği kadının kalır."""
    J = {b[0]: b[2] for b in bones}; N = {}
    for b, _, h in bones:
        S = b[-1] if b[-1] in 'LR' else ''; c = b[:-1] if S else b
        if c in ('clav', 'arm', 'thigh'): N[b] = np.array([h[0], *JM[b][1:]])
        elif c in ('fore', 'hand', 'shin', 'foot'):  # erkeğin uzuv boyu, kadının açısı; bacakta yükseklik erkekle aynı
            up = {'fore': 'arm', 'hand': 'fore', 'shin': 'thigh', 'foot': 'shin'}[c] + S; d = JM[b] - JM[up]
            N[b] = N[up] + d if c in ('fore', 'hand') else np.array([h[0], *JM[b][1:]])
        elif c in ('fing', 'tips', 'thum', 'thut', 'toes'):
            up = {'fing': 'hand', 'tips': 'fing', 'thum': 'hand', 'thut': 'thum', 'toes': 'foot'}[c] + S; N[b] = N[up] + (JM[b] - JM[up] if c == 'toes' else h - J[up])
        else:
            k = np.clip((h[1] - J['hips'][1]) / (J['armL'][1] - J['hips'][1]), 0, 1); z0 = JM['hips'][2] - J['hips'][2]; z1 = JM['armL'][2] - J['armL'][2]
            N[b] = np.array([0, JM[b][1], h[2] + z0 + (z1 - z0) * k])
    child = {'hips': 'spine', 'spine': 'chest', 'chest': 'neck', 'neck': 'head'}
    for S in 'LR': child.update({'clav' + S: 'arm' + S, 'arm' + S: 'fore' + S, 'fore' + S: 'hand' + S, 'thigh' + S: 'shin' + S, 'shin' + S: 'foot' + S})
    R_ = np.zeros_like(P)
    for i, (b, _, h) in enumerate(bones):
        d = P - h
        if b in child:
            a, a2 = J[child[b]] - h, N[child[b]] - N[b]; la, lb = np.linalg.norm(a), np.linalg.norm(a2); a, a2 = a / la, a2 / lb
            d = d + np.outer(d @ a, a) * (lb / la - 1)
            c, k = np.cross(a, a2), a @ a2; K = np.array([[0, -c[2], c[1]], [c[2], 0, -c[0]], [-c[1], c[0], 0]])
            d = d @ (np.eye(3) + K + K @ K / (1 + k)).T
        elif b[:4] in ('foot', 'toes'):  # taban yerde kalsın
            S = b[-1]; lz = (N['toes' + S] - N['foot' + S])[2] / (J['toes' + S] - J['foot' + S])[2]
            y = P[:, 1] * N['foot' + S][1] / J['foot' + S][1] - N[b][1]
            d = np.stack([d[:, 0], y, d[:, 2] * lz], 1)
        R_ += W[:, [i]] * (N[b] + d)
    print('eklem farkı (cm)', {b: np.round((N[b] - J[b]) * 100, 1).tolist() for b in ('hips', 'chest', 'armL', 'foreL', 'handL', 'shinL', 'footL', 'toesL')})
    return [(b, p, N[b]) for b, p, _ in bones], R_

def smooth_top(P, quads, W, BI):
    """Spor üstün altındaki yüzey ayrıntısını yumuşatır (kumaş gibi)."""
    e = np.unique(np.sort(np.concatenate([quads[:, [k, (k + 1) % 4]] for k in range(4)]), 1), axis=0)
    deg = np.bincount(e.ravel(), minlength=len(P))[:, None]
    m = np.clip((P[:, 1] - 1.2) / 0.03, 0, 1) * np.clip((1.39 - P[:, 1]) / 0.03, 0, 1) * (P[:, 2] > 0.02) * np.clip((0.17 - np.abs(P[:, 0])) / 0.02, 0, 1)
    m = (m * (W[:, BI['chest']] + W[:, BI['spine']] > 0.5))[:, None]; Q = P.copy()
    chest = m[:, 0] > 0
    for sg in (1, -1):  # göğüs ucu: kumaşın altında düz kalsın
        c = P[np.flatnonzero(chest & (P[:, 0] * sg > 0.05))]; tip = c[c[:, 2].argmax()]
        w = np.clip((0.05 - np.linalg.norm(P - tip, axis=1)) / 0.02, 0, 1)[:, None] * (m > 0)
        for k in range(150):
            B = np.zeros_like(Q); np.add.at(B, e[:, 0], Q[e[:, 1]]); np.add.at(B, e[:, 1], Q[e[:, 0]]); Q = Q + 0.6 * w * (B / deg - Q)
    for k in range(9):
        B = np.zeros_like(Q); np.add.at(B, e[:, 0], Q[e[:, 1]]); np.add.at(B, e[:, 1], Q[e[:, 0]])
        Q = Q + 0.6 * m * (B / deg - Q)
    return Q

def soften_crotch(P, quads, W):
    """Ağ bölgesinde kalça-bacak ağırlık geçişini yumuşatır; yoksa çömelince orta çizgi aşağıda uç gibi kalır."""
    e = np.unique(np.sort(np.concatenate([quads[:, [k, (k + 1) % 4]] for k in range(4)]), 1), axis=0)
    deg = np.bincount(e.ravel(), minlength=len(P))[:, None]
    m = (np.clip((0.075 - np.abs(P[:, 0])) / 0.04, 0, 1) * np.clip((0.925 - P[:, 1]) / 0.03, 0, 1) * np.clip((P[:, 1] - 0.77) / 0.04, 0, 1))[:, None]
    for _ in range(40):
        B = np.zeros_like(W); np.add.at(B, e[:, 0], W[e[:, 1]]); np.add.at(B, e[:, 1], W[e[:, 0]]); W = W + 0.6 * m * (B / deg - W)
    return W

def bun(P, W, BI):
    """Topuz: başın tepesinde, önden de görünen küre (küpten)."""
    g = np.linspace(-1, 1, 6); vs, qs, idx = [], [], {}
    def at(p):
        k = tuple(np.round(p, 5))
        if k not in idx: idx[k] = len(vs); vs.append(np.array(p) / np.linalg.norm(p))
        return idx[k]
    for ax in range(3):
        for sg in (-1, 1):
            for i in range(5):
                for j in range(5):
                    c = []
                    for u, w in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                        p = [0, 0, 0]; p[ax] = sg; p[(ax + 1) % 3] = g[u]; p[(ax + 2) % 3] = g[w]; c.append(at(p))
                    qs.append(c if sg > 0 else c[::-1])
    hd = P[W[:, BI['head']] > 0.9]; top = hd[:, 1].max(); back_ = hd[hd[:, 1] > top - 0.1]; zb = back_[:, 2].min()
    return np.array(vs) * [0.046, 0.04, 0.044] + [0, top + 0.012, zb + 0.062], np.array(qs)

def build(V, fname, male=None):
    quads = np.array(F['body'] + F['helper-l-eye'] + F['helper-r-eye'])
    floor, top = V[:13380, 1].min(), V[:13380, 1].max()
    s = HEIGHT / (top - floor)
    V = (V - [0, floor, 0]) * s

    # ─── İskelet: 163 → 28 kemik ─────────────────────────────────────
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
                  ('tips' + S, 'fing' + S, (head('finger2-2' + x) + head('finger5-2' + x)) / 2),
                  ('thum' + S, 'hand' + S, head('finger1-2' + x)), ('thut' + S, 'thum' + S, head('finger1-3' + x))]
    for S, x in (('L', '.L'), ('R', '.R')):
        bones += [('thigh' + S, 'hips', head('upperleg01' + x)), ('shin' + S, 'thigh' + S, head('lowerleg01' + x)),
                  ('foot' + S, 'shin' + S, head('foot' + x)), ('toes' + S, 'foot' + S, head('toe2-1' + x))]
    BI = {b[0]: i for i, b in enumerate(bones)}
    def target_bone(n):
        base, side = (n[:-2], n[-1]) if n[-2:] in ('.L', '.R') else (n, '')
        for pre, to in (('spine05', 'hips'), ('root', 'hips'), ('pelvis', 'hips'), ('spine04', 'spine'), ('spine03', 'spine'),
                        ('spine', 'chest'), ('breast', 'chest'), ('neck', 'neck'), ('clavicle', 'clav'), ('shoulder', 'clav'),
                        ('upperarm', 'arm'), ('lowerarm', 'fore'), ('wrist', 'hand'), ('metacarpal', 'hand'), ('finger1-1', 'hand'),
                        ('upperleg', 'thigh'), ('lowerleg', 'shin'), ('foot', 'foot'), ('metatarsal', 'foot'), ('toe', 'toes')):
            if base.startswith(pre): return to + side if to + side in BI else to
        if base in ('finger1-2', 'finger1-3'): return ('thum' if base[-1] == '2' else 'thut') + side
        if base.startswith('finger'): return ('fing' if base.endswith('-1') else 'tips') + side
        return 'head'
    W = np.zeros((len(V), len(bones)))
    for name, lst in weights.items():
        b = BI[target_bone(name)]
        for i, w in lst: W[i, b] += w

    # Kullanılan köşelere indir; gözler başa bağlı
    used = np.unique(quads); remap = -np.ones(len(V), int); remap[used] = np.arange(len(used))
    quads = remap[quads]; P = V[used]; W = W[used]
    eye = used >= 13380
    W[eye] = 0; W[eye, BI['head']] = 1
    W = soften_crotch(P, quads, W)
    top4 = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, top4, 1); w4 /= w4.sum(1, keepdims=True)
    W = np.zeros_like(W); np.put_along_axis(W, top4, w4, 1)

    if male:
        bones, P = align(bones, P, W, male['J'])
        P = smooth_top(P, quads, W, BI)
        bun_v, bun_q = bun(P, W, BI)
        quads = np.concatenate([quads, bun_q + len(P)]); eye = np.concatenate([eye, np.zeros(len(bun_v), bool)])
        P = np.concatenate([P, bun_v]); hw = np.zeros((len(bun_v), W.shape[1])); hw[:, BI['head']] = 1; W = np.concatenate([W, hw])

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
    def reuse(ref, name, fill):
        a, i, j = ref[name], ref['nv'], ref['nv'] + ref['nf']  # sonradan eklenen köşeler (topuz) her parçanın sonunda durur
        pad = lambda n: np.full(n, fill, a.dtype)
        return np.concatenate([a[:i], pad(nv - i), a[i:j], pad(nf - ref['nf']), a[j:], pad(N - nv - nf - (len(a) - j))])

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
        tag[side & np.isin(dom, ['hand' + S, 'fing' + S, 'tips' + S, 'thum' + S, 'thut' + S]) & (t2 >= 0.93)] = SKIN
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
    if male: tag, sub = reuse(male, 'tag', SKIN), reuse(male, 'sub', 0)

    # ─── Boya: saç, kaş, dudak, göz, şort ────────────────────────────
    # Göz parçaları köşe koduyla; saç, kaş ve şort işaretli uzaklıkla verilir (kenar shader'da keskin çizilir)
    SCLERA, IRIS, PUPIL, LIP = 1, 2, 3, 4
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
    waist = 1.02 + 0.045 * np.clip((0.02 - z) / 0.08, 0, 1)  # bel: kasığı ve kalçanın üstünü kapatır, arkada biraz daha yüksek
    cloth = np.clip(np.minimum(waist - y, y - 0.69 - 0.12 * np.clip(x - 0.1, -0.1, 0.1)), -0.05, 0.05)
    cloth[np.char.startswith(dom, 'fore') | np.char.startswith(dom, 'hand') | np.char.startswith(dom, 'fing') | np.char.startswith(dom, 'tips') | np.char.startswith(dom, 'thu')] = -0.05  # parmaklar şort hizasında durur

    if male:
        paint, hair, brow = reuse(male, 'paint', 0), reuse(male, 'hair', 0.03), np.clip(reuse(male, 'brow', -1.0) * 1.15 - 0.16, -1, 1)
        lip = (dom == 'head') & ~is_eye & (z > z[(dom == 'head')].max() - 0.05) & (x < 0.026)
        paint[lip & (np.abs(y - 1.6085) < 0.0115 * (1 - (x / 0.027) ** 2))] = LIP
        # Şortun paçası erkekle aynı; üstte askılı spor üst
        smin = lambda a, b, k: np.minimum(a, b) - np.clip(k - np.abs(a - b), 0, None) ** 2 / (4 * k)
        strap = np.minimum(0.025 - np.abs(x - 0.09), y - 1.3)
        body_ = smin(smin(y - 1.195, 1.372 - y, 0.01), 0.166 - x - 0.35 * np.clip(y - 1.28, 0, 0.12) + 0.5 * np.clip(1.3 - y, 0, 0.1), 0.05)
        top_ = np.where(np.isin(dom, ['spine', 'chest', 'clavL', 'clavR', 'armL', 'armR', 'neck']), -smin(-body_, -strap, 0.025), -0.05)
        # Bel kendi boyuna göre düz çizilir (erkekten alınan çizgi önde aşağı sarkıyordu)
        legs_ = reuse(male, 'cloth', -0.05); torso = np.isin(dom, ['hips', 'spine', 'thighL', 'thighR']) & (y > 0.9)
        legs_[torso] = np.minimum(waist + 0.012 - y, 0.05)[torso]
        cloth = np.clip(np.maximum(legs_, top_), -0.05, 0.05)

    # ─── Kas kabartması: aynı kasın kenarından uzaklık → dolgun göbek, kenarda oluk ─
    key = tag * 100 + sub * 2 + (sgn > 0); muscle = tag < 100
    edge = np.zeros(N, bool); diff = key[E[:, 0]] != key[E[:, 1]]; edge[E[diff].ravel()] = True
    el = np.linalg.norm(X[E[:, 0]] - X[E[:, 1]], axis=1); dist = np.where(edge, 0, 1.0)
    for _ in range(60):
        old = dist.copy(); np.minimum.at(dist, E[:, 0], old[E[:, 1]] + el); np.minimum.at(dist, E[:, 1], old[E[:, 0]] + el)
    AMP = {'karin': .0055, 'gogus': .006, 'omuz': .005, 'on_bacak': .006, 'arka_bacak': .005, 'baldir': .005, 'biceps': .005,
           'triceps': .005, 'onkol': .003, 'sirt_ust': .005, 'trapez': .005, 'bel': .004, 'kalca': .003, 'yan_karin': .0015}
    amp = np.array([(0.7 if male else 1.5) * AMP[REGIONS[t]] if t < 100 else 0 for t in tag])
    relief = np.where(muscle, amp * (np.sqrt(np.clip(dist / 0.028, 0, 1)) - 0.45), 0)
    relief = blur(relief, 3)[:, 0]; relief[is_eye] = 0
    soft = blur(cloth > 0, 4)[:, 0]
    flat = ((blur(X, 25) - X) * Nrm).sum(1)  # kumaş: çukurları köprüler
    relief = np.clip(relief * (1 - 0.75 * soft) + soft * (0.0035 + np.clip(flat, 0, 0.006)), -0.01, 0.01)
    relief = np.clip(relief + (0.009 if male else 0.004) * blur(hair > 0, 2)[:, 0], -0.01, 0.01)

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
            'thumb': [np.round(unit(tail('finger1-3.' + S) - head('finger1-3.' + S)), 4).tolist() for S in 'LR'],
            'bones': [[n, BI[p] if p else -1, *np.round(h, 5).tolist()] for n, p, h in bones]}
    j = json.dumps(meta, separators=(',', ':')).encode(); j += b' ' * (-(len(j) + 4) % 4)
    flat = quads.ravel().astype(np.int64); delta = np.diff(flat, prepend=0) & 0xffff
    (OUT_DIR / fname).write_bytes(b''.join([np.uint32(len(j)).tobytes(), j,
        np.round((P - mn) / sz * 65535).astype('<u2').tobytes(), delta.astype('<u2').tobytes(),
        top4.astype('u1').tobytes(), w4.astype('u1').tobytes(), tag.astype('u1').tobytes(),
        np.clip(np.round(relief / 0.01 * 127), -127, 127).astype('i1').tobytes(), np.round(ao * 255).astype('u1').tobytes(), paint.astype('u1').tobytes(),
        *[np.round(a * 127).astype('i1').tobytes() for a in (hair / 0.03, brow, cloth / 0.05)]]))
    print(f'{fname}: {(OUT_DIR / fname).stat().st_size / 1024:.0f} KB')
    return dict(J=J, tag=tag, sub=sub, paint=paint, hair=hair, brow=brow, cloth=cloth, nv=nv, nf=nf)

man = build(morph([('caucasian-male-young.target', 1), ('universal-male-young-maxmuscle-averageweight.target', 1)]), 'human.bin')
if (SRC / 'caucasian-female-young.target').exists():
    build(morph([('caucasian-female-young.target', 1), ('universal-female-young-averagemuscle-averageweight.target', 1),
                 ('universal-female-young-maxmuscle-averageweight.target', 0.3),
                 ('female-young-averagemuscle-averageweight-averagecup-maxfirmness.target', 1)]), 'woman.bin', man)
