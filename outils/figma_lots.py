# Regroupe les écrans capturés (presse/figma/NN_*.html, voir vite.config.js → /__uihtml) en lots HTML
# pour l'import Figma (html_to_figma) : un <div class="kscreen"> de 1920×1080 par écran, CSS du jeu commun.
# Les unités vw/vh et position:fixed sont converties pour un rendu identique quelle que soit la fenêtre du convertisseur.
# Usage : python outils/figma_lots.py   (depuis le dossier Kanibal)
import re, glob
from pathlib import Path

DIR = Path(__file__).resolve().parent.parent / 'presse' / 'figma'
W, H = 1920, 1080
NOMS = {
    '01_hub_jouer': 'Hub — Jouer', '02_hub_custom': 'Hub — Personnaliser (secte, bures)', '04_perso_secte_masque': 'Hub — Personnaliser (secte, masques)',
    '04_perso_exorciste': 'Hub — Personnaliser (exorciste)', '02_hub_profile': 'Hub — Profil', '02_hub_settings': 'Hub — Paramètres · Contrôles',
    '03_parametres_1_son': 'Hub — Paramètres · Son', '03_parametres_2_micro': 'Hub — Paramètres · Micro', '03_parametres_3_image': 'Hub — Paramètres · Image',
    '03_parametres_4_interface': 'Hub — Paramètres · Interface', '02_hub_keys': 'Hub — Commandes', '02_hub_credits': 'Hub — Crédits',
    '05_briefing_secte': 'Briefing — Secte', '20_briefing_exorciste': 'Briefing — Exorciste',
    '06_jeu_secte_hud': 'Secte — HUD en jeu', '08_revele_echec': 'Secte — Révélé (épreuve ratée)', '08a_a_terre_banniere': 'Secte — À terre (bannière)', '08b_enferme_banniere': 'Secte — Enfermé (bannière)',
    '09_blessure_oeil_en_cage': 'Secte — Blessure œil (en cage)', '09_blessure_oeil_hors_cage': 'Secte — Blessures œil + jambe (moitié d’écran noire)',
    '09_blessure_bouche_en_cage': 'Secte — Blessure bouche (en cage)', '09_blessures_hors_cage': 'Secte — Blessures jambe + œil + bouche', '10_banniere_trappe': 'Secte — Bannière (trappe)', '11_porte_par_exorciste': 'Secte — Porté par l’exorciste (se débattre)',
    '12_en_cage': 'Secte — En cage', '13_cage_crochetage': 'Secte — Cage · crochetage', '14_pause': 'Pause', '15_mode_dieu_F2': 'Mode dieu (F2)',
    '16_infos_F3': 'Infos techniques (F3)', '17_fin_de_partie_secte': 'Fin de partie — Secte',
    '21_jeu_exorciste_hud': 'Exorciste — HUD en jeu', '22_exorciste_priere': 'Exorciste — Prière', '23_exorciste_membre_a_terre': 'Exorciste — Membres à terre',
    '24_exorciste_porte_un_membre': 'Exorciste — Porte un membre', '25_exorciste_cage_blessures': 'Exorciste — Cage · choix de la blessure',
    '26_fin_de_partie_exorciste': 'Fin de partie — Exorciste',
}
LOTS = {
    'lot_1_hub': lambda n: n[:2] in ('01', '02', '03', '04', '05', '20'),
    'lot_2_epreuves': lambda n: n.startswith('07_'),
    'lot_3_secte': lambda n: n[:2] in ('06', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17'),
    'lot_4_exorciste': lambda n: n[:2] in ('21', '22', '23', '24', '25', '26'),
}

def units(s):
    # on protège les images data: (leur base64 peut contenir « 12vh »…)
    keep = []
    s = re.sub(r'data:[^"\')\s]+', lambda m: keep.append(m.group(0)) or f'@@DATA{len(keep) - 1}@@', s)
    s = _units(s)
    return re.sub(r'@@DATA(\d+)@@', lambda m: keep[int(m.group(1))], s)

def _units(s):
    s = re.sub(r'(-?\d*\.?\d+)vw', lambda m: f'{float(m.group(1)) * W / 100:.2f}px', s)
    s = re.sub(r'(-?\d*\.?\d+)vh', lambda m: f'{float(m.group(1)) * H / 100:.2f}px', s)
    s = re.sub(r'(-?\d*\.?\d+)vmin', lambda m: f'{float(m.group(1)) * min(W, H) / 100:.2f}px', s)
    s = re.sub(r'(-?\d*\.?\d+)vmax', lambda m: f'{float(m.group(1)) * max(W, H) / 100:.2f}px', s)
    return re.sub(r'position\s*:\s*fixed', 'position:absolute', s)

def nom(stem):
    if stem in NOMS: return NOMS[stem]
    t = stem.replace('07_epreuve_', '').replace('_', ' ').replace('e re', 'ère').replace('e ge', 'ège')
    return 'Épreuve — ' + t

files = sorted(p for p in DIR.glob('[0-9]*.html'))
css = None; screens = []
for f in files:
    s = f.read_text(encoding='utf-8')
    if css is None: css = re.search(r'<style>(.*?)</style>', s, re.S).group(1)
    body = re.search(r'<body[^>]*>(.*)</body>', s, re.S).group(1)
    screens.append((f.stem, body))
css = units(re.sub(r'html,body\{width:[^}]*\}', '', css))
for lot, keep in LOTS.items():
    parts = [f'<div class="kscreen" data-name="{nom(st)}" aria-label="{nom(st)}" style="position:relative;width:{W}px;height:{H}px;overflow:hidden;background:#000;transform:translateZ(0);margin:0 0 40px 0">{units(b)}</div>'
             for st, b in screens if keep(st)]
    html = f'<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Kanibal — {lot}</title><style>{css}\nhtml,body{{margin:0;background:#111;width:{W}px}}\n/* figé : une animation rejouerait depuis 0 % dans Figma (ex. #flash rouge à 100 %) */\n*,*::before,*::after{{animation:none!important;transition:none!important}}</style></head><body>{"".join(parts)}</body></html>'
    (DIR / f'{lot}.html').write_text(html, encoding='utf-8')
    print(lot, len(parts), 'écrans', len(html) // 1024, 'Ko')
