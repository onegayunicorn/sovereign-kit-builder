# Sovereign Research Lab

Procedural browser-built assets, not the unavailable reference-image generation.

## Contents
- Metric GLB, OBJ+MTL, and millimetre STL for the researcher and modular lab.
- Rigid-part humanoid hierarchy with Idle, Walk, and Inspect clips.
- Three.js viewer, Unity editor importer, Godot scene assembler.
- Blender FBX conversion and local Trimesh print preflight.

## Run the web preview
Serve the repository root, then open web/index.html. Three.js is loaded from jsDelivr.

## Convert to FBX
blender --background --python tools/blender_convert.py -- Models/Characters/humanoid_researcher.glb Exported/humanoid_researcher.fbx

FBX is produced by Blender, not by renaming another format. Review rigging and materials after conversion.

## Print
The browser report is topology preflight only, not a sliced or certified printable model. Run tools/print_preflight.py and finish supports/orientation in a slicer.

## Cost ledger
asset_ledger.json contains arithmetic estimates only, not charges.
