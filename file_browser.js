import { fileBytes } from './project_files.js';

export function createFileBrowser({ t, byId, downloadFile, notify }) {
  let files = [];
  let selectedFile = '';
  const fileList = byId('fileList');
  const previewContent = byId('previewContent');
  const previewPath = byId('previewPath');
  const previewType = byId('previewType');

  function renderFiles() {
    if (!fileList) return;
    fileList.replaceChildren();
    const groups = [...new Set(files.map((file) => file.group))];
    groups.forEach((group) => {
      const heading = document.createElement('div');
      heading.className = 'file-group';
      heading.textContent = group;
      fileList.append(heading);
      files.filter((file) => file.group === group).forEach((file) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `file-item${file.path === selectedFile ? ' active' : ''}`;
        const icon = document.createElement('span');
        icon.className = 'file-icon';
        icon.textContent = file.type;
        const label = document.createElement('span');
        label.textContent = file.path.split('/').pop();
        button.append(icon, label);
        button.addEventListener('click', () => selectFile(file.path));
        fileList.append(button);
      });
    });
  }

  function selectFile(path) {
    const file = files.find((item) => item.path === path) || files[0];
    if (!file) return;
    selectedFile = file.path;
    if (previewPath) previewPath.textContent = file.path;
    if (previewType) previewType.textContent = file.type;
    if (previewContent) previewContent.textContent = file.binary ? t('studio.binaryPreview', { size: file.size || 0, type: file.type }) : String(file.content ?? '');
    renderFiles();
  }

  function setFiles(nextFiles, selectedPath = '') {
    files = Array.isArray(nextFiles) ? nextFiles : [];
    selectedFile = files.some((file) => file.path === selectedPath) ? selectedPath : files[0]?.path || '';
    renderFiles();
    selectFile(selectedFile);
  }

  function updateStats(assetCount) {
    const assetNode = byId('assetCount');
    const fileNode = byId('fileCount');
    const folderNode = byId('folderCount');
    if (assetNode) assetNode.textContent = assetCount;
    if (fileNode) fileNode.textContent = files.length;
    const folders = new Set(files.flatMap((file) => file.path.split('/').slice(0, -1).map((_, index, parts) => parts.slice(0, index + 1).join('/'))));
    if (folderNode) folderNode.textContent = folders.size + 4;
  }

  async function copySelected() {
    if (!previewContent?.textContent) return;
    try {
      await navigator.clipboard.writeText(previewContent.textContent);
      notify(t('toast.copied'));
    } catch (error) {
      notify(t('toast.copyError'));
    }
  }

  function downloadSelected() {
    const file = files.find((item) => item.path === selectedFile);
    if (!file) return;
    downloadFile(file.path.split('/').pop(), fileBytes(file), file.mime || 'application/octet-stream');
    notify(t('toast.downloaded'));
  }

  function downloadManifest() {
    const recipe = files.find((file) => file.path === 'Recipes/build_recipe.json');
    if (!recipe) return;
    downloadFile('build_recipe.json', recipe.content, 'application/json');
    notify(t('toast.manifest'));
  }

  function getSelectedFile() {
    return files.find((file) => file.path === selectedFile);
  }

  return { setFiles, updateStats, renderFiles, selectFile, copySelected, downloadSelected, downloadManifest, getSelectedFile, getFiles: () => files, getSelectedPath: () => selectedFile };
}
