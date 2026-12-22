using UnityEditor;
using UnityEngine;
using UnityEditor.Build.Reporting;

public static class WebGLSceneBuilder
{
    [MenuItem("Sovereign/Build WebGL Scene")]
    public static void Build()
    {
        var root = new GameObject("WebGL Cube Scene");
        var cube = GameObject.CreatePrimitive(PrimitiveType.Cube);
        cube.name = "Rotating Textured Cube";
        cube.transform.SetParent(root.transform);
        cube.transform.position = new Vector3(0f, 0.5f, 0f);
        cube.AddComponent<RotateCube>();
        var cubeRenderer = cube.GetComponent<Renderer>();
        cubeRenderer.sharedMaterial = new Material(Shader.Find("Sovereign/CheckerUnlit"));
        var ground = GameObject.CreatePrimitive(PrimitiveType.Plane);
        ground.name = "Ground Plane";
        ground.transform.SetParent(root.transform);
        ground.transform.localScale = new Vector3(1f, 1f, 1f);
        ground.GetComponent<Renderer>().sharedMaterial = new Material(Shader.Find("Standard")) { color = new Color(0.08f, 0.10f, 0.13f) };
        var light = new GameObject("Directional Light");
        light.transform.SetParent(root.transform);
        light.transform.rotation = Quaternion.Euler(45f, -30f, 0f);
        light.AddComponent<Light>().type = LightType.Directional;
        var camera = new GameObject("Main Camera");
        camera.transform.SetParent(root.transform);
        camera.transform.position = new Vector3(3f, 3f, -4f);
        camera.transform.LookAt(new Vector3(0f, 0.5f, 0f));
        camera.AddComponent<Camera>();
        camera.AddComponent<AudioListener>();
        System.IO.Directory.CreateDirectory("Assets/Scenes");
        System.IO.Directory.CreateDirectory("Build/WebGL");
        var options = new BuildPlayerOptions
        {
            scenes = new[] { "Assets/Scenes/Main.unity" },
            locationPathName = "Build/WebGL",
            target = BuildTarget.WebGL,
            options = BuildOptions.None
        };
        UnityEngine.SceneManagement.SceneManager.SaveScene(UnityEngine.SceneManagement.SceneManager.GetActiveScene(), "Assets/Scenes/Main.unity");
        BuildReport report = BuildPipeline.BuildPlayer(options);
        if (report.summary.result != BuildResult.Succeeded) throw new System.Exception(report.summary.result.ToString());
        Object.DestroyImmediate(root);
    }
}
