import { reactive, ref, watch } from 'vue';
import { getResume, listResumes, saveResume } from '../infrastructure/resumeRepository';
import type { ResumeDraft } from './resumeTypes';

const STORAGE_KEY = 'career-flow:resume-draft';

const IMPORT_KEY = 'career-flow:resume-import-draft:v1';

export function createEmptyResume(): ResumeDraft {
  return {
    personalInfo: { name: '', title: '', phone: '', email: '', location: '', experience: '', coreSkills: [], linkedin: '' },
    strengths: [],
    desiredRole: { title: '', salary: '', location: '', industries: [] },
    workExperiences: [],
    projects: [],
    education: [],
  };
}

function normalize(value: Partial<ResumeDraft> | null | undefined): ResumeDraft {
  const empty = createEmptyResume();
  return {
    ...empty,
    ...value,
    personalInfo: { ...empty.personalInfo, ...value?.personalInfo, coreSkills: value?.personalInfo?.coreSkills || [] },
    strengths: value?.strengths || [],
    desiredRole: { ...empty.desiredRole, ...value?.desiredRole, industries: value?.desiredRole?.industries || [] },
    workExperiences: value?.workExperiences || [],
    projects: value?.projects || [],
    education: value?.education || [],
  };
}

function replaceDraft(target: ResumeDraft, source: ResumeDraft): void {
  Object.keys(target).forEach((key) => delete (target as Record<string, unknown>)[key]);
  Object.assign(target, structuredClone(source));
}

export function useResumeWorkspace() {
  const draft = reactive<ResumeDraft>(createEmptyResume());
  const importDraft = ref<ResumeDraft | null>(null);
  const resumes = ref<ResumeDraft[]>([]);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref('');
  const savedAt = ref('');

  const cacheWarning = ref('');
  let lastImport: string | null = null;

  function restoreImport(): void {
    try {
      lastImport = localStorage.getItem(IMPORT_KEY);
      if (!lastImport) return;
      const value = JSON.parse(lastImport);
      if (!value?.personalInfo || ![value.workExperiences, value.projects, value.education,
        value.strengths, value.personalInfo.coreSkills, value.desiredRole?.industries].every(Array.isArray)) {
        throw new Error('Invalid draft');
      }
      delete value.id;
      importDraft.value = normalize(value);
    } catch {
      cacheWarning.value = '无法读取本机导入草稿，请重新解析 PDF。';
    }
  }

  function cacheImport(value: ResumeDraft | null): void {
    try {
      if (value) {
        const data = JSON.stringify(value);
        localStorage.setItem(IMPORT_KEY, data);
        lastImport = data;
      } else if (lastImport && localStorage.getItem(IMPORT_KEY) === lastImport) {
        localStorage.removeItem(IMPORT_KEY);
        lastImport = null;
      }
      cacheWarning.value = '';
    } catch {
      cacheWarning.value = value ? '本机缓存失败，请在离开前确认保存。' : '缓存清除失败，刷新后可能恢复旧草稿。';
    }
  }

  function restoreLocal(): void {
    try {
      const cached = localStorage.getItem(STORAGE_KEY);
      if (cached) replaceDraft(draft, normalize(JSON.parse(cached)));
    } catch {
      // Storage may be disabled. Continue with the server copy.
    }
  }

  async function load(): Promise<void> {
    loading.value = true;
    error.value = '';
    try {
      resumes.value = await listResumes();
      const selected = resumes.value.find((resume) => resume.id === draft.id) ?? resumes.value[0];
      if (selected?.id) replaceDraft(draft, normalize(await getResume(selected.id)));
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '简历加载失败，请稍后重试。';
    } finally {
      loading.value = false;
    }
  }

  async function openResume(id: number): Promise<void> {
    if (!id || id === draft.id || loading.value || saving.value || importDraft.value) return;
    loading.value = true;
    error.value = '';
    try {
      replaceDraft(draft, normalize(await getResume(id)));
      savedAt.value = '';
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '简历读取失败，请稍后重试。';
    } finally {
      loading.value = false;
    }
  }

  function reviewImport(value: Partial<ResumeDraft>): void {
    const { personalInfo, workExperiences, projects, education } = value;
    importDraft.value = normalize({ personalInfo, workExperiences, projects, education });
    error.value = '';
  }

  function discardImport(): void {
    cacheImport(null);
    importDraft.value = null;
    error.value = '';
  }

  async function persist(): Promise<void> {
    if (saving.value || loading.value) return;
    saving.value = true;
    error.value = '';
    try {
      const source = importDraft.value ?? draft;
      const result = await saveResume(JSON.parse(JSON.stringify(source)) as ResumeDraft);
      resumes.value = [result, ...resumes.value.filter((resume) => resume.id !== source.id && resume.id !== result.id)];
      replaceDraft(draft, normalize(result));
      if (importDraft.value) discardImport();
      savedAt.value = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '保存失败，请稍后重试。';
    } finally {
      saving.value = false;
    }
  }

  restoreLocal();
  restoreImport();
  watch(importDraft, (value) => { if (value) cacheImport(value); }, { deep: true, flush: 'sync' });
  watch(draft, (value) => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); }
    catch { /* Server saves remain available without local storage. */ }
  }, { deep: true });
  return { draft, importDraft, cacheWarning, resumes, loading, saving, error, savedAt, load, openResume, reviewImport, discardImport, persist };
}
