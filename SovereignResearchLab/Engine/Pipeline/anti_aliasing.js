export const AA_MODES = Object.freeze(['off', 'msaa', 'fxaa', 'taa']);
export function halton(index, base) { let result = 0, fraction = 1 / base; while (index > 0) { result += fraction * (index % base); index = Math.floor(index / base); fraction /= base; } return result; }
export function temporalJitter(frame, width, height) { const sample = frame % 8 + 1; return [2 * (halton(sample, 2) - 0.5) / width, 2 * (halton(sample, 3) - 0.5) / height]; }
export function setAntiAliasingMode(renderer, mode) { if (!AA_MODES.includes(mode)) throw new Error('Unsupported AA mode'); renderer.setMode(mode); }