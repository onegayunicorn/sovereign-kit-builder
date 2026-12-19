const API_ROOT = 'https://api.github.com';
const API_VERSION = '2022-11-28';
const DEFAULT_REPOSITORY = 'https://github.com/onegayunicorn/sovereign-kit-builder.git';

export const APP_SOURCE_PATHS = `
index.html page_loader.js github_publisher.js publish_controller.js standalone_runtime.js
pages/overview.html pages/create.html pages/lab.html pages/runtime.html pages/phase6.html pages/project.html pages/world.html pages/developer.html pages/settings.html
styles.css dashboard.css phase6.css phase7.css phase8.css workspace_shell.css creation_workspace.css project_studio.css publish.css lab_studio.css
main.js dashboard.js phase6.js phase7.js phase8.js workspace_tools.js workspace_audit.js export_targets.js asset_seeds.js project_studio.js project_files.js model_inspect.js mesh_factory.js unity_styler.js bridge_client.js zip_builder.js execution_controller.js lab_geometry.js lab_exporters.js lab_kit.js lab_studio.js
anti_aliasing.js artifact_scripts.js asset_contract.js asset_registry_view.js creation_agent.js creation_preview.js creation_workspace.js
daemon_sync_bridge.js engine_exporters.js engine_recipe.js generation_tasks.js graphics_pipeline.js inspector.js meshy_adapter.js provider_adapter.js
phase8_shaders.js simulator_engine.js spatial_audio.js ssao_pass.js web_runtime_exporter.js wfc_solver.js wfc_rules.json
locales/en.json miniapp.i18n.json manifest.webmanifest pwa-icon.svg service-worker.js
`.trim().split(/\s+/);

function safePart(value) {
  const part = String(value || '').trim().replaceAll('\\', '/').replace(/^\/+|\/+$/g, '');
  if (!part || part.split('/').some((item) => !item || item === '.' || item === '..' || item.includes('\0'))) throw new Error('invalidPath');
  return part;
}

export function parsePublishRepository(value) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch (error) { throw new Error('invalidRepository'); }
  if (url.protocol !== 'https:' || !['github.com', 'www.github.com'].includes(url.hostname.toLowerCase())) throw new Error('invalidRepository');
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length !== 2 || !/^[a-zA-Z0-9-]+$/.test(parts[0])) throw new Error('invalidRepository');
  const repo = parts[1].replace(/\.git$/i, '');
  if (!/^[a-zA-Z0-9_.-]+$/.test(repo)) throw new Error('invalidRepository');
  return { owner: parts[0], repo, url: `https://github.com/${parts[0]}/${repo}` };
}

export function normalizeDestination(value) {
  const raw = String(value || '').trim().replaceAll('\\', '/').replace(/^\/+|\/+$/g, '');
  if (!raw) return '';
  const path = safePart(raw);
  if (path.split('/').some((part) => !/^[a-zA-Z0-9._ -]+$/.test(part)) || path.startsWith('.github')) throw new Error('invalidPath');
  return path;
}

function cleanBranch(value) {
  const branch = String(value || '').trim();
  if (!branch || branch.length > 120 || !/^[a-zA-Z0-9._/-]+$/.test(branch) || branch.includes('..') || branch.startsWith('/') || branch.endsWith('/')) throw new Error('invalidBranch');
  return branch;
}

export function pagesWorkflow(destination, branch) {
  const folder = destination || '.';
  const triggers = destination
    ? `    paths:\n      - "${destination}/**"\n      - ".github/workflows/sovereign-pages.yml"`
    : '';
  return `name: Deploy Sovereign Kit Builder to GitHub Pages

on:
  push:
    branches: ["${branch.replaceAll('"', '')}"]
${triggers}
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  deploy:
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4
      - name: Setup Pages
        uses: actions/configure-pages@v5
      - name: Upload app artifact
        uses: actions/upload-pages-artifact@v4
        with:
          path: "${folder}"
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
`;
}

export function deploymentReadme(destination) {
  const folder = destination || 'repository root';
  return `# Sovereign Kit Builder deployment\n\nThe app source is uploaded to \`${folder}\`. The workflow \`.github/workflows/sovereign-pages.yml\` publishes that folder with GitHub Pages.\n\nIf a deployment is waiting, open Actions and approve the \`github-pages\` environment. The app uses relative asset paths so it works from a repository subfolder.\n\nThe browser publisher never stores or commits your GitHub token.\n`;
}

export class GithubPublisher {
  constructor(token) {
    this.token = String(token || '').trim();
    if (!this.token) throw new Error('tokenRequired');
  }

  async request(path, options = {}) {
    let response;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      response = await fetch(`${API_ROOT}${path}`, {
        ...options,
        signal: controller.signal,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${this.token}`,
          'X-GitHub-Api-Version': API_VERSION,
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
          ...options.headers,
        },
      });
    } catch (error) {
      throw new Error('network');
    } finally {
      clearTimeout(timeout);
    }
    if (response.status === 204) return null;
    let data = null;
    try { data = await response.json(); } catch (error) { data = null; }
    if (!response.ok) {
      const error = new Error(data?.message || `GitHub returned HTTP ${response.status}`);
      error.status = response.status;
      error.githubMessage = data?.message || '';
      error.documentationUrl = data?.documentation_url || '';
      throw error;
    }
    return data;
  }

  repoPath(repository, suffix = '') {
    return `/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.repo)}${suffix}`;
  }

  async inspect(repository, branchValue) {
    const branch = cleanBranch(branchValue);
    const repo = await this.request(this.repoPath(repository));
    const branchData = await this.request(this.repoPath(repository, `/branches/${branch.split('/').map(encodeURIComponent).join('/')}`));
    return { repo, branch, head: branchData.commit.sha };
  }

  async loadSources(onProgress) {
    const sources = [];
    for (let index = 0; index < APP_SOURCE_PATHS.length; index += 1) {
      const path = APP_SOURCE_PATHS[index];
      const response = await fetch(new URL(path, import.meta.url), { cache: 'no-cache' });
      if (!response.ok) throw new Error(`source:${path}`);
      sources.push({ path, bytes: new Uint8Array(await response.arrayBuffer()) });
      onProgress?.(index + 1, APP_SOURCE_PATHS.length);
    }
    return sources;
  }

  async commitSources(repository, context, sources, destination) {
    const prefix = destination ? `${destination}/` : '';
    const workflowPath = '.github/workflows/sovereign-pages.yml';
    const allFiles = [
      ...sources.map((file) => ({ path: `${prefix}${file.path}`, bytes: file.bytes })),
      { path: `${prefix}DEPLOYMENT.md`, bytes: new TextEncoder().encode(deploymentReadme(destination)) },
      { path: workflowPath, bytes: new TextEncoder().encode(pagesWorkflow(destination, context.branch)) },
    ];
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const tree = await this.request(this.repoPath(repository, '/git/trees'), {
      method: 'POST',
      body: JSON.stringify({
        base_tree: context.head,
        tree: allFiles.map((file) => ({ path: file.path, mode: '100644', type: 'blob', content: decoder.decode(file.bytes) })),
      }),
    });
    const commit = await this.request(this.repoPath(repository, '/git/commits'), {
      method: 'POST',
      body: JSON.stringify({ message: 'Publish Sovereign Kit Builder app and GitHub Pages workflow', tree: tree.sha, parents: [context.head] }),
    });
    const parent = commit.sha;
    await this.request(this.repoPath(repository, `/git/refs/heads/${context.branch.split('/').map(encodeURIComponent).join('/')}`), {
      method: 'PATCH', body: JSON.stringify({ sha: parent, force: false }),
    });
    return { sha: parent, count: allFiles.length, url: `${repository.url}/commit/${parent}` };
  }

  async configurePages(repository) {
    let current = null;
    try { current = await this.request(this.repoPath(repository, '/pages')); } catch (error) { if (error.status !== 404) throw error; }
    if (current?.build_type === 'workflow') return current;
    const body = JSON.stringify({ build_type: 'workflow' });
    if (current) {
      await this.request(this.repoPath(repository, '/pages'), { method: 'PUT', body });
      return this.request(this.repoPath(repository, '/pages'));
    }
    return this.request(this.repoPath(repository, '/pages'), { method: 'POST', body });
  }

  async findRun(repository, sha) {
    const data = await this.request(this.repoPath(repository, '/actions/runs?per_page=30'));
    return (data?.workflow_runs || []).find((run) => run.head_sha === sha && (/(^|\/)sovereign-pages\.ya?ml@/i.test(run.path || '') || run.name === 'Deploy Sovereign Kit Builder to GitHub Pages')) || null;
  }

  async waitForRun(repository, sha, attempts = 4) {
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const run = await this.findRun(repository, sha);
      if (run) return run;
      if (attempt < attempts - 1) await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    return null;
  }

  async deploymentStatus(repository, sha) {
    try {
      const deployment = await this.request(this.repoPath(repository, `/pages/deployments/${encodeURIComponent(sha)}`));
      return deployment?.status || null;
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
  }

  async pagesSite(repository) {
    try { return await this.request(this.repoPath(repository, '/pages')); } catch (error) { if (error.status === 404) return null; throw error; }
  }
}

export { DEFAULT_REPOSITORY };
