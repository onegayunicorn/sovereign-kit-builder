using UnityEngine;
using UnityEditor;
using System.IO;
public class SovereignLabImporter : EditorWindow {
 [MenuItem("Sovereign/Import Research Lab")]
 public static void ImportLab(){
  string root=Path.Combine(Application.dataPath,"SovereignLab");
  foreach(string file in Directory.GetFiles(root,"*.glb",SearchOption.AllDirectories)){
   string relative="Assets/SovereignLab/"+Path.GetRelativePath(root,file).Replace('\\','/');
   AssetDatabase.ImportAsset(relative,ImportAssetOptions.ForceSynchronousImport);
   GameObject asset=AssetDatabase.LoadAssetAtPath<GameObject>(relative);
   if(asset==null){Debug.LogWarning("Install a glTF importer, then reimport: "+relative);continue;}
   GameObject instance=Instantiate(asset);instance.name=Path.GetFileNameWithoutExtension(file);
   var renderer=instance.GetComponentInChildren<Renderer>();
   if(renderer!=null){var material=new Material(Shader.Find("Universal Render Pipeline/Lit"));material.SetFloat("_Metallic",.25f);material.SetFloat("_Smoothness",.65f);renderer.sharedMaterial=material;}
   var collider=instance.GetComponentInChildren<Collider>();if(collider==null)instance.AddComponent<BoxCollider>();
  }
  AssetDatabase.Refresh();Debug.Log("Sovereign lab imported. Review materials, colliders and animation retargeting.");
 }
}