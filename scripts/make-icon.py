#!/usr/bin/env python3
# Ikona Sheherezady: twarz księżniczki z okładki (src/renderer/assets/okladka.jpg) w zaokrąglonym kwadracie
# ze złotą obwódką – tak jak ikona Djina powstaje z twarzy dżina z okładki.
# Wymaga: pip install pillow.  Uruchom: python3 scripts/make-icon.py
import os
from PIL import Image, ImageDraw

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S, K = 512, 4  # rozmiar ikony i nadpróbkowanie masek (gładkie krawędzie)
FACE = (300, 22, 590, 312)  # kadr twarzy z diademem na obrazie 1376×768

cover = Image.open(os.path.join(root, 'src', 'renderer', 'assets', 'okladka.jpg')).convert('RGB')
face = cover.crop(FACE).resize((S, S), Image.LANCZOS)

mask = Image.new('L', (S * K, S * K), 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, S * K - 1, S * K - 1), radius=96 * K, fill=255)
icon = Image.new('RGBA', (S, S), (0, 0, 0, 0))
icon.paste(face, (0, 0), mask.resize((S, S), Image.LANCZOS))

ring = Image.new('RGBA', (S * K, S * K), (0, 0, 0, 0))
ImageDraw.Draw(ring).rounded_rectangle((14, 14, S * K - 15, S * K - 15), radius=92 * K, outline=(232, 180, 72, 255), width=26)
icon = Image.alpha_composite(icon, ring.resize((S, S), Image.LANCZOS))

for out in ['build/icon.png', 'src/assets/icon.png']:
    icon.save(os.path.join(root, out))
    print('zapisano', out)
