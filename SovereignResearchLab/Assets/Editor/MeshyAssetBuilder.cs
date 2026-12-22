#if UNITY_EDITOR
using UnityEditor;
using UnityEngine;
using System.IO;

public static class SovereignAssetBuilder
{
    [MenuItem("Sovereign/Build The research lab Prefabs")]
    public static void Build()
    {
        var recipePath = Path.Combine(Application.dataPath, "GameAssets_Cyberpunk_City/Recipes/build_recipe.json");
        if (!File.Exists(recipePath)) { EditorUtility.DisplayDialog("Sovereign Kit", "Recipe manifest not found: " + recipePath, "OK"); return; }
        Debug.Log("Recipe loaded. Configure materials, colliders, rigs, prefabs, and addressables from the manifest.");
        AssetDatabase.Refresh();
    }
}
#endif
