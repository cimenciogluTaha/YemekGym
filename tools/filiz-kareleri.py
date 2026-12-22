"""Filiz'in bildirim animasyonu kareleri: src/components/Mascot.tsx çiziminden üretilir.
Çalıştırma: python tools/filiz-kareleri.py   (Chrome ve Pillow gerekir)
Çıktı: android/app/src/main/res/drawable-nodpi/fz_<sahne>_<kare>.webp"""
import math, pathlib, subprocess, sys, tempfile
from PIL import Image

W, H, N = 252, 240, 8
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'android/app/src/main/res/drawable-nodpi'
GIF = ROOT / 'public/filiz'  # iPhone bildirimlerinin eki
CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'

MOUTH = {
    'smile': '<path d="M59 89c5 8 17 8 22 0" stroke="#0F1D2B" stroke-width="4" stroke-linecap="round" fill="none"/>',
    'sad': '<path d="M61 95c5-6 13-6 18 0" stroke="#0F1D2B" stroke-width="4" stroke-linecap="round" fill="none"/>',
    'flat': '<path d="M64 93h11" stroke="#0F1D2B" stroke-width="4" stroke-linecap="round" fill="none"/>',
    'open': '<path d="M58 87h24c0 9-5 14-12 14s-12-5-12-14z" fill="#0F1D2B"/><path d="M63 98c2-3 12-3 14 0-2 2-4 3-7 3s-5-1-7-3z" fill="#FF7A6B"/>',
    'o': '<ellipse cx="70" cy="93" rx="6" ry="7" fill="#0F1D2B"/>',
    'none': '',
}

PAIR = '<path d="M70 25C52 27 41 18 39 3c17-2 30 6 31 22z" fill="#12B77A"/><path d="M71 23C72 10 82 2 98 4c0 14-11 22-27 19z" fill="#4BE6A4"/>'

def yapraklar(stage):  # src/components/FilizParts.tsx Leaves ile aynı
    s = f'<path d="{"M70 42C69 32 69 22 71 8" if stage > 3 else "M70 42C69 32 69 27 71 20"}" stroke="#0B8A5B" stroke-width="5" stroke-linecap="round" fill="none"/>'
    s += f'<g transform="translate(70 34) scale(.6) translate(-70 -24)">{PAIR}</g>' if stage == 1 else PAIR
    if stage >= 3: s += '<path d="M70 37C58 40 48 35 45 25c12-2 22 3 25 12z" fill="#0FA36C"/><path d="M71 36c3-9 12-14 24-12-3 10-12 15-24 12z" fill="#2FD795"/>'
    if stage == 4: s += '<path d="M71 11c-7-3-9-11 0-20 9 9 7 17 0 20z" fill="#FF8FB3"/><path d="M71 12c-6 0-8-4-8-8 4 1 6 3 8 5 2-2 4-4 8-5 0 4-2 8-8 8z" fill="#0B8A5B"/>'
    if stage >= 5: s += ''.join(f'<ellipse cx="71" cy="-5" rx="5.5" ry="7.5" fill="#FF8FB3" transform="rotate({a} 71 4)"/>' for a in range(0, 360, 60)) + '<circle cx="71" cy="4" r="5.5" fill="#FFD54A"/>'
    return s

STAGE = 2

def filiz(all_='', leaves=0, l=0, r=0, eyes=1, px=0, py=0, pupil=6, mouth='smile', feet=(0, 0), behind='', hand_l='', hand_r='', front='', bell=None):
    if eyes < .3:  # gülen kapalı göz
        e = '<path d="M43 77c4-8 16-8 20 0M77 77c4-8 16-8 20 0" stroke="#0F1D2B" stroke-width="4.5" stroke-linecap="round" fill="none"/>'
    else:
        e = f'''<ellipse cx="53" cy="75" rx="11" ry="12.5" fill="#fff"/><ellipse cx="87" cy="75" rx="11" ry="12.5" fill="#fff"/>
        <g transform="translate({px} {py})"><circle cx="55" cy="76" r="{pupil}" fill="#0F1D2B"/><circle cx="85" cy="76" r="{pupil}" fill="#0F1D2B"/>
        <circle cx="57.5" cy="73.5" r="2" fill="#fff"/><circle cx="87.5" cy="73.5" r="2" fill="#fff"/></g>'''
    b = '' if bell is None else f'<g transform="translate(0 {bell})"><path d="M34 32h72" stroke="#C9D2DE" stroke-width="5"/><path d="M30 20v24M110 20v24" stroke="#4B55E0" stroke-width="9" stroke-linecap="round"/><path d="M20 25v14M120 25v14" stroke="#7C86FF" stroke-width="7" stroke-linecap="round"/></g>'
    return f'''{behind}<g transform="{all_}">
      <g transform="rotate({leaves} 70 36)">{yapraklar(STAGE)}</g>
      <path d="M53 {126+feet[0]}v9M87 {126+feet[1]}v9" stroke="#0B8A5B" stroke-width="11" stroke-linecap="round"/>
      <path d="M70 38c27 0 43 20 43 48 0 29-17 46-43 46S27 115 27 86c0-28 16-48 43-48z" fill="#1CCB86"/>
      <path d="M70 99c16 0 26 6 28 17-7 10-16 14-28 14s-21-4-28-14c2-11 12-17 28-17z" fill="#8CF2C4"/>
      <path d="M32 61c8-13 21-20 38-20s30 7 38 20l2 8C100 58 87 52 70 52s-30 6-40 17z" fill="#4B55E0"/>{e}
      <ellipse cx="39" cy="90" rx="5.5" ry="3.5" fill="#FF8A7A" opacity=".75"/><ellipse cx="101" cy="90" rx="5.5" ry="3.5" fill="#FF8A7A" opacity=".75"/>
      {MOUTH[mouth]}{b}
      <g transform="rotate({l} 32 88)"><path d="M32 88c-9 6-12 14-11 23" stroke="#12B77A" stroke-width="11" stroke-linecap="round" fill="none"/>{hand_l}</g>
      <g transform="rotate({r} 108 88)"><path d="M108 88c9 6 12 14 11 23" stroke="#12B77A" stroke-width="11" stroke-linecap="round" fill="none"/>{hand_r}</g>
      {front}</g>'''

def wave(k, a=1, phase=0): return a * math.sin(2 * math.pi * (k + phase) / N)
def hop(k, a): return f'translate(0 {-a * abs(math.sin(math.pi * k / N * 2)):.1f})'
def tilt(a): return f'rotate({a:.1f} 70 138)'

def su(k):
    lvl = [22, 22, 17, 12, 7, 2, 2, 2][k]
    if k in (0, 6, 7):  # bardak yanda
        r, x, y, rot, m, e = -62, 137, 83, 0, 'smile' if k == 0 else 'open', 1 if k == 0 else .1
    else:
        r, x, y, m, e = 72, 98, 100, 'none', 1 if k == 1 else .1
        rot = [0, -18, -38, -52, -64, -72][k]
    glass = f'''<g transform="translate({x} {y}) rotate({rot})"><path d="M-12-17h24l-3 34h-18z" fill="#E8F6FF" opacity=".55"/>
      <path d="M{-9-lvl*.09:.1f} {15-lvl:.1f}h{18+lvl*.18:.1f}l-{lvl*.09:.1f} {lvl:.1f}h-18z" fill="#2FA8FF"/><path d="M-12-17h24l-3 34h-18z" fill="none" stroke="#9AD8FF" stroke-width="3" stroke-linejoin="round"/></g>'''
    return filiz(all_=hop(k, 6) if k > 5 else tilt(rot * .05), leaves=wave(k, 5), r=r, l=20 if k > 5 else 0, eyes=e, mouth=m, front=glass)

def ogun(k):
    up = k % 4 in (1, 2)
    fork = '<path d="M21 112V78M15 78v-13M21 78v-13M27 78v-13M15 78h12" stroke="#C9D2DE" stroke-width="4" stroke-linecap="round" fill="none"/>'
    spoon = '<path d="M119 112V82" stroke="#C9D2DE" stroke-width="4.5" stroke-linecap="round"/><ellipse cx="119" cy="73" rx="8" ry="11" fill="#C9D2DE"/>'
    plate = '<ellipse cx="70" cy="133" rx="44" ry="9" fill="#DDE5EE"/><ellipse cx="70" cy="131.5" rx="29" ry="5" fill="#B9C5D3"/>'
    return filiz(all_=f'translate(0 {-3 if up else 0})', leaves=wave(k, 6), l=-8 if up else 6, r=8 if up else -6, px=[-4, -4, 0, 0, 4, 4, 0, 0][k], py=2, eyes=1,
                 mouth='o' if k in (6, 7) else 'flat', hand_l=fork, hand_r=spoon) + plate

def kaldir(k):
    t = (1 - math.cos(2 * math.pi * k / N)) / 2
    return filiz(all_=f'translate(0 {4*(1-t)*.5:.1f})', leaves=wave(k, 5), l=20 + 130 * t, r=-20 - 130 * t, bell=74 * (1 - t), eyes=.1 if t > .3 else 1, mouth='open' if t > .8 else 'flat')

def kos(k):
    s = wave(k, 1)
    lines = ''.join(f'<path d="M{-6+(k*5+i*7)%14} {y}h{w}" stroke="#7C86FF" stroke-width="4" stroke-linecap="round" opacity=".8"/>' for i, (y, w) in enumerate(((66, 12), (90, 16), (114, 10))))
    return filiz(all_=f'translate(6 {-7*abs(s):.1f}) rotate(7 70 138)', leaves=-10 + wave(k, 6, 2), l=38 * s, r=38 * s, feet=(-9 * max(s, 0), -9 * max(-s, 0)), px=3, mouth='open', behind=lines)

def seri(k):
    f = 1 + wave(k * 2, .14)
    flame = f'''<g transform="translate(70 137) scale({(2-f)*.9:.2f} {f*.9:.2f})"><path d="M0 0c-15 0-22-9-22-20 0-9 6-14 9-22 5 3 7 7 8 11 4-6 5-13 3-21 14 7 24 20 24 33C22-8 14 0 0 0z" fill="#FF8A1F"/>
      <path d="M0 0c-8 0-12-5-12-12 0-6 5-9 7-15 9 5 17 10 17 17C12-4 8 0 0 0z" fill="#FFD54A"/></g>'''
    drop = f'<path d="M117 {48+k*2.2:.1f}c5 7 6 9 6 12a6 6 0 0 1-12 0c0-3 1-5 6-12z" fill="#54C2FF" opacity="{1-k*.09:.2f}"/>'
    return filiz(all_=f'translate({wave(k*2, 1.6):.1f} 0)', leaves=wave(k * 2, 8), l=128 + wave(k * 2, 14), r=-128 + wave(k * 2, 14), pupil=4.2, py=2, mouth='sad', behind='') + flame + drop

def selam(k):
    return filiz(all_=tilt(wave(k, 3)), leaves=wave(k, 7), r=-120 + wave(k * 2, 17), l=8, eyes=.1 if k in (3, 4) else 1, mouth='open' if k < 6 else 'smile')

SCENES = dict(su=su, ogun=ogun, kaldir=kaldir, kos=kos, seri=seri, selam=selam)

# Widget: tek kare, 5 evre
def susuz(): return filiz(leaves=24, mouth='open', py=3, l=6, r=-6, front='<path d="M64 98h12v7a6 6 0 0 1-12 0z" fill="#FF7A6B"/><path d="M112 50c5 7 6 9 6 12a6 6 0 0 1-12 0c0-3 1-5 6-12z" fill="#54C2FF"/>')
WIDGET = dict(selam=lambda: selam(7), susuz=susuz, ac=lambda: ogun(6), telas=lambda: seri(1), mutlu=lambda: filiz(l=125, r=-125, eyes=.1, mouth='open'))

def widget_cells(y0):
    global STAGE
    out = ''
    for j, fn in enumerate(WIDGET.values()):
        for k in range(5):
            STAGE = k + 1
            out += f'<svg x="{k*W}" y="{y0+j*H}" width="{W}" height="{H}" viewBox="-18 -18 176 168">{fn()}</svg>'
    STAGE = 2
    return out

def main():
    rows = len(SCENES) + len(WIDGET)
    cells = ''.join(f'<svg x="{k*W}" y="{j*H}" width="{W}" height="{H}" viewBox="-14 -12 168 160">{fn(k)}</svg>' for j, fn in enumerate(SCENES.values()) for k in range(N)) + widget_cells(H * len(SCENES))
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        page, png = pathlib.Path(d, 'p.html'), pathlib.Path(d, 'p.png')
        page.write_text(f'<body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" width="{W*N}" height="{H*rows}" style="display:block">{cells}</svg>', encoding='utf-8')
        subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', f'--user-data-dir={d}/u', '--default-background-color=00000000',
                        f'--window-size={W*N},{H*rows+200}', f'--screenshot={png}', page.as_uri()], check=True, capture_output=True, timeout=60)
        sheet = Image.open(png).convert('RGBA')
    OUT.mkdir(exist_ok=True)
    for j, name in enumerate(SCENES):
        for k in range(N):
            sheet.crop((k*W, j*H, (k+1)*W, (j+1)*H)).save(OUT / f'fz_{name}_{k}.webp', quality=82, method=6)
    for j, name in enumerate(WIDGET):
        for k in range(5):
            y = (len(SCENES) + j) * H
            sheet.crop((k*W, y, (k+1)*W, y+H)).save(OUT / f'w_{name}_{k+1}.webp', quality=85, method=6)
    GIF.mkdir(exist_ok=True)
    for j, name in enumerate(SCENES):
        fr = []
        for k in range(N):
            f = Image.new('RGBA', (W, H), '#E4F6EC'); f.alpha_composite(sheet.crop((k*W, j*H, (k+1)*W, (j+1)*H))); fr.append(f.convert('RGB').quantize(64))
        fr[0].save(GIF / f'{name}.gif', save_all=True, append_images=fr[1:], duration=150, loop=0, optimize=True)
    if len(sys.argv) > 1:
        bg = Image.new('RGBA', sheet.size, '#2B2F36'); bg.alpha_composite(sheet); bg.crop((0, H*len(SCENES), W*5, H*rows)).convert('RGB').resize((W*5*2//3, H*len(WIDGET)*2//3)).save(sys.argv[1])

main()
