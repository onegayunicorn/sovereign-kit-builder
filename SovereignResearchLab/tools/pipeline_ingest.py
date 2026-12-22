"""Validate and prepare The research lab artifacts for the sovereign engine pipeline."""
from pathlib import Path
import json

ROOT = Path("GameAssets_Cyberpunk_City")
FOLDERS = ["Documentation", "Models/Environment", "Models/Characters", "Models/Pickups_UI", "Textures/BaseColor", "Textures/Normal", "Textures/ORM", "Rigging_Animation/Biped_Actions", "Materials", "Prefabs", "Recipes", "Scenes"]

def initialize_structure() -> None:
    for folder in FOLDERS:
        (ROOT / folder).mkdir(parents=True, exist_ok=True)

def validate_manifest(path: Path) -> dict:
    payload = json.loads(path.read_text(encoding="utf-8"))
    assets = payload.get("assets", [])
    if not assets:
        raise ValueError("Manifest must contain at least one asset")
    for asset in assets:
        for field in ("id", "model_rel_path", "prefab_rel_path", "collider_type"):
            if not asset.get(field):
                raise ValueError(f"Missing {field} for {asset.get('id', 'unknown')}")
    return payload

if __name__ == "__main__":
    initialize_structure()
    manifest = validate_manifest(ROOT / "Recipes/build_recipe.json")
    print(f"Validated {len(manifest['assets'])} recipes for Godot 4")
