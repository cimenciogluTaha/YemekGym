# Besin kataloğu

`lib/nutrition/catalog.ts` bu klasördeki betiklerle üretilir; elle düzenlenmez.

Kaynak veri: USDA FoodData Central, SR Legacy (2018-04) — kamu malı (CC0).
İndir: https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip

```
python build_table.py FoodData_Central_sr_legacy_food_csv_2018-04.zip sr.json
python build_catalog.py catalog_src.py sr.json catalog.json
```

Ardından `catalog.json` içeriği `lib/nutrition/catalog.ts` içindeki `CATALOG` dizisine yazılır.

Yeni yiyecek eklemek için `catalog_src.py` içindeki `FOODS` (USDA açıklamasıyla birebir) ya da
`RECIPES` (USDA malzemelerinden standart tarif) listesine satır ekleyip betikleri yeniden çalıştırın.
Not: TÜRKOMP verileri ticari kullanımda ücretli lisans gerektirdiği için kullanılmaz.
