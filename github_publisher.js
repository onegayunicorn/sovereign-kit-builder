import { APP_SOURCE_PATHS, encodeSourceReport, fetchAppSources, validateAppSources } from './app_source.js';
import { bytesToBase64, fileBytes } from './project_files.js';

const API_ROOT = 'https://api.github.com';
const API_VERSION = '2022-11-28';
const DEFAULT_REPOSITORY = 'https://github.com/onegayunicorn/sovereign-kit-builder.git';
const WORKFLOW_PATH = '.github/workflows/sovereign-pages.yml';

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
  if (!raw || raw === '.') return '';
  const path = safePart(raw);
  if (path.split('/').some((part) => !/^[a-zA-Z0-9._ -]+$/.test(part)) || path.startsWith('.github')) throw new Error('invalidPath');
  return path;
}

function cleanBranch(value) {
  const branch = String(value || '').trim();
  if (!branch || branch.length > 120 || !/^[a-zA-Z0-9._/-]+$/.test(branch) || branch.includes('..') || branch.startsWith('/') || branch.endsWith('/')) throw new Error('invalidBranch');
  return branch;
}

function refPath(branch) {
  return branch.split('/').map(encodeURIComponent).join('/');
}

export function pagesWorkflow(destination, branch, projectFolder = '') {
  const folder = destination || '.';
  const kitTrigger = projectFolder ? `\n      - "${projectFolder}/**"` : '';
  const triggers = destination ? `    paths:\n      - "${destination}/**"${kitTrigger}\n      - "${WORKFLOW_PATH}"` : '';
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
        uses: actions/checkout@v6
      - name: Verify app entrypoint
        run: test -f "${folder}/index.html" && test -f "${folder}/main.js"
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
  return `# Sovereign Kit Builder deployment\n\nThe app source is uploaded to \`${folder}\`. The workflow \`${WORKFLOW_PATH}\` publishes that folder with GitHub Actions.\n\nThe deployed entrypoint is \`${destination ? `${destination}/` : ''}index.html\`. Open Actions to approve the \`github-pages\` environment or inspect a failed run. The app uses relative asset paths.\n\nMiniapps platform AI and local bridge features require their respective services. Static hosting provides local procedural tools and browser storage fallback.\n\nThe browser publisher never stores or commits your GitHub token.\n`;
}

function textFile(path, content) {
  return { path, bytes: new TextEncoder().encode(content) };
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
          ...(this.token && this.token !== 'public-audit' ? { Authorization: `Bearer ${this.token}` } : {}),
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
    const branchData = await this.request(this.repoPath(repository, `/branches/${refPath(branch)}`));
    return { repo, branch, head: branchData.commit.sha };
  }

  async loadSources(onProgress) {
    return fetchAppSources(APP_SOURCE_PATHS, onProgress);
  }

  async gitEntry(repository, file) {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    if (!file.binary) {
      try {
        return { path: file.path, mode: '100644', type: 'blob', content: decoder.decode(file.bytes) };
      } catch (error) { /* Upload undecodable content as a binary blob below. */ }
    }
    const blob = await this.request(this.repoPath(repository, '/git/blobs'), {
      method: 'POST',
      body: JSON.stringify({ content: bytesToBase64(file.bytes), encoding: 'base64' }),
    });
    return { path: file.path, mode: '100644', type: 'blob', sha: blob.sha };
  }

  async commitSources(repository, context, sources, destination, projectFiles = [], projectFolder = 'SovereignResearchLab') {
    const prefix = destination ? `${destination}/` : '';
    const appFiles = sources.map((file) => ({ ...file, path: `${prefix}${file.path}` }));
    const generatedRoot = normalizeDestination(projectFolder);
    const generated = generatedRoot ? projectFiles.map((file) => ({ ...file, path: `${generatedRoot}/${file.path}`, bytes: fileBytes(file), binary: Boolean(file.binary || file.bytes || file.base64) })) : [];
    const allFiles = [
      ...appFiles,
      ...generated,
      textFile(`${prefix}DEPLOYMENT.md`, deploymentReadme(destination)),
      textFile(`${prefix}SOURCE_AUDIT.json`, new TextDecoder().decode(encodeSourceReport(sources, destination))),
      textFile(WORKFLOW_PATH, pagesWorkflow(destination, context.branch, generatedRoot)),
    ];
    validateAppSources(sources);
    const paths = allFiles.map((file) => file.path);
    if (new Set(paths).size !== paths.length) throw new Error('source:duplicate output path');
    const tree = await this.request(this.repoPath(repository, '/git/trees'), {
      method: 'POST',
      body: JSON.stringify({ base_tree: context.head, tree: await Promise.all(allFiles.map((file) => this.gitEntry(repository, file))) }),
    });
    const created = await this.request(this.repoPath(repository, '/git/commits'), {
      method: 'POST',
      body: JSON.stringify({ message: 'Publish Sovereign Kit Builder app and GitHub Pages workflow', tree: tree.sha, parents: [context.head] }),
    });
    try {
      await this.request(this.repoPath(repository, `/git/refs/heads/${refPath(context.branch)}`), {
        method: 'PATCH', body: JSON.stringify({ sha: created.sha, force: false }),
      });
      const branch = await this.request(this.repoPath(repository, `/branches/${refPath(context.branch)}`));
      if (branch.commit.sha !== created.sha) throw new Error('commitVerification');
    } catch (error) {
      error.commitSha = created.sha;
      error.commitUrl = `${repository.url}/commit/${created.sha}`;
      throw error;
    }
    const committedTree = await this.request(this.repoPath(repository, `/git/trees/${encodeURIComponent(created.sha)}?recursive=1`));
    const committedPaths = new Set((committedTree.tree || []).filter((entry) => entry.type === 'blob').map((entry) => entry.path));
    const missing = [`${prefix}index.html`, `${prefix}main.js`, WORKFLOW_PATH, ...generated.map((file) => file.path)].filter((path) => !committedPaths.has(path));
    return { sha: created.sha, count: allFiles.length, appCount: appFiles.length, projectCount: generated.length, url: `${repository.url}/commit/${created.sha}`, verified: !missing.length && !committedTree.truncated, missing };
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
    const data = await this.request(this.repoPath(repository, '/actions/runs?per_page=50'));
    return (data?.workflow_runs || []).find((run) => run.head_sha === sha && (run.path === WORKFLOW_PATH || run.name === 'Deploy Sovereign Kit Builder to GitHub Pages')) || null;
  }

  async publicAudit(repository, branchValue) {
    const branch = cleanBranch(branchValue);
    const branchData = await this.request(this.repoPath(repository, `/branches/${refPath(branch)}`));
    const tree = await this.request(this.repoPath(repository, `/git/trees/${encodeURIComponent(branchData.commit.sha)}?recursive=1`));
    const paths = new Set((tree.tree || []).filter((entry) => entry.type === 'blob').map((entry) => entry.path));
    const runs = await this.request(this.repoPath(repository, '/actions/runs?per_page=20'));
    const run = (runs.workflow_runs || []).find((item) => item.path === WORKFLOW_PATH || item.name === 'Deploy Sovereign Kit Builder to GitHub Pages') || null;
    let pages = null;
    try { pages = await this.request(this.repoPath(repository, '/pages')); } catch (error) { if (error.status !== 404) throw error; }
    return { branch, sha: branchData.commit.sha, paths: [...paths], hasRootIndex: paths.has('index.html'), hasRootMain: paths.has('main.js'), hasWorkflow: paths.has(WORKFLOW_PATH), truncated: Boolean(tree.truncated), run, pages };
  }

  async waitForRun(repository, sha, attempts = 5) {
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const run = await this.findRun(repository, sha);
      if (run) return run;
      if (attempt < attempts - 1) await new Promise((resolve) => setTimeout(resolve, 1800));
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

export { DEFAULT_REPOSITORY, APP_SOURCE_PATHS };
