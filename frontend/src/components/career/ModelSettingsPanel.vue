<template>
  <section class="model-drawer-panel" aria-labelledby="model-settings-title" :aria-busy="loading || saving">
    <div class="drawer-card status-card">
      <div class="status-head">
        <span class="drawer-tag">当前生效 · {{ activeProvider === 'custom' ? '自定义兼容服务' : 'DeepSeek' }}</span>
        <span class="status-pill" :class="{ ready: configured }">
          {{ loading ? '读取中…' : configured ? '已配置' : '待配置' }}
        </span>
      </div>
      <h4 id="model-settings-title">模型服务配置</h4>
      <p class="status-desc">
        {{ loading ? '正在读取模型配置…' : configured ? `当前模型：${savedModel} · 用于真实后端引擎的意向解析与 JD 匹配。` : '填写 API Key 并保存后，即可在真实后端引擎中使用 AI 意向解析与岗位匹配。' }}
      </p>
    </div>

    <form v-if="!loading" class="model-form" @submit.prevent="save">
      <fieldset :disabled="saving" class="model-fieldset">
        <label class="drawer-field">
          <span>服务类型</span>
          <select v-model="provider" aria-label="服务类型" @change="switchProvider">
            <option value="deepseek">DeepSeek（默认）</option>
            <option value="custom">自定义兼容服务</option>
          </select>
        </label>

        <label v-if="provider === 'custom'" class="drawer-field">
          <span>Base URL</span>
          <input
            v-model.trim="baseUrl"
            required
            type="url"
            maxlength="500"
            placeholder="https://你的服务地址/v1"
            :aria-invalid="hasIssue('baseUrl')"
            :aria-describedby="feedbackId('baseUrl')"
          />
          <small>填写基础地址，省略 /chat/completions。</small>
        </label>

        <label class="drawer-field">
          <span>API Key</span>
          <input
            v-model.trim="apiKey"
            aria-label="API Key"
            type="password"
            autocomplete="new-password"
            :required="!canUseSavedKey"
            maxlength="512"
            :placeholder="canUseSavedKey ? '留空使用已保存的 Key' : '填写当前服务的 API Key'"
            :aria-invalid="hasIssue('apiKey')"
            :aria-describedby="['model-key-guidance', feedbackId('apiKey')].filter(Boolean).join(' ')"
          />
          <small id="model-key-guidance">使用与接入地址配套、支持应用调用的密钥。</small>
        </label>

        <label v-if="provider === 'deepseek'" class="drawer-field">
          <span>模型</span>
          <select v-model="model" :aria-invalid="hasIssue('model')" :aria-describedby="feedbackId('model')">
            <option v-for="item in choices" :key="item" :value="item">{{ item }}</option>
            <option value="custom">自定义模型 ID</option>
          </select>
        </label>

        <label v-if="provider === 'custom' || model === 'custom'" class="drawer-field">
          <span>模型 ID</span>
          <input
            v-model.trim="customModel"
            required
            maxlength="200"
            placeholder="手工填写服务商提供的模型 ID"
            :aria-invalid="hasIssue('model')"
            :aria-describedby="feedbackId('model')"
          />
        </label>

        <div v-if="provider === 'custom'" class="model-discovery">
          <label v-if="remoteModels.length" class="drawer-field">
            <span>服务返回的模型</span>
            <select v-model="customModel">
              <option v-if="!remoteModels.includes(customModel)" :value="customModel">选择模型（也可直接填写）</option>
              <option v-for="item in remoteModels" :key="item" :value="item">{{ item }}</option>
            </select>
          </label>
          <button type="button" class="glass-btn secondary" :disabled="!canConnect || discovering" @click="readModels">
            {{ discovering ? '正在读取模型…' : '获取模型列表' }}
          </button>
          <p v-if="listResult" id="model-list-feedback" role="status" class="feedback-line" :class="{ error: !listResult.ok }">
            {{ listResult.message }}
          </p>
        </div>
      </fieldset>

      <p class="hint-line">测试会向模型发送一条固定短消息，可能消耗少量额度。</p>

      <div class="drawer-foot-actions">
        <button
          type="button"
          class="glass-btn secondary"
          :disabled="!canConnect || !selectedModel || testing || saving"
          @click="runConnectionTest"
        >
          {{ testing ? '正在测试…' : '测试连接' }}
        </button>
        <button type="submit" class="glass-btn primary" :disabled="saving">
          {{ saving ? '正在保存…' : '保存模型配置' }}
        </button>
      </div>

      <p v-if="testResult" id="model-test-feedback" role="status" class="feedback-line" :class="{ error: !testResult.ok }">
        {{ testResult.message }}
      </p>
    </form>

    <div v-if="error" role="alert" class="feedback-line error">
      <span>{{ error }}</span>
      <button type="button" class="inline-retry" :disabled="loading || saving" @click="load">重新读取</button>
    </div>
    <p v-if="message" role="status" class="feedback-line ok">{{ message }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue';
import {
  discoverProviderModels,
  loadDeepseekSettings,
  saveDeepseekSettings,
  testModelConnection,
  type DeepseekSettings,
  type ModelDiagnosis,
} from '@/shared/api/recruitment';

const configured = ref(false);
const loading = ref(true);
const saving = ref(false);
const apiKey = ref('');
const model = ref('');
const savedModel = ref('');
const customModel = ref('');
const models = ref<string[]>([]);
const error = ref('');
const message = ref('');
const provider = ref('deepseek');
const activeProvider = ref('deepseek');
const baseUrl = ref('');
const savedUrl = ref('');
const remoteModels = ref<string[]>([]);
const listResult = ref<ModelDiagnosis | null>(null);
const testResult = ref<ModelDiagnosis | null>(null);
const discovering = ref(false);
const testing = ref(false);

const choices = computed(() => [...new Set([...models.value, savedModel.value].filter(Boolean))]);
const selectedModel = computed(() => (provider.value === 'custom' || model.value === 'custom' ? customModel.value : model.value));
const canUseSavedKey = computed(() => configured.value && normalizeUrl(baseUrl.value) === normalizeUrl(savedUrl.value));
const canConnect = computed(
  () => (provider.value === 'deepseek' || isValidBaseUrl(baseUrl.value)) && Boolean(apiKey.value || canUseSavedKey.value),
);

let listController: AbortController | undefined;
let testController: AbortController | undefined;
let autoRead: number | undefined;

function normalizeUrl(value: string) {
  return value.replace(/\/+$/, '');
}

function isValidBaseUrl(value: string) {
  try {
    const url = new URL(value);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    return (
      (url.protocol === 'https:' || (local && url.protocol === 'http:')) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      !normalizeUrl(url.pathname).endsWith('/chat/completions')
    );
  } catch {
    return false;
  }
}

function feedbackId(field: ModelDiagnosis['field']) {
  if (testResult.value?.field === field) return 'model-test-feedback';
  if (listResult.value?.field === field) return 'model-list-feedback';
}

function hasIssue(field: ModelDiagnosis['field']) {
  return Boolean(feedbackId(field));
}

function clearModelList() {
  window.clearTimeout(autoRead);
  listController?.abort();
  listController = undefined;
  discovering.value = false;
  remoteModels.value = [];
  listResult.value = null;
}

function clearTest() {
  testController?.abort();
  testController = undefined;
  testing.value = false;
  testResult.value = null;
}

function probeInput() {
  return {
    provider: provider.value,
    baseUrl: baseUrl.value,
    apiKey: apiKey.value,
    model: selectedModel.value,
  };
}

function probeError(reason: unknown): ModelDiagnosis {
  return {
    ok: false,
    field: 'service',
    message: reason instanceof Error ? reason.message : '无法检查模型服务，请重试。',
    models: [],
  };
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
    listResult.value = result;
    if (result.ok && result.models.length === 1 && !customModel.value) customModel.value = result.models[0];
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

watch(
  baseUrl,
  (url, previous) => {
    if (isValidBaseUrl(previous) && normalizeUrl(previous) !== normalizeUrl(url)) apiKey.value = '';
  },
  { flush: 'sync' },
);

watch(
  [provider, baseUrl, apiKey],
  () => {
    clearModelList();
    clearTest();
    if (provider.value === 'custom' && apiKey.value && canConnect.value) {
      autoRead = window.setTimeout(() => void readModels(), 450);
    }
  },
  { flush: 'sync' },
);

watch(selectedModel, clearTest, { flush: 'sync' });
onScopeDispose(() => {
  clearModelList();
  clearTest();
});

function apply(value: DeepseekSettings) {
  configured.value = value.configured;
  savedModel.value = value.model;
  model.value = value.model;
  models.value = value.models;
  provider.value = value.provider ?? 'deepseek';
  activeProvider.value = value.activeProvider ?? 'deepseek';
  baseUrl.value = value.baseUrl ?? 'https://api.deepseek.com';
  savedUrl.value = baseUrl.value;
  customModel.value = value.model;
}

async function switchProvider() {
  loading.value = true;
  error.value = '';
  message.value = '';
  apiKey.value = '';
  try {
    apply(await loadDeepseekSettings(provider.value));
  } catch {
    error.value = '无法读取该服务配置，请重新读取。';
  } finally {
    loading.value = false;
  }
}

async function load() {
  loading.value = true;
  error.value = '';
  message.value = '';
  try {
    apply(await loadDeepseekSettings());
  } catch {
    error.value = '无法读取模型配置，请确认后端服务已启动后重试。';
  } finally {
    loading.value = false;
  }
}

async function save() {
  if (saving.value) return;
  const tested = testResult.value?.ok;
  saving.value = true;
  error.value = '';
  message.value = '';
  try {
    apply(
      await saveDeepseekSettings(apiKey.value, selectedModel.value, {
        provider: provider.value,
        baseUrl: baseUrl.value,
      }),
    );
    apiKey.value = '';
    clearTest();
    message.value = tested
      ? '配置已保存，后续解析和匹配将使用已验证的模型。'
      : '配置已保存。可以用「测试连接」验证模型。';
  } catch {
    error.value = '保存未完成，请检查 Key、模型 ID 和后端服务后重试。';
  } finally {
    saving.value = false;
  }
}

void load();
</script>

<style scoped lang="scss">
.model-drawer-panel {
  display: grid;
  gap: 14px;
}

.status-card {
  padding: 14px;
  border-radius: 18px;
  border: 1px solid rgb(255 255 255 / 92%);
  background: rgb(255 255 255 / 72%);
  display: grid;
  gap: 6px;
}

.status-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.drawer-tag {
  font-size: 11px;
  font-weight: 700;
  color: #008c50;
}

.status-pill {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgb(200 138 43 / 14%);
  color: #8c5c12;
  font-size: 10.5px;
  font-weight: 700;
}

.status-pill.ready {
  background: rgb(0 200 117 / 14%);
  color: #007744;
}

.status-card h4 {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
  color: #102a30;
}

.status-desc {
  margin: 0;
  color: #4f6c71;
  font-size: 12px;
  line-height: 1.55;
}

.model-form {
  display: grid;
  gap: 14px;
}

.model-fieldset {
  border: 0;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 12px;
}

.drawer-field {
  display: grid;
  gap: 6px;
}

.drawer-field span {
  font-size: 12px;
  font-weight: 700;
  color: #203d43;
}

.drawer-field input,
.drawer-field select {
  width: 100%;
  min-width: 0;
  padding: 10px 12px;
  border-radius: 13px;
  border: 1px solid rgb(16 42 48 / 12%);
  background: rgb(255 255 255 / 88%);
  color: #102a30;
  font-size: 12.5px;
  outline: none;
  transition: border-color 140ms ease, box-shadow 140ms ease;
}

.drawer-field input:focus,
.drawer-field select:focus {
  border-color: rgb(0 200 117 / 65%);
  box-shadow: 0 0 0 3px rgb(0 200 117 / 12%);
}

.drawer-field small,
.hint-line {
  margin: 0;
  color: #607c81;
  font-size: 11px;
  line-height: 1.5;
}

.model-discovery {
  display: grid;
  gap: 10px;
}

.drawer-foot-actions {
  display: flex;
  gap: 10px;
}

.glass-btn {
  flex: 1;
  height: 40px;
  padding: 0 14px;
  border-radius: 13px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 140ms ease, opacity 140ms ease, background 140ms ease;
}

.glass-btn:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.glass-btn.secondary {
  border: 1px solid rgb(16 42 48 / 12%);
  background: rgb(255 255 255 / 86%);
  color: #203d43;
}

.glass-btn.secondary:hover:not(:disabled) {
  background: #ffffff;
}

.glass-btn.primary {
  border: 0;
  background: linear-gradient(135deg, #2ee398, #00b86b);
  color: #ffffff;
  box-shadow: 0 10px 20px rgb(0 184 107 / 24%);
}

.glass-btn.primary:hover:not(:disabled) {
  transform: translateY(-1px);
}

.feedback-line {
  margin: 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgb(216 247 233 / 68%);
  color: #007744;
  font-size: 12px;
  line-height: 1.5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.feedback-line.error {
  background: rgb(255 240 238 / 88%);
  color: #a4362e;
}

.inline-retry {
  flex-shrink: 0;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid rgb(164 54 46 / 26%);
  background: #ffffff;
  color: #a4362e;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}
</style>
