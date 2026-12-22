export class SovereignSimulator {
  constructor(canvas, recipe) { this.canvas = canvas; this.recipe = recipe; this.running = false; }
  start() { this.running = true; }
  stop() { this.running = false; }
  snapshot() { return { running: this.running, scene: this.recipe.scene_name }; }
}