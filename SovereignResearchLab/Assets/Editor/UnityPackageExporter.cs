#if UNITY_EDITOR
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
        var paths = new[] { "Assets/Editor", "Assets/Models", "Assets/Prefabs", "Assets/Textures", "Assets/Recipes", "Assets/Scenes", "Assets/GameAssets_Cyberpunk_City" };
        var included = new List<string>();
        foreach (var path in paths) if (AssetDatabase.IsValidFolder(path)) included.Add(path);
        if (!AssetDatabase.IsValidFolder("Assets/Models") && !AssetDatabase.IsValidFolder("Assets/Prefabs") && !AssetDatabase.IsValidFolder("Assets/Scenes") && !AssetDatabase.IsValidFolder("Assets/GameAssets_Cyberpunk_City/Models") && !AssetDatabase.IsValidFolder("Assets/GameAssets_Cyberpunk_City/Prefabs")) throw new System.InvalidOperationException("No imported models, prefabs, or scenes were found under Assets. Import the generated assets before packaging.");
        AssetDatabase.ExportPackage(included.ToArray(), Path.Combine(outputDirectory, "SovereignKit_1.9.0.unitypackage"), ExportPackageOptions.Recurse | ExportPackageOptions.IncludeDependencies);
        Debug.Log("[Sovereign] Exported package with " + included.Count + " asset folders.");
    }
}
#endif
