<template>
  <section class="hero-launch" aria-labelledby="nextme-hero-title">
    <div class="hero-copy">
      <div class="hero-eyebrow">
        <span class="spark-dot" aria-hidden="true" />
        <span>AI 原生自动求职引擎 · 一句话说出意向（简历可选），自动判定岗位与年限区间</span>
      </div>
      <h1 id="nextme-hero-title">
        说出意向或投入简历，AI 替你<span class="accent-gradient">重塑并自动投递</span>
      </h1>
    </div>

    <!-- Single Natural-Language Intent & Self-Intro Command Capsule -->
    <form class="command-capsule" @submit.prevent="onQuickLaunch">
      <div class="capsule-field intent-field">
        <i class="mdi mdi-chat-processing-outline" aria-hidden="true" />
        <label class="sr-only" for="hero-intent-input">自然语言求职意向与自我介绍</label>
        <input
          id="hero-intent-input"
          v-model.trim="store.naturalIntent"
          type="text"
          maxlength="300"
          placeholder="一句话介绍自己和求职意向，如：5年Java+AI开发经验，想在广州找AI应用工程师，25K+，不考虑外包"
          :disabled="isBusy"
        />
      </div>

      <span v-if="hasUploadedResume" class="attached-badge" :title="`已附加简历：${store.uploadedFileName}`">
        <i class="mdi mdi-file-check-outline" aria-hidden="true" />
        已附简历
      </span>

      <div class="capsule-actions">
        <button type="submit" class="capsule-go-btn" :disabled="isBusy">
          <i :class="isBusy ? 'mdi mdi-loading mdi-spin' : 'mdi mdi-sparkles'" aria-hidden="true" />
          <span>{{ isBusy ? 'AI 判定中…' : hasUploadedResume ? '结合简历匹配' : 'AI 自动匹配' }}</span>
        </button>
      </div>
    </form>

    <!-- Natural-Language Quick Examples -->
    <div class="quick-presets" aria-label="自然语言意向示例">
      <span class="preset-label">试试这样说：</span>
      <button
        v-for="preset in presets"
        :key="preset.label"
        type="button"
        class="preset-chip"
        :disabled="isBusy"
        @click="applyPreset(preset.text)"
      >
        {{ preset.label }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useCareerWorkspaceStore } from '@/stores/careerWorkspace';

const store = useCareerWorkspaceStore();

const isBusy = computed(() => ['absorbing', 'parsing', 'optimizing', 'launching'].includes(store.phase));
const hasUploadedResume = computed(() => Boolean(store.uploadedResumeText || store.hasResumeReady));

const presets = [
  {
    label: '5年 Java + AI · 广州 FDE/AI应用',
    text: '5年Java后端与AI应用开发经验，做过LLM Agent和微服务架构，想在广州找FDE工程师或AI应用工程师，期望25-45K，不考虑外包',
  },
  {
    label: '3年 Vue3 全栈 · 上海产品研发',
    text: '3年前端与全栈开发经验，熟悉Vue3、TypeScript和Node，想在上海找AI交互前端或全栈工程师，22-35K',
  },
  {
    label: '应届硕士 · 杭州/北京 AI研发',
    text: '应届计算机硕士，有大模型RAG与Agent实习项目经历，希望在杭州或北京找AI应用研发岗位',
  },
];

function onQuickLaunch() {
  if (!store.naturalIntent.trim() && !store.uploadedFileName) {
    store.naturalIntent = presets[0].text;
  }
  store.inputMode = 'upload';
  void store.submitQuickStart();
}

function applyPreset(text: string) {
  store.naturalIntent = text;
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
  padding: 7px 8px 7px 18px;
  border-radius: 999px;
  border: 1.5px solid rgb(255 255 255 / 96%);
  background: linear-gradient(180deg, rgb(255 255 255 / 92%) 0%, rgb(241 250 247 / 86%) 100%);
  backdrop-filter: blur(26px) saturate(1.35);
  box-shadow:
    0 22px 48px rgb(16 42 48 / 10%),
    0 0 38px rgb(0 200 117 / 15%),
    inset 0 1.5px 0 rgb(255 255 255 / 100%);
  display: flex;
  align-items: center;
  gap: 10px;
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
  gap: 9px;
  min-width: 0;
  color: #5b787d;
}

.intent-field {
  flex: 1;
}

.capsule-field i {
  flex-shrink: 0;
  font-size: 18px;
  color: #009c5a;
}

.capsule-field input {
  width: 100%;
  min-width: 0;
  height: 38px;
  line-height: 38px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #0d262c;
  font-size: 13.5px;
  font-weight: 600;
  outline: none;
}

.capsule-field input::placeholder {
  color: #7c979c;
  font-weight: 500;
}

.attached-badge {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 999px;
  background: rgb(216 247 233 / 82%);
  border: 1px solid rgb(0 200 117 / 32%);
  color: #007744;
  font-size: 11.5px;
  font-weight: 700;
}

.capsule-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.capsule-go-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 20px;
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

.capsule-go-btn:disabled {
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

  .intent-field {
    flex: 1 1 100%;
  }

  .capsule-actions {
    width: 100%;
    justify-content: flex-end;
  }

  .capsule-go-btn {
    flex: 1;
    justify-content: center;
  }
}
</style>
