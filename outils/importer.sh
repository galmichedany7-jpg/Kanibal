#!/bin/sh
# Usage : sh outils/importer.sh <nom-du-meuble> <url-glb-krea> [triangles=6000] [texture=512]
# Télécharge le modèle brut dans modeles_bruts/ puis le réduit avec Blender dans src/assets/modeles/.
set -e
cd "$(dirname "$0")/.."
N="$1"; URL="$2"; F="${3:-6000}"; T="${4:-512}"
BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 4.5/blender.exe}"
curl -sSL -o "modeles_bruts/$N.glb" "$URL"
"$BLENDER" -b --factory-startup --python outils/decimate.py -- "$PWD/modeles_bruts/$N.glb" "$PWD/src/assets/modeles/$N.glb" "$F" "$T" 2>&1 | grep -E "KANIBAL|Error" | sed "s/KANIBAL/$N :/"
