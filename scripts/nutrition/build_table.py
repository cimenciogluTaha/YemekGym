import csv, io, json, sys, zipfile
zpath, out = sys.argv[1], sys.argv[2]
z = zipfile.ZipFile(zpath)
P = "FoodData_Central_sr_legacy_food_csv_2018-04/"
def rows(name):
    with z.open(P + name) as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding="utf-8"))
foods = {r["fdc_id"]: {"desc": r["description"], "cat": r["food_category_id"]} for r in rows("food.csv")}
NUT = {"1008": "kcal", "1003": "protein", "1005": "carbs", "1004": "fat"}
for r in rows("food_nutrient.csv"):
    k = NUT.get(r["nutrient_id"])
    if k and r["fdc_id"] in foods:
        foods[r["fdc_id"]][k] = float(r["amount"])
units = {r["id"]: r["name"] for r in rows("measure_unit.csv")}
for r in rows("food_portion.csv"):
    f = foods.get(r["fdc_id"])
    if not f: continue
    try: g = float(r["gram_weight"])
    except: continue
    label = " ".join(x for x in [r["amount"], units.get(r["measure_unit_id"], "") if units.get(r["measure_unit_id"]) != "undetermined" else "", r["modifier"]] if x).strip()
    f.setdefault("portions", []).append([label, g])
json.dump(foods, open(out, "w", encoding="utf-8"), ensure_ascii=False)
print(len(foods), "yiyecek;", sum(1 for f in foods.values() if "kcal" in f), "kalorili")
