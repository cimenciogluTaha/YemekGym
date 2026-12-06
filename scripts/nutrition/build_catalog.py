import json, sys, importlib.util
src_path, sr_path, out_path = sys.argv[1], sys.argv[2], sys.argv[3]
spec = importlib.util.spec_from_file_location("catalog_src", src_path); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
SR = json.load(open(sr_path, encoding="utf-8"))
by_desc = {v["desc"]: (k, v) for k, v in SR.items()}
missing = []
def get(desc):
    if desc not in by_desc:
        missing.append(desc); return None, None
    return by_desc[desc]
r1 = lambda x: round(x, 1)
MICROS = ["fiber", "sugar", "satFat", "sodium", "potassium", "calcium", "iron", "vitC", "vitD"]
def rm(x):  # mikro besin yuvarlama: küçük değerlerde 2 basamak
    return round(x, 2) if x < 10 else round(x, 1)
def micros_of(v):
    return {k: rm(v["m"][k]) for k in MICROS if k in v.get("m", {})}
out = []; keys = set(); aliases = {}
for key, name, al, desc, units, dens in m.FOODS:
    fid, v = get(desc)
    if not v: continue
    assert key not in keys, key; keys.add(key)
    out.append({"k": key, "n": name, "a": al, "src": "usda", "ref": desc, "id": int(fid),
                "kcal": r1(v["kcal"]), "p": r1(v["protein"]), "c": r1(v["carbs"]), "f": r1(v["fat"]), "u": units, "d": dens,
                "m": micros_of(v)})
SALT = getattr(m, "SALT", {})
unknown_salt = set(SALT) - {r[0] for r in m.RECIPES}
assert not unknown_salt, f"SALT içinde bilinmeyen tarif: {unknown_salt}"
for key, name, al, parts, yield_g, units in m.RECIPES:
    if SALT.get(key): parts = list(parts) + [("Salt, table", SALT[key])]
    tot = {"kcal": 0, "protein": 0, "carbs": 0, "fat": 0}; ok = True
    mt = {k: 0.0 for k in MICROS}; mmiss = {k: 0.0 for k in MICROS}; wsum = sum(g for _, g in parts)
    for desc, g in parts:
        fid, v = get(desc)
        if not v: ok = False; continue
        for n in tot: tot[n] += v[n] * g / 100
        for k in MICROS:
            if k in v.get("m", {}): mt[k] += v["m"][k] * g / 100
            else: mmiss[k] += g
    if not ok: continue
    assert key not in keys, key; keys.add(key)
    s = 100 / yield_g
    out.append({"k": key, "n": name, "a": al, "src": "recipe", "ref": " + ".join(f"{g:g} g {d.split(',')[0]}" for d, g in parts) + f" → {yield_g} g",
                "kcal": r1(tot["kcal"] * s), "p": r1(tot["protein"] * s), "c": r1(tot["carbs"] * s), "f": r1(tot["fat"] * s), "u": units, "d": 1,
                # Değeri bilinmeyen malzeme ağırlığın %15'inden fazlaysa o besin verilmez (yanıltmasın)
                "m": {k: rm(mt[k] * s) for k in MICROS if mmiss[k] <= 0.15 * wsum}})
for e in out:
    for a in e["a"]:
        a = a.lower()
        if a in aliases and aliases[a] != e["k"]: print("ÇAKIŞAN EŞ ANLAM:", a, aliases[a], e["k"])
        aliases[a] = e["k"]
if missing:
    print("USDA'DA BULUNAMADI:"); [print("  ", d) for d in missing]; sys.exit(1)
json.dump(out, open(out_path, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
print(len(out), "kayıt;", sum(e["src"] == "recipe" for e in out), "tarif")
cov = {k: sum(k in e["m"] for e in out) for k in MICROS}
print("mikro besin kapsamı:", ", ".join(f"{k} {v}/{len(out)}" for k, v in cov.items()))
for e in out:
    if e["src"] == "recipe": print(f"  {e['n']}: {e['kcal']} kcal P{e['p']} K{e['c']} Y{e['f']} /100g")
