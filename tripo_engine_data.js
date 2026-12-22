export const TRIPO_ENGINES = [
  {
    id: 'maya',
    name: 'Maya',
    version: '2022+ · Python 3.9+',
    descriptionKey: 'tripo.engines.maya.description',
    steps: ['tripo.engines.maya.step1', 'tripo.engines.maya.step2', 'tripo.engines.maya.step3'],
    importPath: 'Maya scene\n└── imported FBX / OBJ / GLB\n    └── main-thread task queue',
    command: 'import sys\nsys.path.insert(0, r"<folder containing Tripo3d_Maya_Bridge>")\nimport Tripo3d_Maya_Bridge as bridge\nbridge.register()',
    tutorial: 'https://www.tripo3d.ai/blog/tripo-dcc-bridge-guide-hub',
    references: ['references/tripo/maya/websocket_server.py', 'references/tripo/maya/bridge_init.py', 'references/tripo/maya/README.md'],
  },
  {
    id: 'blender',
    name: 'Blender',
    version: '4.1+ · Blender add-on',
    descriptionKey: 'tripo.engines.blender.description',
    steps: ['tripo.engines.blender.step1', 'tripo.engines.blender.step2', 'tripo.engines.blender.step3'],
    importPath: 'View3D > Sidebar > Tripo Bridge\n└── i18n / core / ui modules\n    └── auto-update resources',
    command: '# Install the complete official add-on ZIP from Blender Preferences > Add-ons.\n# The supplied bl_info is an entry-point reference, not a complete installable add-on.',
    tutorial: 'https://www.tripo3d.ai/blog/tripo-dcc-bridge-for-blender',
    references: ['references/tripo/blender/bridge_init.py', 'references/tripo/blender/README.md'],
  },
  {
    id: 'godot',
    name: 'Godot',
    version: '4.x · TCPServer + WebSocketPeer',
    descriptionKey: 'tripo.engines.godot.description',
    steps: ['tripo.engines.godot.step1', 'tripo.engines.godot.step2', 'tripo.engines.godot.step3'],
    importPath: 'Godot project\n└── addons/tripo_bridge/websocket_server.gd\n    └── FileTransferManager / MessageTypes',
    command: '# Copy the complete official Godot add-on into res://addons.\n# Call websocket_server.start() from the plugin and poll() every frame.',
    tutorial: 'https://www.tripo3d.ai/blog/tripo-dcc-bridge-guide-hub',
    references: ['references/tripo/godot/websocket_server.gd', 'references/tripo/godot/README.md'],
  },
  {
    id: 'unity',
    name: 'Unity',
    version: '2021.3+ · websocket-sharp',
    descriptionKey: 'tripo.engines.unity.description',
    steps: ['tripo.engines.unity.step1', 'tripo.engines.unity.step2', 'tripo.engines.unity.step3'],
    importPath: 'Assets\n└── Tripo3D imports\n    └── ModelImporter / editor main-thread delayCall',
    command: '# Unity: Window > Package Manager > + > Add package from disk...\n# Select package.json in the complete Tripo3d_Unity_Bridge folder.',
    tutorial: 'https://studio.tripo3d.com/help.html#api',
    references: ['references/tripo/unity/websocket_server.cs', 'references/tripo/unity/README.md'],
  },
  {
    id: 'unreal',
    name: 'Unreal Engine',
    version: 'UE 5.4–5.8 · Win64',
    descriptionKey: 'tripo.engines.unreal.description',
    steps: ['tripo.engines.unreal.step1', 'tripo.engines.unreal.step2', 'tripo.engines.unreal.step3', 'tripo.engines.unreal.step4'],
    importPath: 'Content/TripoModels/\n├── Materials/M_Tripo_PBR_Master\n└── YourModelName/\n    ├── Mesh + material instance\n    ├── Textures/\n    └── Animations/',
    command: '# Match the plugin package to the exact UE minor version.\n# Place it in Plugins, regenerate Visual Studio files, then build Development Editor | Win64.',
    tutorial: 'https://www.tripo3d.ai/blog/tripo-dcc-bridge-for-ue',
    references: ['references/tripo/unreal/user_guide.md', 'references/tripo/unreal/README.md'],
  },
];

export const TRIPO_REFERENCES = [
  { path: 'references/tripo/protocol/protocol.json', engine: 'protocol', labelKey: 'tripo.references.protocol' },
  { path: 'tripo_protocol.js', engine: 'protocol', labelKey: 'tripo.references.browserClient' },
  { path: 'references/tripo/maya/websocket_server.py', engine: 'maya', labelKey: 'tripo.references.mayaServer' },
  { path: 'references/tripo/maya/bridge_init.py', engine: 'maya', labelKey: 'tripo.references.mayaInit' },
  { path: 'references/tripo/maya/README.md', engine: 'maya', labelKey: 'tripo.references.guide' },
  { path: 'references/tripo/blender/bridge_init.py', engine: 'blender', labelKey: 'tripo.references.blenderInit' },
  { path: 'references/tripo/blender/README.md', engine: 'blender', labelKey: 'tripo.references.guide' },
  { path: 'references/tripo/godot/websocket_server.gd', engine: 'godot', labelKey: 'tripo.references.godotServer' },
  { path: 'references/tripo/godot/README.md', engine: 'godot', labelKey: 'tripo.references.guide' },
  { path: 'references/tripo/unity/websocket_server.cs', engine: 'unity', labelKey: 'tripo.references.unityServer' },
  { path: 'references/tripo/unity/README.md', engine: 'unity', labelKey: 'tripo.references.guide' },
  { path: 'references/tripo/unreal/user_guide.md', engine: 'unreal', labelKey: 'tripo.references.unrealGuide' },
  { path: 'references/tripo/unreal/README.md', engine: 'unreal', labelKey: 'tripo.references.guide' },
  { path: 'references/tripo/content/community-record.json', engine: 'content', labelKey: 'tripo.references.content' },
];

export const TRIPO_CONTENT_PATH = 'references/tripo/content/community-record.json';

export const TRIPO_CONTENT_RECORD = {
  id: 'community-2026-12-21-dd510cad-image0',
  collection: 'community',
  collectionTitle: 'Community gallery',
  date: '2026-12-21',
  title: 'dd510cad-image0',
  path: 'library/community/2026-12-21/dd510cad-image0.png',
  thumb: 'thumbs/community-2026-12-21-dd510cad-image0.webp',
  width: 896,
  height: 1200,
  orientation: 'portrait',
  format: 'PNG',
  bytes: 1710819,
  avgColor: '#767471',
  sha256: '0e3647b9680909a7e4b1e48d0d917d061b733bcd8ba400454c79a1cbde65b557',
  duplicates: 1,
  sourcePaths: ['assets/community/20261221/dd510cad-a0a9-4aed-b22b-b28a53fc9c3c/image_0.png'],
};

export function getTripoEngine(id) {
  return TRIPO_ENGINES.find((engine) => engine.id === id) || TRIPO_ENGINES[0];
}
