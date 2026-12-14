<template>
  <section class="hero-launch" aria-labelledby="nextme-hero-title">
    <div class="hero-copy">
      <div class="hero-eyebrow">
        <span class="spark-dot" aria-hidden="true" />
        <span>AI 原生自动求职引擎 · 上传简历或仅填岗位年限即可一键启动</span>
      </div>
      <h1 id="nextme-hero-title">
        投入简历，AI 替你<span class="accent-gradient">重塑并自动投递</span>
      </h1>
    </div>

    <!-- Single-Line Floating Liquid-Glass Command Capsule (Zero-Barrier C-End Entry) -->
    <form class="command-capsule" @submit.prevent="onQuickLaunch">
      <div class="capsule-field role-field">
        <i class="mdi mdi-briefcase-search-outline" aria-hidden="true" />
        <label class="sr-only" for="hero-role-input">目标岗位</label>
        <input
          id="hero-role-input"
          v-model.trim="store.quickForm.targetRole"
          type="text"
          maxlength="40"
          placeholder="输入目标岗位，如 FDE 工程师 / AI 应用工程师"
          :disabled="isBusy"
        />
      </div>

      <span class="capsule-sep" aria-hidden="true" />

      <div class="capsule-field years-field">
        <i class="mdi mdi-clock-outline" aria-hidden="true" />
        <label class="sr-only" for="hero-years-select">工作年限</label>
        <select id="hero-years-select" v-model="store.quickForm.yearsExperience" :disabled="isBusy">
          <option value="应届/1年以内">应届/1年以内</option>
          <option value="1–3年">1–3年</option>
          <option value="3–8年">3–8年</option>
          <option value="5年以上">5年以上</option>
          <option value="10年以上">10年以上</option>
        </select>
      </div>

      <span class="capsule-sep" aria-hidden="true" />

      <div class="capsule-field city-field">
        <i class="mdi mdi-map-marker-outline" aria-hidden="true" />
        <label class="sr-only" for="hero-city-input">期望城市</label>
        <input
          id="hero-city-input"
          v-model.trim="store.quickForm.city"
          type="text"
          maxlength="16"
          placeholder="城市"
          :disabled="isBusy"
        />
      </div>

      <div class="capsule-actions">
        <button
          type="button"
          class="capsule-upload-btn"
          :disabled="isBusy"
          title="上传本地 PDF / Word / TXT 简历"
          @click="triggerUpload"
        >
          <i class="mdi mdi-paperclip" aria-hidden="true" />
          <span>传简历</span>
        </button>

        <button type="submit" class="capsule-go-btn" :disabled="isBusy">
          <i :class="isBusy ? 'mdi mdi-loading mdi-spin' : 'mdi mdi-sparkles'" aria-hidden="true" />
          <span>{{ isBusy ? 'AI 解析中…' : 'AI 立即匹配' }}</span>
        </button>
      </div>

      <input
        ref="hiddenFileInput"
        type="file"
        class="sr-only"
        accept=".pdf,.doc,.docx,.txt,.md"
        @change="onFilePicked"
      />
    </form>

    <!-- Instant Preset Role Pills -->
    <div class="quick-presets" aria-label="热门求职方向快速体验">
      <span class="preset-label">快速体验：</span>
      <button
        v-for="preset in presets"
        :key="preset.role"
        type="button"
        class="preset-chip"
        :disabled="isBusy"
        @click="applyPreset(preset)"
      >
        {{ preset.label }}
      </button>
      <button
        type="button"
        class="preset-chip sample"
        :disabled="isBusy"
        @click="store.submitSampleResume()"
      >
        <i class="mdi mdi-file-pdf-box" aria-hidden="true" />
        拖入示例 简历.pdf
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useCareerWorkspaceStore } from '@/stores/careerWorkspace';

const store = useCareerWorkspaceStore();
const hiddenFileInput = ref<HTMLInputElement | null>(null);

const isBusy = computed(() => ['absorbing', 'parsing', 'optimizing', 'launching'].includes(store.phase));

const presets = [
  { label: 'FDE 工程师 · 3–8年', role: 'FDE 工程师', years: '3–8年', city: '广州' },
  { label: 'AI 应用工程师 · 3–8年', role: 'AI 应用工程师', years: '3–8年', city: '上海' },
  { label: '高级 Java 开发 · 5年以上', role: '高级 Java 开发', years: '5年以上', city: '深圳' },
  { label: 'AI 交互前端 · 3–8年', role: 'AI 交互前端工程师', years: '3–8年', city: '杭州' },
];

function triggerUpload() {
  hiddenFileInput.value?.click();
}

function onFilePicked(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) {
    store.inputMode = 'upload';
    void store.submitResumeFile(file);
  }
  input.value = '';
}

function onQuickLaunch() {
  if (!store.quickForm.targetRole.trim()) {
    store.quickForm.targetRole = 'FDE 工程师';
  }
  store.inputMode = 'upload';
  void store.submitQuickStart();
}

function applyPreset(preset: (typeof presets)[number]) {
  store.quickForm.targetRole = preset.role;
  store.quickForm.yearsExperience = preset.years;
  store.quickForm.city = preset.city;
  store.inputMode = 'upload';
  void store.submitQuickStart();
}
</script>

<style scoped lang="scss">
.hero-launch {
  width: min(1040px, 100%);
  margin: 0 auto;
  display: grid;
  justify-items: center;
  gap: 12px;
  text-align: center;
}

.hero-copy {
  display: grid;
  justify-items: center;
  gap: 8px;
}

.hero-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 14px;
  border-radius: 999px;
  border: 1px solid rgb(255 255 255 / 92%);
  background: rgb(255 255 255 / 72%);
  backdrop-filter: blur(14px);
  color: #0b5d3b;
  font-size: 12px;
  font-weight: 650;
  box-shadow: 0 6px 18px rgb(16 42 48 / 5%);
}

.spark-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #00d27b;
  box-shadow: 0 0 10px #00c875;
}

.hero-copy h1 {
  margin: 0;
  color: #0d262c;
  font-size: clamp(26px, 2.7vw, 38px);
  font-weight: 850;
  letter-spacing: -0.03em;
  line-height: 1.15;
}

.accent-gradient {
  background: linear-gradient(110deg, #00a862 0%, #00d27b 52%, #007f49 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.command-capsule {
  position: relative;
  overflow: hidden;
  width: min(920px, 100%);
  padding: 7px 8px 7px 16px;
  border-radius: 999px;
  border: 1.5px solid rgb(255 255 255 / 96%);
  background: linear-gradient(180deg, rgb(255 255 255 / 90%) 0%, rgb(241 250 247 / 84%) 100%);
  backdrop-filter: blur(26px) saturate(1.35);
  box-shadow:
    0 22px 48px rgb(16 42 48 / 10%),
    0 0 38px rgb(0 200 117 / 15%),
    inset 0 1.5px 0 rgb(255 255 255 / 100%);
  display: flex;
  align-items: center;
  gap: 8px;
}

.command-capsule::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(108deg, transparent 28%, rgb(255 255 255 / 55%) 50%, transparent 72%);
  transform: translateX(-140%);
  animation: capsule-sheen 6.5s ease-in-out infinite;
}

@keyframes capsule-sheen {
  0%, 68% {
    transform: translateX(-140%);
  }
  92%, 100% {
    transform: translateX(140%);
  }
}

.capsule-field {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  color: #5b787d;
}

.capsule-field i {
  flex-shrink: 0;
  font-size: 17px;
  color: #009c5a;
}

.role-field {
  flex: 1.65;
}

.years-field {
  flex: 0.85;
}

.city-field {
  flex: 0.55;
}

.capsule-field input,
.capsule-field select {
  width: 100%;
  min-width: 0;
  height: 36px;
  line-height: 36px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #0d262c;
  font-size: 13.5px;
  font-weight: 600;
  outline: none;
}

.capsule-field select {
  appearance: none;
  padding-right: 20px;
  cursor: pointer;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 16 16'%3E%3Cpath d='m4 6 4 4 4-4' fill='none' stroke='%234b686e' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 2px center;
}

.capsule-field input::placeholder {
  color: #7c979c;
  font-weight: 500;
}

.capsule-sep {
  width: 1px;
  height: 22px;
  background: rgb(16 42 48 / 12%);
  flex-shrink: 0;
}

.capsule-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.capsule-upload-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 38px;
  padding: 0 13px;
  border-radius: 999px;
  border: 1px solid rgb(16 42 48 / 12%);
  background: rgb(255 255 255 / 92%);
  color: #26444a;
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
  transition: border-color 160ms ease, color 160ms ease, background 160ms ease;
}

.capsule-upload-btn:hover:not(:disabled) {
  border-color: #00c875;
  color: #00824b;
  background: #edfcf4;
}

.capsule-go-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 18px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(180deg, #14df88 0%, #00b266 55%, #00854c 100%);
  color: #ffffff;
  font-size: 13.5px;
  font-weight: 750;
  cursor: pointer;
  box-shadow:
    0 10px 22px rgb(0 156 90 / 32%),
    inset 0 1.5px 1px rgb(255 255 255 / 42%);
  transition: transform 160ms ease, box-shadow 160ms ease;
}

.capsule-go-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 14px 28px rgb(0 156 90 / 42%);
}

.capsule-go-btn:disabled,
.capsule-upload-btn:disabled {
  opacity: 0.55;
  cursor: wait;
}

.quick-presets {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 7px;
}

.preset-label {
  color: #637f84;
  font-size: 11.5px;
  font-weight: 600;
}

.preset-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 27px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid rgb(255 255 255 / 88%);
  background: rgb(255 255 255 / 64%);
  backdrop-filter: blur(10px);
  color: #325056;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 160ms ease, border-color 160ms ease, color 160ms ease, transform 160ms ease;
}

.preset-chip:hover:not(:disabled) {
  background: rgb(255 255 255 / 96%);
  border-color: rgb(0 200 117 / 52%);
  color: #007f49;
  transform: translateY(-1px);
}

.preset-chip.sample {
  border-color: rgb(0 200 117 / 36%);
  background: rgb(216 247 233 / 68%);
  color: #007543;
}

.preset-chip:disabled {
  opacity: 0.5;
  cursor: wait;
}

@media (max-width: 900px) {
  .command-capsule {
    border-radius: 24px;
    padding: 12px;
    flex-wrap: wrap;
  }

  .capsule-sep {
    display: none;
  }

  .role-field {
    flex: 1 1 100%;
    padding-bottom: 4px;
    border-bottom: 1px solid rgb(16 42 48 / 8%);
  }

  .years-field,
  .city-field {
    flex: 1 1 40%;
  }

  .capsule-actions {
    width: 100%;
    justify-content: flex-end;
    margin-top: 4px;
  }

  .capsule-go-btn {
    flex: 1;
    justify-content: center;
  }
}
</style>
