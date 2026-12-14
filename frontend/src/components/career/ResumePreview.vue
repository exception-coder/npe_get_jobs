<template>
  <section class="resume-preview-zone" aria-label="AI 优化后的简历">
    <!-- Unified Double-Glass 3D Frame (with interactive specular tilt & luminous rim) -->
    <div ref="frameEl" class="resume-3d-frame" :class="{ scanning: isOptimizing, sample: isSamplePreview }">
      <span class="sparkle sp-1" aria-hidden="true">✦</span>
      <span class="sparkle sp-2" aria-hidden="true">✦</span>
      <span class="sparkle sp-3" aria-hidden="true">✧</span>

      <article
        ref="cardEl"
        class="resume-glass-card"
        tabindex="0"
        role="button"
        :aria-label="version ? '查看并微调 AI 优化后的简历' : '立即生成我的专属 AI 简历'"
        @click="onCardClick"
        @keydown.enter.prevent="onCardClick"
        @keydown.space.prevent="onCardClick"
      >
        <!-- Pointer-tracked liquid-glass specular glare -->
        <span class="glass-glare" aria-hidden="true" />
        <!-- Emerald sparkle corner fold matching reference -->
        <span class="corner-ribbon" aria-hidden="true">
          <i class="mdi mdi-star-four-points" />
        </span>

        <!-- Diagonal holographic prism light-curtain sweep on completion (zero oval distortion) -->
        <span ref="sweepEl" class="prism-sweep" aria-hidden="true" />

        <!-- Laser scan sweep during AI parsing/optimizing -->
        <span v-if="isOptimizing" class="card-scan-beam" aria-hidden="true" />

        <div class="optimized-badge" :class="{ scanning: isOptimizing }">
          <span class="badge-dot">
            <i :class="isOptimizing ? 'mdi mdi-loading mdi-spin' : 'mdi mdi-check'" aria-hidden="true" />
          </span>
          <span>{{ badgeTitle }}</span>
          <span class="match-ring" :aria-label="`匹配度 ${displayVersion.matchScore}%`">
            <svg viewBox="0 0 28 28" aria-hidden="true">
              <circle class="ring-bg" cx="14" cy="14" r="11" />
              <circle
                class="ring-val"
                cx="14"
                cy="14"
                r="11"
                :stroke-dasharray="69.1"
                :stroke-dashoffset="69.1 * (1 - displayVersion.matchScore / 100)"
              />
            </svg>
            <b>{{ displayVersion.matchScore }}</b>
          </span>
        </div>

        <header class="doc-title-row">
          <span class="doc-icon" aria-hidden="true">
            <i class="mdi mdi-file-document-edit-outline" />
          </span>
          <div class="doc-title-text">
            <h3>{{ displayVersion.documentTitle }}</h3>
            <small>{{ displayVersion.headline }}</small>
          </div>
        </header>

        <!-- Live Optimization Telemetry during parsing/optimizing -->
        <div v-if="isOptimizing" class="optimizing-panel" role="status">
          <div class="opt-progress-bar">
            <div class="opt-fill" :style="{ width: `${Math.max(18, store.optimizationProgress)}%` }" />
          </div>
          <ul class="opt-steps">
            <li :class="{ done: store.optimizationProgress >= 18 }">
              <i :class="store.optimizationProgress >= 48 ? 'mdi mdi-check-circle' : 'mdi mdi-loading mdi-spin'" />
              <span>吸取履历核心经历与技术关键词</span>
            </li>
            <li :class="{ done: store.optimizationProgress >= 48 }">
              <i :class="store.optimizationProgress >= 84 ? 'mdi mdi-check-circle' : store.optimizationProgress >= 48 ? 'mdi mdi-loading mdi-spin' : 'mdi mdi-circle-outline'" />
              <span>针对目标岗位重塑成果量化表达</span>
            </li>
            <li :class="{ done: store.optimizationProgress >= 84 }">
              <i :class="store.optimizationProgress >= 84 ? 'mdi mdi-loading mdi-spin' : 'mdi mdi-circle-outline'" />
              <span>生成高回复率打招呼语与匹配策略</span>
            </li>
          </ul>
          <p class="opt-hint">{{ store.statusHint }}</p>
        </div>

        <!-- Crisp Airy Resume Card Body (real version OR rich preview on first visit) -->
        <div v-else class="resume-skeleton">
          <div class="profile-row">
            <span class="avatar-silhouette" aria-hidden="true">
              <i class="mdi mdi-account" />
            </span>
            <div class="profile-meta">
              <strong>{{ displayVersion.candidateName }}</strong>
              <span>{{ displayVersion.yearsLabel }} · {{ displayVersion.educationLabel }} · {{ displayVersion.cityLabel }}</span>
              <span class="skeleton-bars" aria-hidden="true"><i class="w-80" /><i class="w-55" /></span>
            </div>
          </div>

          <ul class="highlight-list">
            <li v-for="(item, idx) in displayVersion.highlights.slice(0, 3)" :key="idx">
              <span class="bullet" aria-hidden="true" />
              <span>{{ item }}</span>
            </li>
          </ul>

          <div class="skill-chips">
            <span v-for="skill in displayVersion.skills.slice(0, 3)" :key="skill">{{ skill }}</span>
          </div>
        </div>

        <footer class="card-foot">
          <span>{{ version ? '点击查看详情或微调话术' : '示例预览 · 点击立即生成你的版本' }}</span>
          <i class="mdi mdi-arrow-top-right" aria-hidden="true" />
        </footer>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import gsap from 'gsap';
import type { TailoredResumeVersion } from '@/api/careerStream';
import { useSpatialTilt } from '@/effects/useSpatialTilt';
import { useCareerWorkspaceStore } from '@/stores/careerWorkspace';

const emit = defineEmits<{ inspect: [] }>();

const store = useCareerWorkspaceStore();
const frameEl = ref<HTMLElement | null>(null);
const cardEl = ref<HTMLElement | null>(null);
const sweepEl = ref<HTMLElement | null>(null);

useSpatialTilt(frameEl, {
  baseRotateY: 8.5,
  baseRotateZ: -0.5,
  maxTilt: 6,
  disabled: () => store.reducedMotion,
});

const PREVIEW_RESUME: TailoredResumeVersion = {
  careerId: 'preview-fde',
  badge: 'AI 简历示例',
  documentTitle: 'AI 简历 (求职版)',
  candidateName: '智能简历重塑预览',
  headline: 'FDE 工程师 · 3–8年 · 广州',
  yearsLabel: '3–8年',
  educationLabel: '大专+',
  cityLabel: '广州',
  matchScore: 96,
  summary: '自动提取核心项目指标，按目标岗位重排亮点并生成专属打招呼话术。',
  skills: ['AI 工程交付', 'LLM Agent 落地', '系统架构设计'],
  highlights: [
    '自动提炼业务交付成果与技术决策亮点，直击首屏筛选重点',
    '根据不同目标方向动态切换专属版本，无需人工反复改稿',
    '智能补齐高回复率行业关键词，兼容各大招聘平台筛选机制',
  ],
  greetingDraft: '',
};

const version = computed(() => store.activeResumeVersion);
const isOptimizing = computed(() => ['absorbing', 'parsing', 'optimizing'].includes(store.phase));
const isSamplePreview = computed(() => !version.value && !isOptimizing.value);
const displayVersion = computed(() => version.value ?? PREVIEW_RESUME);

const badgeTitle = computed(() => {
  if (isOptimizing.value) return `粒子重塑 ${store.optimizationProgress}%`;
  return version.value ? version.value.badge : 'AI 优化预览';
});

function onCardClick() {
  if (version.value) {
    emit('inspect');
  } else if (!isOptimizing.value) {
    void store.submitSampleResume();
  }
}

async function animateFormation() {
  await nextTick();
  if (!cardEl.value || store.reducedMotion) return;

  const tl = gsap.timeline();

  // Gentle crystalline float-settle on the whole double-glass frame
  if (frameEl.value) {
    tl.fromTo(
      frameEl.value,
      { boxShadow: '0 32px 72px rgba(0, 224, 130, 0.46), 0 0 80px rgba(82, 255, 184, 0.52)' },
      {
        boxShadow: '0 32px 68px rgba(0, 180, 105, 0.20), 0 0 56px rgba(0, 200, 117, 0.24)',
        duration: 1.25,
        ease: 'power2.out',
      },
      0,
    );
  }

  // Silky diagonal holographic prism veil sweeping across the glass resume card
  if (sweepEl.value) {
    tl.fromTo(
      sweepEl.value,
      { xPercent: -135, opacity: 0.95 },
      { xPercent: 145, opacity: 0, duration: 1.05, ease: 'power2.inOut' },
      0.04,
    );
  }

  // Crisp staggered crystallization of the newly forged highlights & skill chips
  const revealItems = cardEl.value.querySelectorAll('.profile-row, .highlight-list li, .skill-chips span');
  if (revealItems.length) {
    tl.fromTo(
      revealItems,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.48, stagger: 0.055, ease: 'power3.out', clearProps: 'transform,opacity' },
      0.12,
    );
  }

  // Twinkling cascade on the 3 floating diamond sparkles
  const sparkles = frameEl.value?.querySelectorAll('.sparkle');
  if (sparkles?.length) {
    tl.fromTo(
      sparkles,
      { scale: 0.3, opacity: 0 },
      { scale: 1.35, opacity: 1, duration: 0.35, stagger: 0.08, ease: 'back.out(2.2)', yoyo: true, repeat: 1 },
      0.06,
    );
  }
}

async function animateTrackSwitch() {
  await nextTick();
  if (!cardEl.value || store.reducedMotion) return;
  gsap.fromTo(
    cardEl.value,
    { scale: 0.97, opacity: 0.78 },
    { scale: 1, opacity: 1, duration: 0.3, ease: 'power2.out' },
  );
}

watch(
  () => store.hasResumeReady,
  (ready, prev) => {
    if (ready && !prev) void animateFormation();
  },
);

watch(
  () => store.selectedCareerId,
  (nextId, prevId) => {
    if (nextId && prevId && nextId !== prevId) void animateTrackSwitch();
  },
);
</script>

<style scoped lang="scss">
.resume-preview-zone {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  height: 100%;
  perspective: 1200px;
}

.resume-3d-frame {
  position: relative;
  width: 100%;
  padding: 10px;
  border-radius: 32px;
  border: 1.5px solid rgb(255 255 255 / 88%);
  background: linear-gradient(145deg, rgb(206 248 228 / 66%) 0%, rgb(255 255 255 / 46%) 55%, rgb(206 248 228 / 72%) 100%);
  box-shadow:
    0 32px 68px rgb(0 180 105 / 20%),
    0 0 56px rgb(0 200 117 / 24%),
    inset 0 1.5px 0 rgb(255 255 255 / 98%);
  transform: rotateY(8.5deg) rotateZ(-0.5deg);
  transform-style: preserve-3d;
  will-change: transform;
  transition: box-shadow 280ms ease;
}

.glass-glare {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  z-index: 3;
  opacity: var(--glare-opacity, 0);
  background: radial-gradient(
    320px circle at var(--glare-x, 50%) var(--glare-y, 20%),
    rgb(255 255 255 / 62%) 0%,
    rgb(216 247 233 / 24%) 35%,
    transparent 70%
  );
  transition: opacity 260ms ease;
}

.sparkle.sp-3 {
  bottom: 18px;
  left: -10px;
  font-size: 14px;
  animation-delay: 1.9s;
}

.match-ring {
  position: relative;
  width: 26px;
  height: 26px;
  display: grid;
  place-items: center;
}

.match-ring svg {
  position: absolute;
  inset: 0;
  transform: rotate(-90deg);
}

.match-ring circle {
  fill: none;
  stroke-width: 2.6;
}

.match-ring .ring-bg {
  stroke: rgb(0 200 117 / 20%);
}

.match-ring .ring-val {
  stroke: #00b86b;
  stroke-linecap: round;
  transition: stroke-dashoffset 520ms cubic-bezier(0.22, 1, 0.36, 1);
}

.match-ring b {
  color: #007d48;
  font-size: 9px;
  font-weight: 800;
}

.resume-3d-frame.scanning {
  box-shadow:
    0 32px 68px rgb(0 200 117 / 28%),
    0 0 64px rgb(0 218 128 / 34%),
    inset 0 1.5px 0 rgb(255 255 255 / 98%);
}

.resume-3d-frame:hover,
.resume-3d-frame:focus-within {
  transform: rotateY(2deg) rotateZ(0deg) translateY(-4px);
  box-shadow:
    0 36px 70px rgb(0 180 105 / 24%),
    0 0 58px rgb(0 200 117 / 30%),
    inset 0 1.5px 0 rgb(255 255 255 / 98%);
}

.sparkle {
  position: absolute;
  z-index: 4;
  color: #ffffff;
  text-shadow: 0 0 12px #00e887, 0 0 22px #ffffff;
  pointer-events: none;
  animation: twinkle 2.8s ease-in-out infinite;
}

.sparkle.sp-1 {
  top: -10px;
  left: 34%;
  font-size: 18px;
}

.sparkle.sp-2 {
  top: 22px;
  right: -8px;
  font-size: 13px;
  animation-delay: 1.1s;
}

.resume-glass-card {
  position: relative;
  width: 100%;
  min-height: 440px;
  padding: 20px 18px 16px;
  border-radius: 24px;
  border: 1.5px solid rgb(255 255 255 / 96%);
  background: linear-gradient(155deg, rgb(255 255 255 / 93%) 0%, rgb(236 251 245 / 88%) 100%);
  backdrop-filter: blur(24px) saturate(1.3);
  box-shadow:
    0 18px 36px rgb(16 42 48 / 9%),
    inset 0 1px 0 rgb(255 255 255 / 100%);
  cursor: pointer;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 13px;
}

.corner-ribbon {
  position: absolute;
  top: 0;
  right: 0;
  width: 56px;
  height: 56px;
  background: linear-gradient(135deg, #16df88 0%, #009c5a 100%);
  clip-path: polygon(0 0, 100% 0, 100% 100%);
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  padding: 7px 7px 0 0;
  color: #ffffff;
  font-size: 15px;
  box-shadow: -4px 4px 16px rgb(0 140 80 / 24%);
}

.prism-sweep {
  position: absolute;
  inset: -12% -28%;
  z-index: 4;
  pointer-events: none;
  opacity: 0;
  transform: translateX(-135%) skewX(-22deg);
  background: linear-gradient(
    105deg,
    transparent 20%,
    rgb(112 255 198 / 28%) 38%,
    rgb(255 255 255 / 92%) 50%,
    rgb(0 218 128 / 38%) 62%,
    transparent 80%
  );
  filter: blur(2px);
}

.card-scan-beam {
  position: absolute;
  left: 0;
  right: 0;
  height: 64px;
  background: linear-gradient(180deg, transparent, rgb(0 218 128 / 22%), rgb(196 255 232 / 55%), rgb(0 218 128 / 18%), transparent);
  pointer-events: none;
  animation: card-scan 1.9s ease-in-out infinite;
}

.optimized-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  align-self: flex-start;
  padding: 5px 11px 5px 6px;
  border-radius: 999px;
  background: rgb(255 255 255 / 92%);
  border: 1px solid rgb(0 200 117 / 24%);
  color: #102a30;
  font-size: 12px;
  font-weight: 700;
}

.badge-dot {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #00b86b;
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 13px;
}

.score-pill {
  padding: 2px 7px;
  border-radius: 999px;
  background: #d8f7e9;
  color: #007d48;
  font-size: 11px;
  font-weight: 750;
}

.doc-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.doc-icon {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 11px;
  background: linear-gradient(135deg, #00d27b, #008c50);
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 19px;
  box-shadow: 0 6px 14px rgb(0 140 80 / 24%);
}

.doc-title-text {
  min-width: 0;
}

.doc-title-text h3 {
  margin: 0;
  color: #0d262c;
  font-size: 16.5px;
  font-weight: 750;
  letter-spacing: -0.01em;
}

.doc-title-text small {
  display: block;
  margin-top: 2px;
  color: #4b686e;
  font-size: 11.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.optimizing-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 14px;
  padding: 10px 4px;
}

.opt-progress-bar {
  height: 8px;
  border-radius: 999px;
  background: rgb(16 42 48 / 9%);
  overflow: hidden;
}

.opt-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #16df88, #00a862);
  transition: width 320ms ease;
}

.opt-steps {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 10px;
}

.opt-steps li {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #5b777c;
  font-size: 12px;
  font-weight: 600;
}

.opt-steps li.done {
  color: #0d262c;
}

.opt-steps i {
  color: #00b86b;
  font-size: 15px;
}

.opt-hint {
  margin: 4px 0 0;
  color: #00824b;
  font-size: 11.5px;
  font-weight: 600;
}

.resume-skeleton {
  display: grid;
  gap: 12px;
}

.profile-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 12px;
  border-radius: 15px;
  background: rgb(255 255 255 / 78%);
  border: 1px solid rgb(255 255 255 / 92%);
}

.avatar-silhouette {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: 50%;
  background: linear-gradient(145deg, #d5e5e7, #bdd2d5);
  color: #5b777d;
  display: grid;
  place-items: center;
  font-size: 22px;
}

.profile-meta {
  min-width: 0;
  display: grid;
  gap: 2px;
}

.profile-meta strong {
  color: #0d262c;
  font-size: 13px;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-meta span {
  color: #587479;
  font-size: 11px;
}

.skeleton-bars {
  display: flex;
  gap: 5px;
  margin-top: 4px;
}

.skeleton-bars i {
  display: block;
  height: 5px;
  border-radius: 999px;
  background: rgb(16 42 48 / 12%);
}

.skeleton-bars .w-80 {
  width: 72px;
}

.skeleton-bars .w-55 {
  width: 44px;
}

.highlight-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 8px;
}

.highlight-list li {
  display: grid;
  grid-template-columns: 7px 1fr;
  align-items: start;
  gap: 8px;
  color: #2f4b51;
  font-size: 11.5px;
  line-height: 1.5;
}

.bullet {
  width: 7px;
  height: 7px;
  margin-top: 5px;
  border-radius: 50%;
  background: #00c875;
  box-shadow: 0 0 8px rgb(0 200 117 / 45%);
}

.skill-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.skill-chips span {
  padding: 4px 10px;
  border-radius: 999px;
  background: rgb(216 247 233 / 82%);
  color: #007443;
  font-size: 11px;
  font-weight: 650;
}

.card-foot {
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid rgb(16 42 48 / 8%);
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #00854c;
  font-size: 12px;
  font-weight: 650;
}

@keyframes twinkle {
  0%, 100% {
    opacity: 0.65;
    transform: scale(0.92);
  }
  50% {
    opacity: 1;
    transform: scale(1.2);
  }
}

@keyframes card-scan {
  0%, 100% {
    top: -12%;
  }
  50% {
    top: 86%;
  }
}
</style>
