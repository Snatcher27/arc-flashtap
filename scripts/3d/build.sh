#!/bin/sh
# Rebuilds public/3d/flashtap.glb and public/3d/hero.webp (npm run 3d:build).
# Blender is found in this order:
#   1. BLENDER=/path/to/blender      -> blender -b -P scripts/3d/build_models.py
#   2. BPY_PYTHON=/path/to/python    -> a Python that has `pip install bpy`
#   3. python3, if it can import bpy
#   4. `blender` on PATH
set -e
cd "$(dirname "$0")/../.."
SCRIPT=scripts/3d/build_models.py
if [ -n "$BLENDER" ]; then
  exec "$BLENDER" -b --factory-startup -P "$SCRIPT"
elif [ -n "$BPY_PYTHON" ]; then
  exec "$BPY_PYTHON" "$SCRIPT"
elif python3 -c "import bpy" >/dev/null 2>&1; then
  exec python3 "$SCRIPT"
elif command -v blender >/dev/null 2>&1; then
  exec blender -b --factory-startup -P "$SCRIPT"
fi
echo "No Blender found: set BLENDER or BPY_PYTHON (see README, '3D models')." >&2
exit 1
