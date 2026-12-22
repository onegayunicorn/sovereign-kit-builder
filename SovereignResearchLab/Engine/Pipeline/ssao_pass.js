export function generateHemisphereKernel(size = 16, seed = 481516) {
  let state = seed >>> 0; const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const result = [];
  for (let i = 0; i < size; i += 1) { let x = random() * 2 - 1, y = random() * 2 - 1, z = random(); const length = Math.hypot(x, y, z) || 1; const scale = 0.1 + (i / size) ** 2 * 0.9; result.push([x / length * scale, y / length * scale, z / length * scale]); }
  return result;
}
export const ssaoDefaults = Object.freeze({ samples: 16, radiusPixels: 12, worldRadius: 2.2, bilateralBlur: true });