import json
from pathlib import Path


def test_recipe_manifest_has_engine_contract():
    manifest = json.loads(Path("Recipes/build_recipe.json").read_text(encoding="utf-8"))
    assert manifest["assets"]
    for asset in manifest["assets"]:
        assert asset["id"]
        assert asset["model_rel_path"].lower().endswith((".glb", ".gltf", ".fbx", ".obj"))
        assert asset["collider_type"] in {"Box", "Sphere", "Capsule", "Convex Hull", "Convex Mesh", "Mesh", "Cylinder", "Trigger", "Box x2", "Box Compound"}
