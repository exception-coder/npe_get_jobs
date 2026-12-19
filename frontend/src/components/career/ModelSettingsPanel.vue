<template>
  <section class="model-drawer-panel" aria-labelledby="model-settings-title" :aria-busy="loading || saving || detecting">
    <div class="drawer-card status-card">
      <div class="status-head">
        <span class="drawer-tag">当前生效 · {{ activeProviderLabel }}</span>
        <span class="status-pill" :class="{ ready: configured }">
          {{ loading ? '读取中…' : configured ? '已配置' : '待配置' }}
        </span>
      </div>
      <h4 id="model-settings-title">智能模型接入</h4>
      <p class="status-desc">
        {{ loading ? '正在读取配置…' : configured ? `当前模型：${savedModel} · 粘贴新 API Key 可一键自动切换服务商。` : '只需粘贴 API Key，系统将自动推测服务商、探测可用模型并推荐最佳配置。' }}
      </p>
    </div>

    <form v-if="!loading" class="model-form" @submit.prevent="save">
      <fieldset :disabled="saving" class="model-fieldset">
        <!-- Primary 1-Paste Input -->
        <div class="drawer-field">
          <div class="field-label-row">
            <label for="model-api-key">API Key</label>
            <button
              type="button"
              class="detect-chip"
              :disabled="!apiKey || detecting || saving"
              @click="runAutoDetect(false)"
            >
              <i class="mdi mdi-auto-fix" aria-hidden="true" />
              {{ detecting ? '正在识别…' : '自动识别' }}
            </button>
          </div>
          <input
            id="model-api-key"
            v-model.trim="apiKey"
            type="password"
            autocomplete="new-password"
            :required="!canUseSavedKey"
            maxlength="512"
            :placeholder="canUseSavedKey ? '留空沿用已保存 Key，或粘贴新 Key 自动切换服务商' : '粘贴 DeepSeek / 通义千问 / Kimi / 智谱 / 硅基流动 / OpenRouter / OpenAI / Gemini Key'"
          />
          <small>已内置 10 家常见大模型服务商，粘贴 Key 后自动探测并绑定，无需手填地址。</small>
        </div>

        <!-- Auto-Detect Feedback Card -->
        <div v-if="detecting" class="detect-banner probing" role="status">
          <span class="pulse-dot" aria-hidden="true" />
          <span>正在根据 Key 特征自动探测可用服务商与模型列表…</span>
        </div>

        <div v-else-if="detectResult" class="detect-banner" :class="detectResult.ok ? 'matched' : 'failed'" role="status">
          <div class="detect-banner-main">
            <strong>{{ detectResult.ok ? `已识别：${detectResult.providerName}` : '未自动匹配到常见服务商' }}</strong>
            <p>{{ detectResult.message }}</p>
          </div>
          <code v-if="detectResult.ok && detectResult.baseUrl" class="detect-url">{{ detectResult.baseUrl }}</code>
        </div>

        <!-- Model Selection (Auto-filled after detect or from saved config) -->
        <label v-if="modelOptions.length || selectedModel" class="drawer-field">
          <span>选用模型</span>
          <select v-if="modelOptions.length && !manualModelInput" v-model="selectedModel">
            <option v-for="item in modelOptions" :key="item" :value="item">{{ item }}</option>
            <option value="__custom__">手工填写其他模型 ID…</option>
          </select>
          <input
            v-if="!modelOptions.length || manualModelInput"
            v-model.trim="customModelText"
            required
            maxlength="200"
            placeholder="输入服务商支持的模型 ID，如 deepseek-chat / qwen-plus"
          />
        </label>

        <!-- Collapsible Advanced Section for Private Proxy / Custom Base URL -->
        <div class="advanced-wrap">
          <button type="button" class="advanced-toggle" :aria-expanded="advancedOpen" @click="advancedOpen = !advancedOpen">
            <span>高级选项（手动选服务商 / 自定义中转地址）</span>
            <i :class="advancedOpen ? 'mdi mdi-chevron-up' : 'mdi mdi-chevron-down'" aria-hidden="true" />
          </button>

          <div v-if="advancedOpen" class="advanced-body">
            <div v-if="presets.length" class="preset-grid">
              <button
                v-for="preset in presets"
                :key="preset.id"
                type="button"
                class="preset-pill"
                :class="{ active: isPresetActive(preset) }"
                @click="applyPreset(preset)"
              >
                {{ preset.name }}
              </button>
            </div>

            <label class="drawer-field">
              <span>Base URL（可选，支持中转站 / Ollama）</span>
              <input
                v-model.trim="baseUrl"
                type="url"
                maxlength="500"
                placeholder="https://你的服务地址/v1"
              />
              <small>修改地址后点击上方「自动识别」可直接探测该地址的模型列表。</small>
            </label>
          </div>
        </div>
      </fieldset>

      <div class="drawer-foot-actions">
        <button
          type="button"
          class="glass-btn secondary"
          :disabled="!canTest || testing || saving || detecting"
          @click="runConnectionTest"
        >
          {{ testing ? '测试中…' : '测试连接' }}
        </button>
        <button type="submit" class="glass-btn primary" :disabled="!canSave || saving || detecting">
          {{ saving ? '保存中…' : '保存并启用' }}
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
  autoDetectModelProvider,
  loadDeepseekSettings,
  loadModelProviderPresets,
  saveDeepseekSettings,
  testModelConnection,
  type DeepseekSettings,
  type ModelAutoDetectResult,
  type ModelDiagnosis,
  type ModelProviderPreset,
} from '@/shared/api/recruitment';

const configured = ref(false);
const loading = ref(true);
const saving = ref(false);
const detecting = ref(false);
const testing = ref(false);
const advancedOpen = ref(false);

const apiKey = ref('');
const provider = ref<'deepseek' | 'custom'>('deepseek');
const baseUrl = ref('https://api.deepseek.com');
const savedUrl = ref('https://api.deepseek.com');
const savedModel = ref('');
const selectedModel = ref('');
const customModelText = ref('');
const discoveredModels = ref<string[]>([]);
const presets = ref<ModelProviderPreset[]>([]);

const detectResult = ref<ModelAutoDetectResult | null>(null);
const testResult = ref<ModelDiagnosis | null>(null);
const error = ref('');
const message = ref('');

let detectController: AbortController | undefined;
let testController: AbortController | undefined;
let autoDetectTimer: number | undefined;

const manualModelInput = computed(() => selectedModel.value === '__custom__');
const effectiveModel = computed(() => (manualModelInput.value || !modelOptions.value.length ? customModelText.value : selectedModel.value));

const modelOptions = computed(() => {
  const merged = [...discoveredModels.value, savedModel.value].filter(Boolean);
  return [...new Set(merged)];
});

const activeProviderLabel = computed(() => {
  const matched = findPresetByUrl(savedUrl.value);
  if (matched) return matched.name;
  return provider.value === 'deepseek' ? 'DeepSeek' : '自定义兼容服务';
});

const canUseSavedKey = computed(() => configured.value && normalizeUrl(baseUrl.value) === normalizeUrl(savedUrl.value));
const canTest = computed(() => Boolean((apiKey.value || canUseSavedKey.value) && effectiveModel.value && baseUrl.value));
const canSave = computed(() => Boolean((apiKey.value || canUseSavedKey.value) && effectiveModel.value && baseUrl.value));

function normalizeUrl(value: string) {
  return (value || '').trim().replace(/\/+$/, '').toLowerCase();
}

function findPresetByUrl(url: string) {
  const target = normalizeUrl(url);
  return presets.value.find((item) => normalizeUrl(item.baseUrl) === target);
}

function isPresetActive(preset: ModelProviderPreset) {
  return normalizeUrl(baseUrl.value) === normalizeUrl(preset.baseUrl);
}

function applyPreset(preset: ModelProviderPreset) {
  provider.value = preset.storageProvider;
  baseUrl.value = preset.baseUrl;
  discoveredModels.value = [...preset.preferredModels];
  selectedModel.value = preset.defaultModel;
  customModelText.value = preset.defaultModel;
  detectResult.value = null;
  testResult.value = null;
  if (apiKey.value.length >= 12) {
    void runAutoDetect(true);
  }
}

function clearPendingProbes() {
  window.clearTimeout(autoDetectTimer);
  detectController?.abort();
  detectController = undefined;
  testController?.abort();
  testController = undefined;
  detecting.value = false;
  testing.value = false;
}

async function runAutoDetect(useExplicitUrl: boolean) {
  if (!apiKey.value || saving.value) return;
  window.clearTimeout(autoDetectTimer);
  detectController?.abort();
  const controller = new AbortController();
  detectController = controller;
  detecting.value = true;
  testResult.value = null;
  error.value = '';
  message.value = '';
  try {
    const explicit = useExplicitUrl && baseUrl.value ? baseUrl.value : undefined;
    const result = await autoDetectModelProvider(apiKey.value, explicit, controller.signal);
    if (detectController !== controller) return;
    detectResult.value = result;
    if (result.ok) {
      provider.value = result.provider ?? 'custom';
      if (result.baseUrl) baseUrl.value = result.baseUrl;
      discoveredModels.value = result.models ?? [];
      if (result.recommendedModel) {
        selectedModel.value = result.recommendedModel;
        customModelText.value = result.recommendedModel;
      }
    } else {
      advancedOpen.value = true;
    }
  } catch (reason) {
    if (detectController === controller) {
      detectResult.value = {
        ok: false,
        provider: null,
        providerId: null,
        providerName: null,
        baseUrl: null,
        recommendedModel: null,
        models: [],
        message: reason instanceof Error ? reason.message : '自动探测失败，请检查后端服务是否启动。',
      };
    }
  } finally {
    if (detectController === controller) detecting.value = false;
  }
}

async function runConnectionTest() {
  if (!canTest.value || testing.value || saving.value) return;
  testController?.abort();
  const controller = new AbortController();
  testController = controller;
  testing.value = true;
  testResult.value = null;
  try {
    const result = await testModelConnection(
      {
        provider: provider.value,
        baseUrl: baseUrl.value,
        apiKey: apiKey.value,
        model: effectiveModel.value,
      },
      controller.signal,
    );
    if (testController === controller) testResult.value = result;
  } catch (reason) {
    if (testController === controller) {
      testResult.value = {
        ok: false,
        field: 'service',
        message: reason instanceof Error ? reason.message : '无法测试连接，请重试。',
        models: [],
      };
    }
  } finally {
    if (testController === controller) testing.value = false;
  }
}

watch(apiKey, (val) => {
  window.clearTimeout(autoDetectTimer);
  testResult.value = null;
  message.value = '';
  if (!val) {
    detectResult.value = null;
    return;
  }
  if (val.length >= 16) {
    autoDetectTimer = window.setTimeout(() => {
      void runAutoDetect(false);
    }, 520);
  }
});

watch(selectedModel, (val) => {
  testResult.value = null;
  if (val && val !== '__custom__') {
    customModelText.value = val;
  }
});

onScopeDispose(clearPendingProbes);

function applyStatus(value: DeepseekSettings) {
  configured.value = value.configured;
  provider.value = (value.provider as 'deepseek' | 'custom') ?? 'deepseek';
  baseUrl.value = value.baseUrl || 'https://api.deepseek.com';
  savedUrl.value = baseUrl.value;
  savedModel.value = value.model || '';
  const preset = findPresetByUrl(baseUrl.value);
  discoveredModels.value = value.models?.length ? value.models : preset ? [...preset.preferredModels] : [];
  selectedModel.value = value.model || preset?.defaultModel || '';
  customModelText.value = selectedModel.value;
}

async function load() {
  loading.value = true;
  error.value = '';
  message.value = '';
  try {
    const [presetList, current] = await Promise.all([
      loadModelProviderPresets().catch(() => [] as ModelProviderPreset[]),
      loadDeepseekSettings(),
    ]);
    presets.value = presetList;
    applyStatus(current);
  } catch {
    error.value = '无法读取模型配置，请确认后端服务已启动后重试。';
  } finally {
    loading.value = false;
  }
}

async function save() {
  if (!canSave.value || saving.value) return;
  saving.value = true;
  error.value = '';
  message.value = '';
  try {
    const saved = await saveDeepseekSettings(apiKey.value, effectiveModel.value, {
      provider: provider.value,
      baseUrl: baseUrl.value,
    });
    applyStatus(saved);
    apiKey.value = '';
    detectResult.value = null;
    testResult.value = null;
    message.value = `已保存并启用：${activeProviderLabel.value}（${saved.model}）`;
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : '保存未完成，请检查 API Key 与模型 ID 后重试。';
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

.field-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.drawer-field > span,
.field-label-row label {
  font-size: 12px;
  font-weight: 700;
  color: #203d43;
}

.detect-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgb(0 200 117 / 32%);
  background: rgb(216 247 233 / 70%);
  color: #007744;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}

.detect-chip:disabled {
  opacity: 0.45;
  cursor: not-allowed;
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

.drawer-field small {
  margin: 0;
  color: #607c81;
  font-size: 11px;
  line-height: 1.5;
}

.detect-banner {
  padding: 11px 13px;
  border-radius: 14px;
  font-size: 12px;
  display: grid;
  gap: 6px;
}

.detect-banner.probing {
  display: flex;
  align-items: center;
  gap: 9px;
  background: rgb(255 255 255 / 78%);
  border: 1px solid rgb(0 200 117 / 28%);
  color: #20494f;
}

.pulse-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #00c875;
  box-shadow: 0 0 10px rgb(0 200 117 / 75%);
  flex-shrink: 0;
}

.detect-banner.matched {
  background: rgb(216 247 233 / 72%);
  border: 1px solid rgb(0 200 117 / 32%);
  color: #0a5837;
}

.detect-banner.failed {
  background: rgb(255 243 235 / 88%);
  border: 1px solid rgb(200 138 43 / 28%);
  color: #824d10;
}

.detect-banner-main strong {
  display: block;
  font-size: 12.5px;
}

.detect-banner-main p {
  margin: 2px 0 0;
  font-size: 11.5px;
  line-height: 1.45;
}

.detect-url {
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 10.5px;
  color: #2c5b53;
  word-break: break-all;
}

.advanced-wrap {
  border-top: 1px solid rgb(16 42 48 / 8%);
  padding-top: 10px;
  display: grid;
  gap: 10px;
}

.advanced-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 4px 2px;
  border: 0;
  background: transparent;
  color: #4f6c71;
  font-size: 11.5px;
  font-weight: 650;
  cursor: pointer;
}

.advanced-body {
  display: grid;
  gap: 10px;
}

.preset-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.preset-pill {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid rgb(16 42 48 / 12%);
  background: rgb(255 255 255 / 78%);
  color: #27444a;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: background 140ms ease, border-color 140ms ease;
}

.preset-pill.active,
.preset-pill:hover {
  border-color: rgb(0 200 117 / 55%);
  background: rgb(216 247 233 / 75%);
  color: #007744;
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
