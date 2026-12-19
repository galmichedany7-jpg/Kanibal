# Rend les textures Krea raccordables (sans couture) et les réduit pour le jeu.
# Usage : python outils/textures.py  (textures_brutes/*.png -> src/assets/textures/*.png)
import glob, os
import numpy as np
from PIL import Image

SIZE = 256
ROTATE = {'planks'}   # planches horizontales dans le jeu
os.makedirs('src/assets/textures', exist_ok=True)
for path in sorted(glob.glob('textures_brutes/*.png')):
    name = os.path.splitext(os.path.basename(path))[0]
    im = Image.open(path).convert('RGB')
    w, h = im.size
    s = min(w, h)
    im = im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s)).resize((512, 512), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    rolled = np.roll(np.roll(a, 256, 0), 256, 1)
    # masque : 0 au centre, 1 sur les bords → les bords viennent du centre de l'image décalée (continu au raccord)
    t = np.linspace(-1, 1, 512)
    d = np.maximum(np.abs(t)[None, :], np.abs(t)[:, None])
    m = np.clip((d - 0.55) / 0.4, 0, 1)
    m = (m * m * (3 - 2 * m))[..., None]
    out = a * (1 - m) + rolled * m
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).resize((SIZE, SIZE), Image.LANCZOS)
    if name in ROTATE: img = img.transpose(Image.ROTATE_90)
    img.save(f'src/assets/textures/{name}.png', optimize=True)
    print(name, img.size, os.path.getsize(f'src/assets/textures/{name}.png') // 1024, 'Ko')
