// Built-in deployable shell used for the source ZIP and GitHub publishing when the live index.html carries preview-only markup.
// Keep this in step with index.html so published copies always include every tab and stylesheet.
export const APP_INDEX_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="theme-color" content="#111827">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <title>Sovereign Kit Builder</title>
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="icon" href="pwa-icon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="styles.css">
  <link rel="stylesheet" href="dashboard.css">
  <link rel="stylesheet" href="phase6.css">
  <link rel="stylesheet" href="phase7.css">
  <link rel="stylesheet" href="phase8.css">
  <link rel="stylesheet" href="workspace_shell.css">
  <link rel="stylesheet" href="creation_workspace.css">
  <link rel="stylesheet" href="project_studio.css">
  <link rel="stylesheet" href="publish.css">
  <link rel="stylesheet" href="lab_studio.css">
  <link rel="stylesheet" href="portal.css">
  <link rel="stylesheet" href="tripo.css">
  <link rel="stylesheet" href="dashboards.css">
  <link rel="stylesheet" href="real_character.css">
  <link rel="stylesheet" href="life_builder.css">
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/OBJLoader.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/MTLLoader.js"></script>
</head>
<body>
  <div class="app-shell">
    <header class="topbar">
      <a class="brand" href="#top" aria-label="Sovereign Kit Builder home">
        <span class="brand-mark" aria-hidden="true"><span></span><span></span><span></span></span>
        <span><strong data-i18n="brand.name">Sovereign Kit Builder</strong><small data-i18n="brand.caption">Asset pipeline architect</small></span>
      </a>
      <div class="topbar-actions">
        <span class="status-pill"><i></i><span data-i18n="header.local">Local workspace</span></span>
        <button id="sourceBundleButton" class="button button-primary button-small" type="button" data-i18n="sourceBundle.button">Download app source ZIP</button>
        <button id="resetButton" class="button button-ghost" type="button" data-i18n="actions.reset">Reset</button>
      </div>
    </header>
    <main id="top" class="page-wrap">
      <nav class="app-navigation" aria-label="Workspace pages" data-i18n-aria-label="navigation.aria">
        <button class="app-tab" type="button" data-page-target="overview" aria-current="page" data-i18n="navigation.overview">Overview</button>
        <button class="app-tab" type="button" data-page-target="project" data-i18n="navigation.project">Project</button>
        <button class="app-tab" type="button" data-page-target="create" data-i18n="navigation.create">AI Create</button>
        <button class="app-tab" type="button" data-page-target="character" data-i18n="navigation.character">Character</button>
        <button class="app-tab" type="button" data-page-target="realCharacter" data-i18n="navigation.realCharacter">Real Character</button>
        <button class="app-tab" type="button" data-page-target="lifeBuilder" data-i18n="navigation.lifeBuilder">Real Life Builder</button>
        <button class="app-tab" type="button" data-page-target="meshy" data-i18n="navigation.meshy">Meshy</button>
        <button class="app-tab" type="button" data-page-target="studio" data-i18n="navigation.studio">Studio 3D</button>
        <button class="app-tab" type="button" data-page-target="lab" data-i18n="navigation.lab">Lab Studio</button>
        <button class="app-tab" type="button" data-page-target="portal" data-i18n="navigation.portal">Portal</button>
        <button class="app-tab" type="button" data-page-target="tripo" data-i18n="navigation.tripo">Tripo Bridge</button>
        <button class="app-tab" type="button" data-page-target="world" data-i18n="navigation.world">World builder</button>
        <button class="app-tab" type="button" data-page-target="runtime" data-i18n="navigation.runtime">Runtime</button>
        <button class="app-tab" type="button" data-page-target="developer" data-i18n="navigation.developer">Developer tools</button>
        <button class="app-tab" type="button" data-page-target="settings" data-i18n="navigation.settings">Settings</button>
      </nav>
      <div id="workspacePages" class="workspace-pages"></div>
      <p id="pageLoadStatus" class="page-load-status" role="status" aria-live="polite" hidden></p>
      <div id="pageLoadError" class="page-load-error" hidden role="alert">
        <p id="pageLoadErrorText" data-i18n="sourceBundle.pageLoadError">Workspace pages could not be loaded. Try again.</p>
        <small id="pageLoadErrorDetail" hidden></small>
        <button id="retryPagesButton" class="button button-small button-ghost" type="button" hidden data-i18n="sourceBundle.retry">Try again</button>
      </div>
    </main>
    <div id="toast" class="toast" role="status" aria-live="polite"></div>
  </div>
  <script type="module" src="main.js"></script>
</body>
</html>`;
