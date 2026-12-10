# 生成した絵の一覧画像（確認用）: python tools/contact.py [prefix] → assets/raw/_contact.png
import sys, pathlib
from PIL import Image, ImageDraw
ROOT = pathlib.Path(__file__).resolve().parent.parent
pre = sys.argv[1] if len(sys.argv) > 1 else 'c_'
fs = sorted((ROOT / 'assets' / 'img').glob(pre + '*.webp'))
S, cols = 160, 8
rows = (len(fs) + cols - 1) // cols
sheet = Image.new('RGB', (cols * S, rows * (S + 16)), (40, 40, 40))
d = ImageDraw.Draw(sheet)
for i, f in enumerate(fs):
    im = Image.open(f).convert('RGBA'); im.thumbnail((S, S))
    x, y = (i % cols) * S, (i // cols) * (S + 16)
    sheet.paste(im, (x, y), im)
    d.text((x + 3, y + S), f.stem, fill=(255, 255, 0))
sheet.save(ROOT / 'assets' / 'raw' / '_contact.png')
print(len(fs))
