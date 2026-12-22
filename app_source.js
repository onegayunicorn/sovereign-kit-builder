import { APP_INDEX_HTML } from './app_shell.js';

const encoder = new TextEncoder();
const PAGE_FRAGMENT_PATTERN = /^page_[a-z0-9]+\.html$/;
// Build marker names from parts so this validator does not match itself while scanning source files.
const PREVIEW_WRAPPER_MARKER = '__miniapp' + 'PreviewInstrumented';
const PREVIEW_READY_MARKER = 'miniapp' + '-preview-ready';

export const APP_SOURCE_PATHS = `
index.html app_shell.js page_loader.js github_publisher.js publish_controller.js standalone_runtime.js app_source.js
page_overview.html page_create.html page_character.html page_real_character.html page_life_builder.html page_meshy.html page_studio.html page_lab.html page_portal.html page_tripo.html page_runtime.html page_phase6.html page_project.html page_world.html page_developer.html page_settings.html
styles.css dashboard.css phase6.css phase7.css phase8.css workspace_shell.css creation_workspace.css project_studio.css publish.css lab_studio.css portal.css tripo.css dashboards.css real_character.css life_builder.css
main.js dashboard.js phase6.js phase7.js phase8.js workspace_tools.js workspace_audit.js export_targets.js asset_seeds.js project_studio.js project_files.js model_inspect.js mesh_factory.js unity_styler.js bridge_client.js zip_builder.js execution_controller.js lab_geometry.js lab_exporters.js lab_kit.js lab_studio.js image_to_3d.js engine_projects.js print_pipeline.js wasm_runtime.js third_person_controller.js production_controller.js job_timeline.js draft_store.js file_browser.js
anti_aliasing.js artifact_scripts.js asset_contract.js asset_registry_view.js creation_agent.js creation_preview.js creation_workspace.js lab_slicer.js lab_sources.js lab_pipeline.js meshy_workflows.js character_viewport.js character_dashboard.js real_character_viewport.js real_character_dashboard.js life_builder_viewport.js life_builder_dashboard.js dashboard_library.js meshy_dashboard.js studio_dashboard.js portal.js portal_blueprint.js portal_animation.js portal_character.js portal_npc_lab.js tripo_workspace.js tripo_protocol.js tripo_engine_data.js
daemon_sync_bridge.js engine_exporters.js engine_recipe.js generation_tasks.js graphics_pipeline.js inspector.js meshy_adapter.js provider_adapter.js
phase8_shaders.js simulator_engine.js spatial_audio.js ssao_pass.js web_runtime_exporter.js wfc_solver.js wfc_rules.json
locales/en.json miniapp.i18n.json manifest.webmanifest pwa-icon.svg service-worker.js
references/tripo/protocol/protocol.json references/tripo/content/community-record.json references/tripo/maya/README.md references/tripo/maya/bridge_init.py references/tripo/maya/websocket_server.py references/tripo/blender/README.md references/tripo/blender/bridge_init.py references/tripo/godot/README.md references/tripo/godot/websocket_server.gd references/tripo/unity/README.md references/tripo/unity/websocket_server.cs references/tripo/unreal/README.md references/tripo/unreal/user_guide.md
`.trim().split(/\s+/);

function previewArtifact(path, text) {
  if (path === 'index.html') {
    if (new RegExp(`${PREVIEW_WRAPPER_MARKER}|${PREVIEW_READY_MARKER}|https:\/\/miniapps\.ai\/sdk\/`, 'i').test(text)) return 'previewShell';
    if (!/<script\s+type=["']module["']\s+src=["']main\.js["']><\/script>/i.test(text)) return 'missingEntryScript';
    if (!/id=["']workspacePages["']/.test(text)) return 'missingPageMount';
  }
  if (PAGE_FRAGMENT_PATTERN.test(path) && (/<html[\s>]/i.test(text) || new RegExp(PREVIEW_WRAPPER_MARKER, 'i').test(text))) return 'previewFragment';
  if (path.endsWith('.js') && new RegExp(`${PREVIEW_WRAPPER_MARKER}|${PREVIEW_READY_MARKER}`, 'i').test(text)) return 'previewScript';
  return '';
}

export function validateAppSources(files) {
  const paths = new Set(files.map((file) => file.path));
  const missing = APP_SOURCE_PATHS.filter((path) => !paths.has(path));
  if (missing.length) throw new Error(`source:missing ${missing.join(', ')}`);
  const duplicates = APP_SOURCE_PATHS.filter((path, index) => APP_SOURCE_PATHS.indexOf(path) !== index);
  if (duplicates.length) throw new Error(`source:duplicate ${duplicates.join(', ')}`);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  files.forEach((file) => {
    let text;
    try { text = decoder.decode(file.bytes); } catch (error) { throw new Error(`source:binary ${file.path}`); }
    const issue = previewArtifact(file.path, text);
    if (issue) {
      const error = new Error(`source:${issue} ${file.path}`);
      error.issue = issue;
      error.path = file.path;
      throw error;
    }
  });
  const index = files.find((file) => file.path === 'index.html');
  if (!index) throw new Error('source:missing index.html');
  return { count: files.length, bytes: files.reduce((sum, file) => sum + file.bytes.length, 0) };
}

export async function fetchAppSources(pathsOrProgress = APP_SOURCE_PATHS, progress) {
  const paths = typeof pathsOrProgress === 'function' ? APP_SOURCE_PATHS : pathsOrProgress;
  const onProgress = typeof pathsOrProgress === 'function' ? pathsOrProgress : progress;
  const files = [];
  for (let index = 0; index < paths.length; index += 1) {
    const path = paths[index];
    const response = await fetch(new URL(path, import.meta.url), { cache: 'no-cache', credentials: 'same-origin' });
    if (!response.ok) throw new Error(`source:${path}`);
    const liveBytes = new Uint8Array(await response.arrayBuffer());
    // Publish the live index.html when it is clean; use the built-in shell only if preview-only markup is present.
    const useShell = path === 'index.html' && Boolean(previewArtifact(path, new TextDecoder().decode(liveBytes)));
    const bytes = useShell ? encoder.encode(APP_INDEX_HTML) : liveBytes;
    const issue = previewArtifact(path, new TextDecoder().decode(bytes));
    if (issue) {
      const error = new Error(`source:${issue} ${path}`);
      error.issue = issue;
      error.path = path;
      throw error;
    }
    files.push({ path, bytes });
    onProgress?.(index + 1, paths.length);
  }
  validateAppSources(files);
  return files;
}

export function sourceFilesForZip(files) {
  const decoder = new TextDecoder();
  return files.map((file) => ({ path: file.path, content: decoder.decode(file.bytes), binary: false }));
}

export function sourceReport(files, destination = '') {
  const prefix = destination ? `${destination}/` : '';
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    destination: destination || 'repository root',
    entrypoint: `${prefix}index.html`,
    workflow: '.github/workflows/sovereign-pages.yml',
    artifactPath: destination || '.',
    fileCount: files.length,
    byteCount: files.reduce((sum, file) => sum + file.bytes.length, 0),
    checks: {
      allListedFilesPresent: true,
      noDuplicatePaths: true,
      cleanIndexEntrypoint: true,
      moduleEntryScriptPresent: true,
      noPreviewInstrumentation: true,
      pageFragmentsPresent: APP_SOURCE_PATHS.filter((path) => PAGE_FRAGMENT_PATTERN.test(path)).every((path) => files.some((file) => file.path === path)),
      textFilesUtf8: true,
    },
    note: 'Package checks are structural. GitHub Actions and the deployed URL must be checked separately before calling the site live.',
  };
}

export function encodeSourceReport(files, destination) {
  return encoder.encode(JSON.stringify(sourceReport(files, destination), null, 2));
}
