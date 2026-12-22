@tool
extends EditorScript
func _run():
 var root:=Node3D.new()
 root.name="SovereignResearchLab"
 for path in ["res://Models/Environment/cyberpunk_research_lab.glb","res://Models/Characters/humanoid_researcher.glb"]:
  if not ResourceLoader.exists(path):
   push_warning("Missing model: "+path)
   continue
  var scene=load(path).instantiate()
  root.add_child(scene)
  scene.owner=root
 var packed:=PackedScene.new()
 var result=packed.pack(root)
 if result==OK:
  DirAccess.make_dir_recursive_absolute("res://Scenes")
  ResourceSaver.save(packed,"res://Scenes/ResearchLab.tscn")
 print("Sovereign lab scene assembled; review physics and animation imports.")