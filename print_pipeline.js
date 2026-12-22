import { assetToStl, analyzePrintability } from './lab_exporters.js';
import { mergeAssetGeometry, meshMetrics } from './lab_geometry.js';

const text = (path, content, group = 'Print pipeline') => ({ path, content, group, type: path.split('.').pop().toUpperCase(), binary: false });
const binary = (path, bytes, group = 'Print pipeline') => ({ path, bytes, binary: true, content: '', size: bytes.length, group, type: path.split('.').pop().toUpperCase(), mime: 'model/stl' });

export const DEFAULT_PRINT_PROFILE = Object.freeze({
  printer: 'Generic FDM 220x220x250',
  units: 'millimetres',
  layerHeightMm: 0.2,
  firstLayerHeightMm: 0.25,
  nozzleDiameterMm: 0.4,
  filamentDiameterMm: 1.75,
  perimeters: 3,
  infillPercent: 20,
  infillPattern: 'gyroid',
  nozzleTemperatureC: 215,
  bedTemperatureC: 60,
  supports: true,
  supportStyle: 'tree-or-organic-in-slicer',
});

function scaledStl(asset, targetHeightMm) {
  const metrics = meshMetrics(mergeAssetGeometry(asset));
  const height = metrics.dimensions[1];
  if (!(height > 0)) throw new Error(`${asset.name} has no printable height.`);
  const scale = targetHeightMm / height;
  return { bytes: assetToStl(asset, scale), scale, dimensionsMm: metrics.dimensions.map((value) => value * scale) };
}

export function printProfileIni(profile = DEFAULT_PRINT_PROFILE) {
  const value = { ...DEFAULT_PRINT_PROFILE, ...profile };
  return `# Generic starting profile. Review for your exact printer and filament.\nlayer_height = ${value.layerHeightMm}\nfirst_layer_height = ${value.firstLayerHeightMm}\nperimeters = ${value.perimeters}\nfill_density = ${value.infillPercent}%\nfill_pattern = ${value.infillPattern}\nnozzle_diameter = ${value.nozzleDiameterMm}\nfilament_diameter = ${value.filamentDiameterMm}\nnozzle_temperature = ${value.nozzleTemperatureC}\nbed_temperature = ${value.bedTemperatureC}\nsupport_material = ${value.supports ? 1 : 0}\n`;
}

export function buildPrintPipeline(assets, options = {}) {
  const targetHeightMm = Math.max(20, Math.min(400, Number(options.targetHeightMm) || 150));
  const profile = { ...DEFAULT_PRINT_PROFILE, ...options.profile, targetHeightMm };
  const files = [
    text('Printing/slicer_profile.ini', printProfileIni(profile)),
    text('Printing/slicer_config.json', JSON.stringify(profile, null, 2)),
    text('tools/slice_with_prusa.py', `"""Slice STL files with an installed PrusaSlicer CLI; no browser G-code claims."""\nfrom pathlib import Path\nimport argparse\nimport shutil\nimport subprocess\n\nparser = argparse.ArgumentParser()\nparser.add_argument("stl", type=Path)\nparser.add_argument("--slicer", default="prusa-slicer")\nparser.add_argument("--profile", type=Path, default=Path("Printing/slicer_profile.ini"))\nparser.add_argument("--output", type=Path)\nargs = parser.parse_args()\nexecutable = shutil.which(args.slicer)\nif not executable:\n    raise SystemExit("PrusaSlicer was not found. Install it or pass --slicer /full/path/to/prusa-slicer.")\noutput = args.output or args.stl.with_suffix(".gcode")\ncommand = [executable, "--export-gcode", "--load", str(args.profile), "--output", str(output), str(args.stl)]\nprint("Running:", " ".join(command))\nsubprocess.run(command, check=True)\nprint("G-code written to", output)\nprint("Preview toolpaths and confirm printer, temperatures, supports, and bed size before printing.")\n`),
    text('Printing/README.md', `# Print production\n\nThe STL files are scaled to the requested target height in millimetres. JSON reports are topology preflight only: they do not certify wall thickness, self-intersections, supports, or printer compatibility.\n\n## Generate G-code externally\nInstall PrusaSlicer, review Printing/slicer_profile.ini for your printer, then run:\n\n    python tools/slice_with_prusa.py Printing/humanoid_researcher.stl\n\nOr pass --slicer /full/path/to/prusa-slicer and --output Printing/model.gcode. Inspect the resulting toolpaths in the slicer before printing. Multi-part researcher/lab assets may require separate printing and assembly; disconnected parts are reported for review.\n`),
  ];
  for (const asset of (Array.isArray(assets) ? assets : []).filter(Boolean)) {
    const scaled = scaledStl(asset, targetHeightMm);
    const report = { ...analyzePrintability(asset, targetHeightMm), sourceAsset: asset.id, dimensionsMm: scaled.dimensionsMm.map((value) => Number(value.toFixed(3))), stlScaleFromMeters: scaled.scale, gcodeGenerated: false };
    files.push(binary(`Printing/${asset.id}.stl`, scaled.bytes));
    files.push(text(`Quality/${asset.id}_print_report.json`, JSON.stringify(report, null, 2), 'Quality'));
  }
  return files;
}
