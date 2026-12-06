# Besin kataloğu

`lib/nutrition/catalog.ts` bu klasördeki betiklerle üretilir; elle düzenlenmez.

Kaynak veri: USDA FoodData Central, SR Legacy (2018-04) — kamu malı (CC0).
İndir: https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip

```
python build_table.py FoodData_Central_sr_legacy_food_csv_2018-04.zip sr.json
python build_catalog.py catalog_src.py sr.json catalog.json
python write_ts.py catalog.json ../../lib/nutrition/catalog.ts
```

Mikro besinler (`m`, 100 g başına): lif, şeker, doymuş yağ (g); sodyum, potasyum, kalsiyum, demir, C vitamini (mg); D vitamini (µg).
USDA'da değeri olmayan besin yazılmaz. Tariflerde bir besin, değeri bilinmeyen malzemeler ağırlığın %15'ini aşıyorsa verilmez.
Tariflere ev mutfağı tipik tuzu eklenir (`catalog_src.py` → `SALT`, pişmiş ağırlığın ≈%0,5–1'i); tuzun kalorisi olmadığı için makrolar değişmez.

`write_ts.py`, `catalog.json` içeriğini `lib/nutrition/catalog.ts` içindeki `CATALOG` dizisine yazar.

Kaşar peyniri için USDA'da birebir karşılık yok; en yakın yarı sert peynir olan provolon değerleri kullanılır ve adında belirtilir.

Yeni yiyecek eklemek için `catalog_src.py` içindeki `FOODS` (USDA açıklamasıyla birebir) ya da
`RECIPES` (USDA malzemelerinden standart tarif) listesine satır ekleyip betikleri yeniden çalıştırın.
Not: TÜRKOMP verileri ticari kullanımda ücretli lisans gerektirdiği için kullanılmaz.
