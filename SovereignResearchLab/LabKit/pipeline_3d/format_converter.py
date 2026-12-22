"""Headless GLB/GLTF -> OBJ / STL / FBX conversion.

Requires: pip install trimesh
FBX export requires Blender (see tools/blender_convert.py); this script
never renames another format to .fbx. Use --fbx to call Blender if found.
"""
import argparse, os, shutil, subprocess, sys
import trimesh

def load_mesh(path):
    scene = trimesh.load(path, process=False)
    if isinstance(scene, trimesh.Scene):
        geoms = [g for g in scene.geometry.values() if isinstance(g, trimesh.Trimesh)]
        if not geoms:
            raise ValueError("No mesh geometry found in scene")
        return trimesh.util.concatenate(geoms)
    return scene

def metrics(mesh):
    extents = mesh.bounding_box.extents
    return {
        "vertices": len(mesh.vertices),
        "faces": len(mesh.faces),
        "is_watertight": bool(mesh.is_watertight),
        "dimensions": [round(float(v), 4) for v in extents],
        "volume": round(float(mesh.volume), 6) if mesh.is_watertight else None,
    }

def main():
    p = argparse.ArgumentParser(description="Convert GLB/GLTF models")
    p.add_argument("--input", required=True)
    p.add_argument("--outdir", default="assets_3d/exported")
    p.add_argument("--fbx", action="store_true", help="Also export FBX via Blender")
    args = p.parse_args()
    if not os.path.exists(args.input):
        raise SystemExit("Input not found: " + args.input)
    os.makedirs(args.outdir, exist_ok=True)
    base = os.path.splitext(os.path.basename(args.input))[0]
    mesh = load_mesh(args.input)
    print("Metrics:", metrics(mesh))
    mesh.export(os.path.join(args.outdir, base + ".stl"), file_type="stl")
    mesh.export(os.path.join(args.outdir, base + ".obj"), file_type="obj")
    print("Wrote STL and OBJ to", args.outdir)
    if args.fbx:
        blender = shutil.which("blender")
        if not blender:
            print("Blender not found; skipping FBX. Install Blender or run tools/blender_convert.py.", file=sys.stderr)
            return
        target = os.path.join(args.outdir, base + ".fbx")
        subprocess.run([blender, "--background", "--python", "tools/blender_convert.py", "--", args.input, target], check=True)

if __name__ == "__main__":
    main()
