@tool
extends EditorScript

const RECIPE_PATHS := ["res://Recipes/LevelAssemblyRecipe.json", "res://LevelAssemblyRecipe.json"]

func _run() -> void:
    var recipe_path := ""
    for candidate in RECIPE_PATHS:
        if FileAccess.file_exists(candidate):
            recipe_path = candidate
            break
    if recipe_path.is_empty():
        push_error("[Sovereign] LevelAssemblyRecipe.json was not found.")
        return

    var parsed = JSON.parse_string(FileAccess.get_file_as_string(recipe_path))
    if typeof(parsed) != TYPE_DICTIONARY:
        push_error("[Sovereign] Level recipe must be a JSON object.")
        return
    var data: Dictionary = parsed
    var entries: Array = data.get("nodes", data.get("layout", []))
    var grid_size := maxf(0.25, float(data.get("grid_size_meters", 2.0)))
    var level_id := str(data.get("level_id", data.get("scene_name", "Sovereign_Level"))).validate_filename()
    if level_id.is_empty():
        level_id = "Sovereign_Level"

    var world := Node3D.new()
    world.name = "World_" + level_id
    var assembled := 0
    for entry in entries:
        if typeof(entry) != TYPE_DICTIONARY:
            continue
        var item: Dictionary = entry
        var asset_id := str(item.get("asset_id", ""))
        var model_path := str(item.get("model_rel_path", ""))
        if model_path.is_empty():
            model_path = "Models/Environment/" + asset_id + ".glb"
        if not model_path.begins_with("res://"):
            model_path = "res://" + model_path.trim_prefix("/")
        var packed := load(model_path) as PackedScene
        if packed == null:
            push_warning("[Sovereign] Missing model " + model_path + " for " + asset_id + "; node skipped.")
            continue

        var physics: Dictionary = item.get("physics", {})
        var mass := maxf(0.0, float(physics.get("mass", 0.0)))
        var is_static := bool(physics.get("is_static", mass <= 0.0)) or mass <= 0.0
        var body: Node3D
        if is_static:
            body = StaticBody3D.new()
        else:
            var rigid := RigidBody3D.new()
            rigid.mass = maxf(0.01, mass)
            body = rigid
        body.name = asset_id
        var position: Array = item.get("position", [])
        if position.size() < 3:
            position = item.get("grid_pos", [0.0, 0.0, 0.0])
            body.position = Vector3(float(position[0]), float(position[1]), float(position[2])) * grid_size
        else:
            body.position = Vector3(float(position[0]), float(position[1]), float(position[2]))
        var rotation_degrees := float(item.get("rotation_deg", item.get("rotation_y", 0.0)))
        body.rotation.y = deg_to_rad(rotation_degrees)

        var model := packed.instantiate()
        body.add_child(model)
        var dimensions_value: Dictionary = {}
        if typeof(item.get("dimensions", {})) == TYPE_DICTIONARY:
            dimensions_value = item.get("dimensions", {})
        var dimensions := Vector3(float(dimensions_value.get("x", grid_size)), float(dimensions_value.get("y", grid_size)), float(dimensions_value.get("z", grid_size)))
        var collision := CollisionShape3D.new()
        collision.shape = _make_shape(str(item.get("collider_type", physics.get("collider", "Box"))), dimensions, model)
        body.add_child(collision)
        if body is PhysicsBody3D:
            var material := PhysicsMaterial.new()
            material.friction = clampf(float(physics.get("dynamic_friction", physics.get("friction", 0.6))), 0.0, 1.0)
            material.bounce = clampf(float(physics.get("restitution", 0.1)), 0.0, 1.0)
            (body as PhysicsBody3D).physics_material_override = material
        world.add_child(body)
        body.owner = world
        model.owner = world
        collision.owner = world
        assembled += 1

    var output_dir := "res://Scenes"
    DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(output_dir))
    var packed_scene := PackedScene.new()
    var pack_result := packed_scene.pack(world)
    if pack_result != OK:
        push_error("[Sovereign] Could not pack scene. Error: " + str(pack_result))
        world.free()
        return
    var output_path := output_dir + "/" + level_id + ".tscn"
    var save_result := ResourceSaver.save(packed_scene, output_path)
    world.free()
    if save_result != OK:
        push_error("[Sovereign] Could not save " + output_path + ". Error: " + str(save_result))
        return
    print("[Sovereign] Saved " + output_path + " with " + str(assembled) + " imported nodes. Missing models are reported above.")

func _make_shape(kind: String, dimensions: Vector3, model: Node) -> Shape3D:
    var normalized := kind.to_lower()
    if normalized.contains("sphere"):
        var sphere := SphereShape3D.new()
        sphere.radius = maxf(0.01, maxf(dimensions.x, maxf(dimensions.y, dimensions.z)) * 0.5)
        return sphere
    if normalized.contains("capsule"):
        var capsule := CapsuleShape3D.new()
        capsule.radius = maxf(0.01, maxf(dimensions.x, dimensions.z) * 0.5)
        capsule.height = maxf(capsule.radius * 2.0, dimensions.y)
        return capsule
    if normalized.contains("cylinder"):
        var cylinder := CylinderShape3D.new()
        cylinder.radius = maxf(0.01, maxf(dimensions.x, dimensions.z) * 0.5)
        cylinder.height = maxf(0.02, dimensions.y)
        return cylinder
    if normalized.contains("convex") or normalized == "mesh":
        var mesh_instance := _find_mesh(model)
        if mesh_instance != null and mesh_instance.mesh != null:
            var convex := ConvexPolygonShape3D.new()
            convex.points = mesh_instance.mesh.get_faces()
            if convex.points.size() >= 4:
                return convex
    var box := BoxShape3D.new()
    box.size = Vector3(maxf(0.02, dimensions.x), maxf(0.02, dimensions.y), maxf(0.02, dimensions.z))
    return box

func _find_mesh(node: Node) -> MeshInstance3D:
    if node is MeshInstance3D and (node as MeshInstance3D).mesh != null:
        return node as MeshInstance3D
    for child in node.get_children():
        var found := _find_mesh(child)
        if found != null:
            return found
    return null
