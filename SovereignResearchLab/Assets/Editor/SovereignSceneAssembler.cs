#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

public static class SovereignSceneAssembler
{
    private const string GeneratedRoot = "GameAssets_Cyberpunk_City";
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
        var outputPath = Path.Combine(outputDirectory, sceneName + ".unity").Replace("\\", "/");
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
        var normalized = relative.Replace('\\', '/').TrimStart('/');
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
