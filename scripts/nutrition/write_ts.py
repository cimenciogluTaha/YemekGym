"""catalog.json → lib/nutrition/catalog.ts (başlığı korur, yalnızca CATALOG dizisini yazar)."""
import json, sys
src, out = sys.argv[1], sys.argv[2]
data = json.load(open(src, encoding="utf-8"))
ts = open(out, encoding="utf-8").read()
head = ts[: ts.index("export const CATALOG: CatalogFood[] = [") ]
rows = ",\n".join("  " + json.dumps(x, ensure_ascii=False) for x in data)
open(out, "w", encoding="utf-8", newline="\n").write(head + "export const CATALOG: CatalogFood[] = [\n" + rows + ",\n];\n")
print(len(data), "kayıt yazıldı")
