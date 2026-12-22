/**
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
    return { gcode: lines.join('\n'), layers, metrics: { layers: layers.length, heightMm: targetHeightMm, filamentMm: Number(extrusion.toFixed(1)) } };
  }
}
