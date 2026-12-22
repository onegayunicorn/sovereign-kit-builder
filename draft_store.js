const STORAGE_KEY = 'sovereign-kit-draft';

export function createDraftStore({ defaultDraft, getDraft, applyDraft }) {
  async function saveDraft() {
    try {
      if (window.miniappsAI?.storage) await window.miniappsAI.storage.setItem(STORAGE_KEY, JSON.stringify(getDraft()));
    } catch (error) {
      console.warn('Draft could not be saved.', error);
    }
  }

  async function loadDraft() {
    try {
      const raw = window.miniappsAI?.storage ? await window.miniappsAI.storage.getItem(STORAGE_KEY) : null;
      if (raw) applyDraft({ ...defaultDraft, ...JSON.parse(raw) });
    } catch (error) {
      applyDraft(defaultDraft);
    }
  }

  return { saveDraft, loadDraft };
}
