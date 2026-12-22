import { buildEngineProject, buildEngineProjectFiles } from './engine_projects.js';
import { buildPrintPipeline } from './print_pipeline.js';
import { buildWasmFiles } from './wasm_runtime.js';
import { ThirdPersonController } from './third_person_controller.js';
import { createZipBlob, downloadBlob } from './zip_builder.js';
import { fileBytes } from './project_files.js';

const textFile = (path, content, group) => ({ path, content, group, type: path.split('.').pop().toUpperCase(), binary: false });

export function createProductionController({ t, notify, getAssets, getLabFiles }) {
  const byId = (id) => document.getElementById(id);
  let files = [];

  function thirdPersonFile(path = 'Runtime/third_person_controller.js') {
    return textFile(path, `${ThirdPersonController.toString()}\nexport { ThirdPersonController };\n`, 'Runtime');
  }
  function forKind(kind) {
    if (kind === 'print') return buildPrintPipeline(getAssets(), { targetHeightMm: Number(byId('labHeight')?.value) || 150 });
    if (kind === 'wasm') return [...buildWasmFiles(), thirdPersonFile('WebAssembly/third_person_controller.js')];
    if (kind === 'allEngines') return buildEngineProjectFiles();
    return buildEngineProject(kind);
  }
  function refresh() {
    files = [...forKind('allEngines'), ...forKind('print'), ...forKind('wasm')].map((file) => ({ ...file, path: `Production/${file.path}` }));
    renderLedger();
  }
  function download(kind) {
    try {
      const output = forKind(kind);
      const roots = { unity: 'UnityProject', godot: 'GodotProject', three: 'ThreeJSProject', allEngines: 'Sovereign_WebGL_Projects', print: 'Sovereign_Print_Pipeline', wasm: 'Sovereign_Wasm_Runtime' };
      downloadBlob(createZipBlob(output, roots[kind] || 'Sovereign_Production'), `${kind}_source.zip`);
      notify(t('lab.packageDownloaded', { count: output.length, kind }));
    } catch (error) {
      notify(t('lab.exportError'));
    }
  }
  function ledger() {
    const source = [...files, ...(getLabFiles?.() || [])];
    const seen = new Set();
    const entries = [];
    source.forEach((file) => {
      if (seen.has(file.path)) return;
      seen.add(file.path);
      const bytes = fileBytes(file);
      const mb = bytes.length / 1048576;
      const lines = file.binary ? 0 : String(file.content ?? '').split('\n').length;
      const assets = getAssets() || [];
      const asset = assets.find((item) => file.path.endsWith(`${item.id}.glb`));
      const triangles = asset?.metrics?.triangles || 0;
      const model = /\.(glb|obj|fbx|stl)$/i.test(file.path);
      const graphic = /\.(png|jpe?g)$/i.test(file.path);
      const vector = file.path.endsWith('.svg');
      const documentation = /\.(md|pdf)$/i.test(file.path);
      const rate = model ? .05 : graphic ? .02 : vector ? .015 : 0;
      const pages = documentation ? Math.max(1, Math.ceil(lines / 45)) : 0;
      const codeCost = !file.binary && !documentation ? lines * .001 : 0;
      const cost = mb * rate + triangles / 1000 * .1 + codeCost + pages * .005;
      entries.push({ asset_name: file.path, asset_type: file.type, size_MB: Number(mb.toFixed(6)), additional_metric: triangles ? `${triangles} triangles` : file.binary ? `${bytes.length} bytes` : documentation ? `${pages} pages` : `${lines} lines`, cost_USD: Number(cost.toFixed(6)), estimate_only: true });
    });
    return { currency: 'USD', disclaimer: 'Arithmetic estimates from generated files; not charges or provider quotes.', rates: { graphicsPerMB: .02, vectorPerMB: .015, modelPerMB: .05, modelPer1000Triangles: .1, codePerLine: .001, documentationPerPage: .005 }, entries, total_USD: Number(entries.reduce((sum, entry) => sum + entry.cost_USD, 0).toFixed(6)) };
  }
  function renderLedger() {
    const data = ledger();
    const rows = byId('labLedgerRows');
    if (!rows) return;
    rows.replaceChildren();
    data.entries.slice(0, 80).forEach((entry) => {
      const row = document.createElement('tr');
      [entry.asset_name, entry.asset_type, entry.size_MB.toFixed(4), entry.additional_metric, entry.cost_USD.toFixed(4)].forEach((value) => {
        const cell = document.createElement('td');
        cell.textContent = String(value);
        row.append(cell);
      });
      rows.append(row);
    });
    if (byId('labLedgerTotal')) byId('labLedgerTotal').textContent = data.total_USD.toFixed(4);
  }
  function bind() {
    document.querySelectorAll('[data-lab-package]').forEach((button) => button.addEventListener('click', () => download(button.dataset.labPackage)));
    byId('labDownloadLedgerButton')?.addEventListener('click', () => {
      downloadBlob(new Blob([JSON.stringify(ledger(), null, 2)], { type: 'application/json' }), 'asset_ledger.json');
      notify(t('lab.ledgerDownloaded'));
    });
    byId('labSettingsForm')?.addEventListener('submit', () => setTimeout(refresh, 0));
    byId('labHeight')?.addEventListener('change', refresh);
    refresh();
  }
  return { bind, refresh, getFiles: () => files, ledger };
}
