<template>
  <section class="recommendations-panel" aria-label="推荐岗位">
    <div ref="shellEl" class="glass-shell">
      <span class="glass-glare" aria-hidden="true" />
      <header class="panel-header">
        <div class="title-group">
          <span class="target-icon" aria-hidden="true"><i class="mdi mdi-bullseye-arrow" /></span>
          <h2>推荐岗位</h2>
        </div>
        <span class="count-tag">
          {{ store.hasRecommendations ? `已筛选 ${store.recommendations.length} 个高匹配方向` : isProcessing ? 'AI 实时评估中…' : '热门高薪方向预览' }}
        </span>
      </header>

      <!-- Always-Rich Recommended Career Cards (real recommendations OR clickable preview cards) -->
      <div ref="listEl" class="career-list" :class="{ scanning: isProcessing }" role="radiogroup" aria-label="选择投递方向">
        <button
          v-for="item in displayCareers"
          :key="item.id"
          type="button"
          role="radio"
          class="career-card"
          :aria-checked="item.id === activeDisplayId"
          :class="{ selected: item.id === activeDisplayId }"
          :disabled="isProcessing"
          @click="onSelectCareer(item)"
        >
          <div class="card-top">
            <div class="title-line">
              <strong>{{ item.title }}</strong>
              <span v-if="item.recommended" class="rec-tag">AI 优先</span>
            </div>
            <span class="check-circle" aria-hidden="true">
              <i v-if="item.id === activeDisplayId" class="mdi mdi-check" />
            </span>
          </div>

          <div class="meta-line">
            <span class="salary-chip"><i class="mdi mdi-cash-multiple" aria-hidden="true" />{{ item.salary }}</span>
            <span class="sep" aria-hidden="true">|</span>
            <span><i class="mdi mdi-school-outline" aria-hidden="true" />{{ item.education }}</span>
            <span class="sep" aria-hidden="true">|</span>
            <span><i class="mdi mdi-clock-outline" aria-hidden="true" />{{ item.experience }}</span>
            <span class="sep" aria-hidden="true">|</span>
            <span><i class="mdi mdi-map-marker-outline" aria-hidden="true" />{{ item.city }}</span>
          </div>
          <div class="match-bar-track" aria-hidden="true">
            <span class="match-bar-fill" :style="{ width: `${item.matchScore}%` }" />
          </div>
        </button>
      </div>

      <!-- Inline Authorization Confirmation Popover (one-step scope confirm before launching) -->
      <Transition name="confirm-slide">
        <div v-if="confirmOpen && store.activeCareer" class="auth-confirm-card" role="region" aria-label="投递授权确认">
          <div class="auth-head">
            <strong>确认简历版本与投递范围</strong>
            <button type="button" class="close-mini" aria-label="收起确认" @click="confirmOpen = false">
              <i class="mdi mdi-close" />
            </button>
          </div>
          <p class="auth-summary">
            将使用「{{ store.activeCareer.title }}」专属简历，向以下已勾选平台发起智能匹配与自动投递：
          </p>
          <div class="platform-checks">
            <label
              v-for="platform in selectablePlatforms"
              :key="platform.id"
              class="platform-toggle"
              :class="{ checked: platform.enabled }"
            >
              <input
                type="checkbox"
                :checked="platform.enabled"
                @change="store.togglePlatform(platform.id)"
              />
              <span>{{ platform.name }}</span>
            </label>
          </div>
          <div class="auth-actions">
            <button type="button" class="link-btn" @click="$emit('inspectResume')">查看简历与话术</button>
            <button type="button" class="confirm-launch-btn" @click="confirmAndLaunch">
              <i class="mdi mdi-send" aria-hidden="true" />
              确认并启动投递
            </button>
          </div>
        </div>
      </Transition>

      <!-- Glossy 3D Emerald Pill CTA (ALWAYS vibrant & actionable) -->
      <div class="cta-wrap">
        <button
          type="button"
          class="start-cta"
          :class="{ ready: !isProcessing }"
          :disabled="isProcessing"
          @click="handlePrimaryClick"
        >
          <span class="cta-sheen" aria-hidden="true" />
          <i :class="isProcessing ? 'mdi mdi-loading mdi-spin' : 'mdi mdi-send'" aria-hidden="true" />
          <span>{{ ctaText }}</span>
        </button>
        <p class="mode-footnote">
          {{ store.hasRecommendations ? (store.mode === 'demo' ? '当前为演示事件流模式，可在右上角切换真实后端引擎' : '已连接真实后端引擎，确认范围后将启动任务') : '点击直接用当前选中方向启动，或拖入左侧简历解析舱' }}
        </p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import gsap from 'gsap';
import type { RecommendedCareer } from '@/api/careerStream';
import { useSpatialTilt } from '@/effects/useSpatialTilt';
import { useCareerWorkspaceStore } from '@/stores/careerWorkspace';

defineEmits<{ inspectResume: [] }>();

const store = useCareerWorkspaceStore();
const shellEl = ref<HTMLElement | null>(null);
const listEl = ref<HTMLElement | null>(null);

useSpatialTilt(shellEl, {
  baseRotateY: 0,
  maxTilt: 4.5,
  disabled: () => store.reducedMotion,
});
const confirmOpen = ref(false);
const previewSelectedId = ref('preview-fde');

const PREVIEW_CAREERS: RecommendedCareer[] = [
  { id: 'preview-fde', title: 'FDE 工程师', salary: '25–45K', education: '大专+', experience: '3–8年', city: '广州', recommended: true, matchScore: 96, tags: [] },
  { id: 'preview-ai', title: 'AI 应用工程师', salary: '22–40K', education: '大专+', experience: '3–8年', city: '广州', recommended: false, matchScore: 92, tags: [] },
  { id: 'preview-java', title: '高级 Java 开发', salary: '20–35K', education: '大专+', experience: '5年以上', city: '广州', recommended: false, matchScore: 88, tags: [] },
];

const isProcessing = computed(() => ['absorbing', 'parsing', 'optimizing', 'launching'].includes(store.phase));
const selectablePlatforms = computed(() => store.platforms.filter((item) => item.id !== 'more'));
const displayCareers = computed(() => (store.hasRecommendations ? store.recommendations : PREVIEW_CAREERS));
const activeDisplayId = computed(() => (store.hasRecommendations ? store.selectedCareerId : previewSelectedId.value));

const ctaText = computed(() => {
  if (store.phase === 'absorbing' || store.phase === 'parsing' || store.phase === 'optimizing') return 'AI 正在生成专属匹配…';
  if (store.phase === 'launching') return '正在启动空间引擎…';
  if (confirmOpen.value) return '请在上方确认投递范围';
  return '开始投递';
});

function onSelectCareer(item: RecommendedCareer) {
  if (store.hasRecommendations) {
    store.selectCareer(item.id);
  } else {
    previewSelectedId.value = item.id;
    store.quickForm.targetRole = item.title;
    store.quickForm.yearsExperience = item.experience;
    store.quickForm.city = item.city;
  }
}

function handlePrimaryClick() {
  if (isProcessing.value) return;
  // Zero-barrier start: if user clicks "开始投递" directly on preview state, kick off AI intake immediately!
  if (!store.hasRecommendations) {
    const chosen = PREVIEW_CAREERS.find((item) => item.id === previewSelectedId.value) ?? PREVIEW_CAREERS[0];
    if (chosen.id === 'preview-fde') {
      void store.submitSampleResume();
    } else {
      store.quickForm.targetRole = chosen.title;
      store.quickForm.yearsExperience = chosen.experience;
      store.quickForm.city = chosen.city;
      void store.submitQuickStart();
    }
    return;
  }
  if (!confirmOpen.value) {
    confirmOpen.value = true;
    return;
  }
  void confirmAndLaunch();
}

async function confirmAndLaunch() {
  confirmOpen.value = false;
  await store.launchDelivery();
}

watch(
  () => store.recommendations.length,
  async (len, prevLen) => {
    if (len > 0 && len !== prevLen) {
      confirmOpen.value = false;
      await nextTick();
      if (!listEl.value || store.reducedMotion) return;
      const cards = listEl.value.querySelectorAll('.career-card');
      gsap.fromTo(
        cards,
        { opacity: 0, y: 18, x: -10, scale: 0.96 },
        {
          opacity: 1,
          y: 0,
          x: 0,
          scale: 1,
          duration: 0.5,
          stagger: 0.15,
          ease: 'power3.out',
        },
      );
    }
  },
);
</script>

<style scoped lang="scss">
.recommendations-panel {
  min-width: 0;
  height: 100%;
  display: flex;
  align-items: center;
  perspective: 1200px;
}

.glass-shell {
  position: relative;
  overflow: hidden;
  width: 100%;
  min-height: 460px;
  padding: 20px 20px 18px;
  border-radius: 28px;
  border: 1.5px solid rgb(255 255 255 / 95%);
  background: linear-gradient(160deg, rgb(255 255 255 / 86%) 0%, rgb(238 249 246 / 76%) 100%);
  backdrop-filter: blur(26px) saturate(1.35);
  box-shadow:
    0 30px 60px rgb(16 42 48 / 11%),
    0 0 48px rgb(0 200 117 / 16%),
    inset 0 1.5px 0 rgb(255 255 255 / 100%);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
  transform-style: preserve-3d;
  will-change: transform;
}

.glass-glare {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  z-index: 2;
  opacity: var(--glare-opacity, 0);
  background: radial-gradient(
    360px circle at var(--glare-x, 50%) var(--glare-y, 20%),
    rgb(255 255 255 / 55%) 0%,
    rgb(216 247 233 / 22%) 36%,
    transparent 70%
  );
  transition: opacity 260ms ease;
}

.match-bar-track {
  height: 3px;
  width: 100%;
  border-radius: 999px;
  background: rgb(16 42 48 / 6%);
  overflow: hidden;
}

.match-bar-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #9cf5ce, #00c875);
  opacity: 0.55;
  transition: opacity 200ms ease, width 400ms ease;
}

.career-card.selected .match-bar-fill {
  opacity: 1;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.title-group {
  display: flex;
  align-items: center;
  gap: 9px;
}

.target-icon {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: linear-gradient(135deg, #d8f7e9, #b8f2d8);
  color: #009455;
  display: grid;
  place-items: center;
  font-size: 17px;
}

.panel-header h2 {
  margin: 0;
  color: #0d262c;
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.015em;
}

.count-tag {
  padding: 3px 10px;
  border-radius: 999px;
  background: rgb(255 255 255 / 88%);
  border: 1px solid rgb(16 42 48 / 7%);
  color: #426167;
  font-size: 11px;
  font-weight: 650;
}

.career-list {
  display: grid;
  gap: 10px;
}

.career-list.scanning .career-card {
  position: relative;
  overflow: hidden;
  opacity: 0.78;
}

.career-list.scanning .career-card::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(105deg, transparent 25%, rgb(0 224 130 / 16%) 50%, transparent 75%);
  animation: sweep-card 1.5s linear infinite;
}

.career-card {
  width: 100%;
  padding: 14px 15px;
  border-radius: 18px;
  border: 1.5px solid rgb(255 255 255 / 92%);
  background: rgb(255 255 255 / 82%);
  text-align: left;
  cursor: pointer;
  display: grid;
  gap: 8px;
  transition: border-color 180ms ease, background 180ms ease, box-shadow 180ms ease, transform 180ms ease;
}

.career-card:hover:not(:disabled) {
  background: rgb(255 255 255 / 96%);
  border-color: rgb(0 200 117 / 52%);
  transform: translateY(-1px);
}

.career-card.selected {
  border-color: #00c875;
  background: linear-gradient(135deg, rgb(255 255 255 / 98%) 0%, rgb(224 250 238 / 92%) 100%);
  box-shadow: 0 12px 26px rgb(0 200 117 / 18%), inset 0 0 0 1px rgb(0 200 117 / 16%);
}

.card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.title-line {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.title-line strong {
  color: #0d262c;
  font-size: 15.5px;
  font-weight: 750;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rec-tag {
  flex-shrink: 0;
  padding: 2px 7px;
  border-radius: 999px;
  background: #d8f7e9;
  color: #007d48;
  font-size: 10px;
  font-weight: 750;
}

.check-circle {
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  border-radius: 50%;
  border: 1.5px solid rgb(16 42 48 / 18%);
  display: grid;
  place-items: center;
  font-size: 14px;
  color: #ffffff;
  transition: background 180ms ease, border-color 180ms ease;
}

.career-card.selected .check-circle {
  border-color: #00b86b;
  background: linear-gradient(135deg, #00d27b, #008c50);
  box-shadow: 0 4px 10px rgb(0 140 80 / 28%);
}

.meta-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  color: #49646a;
  font-size: 12px;
  font-weight: 550;
}

.meta-line span {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.meta-line .salary-chip {
  color: #00844b;
  font-weight: 700;
}

.meta-line i {
  color: #6a868b;
  font-size: 13px;
}

.meta-line .salary-chip i {
  color: #00a862;
}

.meta-line .sep {
  color: rgb(16 42 48 / 18%);
}

.auth-confirm-card {
  padding: 13px 14px;
  border-radius: 16px;
  border: 1px solid rgb(0 200 117 / 44%);
  background: rgb(255 255 255 / 95%);
  box-shadow: 0 12px 28px rgb(0 140 80 / 14%);
  display: grid;
  gap: 10px;
}

.auth-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.auth-head strong {
  color: #0d262c;
  font-size: 13px;
}

.close-mini {
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 50%;
  background: rgb(16 42 48 / 6%);
  color: #466166;
  cursor: pointer;
  display: grid;
  place-items: center;
}

.auth-summary {
  margin: 0;
  color: #486469;
  font-size: 11.5px;
  line-height: 1.5;
}

.platform-checks {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.platform-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid rgb(16 42 48 / 12%);
  background: #f5f9f9;
  color: #445e64;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

.platform-toggle.checked {
  border-color: #00c875;
  background: #e3f9ef;
  color: #007744;
}

.platform-toggle input {
  accent-color: #00a862;
}

.auth-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.link-btn {
  border: 0;
  background: transparent;
  color: #008c50;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
  padding: 4px 2px;
}

.confirm-launch-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 16px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(135deg, #00d27b, #008c50);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 8px 18px rgb(0 140 80 / 28%);
}

.cta-wrap {
  display: grid;
  gap: 7px;
  margin-top: 2px;
}

.start-cta {
  position: relative;
  width: 100%;
  height: 54px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(180deg, #17e28b 0%, #00b467 48%, #008049 100%);
  color: #ffffff;
  font-size: 17px;
  font-weight: 800;
  letter-spacing: 0.03em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  cursor: pointer;
  overflow: hidden;
  box-shadow:
    0 18px 36px rgb(0 168 98 / 42%),
    0 4px 12px rgb(0 200 117 / 32%),
    inset 0 2px 2px rgb(255 255 255 / 46%),
    inset 0 -3px 6px rgb(0 78 44 / 34%);
  transition: transform 180ms ease, box-shadow 180ms ease, opacity 180ms ease;
}

.start-cta.ready {
  animation: cta-breathe 2.6s ease-in-out infinite;
}

.start-cta:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow:
    0 20px 40px rgb(0 160 92 / 48%),
    0 0 32px rgb(0 218 128 / 42%),
    inset 0 2px 2px rgb(255 255 255 / 48%);
}

.start-cta:disabled {
  cursor: wait;
  opacity: 0.72;
  animation: none;
}

.cta-sheen {
  position: absolute;
  inset: 0;
  background: linear-gradient(110deg, transparent 22%, rgb(255 255 255 / 32%) 48%, transparent 72%);
  transform: translateX(-120%);
  animation: cta-glint 4.2s ease-in-out infinite;
}

@keyframes cta-glint {
  0%, 58% {
    transform: translateX(-130%);
  }
  84%, 100% {
    transform: translateX(130%);
  }
}

.mode-footnote {
  margin: 0;
  text-align: center;
  color: #5a767b;
  font-size: 11px;
}

.confirm-slide-enter-active,
.confirm-slide-leave-active {
  transition: opacity 200ms ease, transform 200ms ease;
}

.confirm-slide-enter-from,
.confirm-slide-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@keyframes cta-breathe {
  0%, 100% {
    box-shadow: 0 18px 36px rgb(0 168 98 / 40%), 0 0 0 0 rgb(0 200 117 / 30%), inset 0 2px 2px rgb(255 255 255 / 44%);
  }
  50% {
    box-shadow: 0 20px 42px rgb(0 168 98 / 50%), 0 0 0 11px rgb(0 200 117 / 0%), inset 0 2px 2px rgb(255 255 255 / 48%);
  }
}

@keyframes sweep-card {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(100%);
  }
}
</style>
