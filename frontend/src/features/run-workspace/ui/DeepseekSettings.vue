<template>
  <section class="model-settings" aria-labelledby="model-settings-title" :aria-busy="loading || saving">
    <header>
      <div><h3 id="model-settings-title">模型服务 <span>当前生效：{{ activeProvider === 'custom' ? '自定义兼容服务' : 'DeepSeek' }}</span></h3>
        <p>{{ loading ? '正在读取配置…' : configured ? `已配置 · ${savedModel} · 用于解析求职意向和匹配岗位` : '先配置 API Key，再解析你的求职需求。' }}</p>
      </div>
      <button v-if="!loading" type="button" :aria-expanded="expanded" @click="expanded = !expanded">{{ expanded ? '收起' : '配置模型' }}</button>
    </header>
    <form v-if="expanded && !loading" @submit.prevent="save">
      <fieldset :disabled="saving">
        <label>服务类型<select v-model="provider" aria-label="服务类型" @change="switchProvider"><option value="deepseek">DeepSeek（默认）</option><option value="custom">自定义兼容服务</option></select></label>
        <label v-if="provider === 'custom'">Base URL<input v-model.trim="baseUrl" required type="url" maxlength="500" placeholder="https://你的服务地址/v1" :aria-invalid="hasIssue('baseUrl')" :aria-describedby="feedbackId('baseUrl')" /><small>填写基础地址，省略 /chat/completions。模型列表和求职解析会访问此地址。</small></label>
        <label>API Key<input v-model.trim="apiKey" aria-label="API Key" type="password" autocomplete="new-password" :required="!canUseSavedKey" maxlength="512" :placeholder="canUseSavedKey ? '留空使用已保存的 Key' : '填写当前服务的 API Key'" :aria-invalid="hasIssue('apiKey')" :aria-describedby="['model-key-guidance', feedbackId('apiKey')].filter(Boolean).join(' ')" /><small id="model-key-guidance">使用和接入地址配套、支持应用调用的密钥。</small></label>
        <label v-if="provider === 'deepseek'">模型<select v-model="model" :aria-invalid="hasIssue('model')" :aria-describedby="feedbackId('model')"><option v-for="item in choices" :key="item" :value="item">{{ item }}</option><option value="custom">自定义模型 ID</option></select></label>
        <label v-if="provider === 'custom' || model === 'custom'">模型 ID<input v-model.trim="customModel" required maxlength="200" placeholder="手工填写服务商提供的模型 ID" :aria-invalid="hasIssue('model')" :aria-describedby="feedbackId('model')" /></label>
        <div v-if="provider === 'custom'" class="model-discovery">
          <label v-if="remoteModels.length">服务返回的模型<select v-model="customModel"><option v-if="!remoteModels.includes(customModel)" :value="customModel">选择模型（也可直接填写）</option><option v-for="item in remoteModels" :key="item" :value="item">{{ item }}</option></select></label>
          <button type="button" :disabled="!canConnect || discovering" @click="readModels">{{ discovering ? '正在读取模型…' : '获取模型列表' }}</button>
          <p v-if="listResult" id="model-list-feedback" role="status" :class="{ error: !listResult.ok }">{{ listResult.message }}</p>
        </div>
      </fieldset>
      <footer>
        <small>测试会向模型发送一条固定短消息，可能消耗少量额度。</small>
        <div class="form-actions">
          <button type="button" :disabled="!canConnect || !selectedModel || testing || saving" @click="runConnectionTest">{{ testing ? '正在测试…' : '测试连接' }}</button>
          <button type="submit" :disabled="saving">{{ saving ? '正在保存…' : '保存模型配置' }}</button>
        </div>
      </footer>
      <p v-if="testResult" id="model-test-feedback" role="status" :class="{ error: !testResult.ok }">{{ testResult.message }}</p>
    </form>
    <p v-if="error" role="alert" class="error">{{ error }} <button type="button" :disabled="loading || saving" @click="load">重新读取</button></p>
    <p v-if="message" role="status">{{ message }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue';
import { discoverProviderModels, loadDeepseekSettings, saveDeepseekSettings, testModelConnection,
  type DeepseekSettings, type ModelDiagnosis } from '@/shared/api/recruitment';
const emit = defineEmits<{ ready: [value: boolean] }>();
const configured = ref(false), loading = ref(true), saving = ref(false), expanded = ref(true);
const apiKey = ref(''), model = ref(''), savedModel = ref(''), customModel = ref('');
const models = ref<string[]>([]), error = ref(''), message = ref('');
const provider = ref('deepseek'), activeProvider = ref('deepseek'), baseUrl = ref(''), savedUrl = ref('');
const choices = computed(() => [...new Set([...models.value, savedModel.value].filter(Boolean))]);
const remoteModels = ref<string[]>([]);
const listResult = ref<ModelDiagnosis | null>(null), testResult = ref<ModelDiagnosis | null>(null);
const discovering = ref(false), testing = ref(false);
const selectedModel = computed(() => provider.value === 'custom' || model.value === 'custom' ? customModel.value : model.value);
const canUseSavedKey = computed(() => configured.value && normalizeUrl(baseUrl.value) === normalizeUrl(savedUrl.value));
const canConnect = computed(() => (provider.value === 'deepseek' || isValidBaseUrl(baseUrl.value))
  && Boolean(apiKey.value || canUseSavedKey.value));
let listController: AbortController | undefined;
let testController: AbortController | undefined;
let autoRead: number | undefined;

function normalizeUrl(value: string) { return value.replace(/\/+$/, ''); }
function isValidBaseUrl(value: string) {
  try {
    const url = new URL(value);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    return (url.protocol === 'https:' || (local && url.protocol === 'http:')) && !url.username && !url.password
      && !url.search && !url.hash && !normalizeUrl(url.pathname).endsWith('/chat/completions');
  } catch { return false; }
}

function feedbackId(field: ModelDiagnosis['field']) {
  if (testResult.value?.field === field) return 'model-test-feedback';
  if (listResult.value?.field === field) return 'model-list-feedback';
}
function hasIssue(field: ModelDiagnosis['field']) { return Boolean(feedbackId(field)); }

function clearModelList() {
  window.clearTimeout(autoRead);
  listController?.abort(); listController = undefined; discovering.value = false;
  remoteModels.value = []; listResult.value = null;
}
function clearTest() {
  testController?.abort(); testController = undefined; testing.value = false; testResult.value = null;
}
function probeInput() { return { provider: provider.value, baseUrl: baseUrl.value, apiKey: apiKey.value, model: selectedModel.value }; }
function probeError(reason: unknown): ModelDiagnosis {
  return { ok: false, field: 'service', message: reason instanceof Error ? reason.message : '无法检查模型服务，请重试。', models: [] };
}

async function readModels() {
  if (!canConnect.value || provider.value !== 'custom' || saving.value) return;
  clearModelList();
  const controller = new AbortController();
  listController = controller;
  discovering.value = true;
  try {
    const result = await discoverProviderModels(probeInput(), controller.signal);
    if (listController !== controller) return;
    remoteModels.value = result.models;
    if (result.ok && result.models.length === 1 && !customModel.value) customModel.value = result.models[0];
    listResult.value = result;
  } catch (reason) {
    if (listController === controller) listResult.value = probeError(reason);
  } finally {
    if (listController === controller) discovering.value = false;
  }
}

async function runConnectionTest() {
  if (!canConnect.value || !selectedModel.value || testing.value || saving.value) return;
  clearTest();
  const controller = new AbortController();
  testController = controller;
  testing.value = true;
  try {
    const result = await testModelConnection(probeInput(), controller.signal);
    if (testController === controller) testResult.value = result;
  } catch (reason) {
    if (testController === controller) testResult.value = probeError(reason);
  } finally {
    if (testController === controller) testing.value = false;
  }
}

watch(baseUrl, (url, previous) => {
  if (isValidBaseUrl(previous) && normalizeUrl(previous) !== normalizeUrl(url)) apiKey.value = '';
}, { flush: 'sync' });
watch([provider, baseUrl, apiKey], () => {
  clearModelList(); clearTest();
  if (provider.value === 'custom' && apiKey.value && canConnect.value) {
    autoRead = window.setTimeout(() => void readModels(), 450);
  }
}, { flush: 'sync' });
watch(selectedModel, clearTest, { flush: 'sync' });
onScopeDispose(() => { clearModelList(); clearTest(); });
function apply(value: DeepseekSettings) {
  configured.value = value.configured; savedModel.value = value.model; model.value = value.model;
  models.value = value.models; emit('ready', value.configured);
  provider.value = value.provider ?? 'deepseek'; activeProvider.value = value.activeProvider ?? 'deepseek';
  baseUrl.value = value.baseUrl ?? 'https://api.deepseek.com'; savedUrl.value = baseUrl.value;
  customModel.value = value.model;
}
async function switchProvider() {
  loading.value = true; error.value = ''; message.value = ''; apiKey.value = ''; emit('ready', false);
  try {
    apply(await loadDeepseekSettings(provider.value));
    emit('ready', provider.value === activeProvider.value && configured.value);
    expanded.value = true;
  } catch { error.value = '无法读取该服务配置，请重新读取。'; }
  finally { loading.value = false; }
}
async function load() {
  loading.value = true; error.value = ''; message.value = '';
  try { apply(await loadDeepseekSettings()); expanded.value = !configured.value; }
  catch { error.value = '无法读取模型配置，请检查服务后重试。'; emit('ready', false); }
  finally { loading.value = false; }
}
async function save() {
  if (saving.value) return;
  const tested = testResult.value?.ok;
  saving.value = true; error.value = ''; message.value = '';
  try {
    apply(await saveDeepseekSettings(apiKey.value, selectedModel.value,
      { provider: provider.value, baseUrl: baseUrl.value }));
    apiKey.value = '';
    clearTest();
    message.value = tested ? '配置已保存，后续解析和匹配将使用已验证的模型。'
      : '配置已保存。可以用「测试连接」验证模型。';
  } catch { error.value = '保存未完成，请检查 Key、模型 ID 和后端服务后重试；运行时刷新失败时需要重启服务。'; }
  finally { saving.value = false; }
}
void load();
</script>

<style scoped>
.model-settings { margin: 20px 0; padding: 20px 0; border-block: 1px solid var(--line); color: var(--ink-strong); }
header, footer { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
h3 { margin: 0; font-size: 16px; } h3 span { margin-left: 10px; font-size: var(--meta-size); font-weight: 400; color: var(--ink-muted); }
p { margin: 8px 0 0; font-size: var(--meta-size); line-height: 1.6; } button { flex-shrink: 0; padding: 9px 14px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink-strong); cursor: pointer; }
fieldset { border: 0; padding: 0; margin: 18px 0; display: grid; grid-template-columns: 1.3fr 1fr; align-items: start; gap: 16px; min-width: 0; }
label { display: grid; gap: 8px; font-size: var(--meta-size); } input, select { width: 100%; min-width: 0; padding: 10px 12px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink-strong); font: inherit; }
small { color: var(--ink-muted); font-size: var(--meta-size); line-height: 1.6; } footer button { background: var(--accent); color: var(--surface); }
.model-discovery { display: flex; flex-wrap: wrap; align-items: end; gap: 10px; grid-column: 1 / -1; }
.model-discovery label { flex: 1 1 180px; }
.model-discovery p { flex-basis: 100%; margin: 0; }
.form-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.form-actions button[type="button"] { background: var(--surface); color: var(--ink-strong); }
.error { color: var(--accent); } :focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; } button:disabled { opacity: .5; cursor: not-allowed; }
@media (max-width: 600px) { fieldset { grid-template-columns: 1fr; } footer { align-items: stretch; flex-direction: column; } h3 span { display: block; margin: 5px 0 0; } }
</style>
