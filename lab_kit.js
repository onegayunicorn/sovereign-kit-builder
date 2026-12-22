import { assetToGlb, assetToObj, assetToStl, analyzePrintability, animationPose } from './lab_exporters.js';
import { mergeAssetGeometry } from './lab_geometry.js';
import { fileBytes } from './project_files.js';
import { buildLabSourceFiles } from './lab_sources.js';
import { sliceAssetGeometry, slicerConfigJson } from './lab_slicer.js';
import { buildLabPipelineFiles } from './lab_pipeline.js';

export const RESEARCHER_PROMPT = `Create a game-ready full-body gothic humanoid researcher for a cyberpunk research lab.
Use the supplied reference only when an actual image is attached; do not invent facial identity.
Platinum blonde wavy hair, pale complexion, burgundy velvet corset with brass accents, structured high-waisted split coat, dark tailored trousers, reinforced knee-high boots, and a semi-translucent iridescent nanofiber lab coat draped over the shoulders.
Add an analytical HUD monocle and a utility belt with three cryogenic sample phials. Hold one emissive cyan vial in the right hand.
Neutral A-pose, full body visible, clean neutral background, grounded feet, separate hair/clothing/accessory meshes, clean quad-dominant topology, no floating geometry.
Deliver GLB with Y-up metric scale, 1.8 m height, pivot between the feet, PBR base color/normal/ORM, 12k–30k triangle budget, humanoid skeleton, and Idle/Walk/Inspect clips.`;

export const LAB_PROMPT = `Create a modular cyberpunk research laboratory diorama for real-time WebGL, Unity URP/HDRP, and Godot 4.
Six by five metre raised floor, back and side wall panels, central workbench, two holographic readouts, articulated robotic arm, centrifuge, three to six labeled experiment vial stations, containment bay with cyan glass, supply crate, and ceiling strip lights.
Low-poly hard-surface style with burgundy, dark steel, muted cyan, and lime accents. PBR materials, no baked lighting or text baked into textures.
Separate modular environment pieces, metric Y-up scale, ground-contact pivots, box/cylinder colliders, and a LevelAssemblyRecipe.json. Keep the complete scene below 60k triangles.`;

const TEXT = (path, content, group = 'Lab source') => ({ path, content, group, type: path.split('.').pop().toUpperCase() });
const BINARY = (path, bytes, group = 'Lab models') => ({ path, bytes, binary:true, content:'', size:bytes.length, group, type:path.split('.').pop().toUpperCase(), mime:'application/octet-stream' });

function viewerSource() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sovereign Research Lab</title>
<style>body{margin:0;background:#101318;color:#f4f1eb;font:14px system-ui}canvas{display:block;width:100vw;height:100vh}aside{position:fixed;inset:16px auto auto 16px;padding:16px;background:#191d23;border:1px solid #303741;border-radius:12px}button,select{display:block;width:100%;margin:6px 0;padding:10px;background:#20252d;color:#f4f1eb;border:1px solid #68717d;border-radius:7px}</style>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script></head><body><aside><strong>SOVEREIGN RESEARCH LAB</strong><select id="clip"><option>Idle</option><option>Walk</option><option>Inspect</option></select><button id="toggle">Pause animation</button><small>Procedural rigid-part rig · drag to orbit</small></aside><script type="module">
import * as THREE from 'three';import{OrbitControls}from'three/addons/controls/OrbitControls.js';import{GLTFLoader}from'three/addons/loaders/GLTFLoader.js';
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.toneMapping=THREE.ACESFilmicToneMapping;document.body.append(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x101318);const camera=new THREE.PerspectiveCamera(48,innerWidth/innerHeight,.05,100);camera.position.set(6,4,8);const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,1,0);
scene.add(new THREE.HemisphereLight(0xddeeff,0x20252d,2));const sun=new THREE.DirectionalLight(0xffffff,3);sun.position.set(4,8,5);scene.add(sun);
const loader=new GLTFLoader();let mixer,actions={},running=true;const clock=new THREE.Clock();
loader.load('../Models/Characters/humanoid_researcher.glb',(gltf)=>{scene.add(gltf.scene);mixer=new THREE.AnimationMixer(gltf.scene);gltf.animations.forEach(clip=>actions[clip.name]=mixer.clipAction(clip));play('Idle');},undefined,console.error);
loader.load('../Models/Environment/cyberpunk_research_lab.glb',(gltf)=>scene.add(gltf.scene),undefined,console.error);
function play(name){Object.values(actions).forEach(action=>action.stop());actions[name]?.reset().play();}document.querySelector('#clip').onchange=(event)=>play(event.target.value);document.querySelector('#toggle').onclick=(event)=>{running=!running;event.target.textContent=running?'Pause animation':'Resume animation';};
function frame(){requestAnimationFrame(frame);if(mixer&&running)mixer.update(clock.getDelta());else clock.getDelta();controls.update();renderer.render(scene,camera);}frame();addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
</script></body></html>`;
}

function unitySource() {
  return `using UnityEngine;
using UnityEditor;
using System.IO;
public class SovereignLabImporter : EditorWindow {
 [MenuItem("Sovereign/Import Research Lab")]
 public static void ImportLab(){
  string root=Path.Combine(Application.dataPath,"SovereignLab");
  foreach(string file in Directory.GetFiles(root,"*.glb",SearchOption.AllDirectories)){
   string relative="Assets/SovereignLab/"+Path.GetRelativePath(root,file).Replace('\\\\','/');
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
}`;
}

function godotSource() {
  return `@tool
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
 print("Sovereign lab scene assembled; review physics and animation imports.")`;
}

function printToolSource() {
  return `"""Local print preflight. Requires: pip install trimesh numpy."""
import json,sys,trimesh
mesh=trimesh.load(sys.argv[1],force='mesh')
report={"watertight":bool(mesh.is_watertight),"winding_consistent":bool(mesh.is_winding_consistent),"faces":len(mesh.faces),"extents_mm":mesh.extents.tolist(),"note":"Wall thickness, supports and slicing require a dedicated slicer."}
print(json.dumps(report,indent=2))
if len(sys.argv)>2 and mesh.is_watertight:
 trimesh.repair.fix_normals(mesh);mesh.export(sys.argv[2])
`;
}

function convertSource() {
  return `import bpy,sys,os
argv=sys.argv[sys.argv.index('--')+1:]
source,target=argv[:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
if source.lower().endswith('.glb'):bpy.ops.import_scene.gltf(filepath=source)
elif source.lower().endswith('.obj'):bpy.ops.wm.obj_import(filepath=source)
else:raise ValueError('Use GLB or OBJ input')
os.makedirs(os.path.dirname(target),exist_ok=True)
bpy.ops.export_scene.fbx(filepath=target,use_selection=False,add_leaf_bones=False)
print('FBX exported; verify scale, materials and rig in the target engine.')
`;
}

function ledgerFor(files,researcher,lab) {
  const entries=files.map((file)=>{
    const bytes=fileBytes(file),mb=bytes.length/1048576,lines=file.binary?0:String(file.content??'').split('\n').length;
    const triangles=file.path.endsWith('humanoid_researcher.glb')?researcher.metrics.triangles:file.path.endsWith('cyberpunk_research_lab.glb')?lab.metrics.triangles:0;
    const model=/\.(glb|obj|fbx|stl)$/i.test(file.path),graphic=/\.(png|jpe?g)$/i.test(file.path),vector=file.path.endsWith('.svg'),documentation=/\.(md|pdf)$/i.test(file.path);
    const sizeRate=model?.05:graphic?.02:vector?.015:0;
    const codeCost=!file.binary&&!documentation?lines*.001:0,pageCost=documentation?2*.005:0;
    const cost=Number((mb*sizeRate+triangles/1000*.1+codeCost+pageCost).toFixed(4));
    return {asset_name:file.path,asset_type:file.type,size_MB:Number(mb.toFixed(6)),additional_metric:triangles?`${triangles} triangles`:file.binary?`${bytes.length} bytes`:`${lines} lines`,cost_USD:cost,estimate_only:true};
  });
  return {currency:'USD',disclaimer:'Arithmetic estimates using the requested rates; not charges or provider quotes.',entries,total_USD:Number(entries.reduce((sum,entry)=>sum+entry.cost_USD,0).toFixed(4))};
}

export function buildLabKit(researcher,lab,experiments=3,promptOverrides={},printHeightMm=150) {
  const files=[];
  const addModel=(asset,folder)=>{
    const glb=assetToGlb(asset),obj=assetToObj(asset),stl=assetToStl(asset);
    const objText=obj.obj.replace('# Sovereign Lab Studio',`# Sovereign Lab Studio\nmtllib ${asset.id}.mtl`);
    files.push(BINARY(`${folder}/${asset.id}.glb`,glb),TEXT(`${folder}/${asset.id}.obj`,objText),TEXT(`${folder}/${asset.id}.mtl`,obj.mtl),BINARY(`Printing/${asset.id}.stl`,stl,'Print pipeline'));
    files.push(TEXT(`Quality/${asset.id}_print_report.json`,JSON.stringify(analyzePrintability(asset),null,2),'Quality'));
    const sliced=sliceAssetGeometry(mergeAssetGeometry(asset),{scaleToHeightMm:printHeightMm});
    files.push(TEXT(`Printing/${asset.id}.gcode`,sliced.gcode,'Print pipeline'),TEXT(`Printing/${asset.id}_slice_report.json`,JSON.stringify({asset:asset.id,config:sliced.config,metrics:sliced.metrics,note:'Planning G-code from the in-browser slicer. No supports, brim, or retraction tuning; re-slice in a dedicated slicer before printing.'},null,2),'Print pipeline'));
  };
  addModel(researcher,'Models/Characters');addModel(lab,'Models/Environment');
  files.push(TEXT('Prompts/HumanoidResearcher.md',promptOverrides.researcher||RESEARCHER_PROMPT,'Prompts'),TEXT('Prompts/ResearchLab.md',promptOverrides.lab||LAB_PROMPT.replace('three to six',String(experiments)),'Prompts'));
  files.push(TEXT('Rigging_Animation/researcher_rig.json',JSON.stringify({type:'rigid-part humanoid',heightMetres:1.8,clips:researcher.clips,parts:researcher.parts.map(({name,parent,pivot})=>({name,parent,pivot}))},null,2),'Rigging'));
  files.push(TEXT('web/index.html',viewerSource(),'Web runtime'),TEXT('web/README.md','Serve this folder over HTTP. Three.js loads from jsDelivr; an internet connection is required for the library.\n','Web runtime'));
  files.push(TEXT('Unity/Assets/Editor/SovereignLabImporter.cs',unitySource(),'Unity'),TEXT('Unity/README.md','Copy Models into Unity/Assets/SovereignLab, install a glTF importer, then run Sovereign > Import Research Lab. URP shader assignment requires URP; switch to HDRP/Lit for HDRP.\n','Unity'));
  files.push(TEXT('Godot/addons/sovereign/scene_assembler.gd',godotSource(),'Godot'),TEXT('Godot/project.godot','; Engine configuration file.\nconfig_version=5\n[application]\nconfig/name="Sovereign Research Lab"\n[rendering]\nrenderer/rendering_method="gl_compatibility"\n','Godot'));
  files.push(TEXT('tools/blender_convert.py',convertSource(),'Conversion'),TEXT('tools/print_preflight.py',printToolSource(),'Print pipeline'));
  files.push(...buildLabSourceFiles(),...buildLabPipelineFiles(),TEXT('Printing/slicer_config.json',slicerConfigJson({scaleToHeightMm:printHeightMm}),'Print pipeline'));
  files.push(TEXT('config/LevelAssemblyRecipe.json',JSON.stringify({level_id:'research_lab',gridSizeMeters:1,nodes:[{asset_id:lab.id,position:[0,0,0],rotation_deg:0},{asset_id:researcher.id,position:[0,.12,.4],rotation_deg:180}],physics:{units:'metres',up:'Y'}},null,2),'Recipes'));
  files.push(TEXT('Dockerfile','FROM python:3.11-slim\nWORKDIR /app\nCOPY . /app\nRUN pip install trimesh numpy\nCMD ["python","tools/print_preflight.py","Printing/cyberpunk_research_lab.stl"]\n','Deployment'));
  files.push(TEXT('.github/workflows/validate.yml','name: Validate lab kit\non: [push, pull_request]\njobs:\n  validate:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-python@v5\n        with:\n          python-version: "3.11"\n      - run: pip install trimesh numpy\n      - run: python tools/print_preflight.py Printing/cyberpunk_research_lab.stl\n','Deployment'));
  files.push(TEXT('README.md',`# Sovereign Research Lab\n\nProcedural browser-built assets, not the unavailable reference-image generation.\n\n## Contents\n- Metric GLB, OBJ+MTL, and millimetre STL for the researcher and modular lab.\n- Rigid-part humanoid hierarchy with Idle, Walk, and Inspect clips.\n- Three.js viewer, Unity editor importer, Godot scene assembler.\n- Blender FBX conversion and local Trimesh print preflight.\n\n## Run the web preview\nServe the repository root, then open web/index.html. Three.js is loaded from jsDelivr.\n\n## Convert to FBX\nblender --background --python tools/blender_convert.py -- Models/Characters/humanoid_researcher.glb Exported/humanoid_researcher.fbx\n\nFBX is produced by Blender, not by renaming another format. Review rigging and materials after conversion.\n\n## Print\nThe browser report is topology preflight only, not a sliced or certified printable model. Run tools/print_preflight.py and finish supports/orientation in a slicer.\n\n## Cost ledger\nasset_ledger.json contains arithmetic estimates only, not charges.\n`,'Documentation'));
  files.push(TEXT('asset_ledger.json',JSON.stringify(ledgerFor(files,researcher,lab),null,2),'Documentation'));
  return files;
}

export function labKitSummary(files) {
  return {files:files.length,folders:new Set(files.map((file)=>file.path.split('/').slice(0,-1).join('/'))).size,bytes:files.reduce((sum,file)=>sum+fileBytes(file).length,0),triangles:files.filter((file)=>file.path.endsWith('.glb')).length};
}

export { animationPose, mergeAssetGeometry };
