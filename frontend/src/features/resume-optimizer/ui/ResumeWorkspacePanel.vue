<template>
  <section class="resume-workspace" aria-labelledby="resume-workspace-title">
    <div class="workspace-toolbar">
      <div><span>RESUME STUDIO</span><h2 id="resume-workspace-title">编辑与预览简历</h2><p>导入 PDF 或手动填写经历，预览排版后保存简历。</p></div>
      <div class="toolbar-actions">
        <button class="secondary" type="button" :disabled="loading || saving || importing" :aria-expanded="showImport" @click="toggleImport">{{ importDraft ? '更换 PDF' : '导入 PDF' }}</button>
        <button v-if="!importDraft" class="secondary" type="button" :disabled="exporting" @click="copyImage">{{ copied ? '已复制' : '复制图片' }}</button>
        <button v-if="!importDraft" class="secondary" type="button" :disabled="exporting" @click="downloadImage">{{ exporting ? '生成中…' : '下载图片' }}</button>
        <button class="primary" type="button" :disabled="saving || loading || importing" @click="persist">{{ saving ? '保存中…' : importDraft ? '确认并保存新简历' : '保存简历' }}</button>
      </div>
    </div>
    <div v-if="error || exportError || (savedAt && !importDraft)" class="status" :class="{ danger: error || exportError }" role="status">{{ error || exportError || `已保存 · ${savedAt}` }}</div>
    <p v-if="cacheWarning" class="import-error" role="alert">{{ cacheWarning }}</p>
    <form v-if="showImport" class="import-panel" aria-labelledby="resume-import-title" @submit.prevent="runImport">
      <h3 id="resume-import-title">从 PDF 创建简历草稿</h3>
      <p>请选择文字可复制的 PDF，文件不超过 5 MB，最多 12 页。点击解析后，系统会将本机提取的文字发送给当前配置的模型服务。</p>
      <p v-if="importDraft">新文件解析成功后会替换当前草稿及修改。解析失败会保留原稿。</p>
      <label>简历 PDF <input type="file" accept=".pdf,application/pdf" :disabled="importing || saving" @change="chooseFile" /></label>
      <button class="primary" type="submit" :disabled="!file || importing || saving || loading">{{ importing ? '正在解析…' : '解析 PDF' }}</button>
      <p v-if="importError" class="import-error" role="alert">{{ importError }}</p>
    </form>
    <div v-if="importDraft" class="import-panel import-review" role="status">
      <div><h3>核对导入草稿</h3><p>已提取 {{ importDraft.workExperiences.length }} 段工作经历、{{ importDraft.projects.length }} 个项目、{{ importDraft.education.length }} 段教育经历。请核对个人信息、技能及各段经历，确认后另存为新简历。</p><p v-if="!cacheWarning">修改已暂存在此浏览器，确认保存或取消导入后清除。</p></div>
      <button class="secondary" type="button" :disabled="saving || importing" @click="discardImport">取消导入</button>
    </div>
    <label v-if="!importDraft && resumes.length > 1" class="resume-picker">当前简历
      <select aria-label="当前简历" :value="draft.id" :disabled="loading || saving || importing" @change="selectResume">
        <option v-for="resume in resumes" :key="resume.id" :value="resume.id">{{ resume.personalInfo.name || '未命名简历' }} · {{ resume.personalInfo.title || `简历 ${resume.id}` }}</option>
      </select>
    </label>
    <div class="template-row"><span>版式</span><button v-for="item in templates" :key="item.id" type="button" :class="{ active: item.id === selectedTemplate }" @click="selectedTemplate = item.id"><strong>{{ item.name }}</strong><small>{{ item.description }}</small></button></div>
    <div class="mobile-tabs"><button type="button" :class="{ active: mobileView === 'edit' }" @click="mobileView = 'edit'">编辑</button><button type="button" :class="{ active: mobileView === 'preview' }" @click="mobileView = 'preview'">预览</button></div>
    <div class="workspace-grid" :inert="saving || importing"><ResumeEditorPane :class="{ 'mobile-active': mobileView === 'edit' }" :draft="displayDraft" /><ResumePreviewPane :class="{ 'mobile-active': mobileView === 'preview' }" ref="preview" :draft="displayDraft" :template="selectedTemplate" /></div>
  </section>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { copyResumeImage, downloadResumeImage } from '../application/resumeImageExporter';
import { RESUME_TEMPLATES } from '../model/resumeTemplates';
import type { ResumeTemplateId } from '../model/resumeTypes';
import { useResumeWorkspace } from '../model/useResumeWorkspace';
import { parseResumePdf } from '../infrastructure/resumeRepository';
import ResumeEditorPane from './ResumeEditorPane.vue';
import ResumePreviewPane from './ResumePreviewPane.vue';
const { draft, importDraft, cacheWarning, resumes, loading, saving, error, savedAt, load, openResume,
  reviewImport, discardImport, persist } = useResumeWorkspace();
const displayDraft = computed(() => importDraft.value ?? draft);
const showImport = ref(false);
const file = ref<File | null>(null);
const importing = ref(false);
const importError = ref('');
let pendingImport: AbortController | undefined;
const templates = RESUME_TEMPLATES; const selectedTemplate = ref<ResumeTemplateId>('editorial');
const mobileView = ref<'edit' | 'preview'>('edit'); const preview = ref<InstanceType<typeof ResumePreviewPane>>();
const exporting = ref(false); const copied = ref(false); const exportError = ref('');
watch(importDraft, value => { if (!value && showImport.value) toggleImport(); });
function toggleImport() {
  showImport.value = !showImport.value;
  file.value = null;
  importError.value = '';
}
function chooseFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const selected = input.files?.[0];
  file.value = null;
  importError.value = '';
  if (!selected) return;
  if (!selected.name.toLowerCase().endsWith('.pdf') || selected.size === 0 || selected.size > 5 * 1024 * 1024) {
    input.value = '';
    importError.value = '请选择不超过 5 MB 的有效 PDF。';
    return;
  }
  file.value = selected;
}
async function runImport() {
  if (!file.value || importing.value || loading.value || saving.value) return;
  const controller = new AbortController();
  pendingImport = controller;
  importing.value = true;
  importError.value = '';
  try {
    const result = await parseResumePdf(file.value, controller.signal);
    if (controller.signal.aborted) return;
    reviewImport(result);
    showImport.value = false;
    file.value = null;
    mobileView.value = 'edit';
  } catch (cause) {
    if (!controller.signal.aborted) importError.value = cause instanceof Error ? cause.message : '解析失败，请稍后重试。';
  } finally {
    pendingImport = undefined;
    importing.value = false;
  }
}
function selectResume(event: Event) {
  void openResume(Number((event.target as HTMLSelectElement).value));
}
async function withDocument(action: (element: HTMLElement) => Promise<void>): Promise<void> { const element = preview.value?.getDocumentElement(); if (!element || exporting.value) return; exporting.value = true; exportError.value = ''; try { await action(element); } catch (cause) { exportError.value = cause instanceof Error ? cause.message : '图片生成失败'; } finally { exporting.value = false; } }
async function downloadImage() { await withDocument((element) => downloadResumeImage(element, draft.personalInfo.name)); }
async function copyImage() { await withDocument(async (element) => { await copyResumeImage(element); copied.value = true; window.setTimeout(() => { copied.value = false; }, 1800); }); }
onMounted(load);
onBeforeUnmount(() => pendingImport?.abort());
</script>
<style scoped lang="scss">
.resume-workspace { padding: 24px 0 64px; }.workspace-toolbar { display: flex; align-items: end; justify-content: space-between; gap: 28px; padding: 18px 0 25px; }.workspace-toolbar > div:first-child > span { color: var(--accent); font-size: 9px; font-weight: 800; letter-spacing: .14em; }.workspace-toolbar h2 { margin: 6px 0 0; color: var(--ink-strong); font: 560 25px var(--font-display); letter-spacing: -.02em; }.workspace-toolbar p { margin: 7px 0 0; color: var(--ink-muted); font-size: 10px; }.toolbar-actions { display: flex; gap: 8px; }.toolbar-actions button { min-height: 36px; border-radius: 8px; padding: 0 14px; font-size: 10px; font-weight: 700; cursor: pointer; }.toolbar-actions button:disabled { cursor: wait; opacity: .58; }.secondary { border: 1px solid var(--line-strong); background: var(--surface); color: var(--ink); }.primary { border: 1px solid var(--ink-strong); background: var(--ink-strong); color: white; }.status { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; border-left: 2px solid var(--success); background: rgb(85 118 83 / 7%); padding: 9px 12px; color: var(--success); font-size: 10px; }.status.danger { border-color: var(--danger); background: rgb(154 79 71 / 7%); color: var(--danger); }.status button { border: 0; background: transparent; color: inherit; font-size: 10px; font-weight: 700; cursor: pointer; }.template-row { display: flex; align-items: stretch; gap: 8px; margin-bottom: 18px; }.template-row > span { display: grid; place-items: center; padding-right: 4px; color: var(--ink-faint); font-size: 9px; }.template-row button { display: grid; gap: 2px; min-width: 136px; border: 1px solid var(--line); border-radius: 8px; background: transparent; padding: 9px 11px; color: var(--ink); text-align: left; cursor: pointer; }.template-row button.active { border-color: var(--accent); background: rgb(138 93 54 / 5%); }.template-row strong { font-size: 10px; }.template-row small { color: var(--ink-faint); font-size: 8px; }.workspace-grid { display: grid; grid-template-columns: minmax(420px, .86fr) minmax(560px, 1.14fr); gap: 28px; align-items: start; }.mobile-tabs { display: none; }
.workspace-grid > * { display: block !important; }
.toolbar-actions { flex-wrap: wrap; }
.import-panel { display: grid; gap: 12px; margin-bottom: 18px; padding: 16px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); }
.import-panel h3, .import-panel p { margin: 0; }
.import-panel p { color: var(--ink-muted); font-size: 13px; line-height: 1.55; }
.import-panel label, .resume-picker { display: grid; gap: 6px; font-size: 13px; }
.import-panel input { max-width: 100%; }
.import-panel button, .resume-picker select { min-height: 38px; border-radius: 8px; padding: 0 12px; }
.import-panel button { justify-self: start; cursor: pointer; }
.import-panel button:disabled { cursor: default; opacity: .55; }
.import-panel .import-error { color: var(--danger); }
.import-review { border-color: var(--line-strong); }
.import-review p { margin-top: 5px; }
.resume-picker { width: min(100%, 340px); margin-bottom: 18px; }
.resume-picker select { border: 1px solid var(--line); background: var(--surface); color: var(--ink); }
@media (max-width: 1050px) { .workspace-grid { grid-template-columns: 1fr; } }
@media (max-width: 720px) { .resume-workspace { padding-top: 12px; }.workspace-toolbar { align-items: stretch; flex-direction: column; }.toolbar-actions { display: grid; grid-template-columns: 1fr 1fr; }.toolbar-actions .primary { grid-column: 1 / -1; }.template-row { overflow-x: auto; }.template-row button { min-width: 125px; }.mobile-tabs { display: grid; grid-template-columns: 1fr 1fr; margin-bottom: 16px; border-bottom: 1px solid var(--line); }.mobile-tabs button { border: 0; border-bottom: 1px solid transparent; background: transparent; padding: 11px; color: var(--ink-faint); font-size: 10px; font-weight: 700; }.mobile-tabs button.active { border-color: var(--ink-strong); color: var(--ink-strong); }.workspace-grid { display: block; }.workspace-grid > * { display: none !important; }.workspace-grid > .mobile-active { display: block !important; } }
</style>
