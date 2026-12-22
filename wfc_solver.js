const DIRECTIONS = [
  { name: 'north', dx: 0, dy: -1, opposite: 'south' },
  { name: 'east', dx: 1, dy: 0, opposite: 'west' },
  { name: 'south', dx: 0, dy: 1, opposite: 'north' },
  { name: 'west', dx: -1, dy: 0, opposite: 'east' },
];

export const DEFAULT_WFC_RULES = {
  grid_unit_meters: 2,
  sockets: { V: 'Void', F: 'FloorOpen', W: 'WallSolid', D: 'Doorway' },
  tiles: [
    { id: 'floor_grate_2x2m', sockets: { north: 'F', east: 'F', south: 'F', west: 'F' }, weight: 5 },
    { id: 'wall_panel_solid_4m', sockets: { north: 'W', east: 'F', south: 'W', west: 'V' }, weight: 2 },
    { id: 'airlock_bulkhead_door', sockets: { north: 'D', east: 'F', south: 'D', west: 'V' }, weight: 1 },
  ],
};

const clamp = (value, fallback, min, max) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

export class WFCSolver {
  constructor(width, height, rules = DEFAULT_WFC_RULES, seed = 1) {
    this.width = Math.floor(clamp(width, 8, 2, 64));
    this.height = Math.floor(clamp(height, 6, 2, 64));
    const tiles = Array.isArray(rules?.tiles) ? rules.tiles.filter((tile) => tile && typeof tile.id === 'string' && DIRECTIONS.every((direction) => typeof tile.sockets?.[direction.name] === 'string')) : [];
    if (!tiles.length) throw new Error('wfc_rules_have_no_valid_tiles');
    this.rules = { ...rules, grid_unit_meters: clamp(rules.grid_unit_meters, 2, 0.25, 20), tiles };
    this.seed = Math.trunc(clamp(seed, 1, -2147483647, 2147483647)) || 1;
    this.random = this.createRandom(this.seed);
    this.maxSearchNodes = Math.max(1000, this.width * this.height * 250);
    this.searchNodes = 0;
    this.backtracks = 0;
    this.usedFallback = false;
    this.grid = Array.from({ length: this.width * this.height }, () => [...tiles]);
  }

  createRandom(seed) {
    let value = Math.abs(Math.trunc(seed)) % 2147483647 || 1;
    return () => {
      value = value * 16807 % 2147483647;
      return (value - 1) / 2147483646;
    };
  }

  index(x, y) { return y * this.width + x; }
  coords(index) { return { x: index % this.width, y: Math.floor(index / this.width) }; }

  findLowestEntropyCell(grid = this.grid) {
    let bestEntropy = Infinity;
    const candidates = [];
    for (let index = 0; index < grid.length; index += 1) {
      const entropy = grid[index].length;
      if (entropy > 1 && entropy < bestEntropy) {
        bestEntropy = entropy;
        candidates.length = 0;
        candidates.push(index);
      } else if (entropy > 1 && entropy === bestEntropy) candidates.push(index);
    }
    return candidates.length ? candidates[Math.floor(this.random() * candidates.length)] : -1;
  }

  weightedOrder(items) {
    const pool = [...items];
    const ordered = [];
    while (pool.length) {
      const total = pool.reduce((sum, item) => sum + Math.max(0.01, Number(item.weight) || 1), 0);
      let cursor = this.random() * total;
      let selected = pool.length - 1;
      for (let index = 0; index < pool.length; index += 1) {
        cursor -= Math.max(0.01, Number(pool[index].weight) || 1);
        if (cursor <= 0) { selected = index; break; }
      }
      ordered.push(pool.splice(selected, 1)[0]);
    }
    return ordered;
  }

  collapseCell(index, grid = this.grid) {
    const options = grid[index] || [];
    const selected = this.weightedOrder(options)[0];
    grid[index] = selected ? [selected] : [];
    return selected || null;
  }

  compatible(source, target, direction) {
    const sourceSocket = source?.sockets?.[direction.name];
    const targetSocket = target?.sockets?.[direction.opposite];
    if (!sourceSocket || !targetSocket) return false;
    if (sourceSocket === targetSocket) return true;
    return (sourceSocket === 'F' && targetSocket === 'D') || (sourceSocket === 'D' && targetSocket === 'F');
  }

  propagate(startIndex = null, grid = this.grid) {
    const queue = Number.isInteger(startIndex) ? [startIndex] : Array.from({ length: grid.length }, (_, index) => index);
    let cursor = 0;
    while (cursor < queue.length) {
      const current = queue[cursor++];
      const { x, y } = this.coords(current);
      for (const direction of DIRECTIONS) {
        const nx = x + direction.dx;
        const ny = y + direction.dy;
        if (nx < 0 || nx >= this.width || ny < 0 || ny >= this.height) continue;
        const neighborIndex = this.index(nx, ny);
        const neighbor = grid[neighborIndex];
        const sourceOptions = grid[current];
        const filtered = neighbor.filter((candidate) => sourceOptions.some((source) => this.compatible(source, candidate, direction)));
        if (!filtered.length) return false;
        if (filtered.length !== neighbor.length) {
          grid[neighborIndex] = filtered;
          queue.push(neighborIndex);
        }
      }
    }
    return true;
  }

  search(grid) {
    this.searchNodes += 1;
    if (this.searchNodes > this.maxSearchNodes) return null;
    const index = this.findLowestEntropyCell(grid);
    if (index === -1) return grid;
    const options = this.weightedOrder(grid[index]);
    for (const tile of options) {
      const branch = grid.map((domain) => [...domain]);
      branch[index] = [tile];
      if (this.propagate(index, branch)) {
        const result = this.search(branch);
        if (result) return result;
      }
      this.backtracks += 1;
      if (this.searchNodes > this.maxSearchNodes) return null;
    }
    return null;
  }

  isSocketCompatible(grid = this.grid) {
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const current = grid[this.index(x, y)]?.[0];
        if (!current) return false;
        if (x + 1 < this.width && !this.compatible(current, grid[this.index(x + 1, y)]?.[0], DIRECTIONS[1])) return false;
        if (y + 1 < this.height && !this.compatible(current, grid[this.index(x, y + 1)]?.[0], DIRECTIONS[2])) return false;
      }
    }
    return true;
  }

  solve() {
    const initial = Array.from({ length: this.width * this.height }, () => [...this.rules.tiles]);
    const solved = this.search(initial);
    if (solved) this.grid = solved;
    else {
      const fallback = this.rules.tiles.find((tile) => DIRECTIONS.every((direction) => this.compatible(tile, tile, direction)));
      if (!fallback) throw new Error('wfc_rules_unsatisfiable');
      this.grid = Array.from({ length: this.width * this.height }, () => [fallback]);
      this.usedFallback = true;
    }
    if (!this.isSocketCompatible()) throw new Error('wfc_socket_validation_failed');
    return this.exportLevelLayout();
  }

  exportLevelLayout() {
    const layout = [];
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const tile = this.grid[this.index(x, y)]?.[0];
        if (tile && tile.id !== 'void') layout.push({ asset_id: tile.id, grid_pos: [x, 0, y], rotation_y: 0 });
      }
    }
    return {
      scene_name: `WFC_Generated_Sector_${this.seed}`,
      grid_size_meters: this.rules.grid_unit_meters,
      layout,
      solver: { width: this.width, height: this.height, iterations: this.searchNodes, backtracks: this.backtracks, seed: this.seed, seeded: true, socketCompatible: true, fallback: this.usedFallback },
    };
  }
}
