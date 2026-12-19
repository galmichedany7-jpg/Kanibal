# Prépare les images de la présentation (presse/) à partir des VRAIES captures du jeu (presse/captures/*.png).
# Les captures sont faites dans le jeu lancé en dev : kanibal.shot('nom') dans la console (1920×1080, rendu PS2 + filtre VHS).
# Seul traitement : la luminosité, comme l'option Paramètres → Image → Luminosité du jeu (un multiplicateur, ici 135 %),
# puis recadrage et compression. Aucune retouche du contenu.
#  · presse/images/*.jpg : pour la page (1600 px de large, JPEG qualité 86)
#  · presse/discord/     : bannière du serveur (960×540), icône (512×512), image d'annonce (1920×1080)
# Usage : python outils/presse_images.py   (depuis le dossier Kanibal)
from pathlib import Path
from PIL import Image, ImageOps, ImageEnhance, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent / 'presse'
SRC, OUT, DSC = ROOT / 'captures', ROOT / 'images', ROOT / 'discord'
OUT.mkdir(exist_ok=True); DSC.mkdir(exist_ok=True)
LUMINOSITE = 1.35   # même effet que le réglage « Luminosité 135 % » du jeu (filtre CSS brightness)

# nom final ← capture
CHOIX = {
    'rituel': 'rituel_b', 'rituel-exorciste': 'rituel_a', 'couloir': 'couloir_a', 'exorciste': 'exorciste_a',
    'cage': 'cage_a', 'masque': 'masque_a', 'facade': 'facade_d', 'foret': 'foret_b',
}

def load(name):
    im = Image.open(SRC / f'{name}.png').convert('RGB')
    return ImageEnhance.Brightness(im).enhance(LUMINOSITE)

def save(im, path, w=None, q=86):
    if w and im.width > w:
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(path, 'JPEG', quality=q, optimize=True, progressive=True)

imgs = {k: load(v) for k, v in CHOIX.items()}
for k, im in imgs.items():
    save(im, OUT / f'{k}.jpg', 1600)

# aperçu des liens (1200×630) et bannière du serveur (960×540) : le rituel
save(ImageOps.fit(imgs['rituel'], (1200, 630), Image.LANCZOS, centering=(0.5, 0.55)), OUT / 'thumb.jpg')
save(ImageOps.fit(imgs['rituel'], (960, 540), Image.LANCZOS), DSC / 'banniere-serveur.jpg', q=90)

# icône : le visage masqué, en gros plan
m = imgs['masque']
m.crop((720, 300, 1200, 780)).resize((512, 512), Image.LANCZOS).save(DSC / 'icone-serveur.png')

# image d'annonce : la capture du rituel + titre en surimpression (comme l'écran-titre en jeu)
a = imgs['rituel'].copy().convert('RGBA')
ov = Image.new('RGBA', a.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
for y in range(700, 1080):   # dégradé sombre en bas pour lire le texte
    d.line([(0, y), (1920, y)], fill=(0, 0, 0, int(215 * (y - 700) / 380)))
a = Image.alpha_composite(a, ov); d = ImageDraw.Draw(a)
big = ImageFont.truetype('C:/Windows/Fonts/ariblk.ttf', 150)
mono = ImageFont.truetype('C:/Windows/Fonts/consola.ttf', 40)
d.text((96, 840), 'KANIBAL', font=big, fill=(236, 230, 214), anchor='ls')
d.text((100, 905), 'Horreur asymétrique · 1 exorciste contre 2 à 5 membres d\'une secte', font=mono, fill=(200, 194, 180), anchor='ls')
d.text((100, 960), 'Capture du jeu · playtests multijoueur bientôt', font=mono, fill=(196, 22, 28), anchor='ls')
d.ellipse((96, 64, 126, 94), fill=(196, 22, 28)); d.text((140, 92), 'REC', font=mono, fill=(236, 230, 214), anchor='ls')
save(a.convert('RGB'), DSC / 'annonce.jpg', q=90)

for f in sorted(OUT.glob('*')) + sorted(DSC.glob('*')):
    print(f.relative_to(ROOT), Image.open(f).size, f.stat().st_size // 1024, 'Ko')
