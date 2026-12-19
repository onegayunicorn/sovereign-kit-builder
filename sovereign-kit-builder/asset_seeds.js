export const assetSeeds = [
  { id: 'floor_grate_2x2m', category: 'Environment', labelKey: 'asset.environment', tris: 620, verts: 412, collider: 'Box', mass: 0, shape: 'tile', lod: 0.15 },
  { id: 'wall_panel_solid_4m', category: 'Environment', labelKey: 'asset.environment', tris: 480, verts: 320, collider: 'Box', mass: 0, shape: 'wall', lod: 0.15 },
  { id: 'wall_panel_window_4m', category: 'Environment', labelKey: 'asset.environment', tris: 840, verts: 610, collider: 'Convex Mesh', mass: 0, shape: 'wall', lod: 0.15 },
  { id: 'airlock_bulkhead_door', category: 'Environment', labelKey: 'asset.architecture', tris: 1420, verts: 980, collider: 'Box x2', mass: 0, shape: 'door', lod: 0.15 },
  { id: 'ceiling_truss_modular', category: 'Environment', labelKey: 'asset.architecture', tris: 760, verts: 512, collider: 'Box', mass: 0, shape: 'tile', lod: 0.15 },
  { id: 'crate_cargo_heavy', category: 'Props', labelKey: 'asset.prop', tris: 480, verts: 340, collider: 'Box', mass: 45, shape: 'crate', lod: 0.15 },
  { id: 'drum_volatile_liquid', category: 'Props', labelKey: 'asset.prop', tris: 520, verts: 380, collider: 'Cylinder', mass: 25, shape: 'drum', lod: 0.15 },
  { id: 'console_control_desk', category: 'Props', labelKey: 'asset.prop', tris: 1150, verts: 820, collider: 'Box Compound', mass: 80, shape: 'desk', lod: 0.15 },
  { id: 'server_rack_column', category: 'Props', labelKey: 'asset.prop', tris: 920, verts: 680, collider: 'Box', mass: 120, shape: 'rack', lod: 0.15 },
  { id: 'pioneer_avatar_suit', category: 'Characters', labelKey: 'asset.character', tris: 7200, verts: 4800, collider: 'Capsule', mass: 78, shape: 'character', lod: 0.15 },
  { id: 'patrol_drone_sentry', category: 'Characters', labelKey: 'asset.npc', tris: 3400, verts: 2400, collider: 'Sphere', mass: 18, shape: 'drone', lod: 0.15 },
  { id: 'battery_cell_pickup', category: 'Pickups/UI', labelKey: 'asset.pickup', tris: 320, verts: 210, collider: 'Box', mass: 2.5, shape: 'battery', lod: 0.15 },
  { id: 'datapad_keycard_item', category: 'Pickups/UI', labelKey: 'asset.pickup', tris: 260, verts: 180, collider: 'Box', mass: 0.4, shape: 'card', lod: 0.15 },
  { id: 'holo_sign_waypoint', category: 'Pickups/UI', labelKey: 'asset.pickup', tris: 410, verts: 290, collider: 'Trigger', mass: 0, shape: 'beacon', lod: 0.15 },
];

export const frictionMap = {
  floor_grate_2x2m: [.8, .7], wall_panel_solid_4m: [.6, .5], wall_panel_window_4m: [.4, .3],
  airlock_bulkhead_door: [.65, .55], ceiling_truss_modular: [.5, .4], crate_cargo_heavy: [.65, .6],
  drum_volatile_liquid: [.5, .45], console_control_desk: [.7, .6], server_rack_column: [.8, .75],
  pioneer_avatar_suit: [.6, .5], patrol_drone_sentry: [.3, .25], battery_cell_pickup: [.4, .35],
  datapad_keycard_item: [.35, .3], holo_sign_waypoint: [0, 0],
};
