const CACHE_NAME = 'sovereign-kit-shell-v31';
const CORE_ASSETS = [
  './', './index.html', './manifest.webmanifest', './pwa-icon.svg',
  './styles.css', './dashboard.css', './phase6.css', './phase7.css', './phase8.css', './workspace_shell.css', './creation_workspace.css', './project_studio.css', './publish.css', './lab_studio.css', './portal.css', './tripo.css', './dashboards.css', './real_character.css', './life_builder.css',
  './main.js', './dashboard.js', './phase6.js', './phase7.js', './phase8.js', './workspace_tools.js', './workspace_audit.js', './page_loader.js', './export_targets.js', './github_publisher.js', './publish_controller.js', './standalone_runtime.js', './app_source.js', './app_shell.js',
  './asset_seeds.js', './project_studio.js', './project_files.js', './model_inspect.js', './mesh_factory.js', './unity_styler.js', './bridge_client.js', './zip_builder.js', './execution_controller.js', './lab_geometry.js', './lab_exporters.js', './lab_kit.js', './lab_studio.js', './lab_slicer.js', './lab_sources.js', './lab_pipeline.js', './meshy_workflows.js', './image_to_3d.js', './engine_projects.js', './print_pipeline.js', './wasm_runtime.js', './third_person_controller.js', './production_controller.js',
  './asset_contract.js', './creation_agent.js', './generation_tasks.js', './provider_adapter.js', './meshy_adapter.js', './creation_workspace.js', './creation_preview.js', './engine_recipe.js', './engine_exporters.js',
  './asset_registry_view.js', './artifact_scripts.js', './inspector.js', './wfc_solver.js', './wfc_rules.json',
  './simulator_engine.js', './spatial_audio.js', './daemon_sync_bridge.js', './web_runtime_exporter.js',
  './graphics_pipeline.js', './anti_aliasing.js', './ssao_pass.js', './phase8_shaders.js',
  './locales/en.json', './miniapp.i18n.json',
  './portal.js', './portal_blueprint.js', './portal_animation.js', './portal_character.js', './portal_npc_lab.js', './tripo_workspace.js', './tripo_protocol.js', './tripo_engine_data.js',
  './character_viewport.js', './character_dashboard.js', './real_character_viewport.js', './real_character_dashboard.js', './life_builder_viewport.js', './life_builder_dashboard.js', './dashboard_library.js', './meshy_dashboard.js', './studio_dashboard.js', './job_timeline.js', './draft_store.js', './file_browser.js',
  './page_overview.html', './page_create.html', './page_character.html', './page_real_character.html', './page_life_builder.html', './page_meshy.html', './page_studio.html', './page_lab.html', './page_portal.html', './page_tripo.html', './page_runtime.html', './page_phase6.html',
  './page_project.html', './page_world.html', './page_developer.html', './page_settings.html',
  './references/tripo/protocol/protocol.json', './references/tripo/content/community-record.json',
  './references/tripo/maya/README.md', './references/tripo/maya/bridge_init.py', './references/tripo/maya/websocket_server.py',
  './references/tripo/blender/README.md', './references/tripo/blender/bridge_init.py',
  './references/tripo/godot/README.md', './references/tripo/godot/websocket_server.gd',
  './references/tripo/unity/README.md', './references/tripo/unity/websocket_server.cs',
  './references/tripo/unreal/README.md', './references/tripo/unreal/user_guide.md'
];

if (typeof self.skipWaiting === 'function' && typeof self.clients !== 'undefined' && typeof self.registration !== 'undefined') {
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(CORE_ASSETS.map((asset) => cache.add(asset)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('sovereign-kit-shell-') && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const fresh = await fetch(request);
      if (fresh.ok && url.pathname.startsWith(new URL(self.registration.scope).pathname)) await cache.put(request, fresh.clone());
      return fresh;
    } catch (error) {
      const cached = await cache.match(request);
      if (cached) return cached;
      if (request.mode === 'navigate') return (await cache.match('./index.html')) || Response.error();
      return Response.error();
    }
  })());
});
}
