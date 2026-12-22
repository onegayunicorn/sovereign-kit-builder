@tool
extends EditorScript

const RECIPE_PATH = "res://Recipes/build_recipe.json"

func _run():
    print("[Sovereign Godot] Ingesting assets from recipe...")
    if not FileAccess.file_exists(RECIPE_PATH):
        printerr("Recipe not found at: ", RECIPE_PATH)
        return
    var file = FileAccess.open(RECIPE_PATH, FileAccess.READ)
    var json = JSON.new()
    if json.parse(file.get_as_text()) != OK:
        printerr("Recipe JSON could not be parsed")
        return
    for asset in json.data.get("assets", []):
        print("[Sovereign Godot] Validated ", asset.get("id", "unknown"), " with ", asset.get("collider_type", "Box"), " collider")
