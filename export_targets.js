export function filterExportFiles(files) {
  const includeUnity = document.getElementById('unityFormatToggle')?.checked !== false;
  const includeGodot = document.getElementById('godotFormatToggle')?.checked !== false;
  return files.filter((file) => {
    if (!includeUnity && file.path.startsWith('Assets/')) return false;
    if (!includeGodot && file.path.startsWith('addons/')) return false;
    return true;
  });
}

export function createExportTargetController({ t, getTargetEngine, buildWorkspace, notify }) {
  function syncTargets() {
    const engine = getTargetEngine() === 'godot' ? 'godot' : 'unity';
    const runtime = document.getElementById('runtime');
    if (runtime) runtime.value = engine === 'godot' ? 'Godot 4' : 'Unity 2022.3 LTS';
    buildWorkspace();
    notify(t('toast.targetsSynced'));
  }

  return { syncTargets, syncFormats: buildWorkspace };
}
