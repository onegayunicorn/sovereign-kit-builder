/**
 * In-browser FDM slicer for the app's procedural lab assets.
 * Slices merged triangle geometry at a layer height, stitches contour
 * segments into perimeters, generates alternating-angle infill lines
 * clipped to each layer's bounding box, and emits absolute-extrusion
 * G-code. This is a planning slicer: it does not add supports, brims,
 * or retraction tuning, and real prints should be re-sliced in a
 * dedicated slicer (PrusaSlicer / Bambu Studio / Cura).
 */

const DEFAULTS = {
  layerHeight: 0.2,
  initialLayerHeight: 0.28,
  extrusionWidth: 0.45,
  printSpeed: 60,
  travelSpeed: 150,
  infillDensity: 0.2,
  bedTemp: 60,
  hotendTemp: 215,
  filamentDiameter: 1.75,
  scaleToHeightMm: 0,
};

function clamp(value, min, max, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

export function normalizeSlicerConfig(config = {}) {
  return {
    layerHeight: clamp(config.layerHeight, 0.05, 1, DEFAULTS.layerHeight),
    initialLayerHeight: clamp(config.initialLayerHeight, 0.05, 1.5, DEFAULTS.initialLayerHeight),
    extrusionWidth: clamp(config.extrusionWidth, 0.1, 2, DEFAULTS.extrusionWidth),
    printSpeed: clamp(config.printSpeed, 5, 300, DEFAULTS.printSpeed),
    travelSpeed: clamp(config.travelSpeed, 10, 600, DEFAULTS.travelSpeed),
    infillDensity: clamp(config.infillDensity, 0, 1, DEFAULTS.infillDensity),
    bedTemp: clamp(config.bedTemp, 0, 200, DEFAULTS.bedTemp),
    hotendTemp: clamp(config.hotendTemp, 0, 350, DEFAULTS.hotendTemp),
    filamentDiameter: clamp(config.filamentDiameter, 0.5, 5, DEFAULTS.filamentDiameter),
    scaleToHeightMm: clamp(config.scaleToHeightMm, 0, 1000, DEFAULTS.scaleToHeightMm),
  };
}

/**
 * Extract triangles from a merged lab asset geometry
 * ({ positions, indices } in metres, Y-up) scaled to millimetres.
 * Returns triangles in mm with Z as the build axis.
 */
export function assetTrianglesMm(geometry, targetHeightMm = 0) {
  const { positions = [], indices = [] } = geometry || {};
  let minY = Infinity, maxY = -Infinity;
  for (let i = 1; i < positions.length; i += 3) {
    minY = Math.min(minY, positions[i]);
    maxY = Math.max(maxY, positions[i]);
  }
  const heightM = Math.max(0.000001, maxY - minY);
  const scale = targetHeightMm > 0 ? (targetHeightMm / heightM) : 1000;
  const triangles = [];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const tri = [];
    for (let k = 0; k < 3; k += 1) {
      const v = indices[i + k] * 3;
      tri.push({
        x: positions[v] * scale,
        y: positions[v + 2] * scale,
        z: (positions[v + 1] - minY) * scale,
      });
    }
    triangles.push(tri);
  }
  return { triangles, scale, heightMm: heightM * scale };
}

function intersectTriangleZ(tri, z) {
  const above = tri.filter((p) => p.z >= z);
  if (!above.length || above.length === 3) return null;
  const below = tri.filter((p) => p.z < z);
  const at = (p1, p2) => {
    const t = (z - p1.z) / ((p2.z - p1.z) || 1e-9);
    return { x: p1.x + t * (p2.x - p1.x), y: p1.y + t * (p2.y - p1.y), z };
  };
  if (above.length === 1) return [at(above[0], below[0]), at(above[0], below[1])];
  return [at(below[0], above[0]), at(below[0], above[1])];
}

function stitchSegments(segments, tolerance = 0.05) {
  const pool = segments.slice();
  const chains = [];
  while (pool.length) {
    const [p1, p2] = pool.pop();
    const chain = [p1, p2];
    let extended = true;
    while (extended) {
      extended = false;
      const tip = chain[chain.length - 1];
      for (let i = 0; i < pool.length; i += 1) {
        const [a, b] = pool[i];
        if (Math.hypot(tip.x - a.x, tip.y - a.y) < tolerance) { chain.push(b); pool.splice(i, 1); extended = true; break; }
        if (Math.hypot(tip.x - b.x, tip.y - b.y) < tolerance) { chain.push(a); pool.splice(i, 1); extended = true; break; }
      }
    }
    if (chain.length > 2) chains.push(chain);
  }
  return chains;
}

function layerBounds(perimeters) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  perimeters.forEach((chain) => chain.forEach((p) => {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }));
  return { minX, maxX, minY, maxY };
}

function infillLines(perimeters, z, layerIndex, config) {
  if (config.infillDensity <= 0 || !perimeters.length) return [];
  const { minX, maxX, minY, maxY } = layerBounds(perimeters);
  const spacing = config.extrusionWidth / config.infillDensity;
  const lines = [];
  if (layerIndex % 2 === 0) {
    for (let y = minY; y <= maxY; y += spacing) lines.push([{ x: minX, y, z }, { x: maxX, y, z }]);
  } else {
    for (let x = minX; x <= maxX; x += spacing) lines.push([{ x, y: minY, z }, { x, y: maxY, z }]);
  }
  return lines;
}

export function sliceTriangles(triangles, rawConfig = {}) {
  const config = normalizeSlicerConfig(rawConfig);
  if (!triangles.length) return { layers: [], gcode: '', metrics: { layers: 0, heightMm: 0, filamentMm: 0 }, config };
  let maxZ = 0;
  triangles.forEach((tri) => tri.forEach((p) => { maxZ = Math.max(maxZ, p.z); }));
  const layerCount = Math.max(1, Math.floor((maxZ - config.initialLayerHeight) / config.layerHeight) + 1);
  const layers = [];
  for (let index = 0; index < layerCount; index += 1) {
    const z = config.initialLayerHeight + index * config.layerHeight;
    const segments = [];
    triangles.forEach((tri) => { const seg = intersectTriangleZ(tri, z); if (seg) segments.push(seg); });
    const perimeters = stitchSegments(segments);
    layers.push({ index, z, perimeters, infill: infillLines(perimeters, z, index, config) });
  }
  const ePerMm = (config.extrusionWidth * config.layerHeight) / (Math.PI * Math.pow(config.filamentDiameter / 2, 2));
  let extrusion = 0;
  const lines = [
    '; Generated by Sovereign Kit Builder in-browser slicer',
    `; Layer height: ${config.layerHeight} mm, infill: ${Math.round(config.infillDensity * 100)}%`,
    '; Planning G-code: no supports, brim, or retraction tuning. Re-slice before printing.',
    'G21 ; metric units',
    'G90 ; absolute coordinates',
    'M82 ; absolute extrusion',
    `M140 S${config.bedTemp}`,
    `M104 S${config.hotendTemp}`,
    'M190',
    'M109',
    'G28 ; home all axes',
    'G1 Z5 F3000',
  ];
  const travel = Math.round(config.travelSpeed * 60);
  const print = Math.round(config.printSpeed * 60);
  layers.forEach((layer) => {
    lines.push(`;LAYER:${layer.index} Z=${layer.z.toFixed(3)}`);
    lines.push(`G1 Z${layer.z.toFixed(3)} F${travel}`);
    const move = (chain, feed) => {
      if (chain.length < 2) return;
      lines.push(`G0 X${chain[0].x.toFixed(3)} Y${chain[0].y.toFixed(3)} F${travel}`);
      for (let i = 1; i < chain.length; i += 1) {
        extrusion += Math.hypot(chain[i].x - chain[i - 1].x, chain[i].y - chain[i - 1].y) * ePerMm;
        lines.push(`G1 X${chain[i].x.toFixed(3)} Y${chain[i].y.toFixed(3)} E${extrusion.toFixed(4)} F${feed}`);
      }
    };
    layer.perimeters.forEach((chain) => move(chain, print));
    layer.infill.forEach((chain) => move(chain, Math.round(print * 1.2)));
  });
  lines.push(';END', 'M104 S0', 'M140 S0', 'G91', 'G1 E-2 F1800', 'G1 Z10 F3000', 'G90', 'G1 X0 Y200 F9000', 'M84');
  return {
    layers,
    gcode: lines.join('\n'),
    metrics: { layers: layers.length, heightMm: Number(maxZ.toFixed(2)), filamentMm: Number(extrusion.toFixed(1)), triangles: triangles.length },
    config,
  };
}

export function sliceAssetGeometry(geometry, config = {}) {
  const normalized = normalizeSlicerConfig(config);
  const { triangles, heightMm } = assetTrianglesMm(geometry, normalized.scaleToHeightMm);
  const result = sliceTriangles(triangles, normalized);
  return { ...result, metrics: { ...result.metrics, sourceHeightMm: Number(heightMm.toFixed(2)) } };
}

export function slicerConfigJson(config = {}) {
  const c = normalizeSlicerConfig(config);
  return JSON.stringify({
    slicer: 'Sovereign Kit Builder in-browser planner',
    layer_height_mm: c.layerHeight,
    first_layer_height_mm: c.initialLayerHeight,
    extrusion_width_mm: c.extrusionWidth,
    print_speed_mm_s: c.printSpeed,
    travel_speed_mm_s: c.travelSpeed,
    infill_density: c.infillDensity,
    bed_temperature_c: c.bedTemp,
    hotend_temperature_c: c.hotendTemp,
    filament_diameter_mm: c.filamentDiameter,
    supports: 'not generated - enable in your slicer',
    note: 'Planning profile only. Re-slice with PrusaSlicer, Bambu Studio, or Cura before printing.',
  }, null, 2);
}
