"""Local print preflight. Requires: pip install trimesh numpy."""
import json,sys,trimesh
mesh=trimesh.load(sys.argv[1],force='mesh')
report={"watertight":bool(mesh.is_watertight),"winding_consistent":bool(mesh.is_winding_consistent),"faces":len(mesh.faces),"extents_mm":mesh.extents.tolist(),"note":"Wall thickness, supports and slicing require a dedicated slicer."}
print(json.dumps(report,indent=2))
if len(sys.argv)>2 and mesh.is_watertight:
 trimesh.repair.fix_normals(mesh);mesh.export(sys.argv[2])
