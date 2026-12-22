"""Inspect a GLB/GLTF/STL/OBJ asset and print a JSON manifest.

Requires: pip install trimesh
Usage: python asset_importer.py model.glb
"""
import json, os, sys
import trimesh

def main():
    if len(sys.argv) < 2:
        print("Usage: python asset_importer.py <model>")
        return
    path = sys.argv[1]
    loaded = trimesh.load(path, process=False)
    meshes = []
    if isinstance(loaded, trimesh.Scene):
        for name, geom in loaded.geometry.items():
            if isinstance(geom, trimesh.Trimesh):
                meshes.append((name, geom))
    else:
        meshes.append((os.path.basename(path), loaded))
    report = {
        "file": os.path.basename(path),
        "meshes": [
            {
                "name": name,
                "vertices": len(m.vertices),
                "faces": len(m.faces),
                "watertight": bool(m.is_watertight),
                "extents": [round(float(v), 4) for v in m.bounding_box.extents],
            }
            for name, m in meshes
        ],
    }
    print(json.dumps(report, indent=2))

if __name__ == "__main__":
    main()
