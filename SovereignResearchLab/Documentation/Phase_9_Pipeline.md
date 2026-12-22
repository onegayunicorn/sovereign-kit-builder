# Phase 9 — Unified production pipeline

## Shared source of truth

`Recipes/build_recipe.json` contains catalog geometry, metric dimensions, pivots, PBR channel references, LOD ratios, placement rules, and physics for every registered asset. `Documentation/PhysicsSpecs.json` is generated from the same registry. `Recipes/LevelAssemblyRecipe.json` preserves the existing grid-based `layout` and adds a metric `nodes` array for engine importers. Each node includes its model and prefab paths, metric position, rotation, collider, dimensions, and physics contract.

## Asset acceptance

AI Create stores a prompt, edited brief, project-context snapshot, provider, timestamps, progress, events, and normalized contract in the persistent task store. Offline mode produces a deterministic contract proxy only; it does not claim a GLB exists. Review warnings and verify real model files before a production build. Accepted contracts enter the same catalog and recipe source as the original assets.

## Unity

Copy the generated project files and imported models into a Unity project. Import GLB through a supported importer or convert it to FBX, and ensure model/prefab paths in the recipe are present under `Assets/`. Run **Sovereign Kit / Assemble Active Scene** from the Editor menu. The assembler applies metric node transforms and supported collider/physics settings, saves a scene under `Assets/Scenes/`, and logs missing models instead of silently claiming success. Run the local bridge build only after Unity is installed and the target project is configured.

## Godot 4

Open the generated files in a Godot 4 project with the GLB assets available under `res://Models/`. Run `addons/sovereign_importer/scene_assembler.gd` as an EditorScript. It reads the same level recipe, builds physics bodies and collision shapes from the contract, and saves a PackedScene under `res://Scenes/`. Missing assets are reported and skipped.

## Local bridge and offline mode

Keep `MESHY_API_KEY` in the local daemon environment. The browser sends prompts only to the configured bridge; it never receives the provider credential. Set `SOVEREIGN_WORKSPACE_ROOT` to the directory the daemon may write, and set `SOVEREIGN_ALLOWED_ORIGINS` to the app origin allowed to call localhost. With no bridge or provider, choose **Offline deterministic contract**; tasks remain `offline_staged` with unknown progress and can be dispatched later.

## Verification

The scene recipe contains both grid-space coordinates for the browser and metric-space positions for engines. The WFC solver uses seeded weighted choices, socket propagation, backtracking, and a compatibility check before returning a layout. Generated LOD ratios and Draco metadata describe requested targets; run the optimizer to create actual LOD meshes. A `.unitypackage` or Godot export build requires the corresponding engine installation and a configured project.
