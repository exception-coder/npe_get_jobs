<template>
  <div class="polish">
    <button v-if="!suggestion" type="button" :disabled="disabled || busy || !model.trim()"
      :aria-label="'AI 润色' + label" @click="generate">
      <i class="mdi mdi-auto-fix" aria-hidden="true" /> {{ busy ? '润色中…' : 'AI 润色' }}
    </button>
    <span v-if="notice" role="status">{{ notice }}</span>
    <div v-if="suggestion" class="preview">
      <strong>润色建议</strong>
      <p>{{ suggestion }}</p>
      <div class="choices">
        <button type="button" class="accept" :disabled="disabled || busy" @click="model = suggestion">采纳</button>
        <button type="button" :disabled="disabled || busy" @click="generate">{{ busy ? '润色中…' : '重新生成' }}</button>
        <button type="button" @click="clear">保留原文</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { httpJson } from '@/api/http';

const props = defineProps<{
  field: 'selfIntroduction' | 'careerIntent' | 'sayHiContent';
  label: string;
  disabled: boolean;
}>();
const model = defineModel<string>({ required: true });
const suggestion = ref('');
const busy = ref(false);
const notice = ref('');
let pending: AbortController | undefined;

function clear() {
  pending?.abort();
  pending = undefined;
  suggestion.value = notice.value = '';
  busy.value = false;
}
watch(model, clear, { flush: 'sync' });
onBeforeUnmount(clear);

async function generate() {
  const text = model.value.trim();
  if (busy.value || !text || props.disabled) return;
  if (text.length > 2000) {
    notice.value = '请将原文缩短到 2000 字以内。';
    return;
  }
  const controller = new AbortController();
  pending = controller;
  busy.value = true;
  notice.value = '';
  try {
    const result = await httpJson<{ suggestion: string }>('/api/resume/polish', {
      method: 'POST', headers: { 'X-Career-Advice': 'review' }, signal: controller.signal,
      body: JSON.stringify({ field: props.field, text }),
    });
    if (controller.signal.aborted) return;
    if (!result.suggestion?.trim()) throw new Error();
    if (result.suggestion.trim() === text) notice.value = '本次建议与原文相同。';
    else suggestion.value = result.suggestion;
  } catch {
    if (!controller.signal.aborted) notice.value = '暂时无法润色，原文已保留。请检查模型配置或稍后重试。';
  } finally {
    if (pending === controller) busy.value = false;
  }
}
</script>

<style scoped>
.polish,.choices { display:flex; align-items:center; flex-wrap:wrap; gap:8px; color:var(--ink-muted); font-size:var(--meta-size); }
button { padding:6px 10px; min-height:36px; color:var(--accent); font-weight:600; border-radius:8px; cursor:pointer; }
button:hover,.preview { background:color-mix(in srgb,var(--accent) 6%,var(--surface)); }
button:disabled { opacity:.55; cursor:default; }
.preview { flex-basis:100%; border-radius:12px; padding:14px; overflow-wrap:anywhere; }
.preview p { white-space:pre-wrap; color:var(--ink-strong); line-height:1.7; font-size:var(--body-size); margin:8px 0 12px; }
.accept { background:var(--accent); color:var(--surface); }
@media(max-width:640px) { button { min-height:44px; } }
</style>
