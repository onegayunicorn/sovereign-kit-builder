"""Printability diagnostics: watertightness, winding, overhangs, volume.

Requires: pip install trimesh numpy
Usage: python print_analyzer.py model.stl [repaired.stl]
"""
import json, math, os, sys
import numpy as np
import trimesh

def analyze(path, target_height_mm=150.0, max_overhang_deg=45.0):
    mesh = trimesh.load(path, force="mesh")
    extents = mesh.bounding_box.extents
    scale = target_height_mm / max(float(extents[2]), 1e-6) if len(extents) > 2 else 1.0
    # Overhang: faces whose normal points steeply downward.
    normals = np.asarray(mesh.face_normals)
    crit = math.cos(math.radians(90.0 + max_overhang_deg))
    overhang = int(np.sum(normals[:, 2] < crit)) if len(normals) else 0
    watertight = bool(mesh.is_watertight)
    report = {
        "file": os.path.basename(path),
        "watertight": watertight,
        "winding_consistent": bool(mesh.is_winding_consistent),
        "faces": len(mesh.faces),
        "vertices": len(mesh.vertices),
        "extents_mm_at_target_height": [round(float(v * scale), 2) for v in extents],
        "volume_cm3": round(float(mesh.volume) / 1000.0, 3) if watertight else None,
        "overhang_faces": overhang,
        "overhang_percent": round(overhang / max(len(mesh.faces), 1) * 100, 2),
        "status": "PASS" if watertight and mesh.is_winding_consistent else "REPAIR_REQUIRED",
        "note": "Wall thickness and supports still require slicer review.",
    }
    return report, mesh

def main():
    if len(sys.argv) < 2:
        print("Usage: python print_analyzer.py <model.stl|model.glb> [output_repaired.stl]")
        return
    report, mesh = analyze(sys.argv[1])
    print(json.dumps(report, indent=2))
    if report["status"] == "REPAIR_REQUIRED" and len(sys.argv) >= 3:
        trimesh.repair.fix_winding(mesh)
        trimesh.repair.fix_inversion(mesh)
        trimesh.repair.fill_holes(mesh)
        mesh.export(sys.argv[2], file_type="stl")
        print("Repaired STL written to", sys.argv[2])

if __name__ == "__main__":
    main()
