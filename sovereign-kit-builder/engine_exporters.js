export function sceneAssemblerScript(root = 'GameAssets_SciFi_Outpost') {
  return `#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

public static class SovereignSceneAssembler
{
    private const string GeneratedRoot = "${root}";
    [Serializable] public class PhysicsContract { public float mass; public bool is_static; public float static_friction = 0.6f; public float dynamic_friction = 0.6f; public float restitution = 0.1f; public string collider = "Box"; }
    [Serializable] public class SceneNode { public string asset_id; public float[] position; public float[] grid_pos; public float rotation_deg; public float rotation_y; public string model_rel_path; public string prefab_rel_path; public string collider_type; public PhysicsContract physics; }
    [Serializable] public class SceneRecipe { public string level_id; public string scene_name; public float grid_size_meters = 2f; public SceneNode[] nodes; public SceneNode[] layout; }

    [MenuItem("Sovereign Kit/Assemble Active Scene")]
    public static void AssembleActiveScene()
    {
        var recipePath = FindRecipePath();
        if (string.IsNullOrEmpty(recipePath)) { Debug.LogError("[Sovereign] LevelAssemblyRecipe.json was not found in the project root or Assets."); return; }
        var recipe = JsonUtility.FromJson<SceneRecipe>(File.ReadAllText(recipePath));
        if (recipe == null) { Debug.LogError("[Sovereign] Level recipe could not be parsed."); return; }
        var entries = recipe.nodes ?? recipe.layout ?? new SceneNode[0];
        var sceneName = SafeName(string.IsNullOrEmpty(recipe.level_id) ? recipe.scene_name : recipe.level_id);
        AssetDatabase.Refresh();
        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
        var world = new GameObject("World_" + sceneName);
        var assembled = 0;
        foreach (var item in entries)
        {
            if (item == null || string.IsNullOrEmpty(item.asset_id)) continue;
            var source = FindAsset(item);
            if (source == null) { Debug.LogWarning("[Sovereign] Model or prefab is missing for " + item.asset_id + "; node skipped."); continue; }
            var instance = UnityEngine.Object.Instantiate(source, world.transform);
            instance.name = item.asset_id;
            instance.transform.localPosition = NodePosition(item, recipe.grid_size_meters);
            instance.transform.localRotation = Quaternion.Euler(0f, item.rotation_deg != 0f ? item.rotation_deg : item.rotation_y, 0f);
            ApplyPhysics(instance, item);
            assembled += 1;
        }
        var outputDirectory = Path.Combine(Application.dataPath, "Scenes");
        Directory.CreateDirectory(outputDirectory);
        var outputPath = Path.Combine(outputDirectory, sceneName + ".unity").Replace("\\\\", "/");
        EditorSceneManager.SaveScene(scene, outputPath);
        AssetDatabase.Refresh();
        Selection.activeGameObject = world;
        Debug.Log("[Sovereign] Assembled " + assembled + " of " + entries.Length + " recipe nodes into " + outputPath + ". Missing model files are reported above.");
    }

    private static string FindRecipePath()
    {
        var projectRoot = Directory.GetParent(Application.dataPath).FullName;
        var candidates = new[] {
            Path.Combine(projectRoot, "Recipes", "LevelAssemblyRecipe.json"),
            Path.Combine(Application.dataPath, GeneratedRoot, "Recipes", "LevelAssemblyRecipe.json"),
            Path.Combine(Application.dataPath, "Recipes", "LevelAssemblyRecipe.json")
        };
        foreach (var candidate in candidates) if (File.Exists(candidate)) return candidate;
        return null;
    }

    private static GameObject FindAsset(SceneNode item)
    {
        var candidates = new List<string>();
        AddAssetCandidates(candidates, item.prefab_rel_path);
        AddAssetCandidates(candidates, item.model_rel_path);
        AddAssetCandidates(candidates, "Prefabs/" + item.asset_id + ".prefab");
        AddAssetCandidates(candidates, "Models/Environment/" + item.asset_id + ".fbx");
        AddAssetCandidates(candidates, "Models/Props/" + item.asset_id + ".fbx");
        AddAssetCandidates(candidates, "Models/Characters/" + item.asset_id + ".fbx");
        foreach (var path in candidates)
        {
            var asset = AssetDatabase.LoadAssetAtPath<GameObject>(path);
            if (asset != null) return asset;
        }
        return null;
    }

    private static void AddAssetCandidates(List<string> paths, string relative)
    {
        if (string.IsNullOrWhiteSpace(relative)) return;
        var normalized = relative.Replace('\\\\', '/').TrimStart('/');
        var direct = normalized.StartsWith("Assets/", StringComparison.Ordinal) ? normalized : "Assets/" + normalized;
        if (!paths.Contains(direct)) paths.Add(direct);
        var underRoot = "Assets/" + GeneratedRoot + "/" + normalized;
        if (!paths.Contains(underRoot)) paths.Add(underRoot);
        if (normalized.EndsWith(".glb", StringComparison.OrdinalIgnoreCase))
        {
            var fbx = normalized.Substring(0, normalized.Length - 4) + ".fbx";
            paths.Add("Assets/" + fbx);
            paths.Add("Assets/" + GeneratedRoot + "/" + fbx);
        }
    }

    private static Vector3 NodePosition(SceneNode item, float gridSize)
    {
        if (item.position != null && item.position.Length >= 3) return new Vector3(item.position[0], item.position[1], item.position[2]);
        if (item.grid_pos != null && item.grid_pos.Length >= 3) return new Vector3(item.grid_pos[0], item.grid_pos[1], item.grid_pos[2]) * Mathf.Max(0.25f, gridSize);
        return Vector3.zero;
    }

    private static void ApplyPhysics(GameObject instance, SceneNode item)
    {
        var spec = item.physics ?? new PhysicsContract();
        var isStatic = spec.is_static || spec.mass <= 0f;
        var existingBody = instance.GetComponent<Rigidbody>();
        if (isStatic) { if (existingBody != null) UnityEngine.Object.DestroyImmediate(existingBody); }
        else
        {
            var body = existingBody ?? instance.AddComponent<Rigidbody>();
            body.mass = Mathf.Max(0.01f, spec.mass);
            body.isKinematic = false;
        }
        var collider = instance.GetComponentInChildren<Collider>();
        if (collider == null) collider = AddCollider(instance, item.collider_type ?? spec.collider, !isStatic);
        if (collider == null) return;
        var material = new PhysicMaterial("Sovereign_" + item.asset_id)
        {
            staticFriction = Mathf.Clamp01(spec.static_friction),
            dynamicFriction = Mathf.Clamp01(spec.dynamic_friction),
            bounciness = Mathf.Clamp01(spec.restitution),
            frictionCombine = PhysicMaterialCombine.Average,
            bounceCombine = PhysicMaterialCombine.Average
        };
        collider.sharedMaterial = material;
    }

    private static Collider AddCollider(GameObject instance, string kind, bool dynamicBody)
    {
        var normalized = (kind ?? "Box").ToLowerInvariant();
        if (normalized.Contains("sphere")) return instance.AddComponent<SphereCollider>();
        if (normalized.Contains("capsule") || normalized.Contains("cylinder")) return instance.AddComponent<CapsuleCollider>();
        if (normalized.Contains("convex") || normalized == "mesh")
        {
            var filter = instance.GetComponentInChildren<MeshFilter>();
            if (filter != null && filter.sharedMesh != null) { var meshCollider = instance.AddComponent<MeshCollider>(); meshCollider.sharedMesh = filter.sharedMesh; meshCollider.convex = dynamicBody; return meshCollider; }
        }
        var box = instance.AddComponent<BoxCollider>();
        if (normalized.Contains("trigger")) box.isTrigger = true;
        return box;
    }

    private static string SafeName(string value)
    {
        var name = string.IsNullOrWhiteSpace(value) ? "SovereignScene" : value;
        foreach (var invalid in Path.GetInvalidFileNameChars()) name = name.Replace(invalid, '_');
        return name.Trim().Replace(' ', '_');
    }
}
#endif
`;
}

export function godotSceneAssemblerScript() {
  return `@tool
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
`;
}

export function unityPackageExporterScript(root = 'GameAssets_SciFi_Outpost') {
  return `#if UNITY_EDITOR
using System.IO;
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;

public static class UnityPackageExporter
{
    public static void ExportSovereignPackage()
    {
        var projectRoot = Directory.GetCurrentDirectory();
        var outputDirectory = Path.Combine(projectRoot, "Build");
        Directory.CreateDirectory(outputDirectory);
        var paths = new[] { "Assets/Editor", "Assets/Models", "Assets/Prefabs", "Assets/Textures", "Assets/Recipes", "Assets/Scenes", "Assets/${root}" };
        var included = new List<string>();
        foreach (var path in paths) if (AssetDatabase.IsValidFolder(path)) included.Add(path);
        if (!AssetDatabase.IsValidFolder("Assets/Models") && !AssetDatabase.IsValidFolder("Assets/Prefabs") && !AssetDatabase.IsValidFolder("Assets/Scenes") && !AssetDatabase.IsValidFolder("Assets/${root}/Models") && !AssetDatabase.IsValidFolder("Assets/${root}/Prefabs")) throw new System.InvalidOperationException("No imported models, prefabs, or scenes were found under Assets. Import the generated assets before packaging.");
        AssetDatabase.ExportPackage(included.ToArray(), Path.Combine(outputDirectory, "SovereignKit_1.9.0.unitypackage"), ExportPackageOptions.Recurse | ExportPackageOptions.IncludeDependencies);
        Debug.Log("[Sovereign] Exported package with " + included.Count + " asset folders.");
    }
}
#endif
`;
}
