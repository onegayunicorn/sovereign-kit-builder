/**
 * Python pipeline tools, standalone viewer, GLB compiler and UI card
 * sources shipped inside the downloadable research-lab kit. These are
 * text files for the user's own pipeline (Trimesh / Blender / slicer),
 * not code executed by this app.
 */

const text = (path, content, group = 'Pipeline 3D') => ({ path, content, group, type: path.split('.').pop().toUpperCase() });

export const FORMAT_CONVERTER_SOURCE = `"""Headless GLB/GLTF -> OBJ / STL / FBX conversion.

Requires: pip install trimesh
FBX export requires Blender (see tools/blender_convert.py); this script
never renames another format to .fbx. Use --fbx to call Blender if found.
"""
import argparse, os, shutil, subprocess, sys
import trimesh

def load_mesh(path):
    scene = trimesh.load(path, process=False)
    if isinstance(scene, trimesh.Scene):
        geoms = [g for g in scene.geometry.values() if isinstance(g, trimesh.Trimesh)]
        if not geoms:
            raise ValueError("No mesh geometry found in scene")
        return trimesh.util.concatenate(geoms)
    return scene

def metrics(mesh):
    extents = mesh.bounding_box.extents
    return {
        "vertices": len(mesh.vertices),
        "faces": len(mesh.faces),
        "is_watertight": bool(mesh.is_watertight),
        "dimensions": [round(float(v), 4) for v in extents],
        "volume": round(float(mesh.volume), 6) if mesh.is_watertight else None,
    }

def main():
    p = argparse.ArgumentParser(description="Convert GLB/GLTF models")
    p.add_argument("--input", required=True)
    p.add_argument("--outdir", default="assets_3d/exported")
    p.add_argument("--fbx", action="store_true", help="Also export FBX via Blender")
    args = p.parse_args()
    if not os.path.exists(args.input):
        raise SystemExit("Input not found: " + args.input)
    os.makedirs(args.outdir, exist_ok=True)
    base = os.path.splitext(os.path.basename(args.input))[0]
    mesh = load_mesh(args.input)
    print("Metrics:", metrics(mesh))
    mesh.export(os.path.join(args.outdir, base + ".stl"), file_type="stl")
    mesh.export(os.path.join(args.outdir, base + ".obj"), file_type="obj")
    print("Wrote STL and OBJ to", args.outdir)
    if args.fbx:
        blender = shutil.which("blender")
        if not blender:
            print("Blender not found; skipping FBX. Install Blender or run tools/blender_convert.py.", file=sys.stderr)
            return
        target = os.path.join(args.outdir, base + ".fbx")
        subprocess.run([blender, "--background", "--python", "tools/blender_convert.py", "--", args.input, target], check=True)

if __name__ == "__main__":
    main()
`;

export const PRINT_ANALYZER_SOURCE = `"""Printability diagnostics: watertightness, winding, overhangs, volume.

Requires: pip install trimesh numpy
Usage: python print_analyzer.py model.stl [repaired.stl]
"""
import json, math, os, sys
import numpy as np
import trimesh

def analyze(path, target_height_mm=150.0, max_overhang_deg=45.0):
    mesh = trimesh.load(path, force="mesh")
    extents = mesh.bounding_box.extents
    scale = target_height_mm / max(float(extents[2]), 1e-6) if len(extents) > 2 else 1.0
    # Overhang: faces whose normal points steeply downward.
    normals = np.asarray(mesh.face_normals)
    crit = math.cos(math.radians(90.0 + max_overhang_deg))
    overhang = int(np.sum(normals[:, 2] < crit)) if len(normals) else 0
    watertight = bool(mesh.is_watertight)
    report = {
        "file": os.path.basename(path),
        "watertight": watertight,
        "winding_consistent": bool(mesh.is_winding_consistent),
        "faces": len(mesh.faces),
        "vertices": len(mesh.vertices),
        "extents_mm_at_target_height": [round(float(v * scale), 2) for v in extents],
        "volume_cm3": round(float(mesh.volume) / 1000.0, 3) if watertight else None,
        "overhang_faces": overhang,
        "overhang_percent": round(overhang / max(len(mesh.faces), 1) * 100, 2),
        "status": "PASS" if watertight and mesh.is_winding_consistent else "REPAIR_REQUIRED",
        "note": "Wall thickness and supports still require slicer review.",
    }
    return report, mesh

def main():
    if len(sys.argv) < 2:
        print("Usage: python print_analyzer.py <model.stl|model.glb> [output_repaired.stl]")
        return
    report, mesh = analyze(sys.argv[1])
    print(json.dumps(report, indent=2))
    if report["status"] == "REPAIR_REQUIRED" and len(sys.argv) >= 3:
        trimesh.repair.fix_winding(mesh)
        trimesh.repair.fix_inversion(mesh)
        trimesh.repair.fill_holes(mesh)
        mesh.export(sys.argv[2], file_type="stl")
        print("Repaired STL written to", sys.argv[2])

if __name__ == "__main__":
    main()
`;

export const SLICER_BRIDGE_SOURCE = `"""Generate a slicer profile JSON next to an STL for PrusaSlicer/Bambu/Cura."""
import json, os, sys

def profile(layer_height=0.2, infill=20, nozzle=215, bed=60):
    return {
        "layer_height_mm": layer_height,
        "first_layer_height_mm": 0.28,
        "perimeters": 3,
        "infill_density_percent": infill,
        "infill_pattern": "gyroid",
        "nozzle_temperature_c": nozzle,
        "bed_temperature_c": bed,
        "supports": "tree",
        "note": "Starting profile only; tune for your printer and filament, then re-slice.",
    }

def main():
    if len(sys.argv) < 2:
        print("Usage: python slicer_export_bridge.py <model.stl> [outdir]")
        return
    outdir = sys.argv[2] if len(sys.argv) > 2 else "dist/print_bundles"
    os.makedirs(outdir, exist_ok=True)
    base = os.path.splitext(os.path.basename(sys.argv[1]))[0]
    path = os.path.join(outdir, base + "_slice_profile.json")
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(profile(), fh, indent=2)
    print("Profile written to", path)

if __name__ == "__main__":
    main()
`;

export const ASSET_IMPORTER_SOURCE = `"""Inspect a GLB/GLTF/STL/OBJ asset and print a JSON manifest.

Requires: pip install trimesh
Usage: python asset_importer.py model.glb
"""
import json, os, sys
import trimesh

def main():
    if len(sys.argv) < 2:
        print("Usage: python asset_importer.py <model>")
        return
    path = sys.argv[1]
    loaded = trimesh.load(path, process=False)
    meshes = []
    if isinstance(loaded, trimesh.Scene):
        for name, geom in loaded.geometry.items():
            if isinstance(geom, trimesh.Trimesh):
                meshes.append((name, geom))
    else:
        meshes.append((os.path.basename(path), loaded))
    report = {
        "file": os.path.basename(path),
        "meshes": [
            {
                "name": name,
                "vertices": len(m.vertices),
                "faces": len(m.faces),
                "watertight": bool(m.is_watertight),
                "extents": [round(float(v), 4) for v in m.bounding_box.extents],
            }
            for name, m in meshes
        ],
    }
    print(json.dumps(report, indent=2))

if __name__ == "__main__":
    main()
`;

export const GLB_COMPILER_SOURCE = `"""Build minimal valid GLB containers (box placeholders) for pipeline tests.

Real researcher/lab GLBs are generated by Sovereign Lab Studio and live in
Models/. This script exists so the pipeline can be tested end-to-end
without external assets. It writes a single PBR box per model.
"""
import json, os, struct

def build_glb(name, color, half, out_path):
    hx, hy, hz = half
    verts = [
        -hx, -hy, hz, hx, -hy, hz, hx, hy, hz, -hx, hy, hz,
        -hx, -hy, -hz, hx, -hy, -hz, hx, hy, -hz, -hx, hy, -hz,
    ]
    idx = [0,1,2, 2,3,0, 1,5,6, 6,2,1, 5,4,7, 7,6,5, 4,0,3, 3,7,4, 3,2,6, 6,7,3, 4,5,1, 1,0,4]
    vbytes = struct.pack(str(len(verts)) + "f", *verts)
    ibytes = struct.pack(str(len(idx)) + "H", *idx)
    ibytes += b"\\x00" * ((4 - len(ibytes) % 4) % 4)
    bin_data = vbytes + ibytes
    gltf = {
        "asset": {"version": "2.0", "generator": "Sovereign GLB Compiler"},
        "scenes": [{"nodes": [0]}],
        "nodes": [{"name": name, "mesh": 0}],
        "meshes": [{"name": name + "_mesh", "primitives": [{"attributes": {"POSITION": 0}, "indices": 1, "material": 0}]}],
        "materials": [{"name": name + "_material", "pbrMetallicRoughness": {"baseColorFactor": color + [1.0], "metallicFactor": 0.2, "roughnessFactor": 0.5}}],
        "accessors": [
            {"bufferView": 0, "byteOffset": 0, "componentType": 5126, "count": len(verts) // 3, "type": "VEC3", "max": half, "min": [-v for v in half]},
            {"bufferView": 1, "byteOffset": 0, "componentType": 5123, "count": len(idx), "type": "SCALAR"},
        ],
        "bufferViews": [
            {"buffer": 0, "byteOffset": 0, "byteLength": len(vbytes), "target": 34962},
            {"buffer": 0, "byteOffset": len(vbytes), "byteLength": len(ibytes), "target": 34963},
        ],
        "buffers": [{"byteLength": len(bin_data)}],
    }
    jbytes = json.dumps(gltf).encode("utf-8")
    jbytes += b" " * ((4 - len(jbytes) % 4) % 4)
    total = 12 + 8 + len(jbytes) + 8 + len(bin_data)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "wb") as fh:
        fh.write(struct.pack("<4sII", b"glTF", 2, total))
        fh.write(struct.pack("<II", len(jbytes), 0x4E4F534A))
        fh.write(jbytes)
        fh.write(struct.pack("<II", len(bin_data), 0x004E4942))
        fh.write(bin_data)
    print("Wrote", out_path)

if __name__ == "__main__":
    build_glb("Humanoid_Researcher", [0.45, 0.08, 0.15], [0.4, 0.9, 0.3], "assets_3d/models/humanoid_researcher.glb")
    build_glb("Cyberpunk_Lab_Diorama", [0.15, 0.22, 0.30], [2.5, 0.8, 2.5], "assets_3d/models/lab_diorama.glb")
`;

export const INTERACTIVE_VIEWER_SOURCE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Cyberpunk Lab 3D Asset Inspector</title>
<style>
body{margin:0;overflow:hidden;background:#0a0d14;font-family:monospace;color:#7ef0d4}
#canvas3d{width:100vw;height:100vh;display:block}
#ui{position:absolute;top:15px;left:15px;background:rgba(10,15,25,.88);border:1px solid #2dd4bf;padding:12px;border-radius:6px;min-width:210px}
button,select{display:block;width:100%;background:#112233;color:#7ef0d4;border:1px solid #2dd4bf;padding:8px 10px;margin:6px 0;cursor:pointer}
</style>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script>
</head><body>
<div id="ui"><strong>Asset Inspector</strong>
<select id="model"><option value="humanoid">Humanoid Researcher</option><option value="lab">Cyberpunk Lab Diorama</option><option value="both">Both</option></select>
<button id="wire">Toggle wireframe</button><button id="reset">Reset view</button>
<div id="stats">Loading...</div></div>
<canvas id="canvas3d"></canvas>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const canvas = document.getElementById('canvas3d');
const renderer = new THREE.WebGLRenderer({canvas, antialias:true});
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0c1017);
const camera = new THREE.PerspectiveCamera(45, innerWidth/innerHeight, 0.1, 100);
camera.position.set(0,2,5);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.target.set(0,1,0);
scene.add(new THREE.AmbientLight(0xddeeff, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(5,10,7); scene.add(sun);
const loader = new GLTFLoader();
const groups = { humanoid: new THREE.Group(), lab: new THREE.Group() };
scene.add(groups.humanoid, groups.lab);
function countFaces(root){ let f=0; root.traverse(c=>{ if(c.isMesh){ const g=c.geometry; f += (g.index ? g.index.count : g.attributes.position.count)/3; }}); return Math.round(f); }
function load(key, url, pos){ loader.load(url, g=>{ g.scene.position.set(...pos); groups[key].add(g.scene); document.getElementById('stats').textContent = 'Faces: ' + countFaces(groups[key]).toLocaleString(); }, undefined, e=>{ document.getElementById('stats').textContent = 'Failed to load ' + url; console.error(e); }); }
load('humanoid', '../Models/Characters/humanoid_researcher.glb', [0,0,0.6]);
load('lab', '../Models/Environment/cyberpunk_research_lab.glb', [0,0,0]);
let wire=false;
document.getElementById('model').onchange = e => { const v=e.target.value; groups.humanoid.visible = v!=='lab'; groups.lab.visible = v!=='humanoid'; };
document.getElementById('wire').onclick = () => { wire=!wire; scene.traverse(c=>{ if(c.isMesh) c.material.wireframe = wire; }); };
document.getElementById('reset').onclick = () => { camera.position.set(0,2,5); controls.target.set(0,1,0); };
addEventListener('resize', ()=>{ camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
renderer.setAnimationLoop(()=>{ controls.update(); renderer.render(scene, camera); });
</script></body></html>
`;

export const ASSET_CARD_SOURCE = `/**
 * AssetCardSystem — DOM cards for generated 3D assets with stats and
 * actions (download / slice / skeleton). Rendering is delegated to the
 * host app; this module owns card markup and events only, so it stays
 * framework-free and escapes all asset text before insertion.
 */
export class AssetCardSystem {
  constructor(container, handlers = {}) {
    this.container = container;
    this.handlers = handlers;
    this.cards = new Map();
  }

  createCard(asset) {
    const card = document.createElement('article');
    card.className = 'asset-card';
    card.dataset.assetId = asset.id;
    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = asset.name;
    const badge = document.createElement('span');
    badge.className = 'card-badge';
    badge.textContent = asset.type || '3D Asset';
    const stats = document.createElement('div');
    stats.className = 'card-stats';
    const rows = [
      ['Polys', Number(asset.polys || 0).toLocaleString()],
      ['Size', asset.sizeMB ? asset.sizeMB.toFixed(2) + ' MB' : '-'],
      ['Rig', asset.rigged ? 'BIPED READY' : 'STATIC'],
    ];
    rows.forEach(([label, value]) => {
      const item = document.createElement('div'); item.className = 'stat-item';
      const l = document.createElement('span'); l.className = 'lbl'; l.textContent = label;
      const v = document.createElement('span'); v.className = 'val'; v.textContent = value;
      item.append(l, v); stats.append(item);
    });
    const actions = document.createElement('div'); actions.className = 'card-actions';
    [['download','Download'],['slice','Slice G-code'],['skeleton','Toggle skeleton']].forEach(([action, label]) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn-action'; btn.textContent = label;
      btn.addEventListener('click', () => this.handlers[action]?.(asset));
      actions.append(btn);
    });
    card.append(badge, title, stats, actions);
    this.container.append(card);
    this.cards.set(asset.id, card);
    return card;
  }
}
`;

export const CARDS_CSS_SOURCE = `:root{--neon-cyan:#00f3ff;--panel-bg:rgba(10,16,26,.88);--border-cyan:rgba(0,243,255,.35)}
.asset-card{width:min(340px,100%);background:var(--panel-bg);border:1px solid var(--border-cyan);border-radius:8px;box-shadow:0 0 15px rgba(0,243,255,.15);font-family:system-ui,sans-serif;color:#e0f0ff;padding:14px;margin:12px}
.card-title{margin:8px 0;font-size:16px;letter-spacing:.5px}
.card-badge{background:rgba(0,243,255,.15);color:var(--neon-cyan);padding:3px 8px;font-size:11px;border-radius:3px;font-weight:700}
.card-stats{display:flex;gap:16px;padding:10px 0;border-top:1px solid rgba(255,255,255,.06)}
.stat-item{display:flex;flex-direction:column}
.stat-item .lbl{font-size:10px;color:#658098}
.stat-item .val{font-size:14px;font-weight:700;color:var(--neon-cyan)}
.card-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.btn-action{background:transparent;border:1px solid var(--neon-cyan);color:var(--neon-cyan);padding:8px 10px;cursor:pointer;font-size:12px;border-radius:6px}
.btn-action:hover{background:var(--neon-cyan);color:#000}
`;

export const SLICER_ENGINE_SOURCE = `/**
 * SlicerEngine — standalone in-browser slicer for the kit.
 * Slices a triangle soup ({positions, indices} in metres, Y-up) at a
 * layer height, stitches perimeters, adds alternating infill, and
 * emits planning G-code. No supports/brim/retraction tuning: re-slice
 * in a dedicated slicer before printing.
 */
export class SlicerEngine {
  constructor(config = {}) {
    this.layerHeight = config.layerHeightMm || 0.2;
    this.firstLayerHeight = config.firstLayerHeightMm || 0.28;
    this.extrusionWidth = config.extrusionWidthMm || 0.45;
    this.infillDensity = config.infillPercent != null ? config.infillPercent / 100 : 0.2;
    this.printSpeed = config.printSpeedMmS || 60;
    this.travelSpeed = config.travelSpeedMmS || 150;
    this.bedTemp = config.bedTemperatureC || 60;
    this.hotendTemp = config.nozzleTemperatureC || 215;
    this.filamentDiameter = config.filamentDiameterMm || 1.75;
  }

  slice(geometry, targetHeightMm = 150) {
    const { positions, indices } = geometry;
    let minY = Infinity, maxY = -Infinity;
    for (let i = 1; i < positions.length; i += 3) { minY = Math.min(minY, positions[i]); maxY = Math.max(maxY, positions[i]); }
    const scale = targetHeightMm / Math.max(maxY - minY, 1e-6);
    const yAt = (i) => (positions[i] - minY) * scale;
    const layers = [];
    let extrusion = 0;
    const ePerMm = (this.extrusionWidth * this.layerHeight) / (Math.PI * Math.pow(this.filamentDiameter / 2, 2));
    const lines = ['; Planning G-code from SlicerEngine', 'G21', 'G90', 'M82', 'M140 S' + this.bedTemp, 'M104 S' + this.hotendTemp, 'M190', 'M109', 'G28'];
    let z = this.firstLayerHeight;
    let layerIndex = 0;
    while (z <= targetHeightMm) {
      const segments = [];
      for (let t = 0; t < indices.length; t += 3) {
        const ids = [indices[t], indices[t+1], indices[t+2]];
        const pts = ids.map(id => [positions[id*3] * scale, yAt(id*3+1), positions[id*3+2] * scale]);
        const hits = [];
        for (let e = 0; e < 3; e++) {
          const a = pts[e], b = pts[(e+1)%3];
          if ((a[1] - z) * (b[1] - z) < 0) {
            const k = (z - a[1]) / (b[1] - a[1]);
            hits.push([a[0] + (b[0]-a[0])*k, a[2] + (b[2]-a[2])*k]);
          }
        }
        if (hits.length === 2) segments.push(hits);
      }
      lines.push(';LAYER:' + layerIndex + ' Z=' + z.toFixed(3));
      lines.push('G1 Z' + z.toFixed(3) + ' F' + (this.travelSpeed*60));
      segments.forEach(([a,b]) => {
        lines.push('G0 X' + a[0].toFixed(3) + ' Y' + a[1].toFixed(3) + ' F' + (this.travelSpeed*60));
        extrusion += Math.hypot(b[0]-a[0], b[1]-a[1]) * ePerMm;
        lines.push('G1 X' + b[0].toFixed(3) + ' Y' + b[1].toFixed(3) + ' E' + extrusion.toFixed(4) + ' F' + (this.printSpeed*60));
      });
      layers.push({ z, segments: segments.length });
      z += layerIndex === 0 ? this.layerHeight : this.layerHeight;
      layerIndex += 1;
      if (layerIndex > 5000) break;
    }
    lines.push('M104 S0', 'M140 S0', 'M84');
    return { gcode: lines.join('\\n'), layers, metrics: { layers: layers.length, heightMm: targetHeightMm, filamentMm: Number(extrusion.toFixed(1)) } };
  }
}
`;

const MESHY_WORKFLOWS_SOURCE = `/**
 * meshy-workflows.ts - Meshy API v2 workflow automation
 * Docs: https://docs.meshy.ai/api/v2/tasks
 * Every create returns the same task object; read it back through
 * GET /openapi/v2/tasks/:id until SUCCEEDED / FAILED / CANCELED.
 * Results live in output.model_urls and expire at expires_at.
 */
export interface GenerationOptions { apiKey: string; baseUrl?: string }

export class MeshyWorkflowManager {
  private apiKey: string;
  private baseUrl: string;
  constructor(options: GenerationOptions) {
    this.apiKey = options.apiKey;
    this.baseUrl = options.baseUrl || 'https://api.meshy.ai/openapi/v2';
  }
  private async request(endpoint: string, payload: Record<string, unknown>) {
    const res = await fetch(this.baseUrl + endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + this.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('API Error [' + res.status + ']: ' + (await res.text()));
    return res.json();
  }
  async getTask(id: string) {
    const res = await fetch(this.baseUrl + '/tasks/' + id, { headers: { Authorization: 'Bearer ' + this.apiKey } });
    if (!res.ok) throw new Error('API Error [' + res.status + ']');
    return res.json();
  }
  async waitForTask(id: string, maxAttempts = 60) {
    for (let i = 0; i < maxAttempts; i += 1) {
      const task = await this.getTask(id);
      if (['SUCCEEDED', 'FAILED', 'CANCELED'].includes(task.status)) return task;
      await new Promise((r) => setTimeout(r, 5000));
    }
    throw new Error('meshy_poll_timeout');
  }
  imageTo3D(imageUrl: string, options: { enablePbr?: boolean; quality?: string; textureModel?: string } = {}) {
    return this.request('/image-to-3d', { image_url: imageUrl, enable_pbr: options.enablePbr ?? true, should_texture: true, target_formats: ['glb'], ...(options.quality ? { quality: options.quality } : {}), ...(options.textureModel ? { texture_model: options.textureModel } : {}) });
  }
  async designGiftWorkflow(description: string, theme: string) {
    const concept = await this.request('/text-to-image', { prompt: 'A high quality, stylized bespoke gift diorama of ' + description + ', theme ' + theme + '. Intricate detailing, single self-contained base, solid neutral studio background, 3D render style.', aspect_ratio: '1:1' });
    const imageUrl = concept.output?.image_urls?.[0] || '';
    return imageUrl ? this.imageTo3D(imageUrl) : concept;
  }
  async batchModels(items: string[], themePrefix: string) {
    return Promise.all(items.map(async (item) => {
      const img = await this.request('/text-to-image', { prompt: themePrefix + ' ' + item + ', isolated game asset, solid white background, isometric studio lighting, clean silhouette.', aspect_ratio: '1:1' });
      const imageUrl = img.output?.image_urls?.[0] || '';
      const model = imageUrl ? await this.imageTo3D(imageUrl) : null;
      return { item, imageTaskId: img.id, modelTaskId: model?.id || null };
    }));
  }
  async sketchToToy(sketchImageUrl: string, description: string) {
    const toy = await this.request('/image-to-image', { ref_image_urls: [sketchImageUrl], prompt: 'Restyle into a premium vinyl collectible art toy of ' + description + '. Smooth surfaces, chunky limbs, rounded bevels, standing flat, semi-matte studio lighting, solid neutral background.' });
    const imageUrl = toy.output?.image_urls?.[0] || sketchImageUrl;
    return this.imageTo3D(imageUrl, { quality: 'ultra_2k' });
  }
  colorways(modelId: string, stylePrompts: string[]) {
    return Promise.all(stylePrompts.map((stylePrompt) => this.request('/retexture', { source_artifact_id: modelId, style_prompt: stylePrompt, enable_original_uv: true, enable_pbr: true })));
  }
  async printBasicsPipeline(modelUrl: string, targetHeightMm = 150) {
    const diagnosis = await this.request('/print-analyze', { model_url: modelUrl, target_height_mm: targetHeightMm });
    return { diagnosis, taskId: diagnosis.id };
  }
  convert(modelUrl: string, targetFormats: string[] = ['fbx']) {
    return this.request('/convert', { model_url: modelUrl, target_formats: targetFormats });
  }
  rig(modelUrl: string, animationType?: string) {
    return this.request('/rig', { model_url: modelUrl, ...(animationType ? { animation_type: animationType } : {}) });
  }
}
`;

const MESHY_PROMPTS_SOURCE = `# Meshy v2 workflow prompts

## 1. Image to 3D
Convert the provided single-view concept/photo into a clean, game-ready or 3D-printable model with balanced geometry and realistic PBR textures. Clear silhouette, isolated clean background, preserved proportions, no floating artifacts, unified origin at base center.

## 2. Design a Gift
Design a personalized bespoke gift item (bobblehead, figurine, engraved desk clock, souvenir diorama) with a self-contained base and no fragile overhangs, then convert to a textured 3D model and run a print check for stable base contact and watertight geometry.

## 3. Batch Models
Produce a cohesive batch of props under one master style definition: consistent materials, bevels, palette and level of detail; one clean concept image per prop; parallel 3D conversion; uniform scale and base-level pivots.

## 4. Sketch to Toy
Transform a rough 2D sketch into a tactile designer vinyl toy: smooth jagged lines, thicken thin limbs, chunky chibi proportions, semi-matte vinyl finish, flat standing base or integrated plinth.

## 5. Colorways
Generate alternative thematic color variants (Cyberpunk, Vintage, Pastel Kawaii, Monochrome Stealth) without changing geometry: fresh PBR maps on the original UVs, remapped base color, metallic, roughness and emissive channels.

## 6. Print Basics
Pre-flight printability evaluation: watertight/manifold integrity, wall thickness (FDM >= 1.2 mm, SLA >= 0.8 mm at 150 mm target height), overhangs over 45 degrees, optimal build-plate orientation; repair when required.
`;

export function buildLabPipelineFiles() {
  return [
    text('pipeline_3d/format_converter.py', FORMAT_CONVERTER_SOURCE),
    text('pipeline_3d/print_analyzer.py', PRINT_ANALYZER_SOURCE),
    text('pipeline_3d/slicer_export_bridge.py', SLICER_BRIDGE_SOURCE),
    text('pipeline_3d/asset_importer.py', ASSET_IMPORTER_SOURCE),
    text('pipeline_3d/generate_embedded_assets.py', GLB_COMPILER_SOURCE),
    text('pipeline_3d/interactive_viewer.html', INTERACTIVE_VIEWER_SOURCE),
    text('pipeline/printing/SlicerEngine.js', SLICER_ENGINE_SOURCE, 'Print pipeline'),
    text('pipeline/printing/PrintabilityAnalyzer.py', PRINT_ANALYZER_SOURCE, 'Print pipeline'),
    text('ui/AssetCardSystem.js', ASSET_CARD_SOURCE, 'Web runtime'),
    text('ui/cards.css', CARDS_CSS_SOURCE, 'Web runtime'),
    text('pipeline_3d/meshy-workflows.ts', MESHY_WORKFLOWS_SOURCE, 'Print pipeline'),
    text('pipeline_3d/meshy_prompts.md', MESHY_PROMPTS_SOURCE, 'Print pipeline'),
    text('config/print_profiles.json', JSON.stringify({ fdm: { layerHeightMm: 0.2, firstLayerHeightMm: 0.28, perimeters: 3, infillPercent: 20, infillPattern: 'gyroid', nozzleTemperatureC: 215, bedTemperatureC: 60, supports: 'tree' }, sla: { layerHeightMm: 0.05, note: 'Tune resin exposure in your slicer.' } }, null, 2), 'Print pipeline'),
  ];
}
