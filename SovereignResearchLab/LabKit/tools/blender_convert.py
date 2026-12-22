import bpy,sys,os
argv=sys.argv[sys.argv.index('--')+1:]
source,target=argv[:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
if source.lower().endswith('.glb'):bpy.ops.import_scene.gltf(filepath=source)
elif source.lower().endswith('.obj'):bpy.ops.wm.obj_import(filepath=source)
else:raise ValueError('Use GLB or OBJ input')
os.makedirs(os.path.dirname(target),exist_ok=True)
bpy.ops.export_scene.fbx(filepath=target,use_selection=False,add_leaf_bones=False)
print('FBX exported; verify scale, materials and rig in the target engine.')
