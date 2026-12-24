"""Android widget'ındaki Filiz resimlerini (w_*.webp) iPhone widget'ının varlık kataloğuna PNG olarak yazar.
Filiz'in çizimi değişince filiz-kareleri.py'den sonra çalıştır: python tools/ios-widget-resimleri.py"""
import json
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
out = root / 'ios/App/YemekGymWidget/Assets.xcassets'
info = {'info': {'author': 'xcode', 'version': 1}}
out.mkdir(parents=True, exist_ok=True)
(out / 'Contents.json').write_text(json.dumps(info, indent=2))
for src in sorted((root / 'android/app/src/main/res/drawable-nodpi').glob('w_*.webp')):
    d = out / f'{src.stem}.imageset'
    d.mkdir(exist_ok=True)
    Image.open(src).convert('RGBA').save(d / f'{src.stem}.png', optimize=True)
    (d / 'Contents.json').write_text(json.dumps({'images': [{'filename': f'{src.stem}.png', 'idiom': 'universal'}], **info}, indent=2))
