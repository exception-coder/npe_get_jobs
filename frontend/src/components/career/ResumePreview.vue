<template>
  <section class="resume-preview-zone" aria-label="AI 优化后的简历">
    <!-- Parsing / Optimizing Placeholder Silhouette -->
    <div v-if="!version" class="preview-placeholder" :class="{ converging: isOptimizing }">
      <div class="energy-core">
        <span class="core-ring" />
        <i :class="isOptimizing ? 'mdi mdi-creation' : 'mdi mdi-file-document-outline'" aria-hidden="true" />
      </div>
      <strong>{{ isOptimizing ? 'AI 正在重塑简历…' : '等待简历吸收' }}</strong>
      <p>{{ isOptimizing ? `数据粒子汇聚中 · ${store.optimizationProgress}%` : '上传简历或输入目标岗位与年限，AI 将自动生成定制求职版' }}</p>
    </div>

    <!-- Formed Liquid-Glass Double-Frame Optimized Resume Card (3D Perspective + Floating Sparkles) -->
    <div v-else class="resume-3d-frame">
      <span class="sparkle sp-1" aria-hidden="true">✦</span>
      <span class="sparkle sp-2" aria-hidden="true">✦</span>
      <article
        ref="cardEl"
        class="resume-glass-card"
        tabindex="0"
        role="button"
        aria-label="查看并微调 AI 优化后的简历"
        @click="$emit('inspect')"
        @keydown.enter.prevent="$emit('inspect')"
        @keydown.space.prevent="$emit('inspect')"
      >
        <!-- Emerald sparkle corner fold matching screenshot -->
        <span class="corner-ribbon" aria-hidden="true">
          <i class="mdi mdi-star-four-points" />
        </span>

        <!-- Flash burst overlay on formation -->
        <span ref="flashEl" class="burst-flash" aria-hidden="true" />

        <div class="optimized-badge">
          <span class="badge-dot"><i class="mdi mdi-check" aria-hidden="true" /></span>
          <span>{{ version.badge }}</span>
          <span class="score-pill">{{ version.matchScore }}%</span>
        </div>

        <header class="doc-title-row">
          <span class="doc-icon" aria-hidden="true">
            <i class="mdi mdi-file-document-edit-outline" />
          </span>
          <div class="doc-title-text">
            <h3>{{ version.documentTitle }}</h3>
            <small>{{ version.headline }}</small>
          </div>
        </header>

        <div class="resume-skeleton">
          <div class="profile-row">
            <span class="avatar-silhouette" aria-hidden="true">
              <i class="mdi mdi-account" />
            </span>
            <div class="profile-meta">
              <strong>{{ version.candidateName }}</strong>
              <span>{{ version.yearsLabel }} · {{ version.educationLabel }} · {{ version.cityLabel }}</span>
              <span class="skeleton-bars" aria-hidden="true"><i class="w-80" /><i class="w-55" /></span>
            </div>
          </div>

          <ul class="highlight-list">
            <li v-for="(item, idx) in version.highlights.slice(0, 3)" :key="idx">
              <span class="bullet" aria-hidden="true" />
              <span>{{ item }}</span>
            </li>
          </ul>

          <div class="skill-chips">
            <span v-for="skill in version.skills.slice(0, 3)" :key="skill">{{ skill }}</span>
          </div>
        </div>

        <footer class="card-foot">
          <span>查看详情或微调话术</span>
          <i class="mdi mdi-arrow-top-right" aria-hidden="true" />
        </footer>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import gsap from 'gsap';
import { useCareerWorkspaceStore } from '@/stores/careerWorkspace';

defineEmits<{ inspect: [] }>();

const store = useCareerWorkspaceStore();
const cardEl = ref<HTMLElement | null>(null);
const flashEl = ref<HTMLElement | null>(null);

const version = computed(() => store.activeResumeVersion);
const isOptimizing = computed(() => ['absorbing', 'parsing', 'optimizing'].includes(store.phase));

async function animateFormation() {
  await nextTick();
  if (!cardEl.value || store.reducedMotion) return;
  const tl = gsap.timeline();
  tl.fromTo(
    cardEl.value,
    { opacity: 0, scale: 0.84, x: -28, rotateY: -12, filter: 'blur(8px)' },
    { opacity: 1, scale: 1, x: 0, rotateY: 0, filter: 'blur(0px)', duration: 1.15, ease: 'power3.out' },
  );
  if (flashEl.value) {
    tl.fromTo(
      flashEl.value,
      { opacity: 0.9, scale: 0.55 },
      { opacity: 0, scale: 1.45, duration: 0.85, ease: 'power2.out' },
      0.08,
    );
  }
}

async function animateTrackSwitch() {
  await nextTick();
  if (!cardEl.value || store.reducedMotion) return;
  gsap.fromTo(
    cardEl.value,
    { scale: 0.97, opacity: 0.72 },
    { scale: 1, opacity: 1, duration: 0.32, ease: 'power2.out' },
  );
}

watch(
  () => store.hasResumeReady,
  (ready, prev) => {
    if (ready && !prev) void animateFormation();
  },
  { immediate: true },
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
  perspective: 1100px;
}

.preview-placeholder {
  width: 100%;
  min-height: 360px;
  padding: 28px 20px;
  border-radius: 26px;
  border: 1px dashed rgb(0 200 117 / 32%);
  background: rgb(255 255 255 / 36%);
  backdrop-filter: blur(14px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  text-align: center;
  color: #4b676c;
  transition: border-color 280ms ease, background 280ms ease, box-shadow 280ms ease;
}

.preview-placeholder.converging {
  border-style: solid;
  border-color: rgb(0 200 117 / 58%);
  background: rgb(255 255 255 / 56%);
  box-shadow: 0 0 36px rgb(0 200 117 / 18%);
}

.energy-core {
  position: relative;
  width: 60px;
  height: 60px;
  border-radius: 50%;
  background: linear-gradient(135deg, rgb(216 247 233 / 92%), rgb(255 255 255 / 85%));
  display: grid;
  place-items: center;
  color: #00a862;
  font-size: 26px;
}

.preview-placeholder.converging .core-ring {
  position: absolute;
  inset: -6px;
  border-radius: 50%;
  border: 2px solid rgb(0 200 117 / 45%);
  animation: pulse-ring 1.4s ease-out infinite;
}

.preview-placeholder strong {
  color: #102a30;
  font-size: 15px;
}

.preview-placeholder p {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  max-width: 210px;
}

.resume-3d-frame {
  position: relative;
  width: 100%;
  padding: 10px;
  border-radius: 32px;
  border: 1.5px solid rgb(255 255 255 / 78%);
  background: linear-gradient(145deg, rgb(216 247 233 / 56%) 0%, rgb(255 255 255 / 38%) 55%, rgb(216 247 233 / 64%) 100%);
  box-shadow:
    0 28px 60px rgb(0 200 117 / 18%),
    0 0 48px rgb(0 200 117 / 20%),
    inset 0 1px 0 rgb(255 255 255 / 92%);
  transform: rotateY(8.5deg) rotateZ(-0.6deg);
  transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 280ms ease;
}

.resume-3d-frame:hover,
.resume-3d-frame:focus-within {
  transform: rotateY(2deg) rotateZ(0deg) translateY(-4px);
  box-shadow:
    0 34px 66px rgb(0 200 117 / 24%),
    0 0 54px rgb(0 200 117 / 28%),
    inset 0 1px 0 rgb(255 255 255 / 96%);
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
  min-height: 448px;
  padding: 20px 18px 16px;
  border-radius: 24px;
  border: 1.5px solid rgb(255 255 255 / 95%);
  background: linear-gradient(155deg, rgb(255 255 255 / 92%) 0%, rgb(238 251 245 / 86%) 100%);
  backdrop-filter: blur(22px);
  box-shadow:
    0 16px 34px rgb(16 42 48 / 8%),
    inset 0 1px 0 rgb(255 255 255 / 98%);
  cursor: pointer;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 13px;
  transition: border-color 220ms ease;
}

.resume-glass-card:hover,
.resume-glass-card:focus-visible {
  border-color: rgb(0 200 117 / 65%);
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
  width: 68px;
}

.skeleton-bars .w-55 {
  width: 42px;
}

@keyframes twinkle {
  0%, 100% {
    opacity: 0.65;
    transform: scale(0.92);
  }
  50% {
    opacity: 1;
    transform: scale(1.18);
  }
}

.corner-ribbon {
  position: absolute;
  top: 0;
  right: 0;
  width: 56px;
  height: 56px;
  background: linear-gradient(135deg, #16d984 0%, #009c5a 100%);
  clip-path: polygon(0 0, 100% 0, 100% 100%);
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  padding: 7px 7px 0 0;
  color: #ffffff;
  font-size: 15px;
  box-shadow: -4px 4px 16px rgb(0 140 80 / 22%);
}

.burst-flash {
  position: absolute;
  inset: -10%;
  border-radius: 50%;
  background: radial-gradient(circle, rgb(180 255 224 / 95%) 0%, rgb(0 200 117 / 45%) 40%, transparent 72%);
  pointer-events: none;
  opacity: 0;
}

.optimized-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  align-self: flex-start;
  padding: 5px 11px 5px 6px;
  border-radius: 999px;
  background: rgb(255 255 255 / 88%);
  border: 1px solid rgb(0 200 117 / 22%);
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
  font-weight: 700;
}

.doc-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.doc-icon {
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border-radius: 10px;
  background: linear-gradient(135deg, #00c875, #008c50);
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 18px;
  box-shadow: 0 6px 14px rgb(0 140 80 / 22%);
}

.doc-title-text {
  min-width: 0;
}

.doc-title-text h3 {
  margin: 0;
  color: #102a30;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.doc-title-text small {
  display: block;
  margin-top: 2px;
  color: #4f6a6f;
  font-size: 11px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.resume-skeleton {
  display: grid;
  gap: 12px;
}

.profile-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 14px;
  background: rgb(255 255 255 / 66%);
  border: 1px solid rgb(255 255 255 / 85%);
}

.avatar-silhouette {
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  border-radius: 50%;
  background: linear-gradient(145deg, #d7e5e6, #c2d4d6);
  color: #5f7a80;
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
  color: #102a30;
  font-size: 13px;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-meta span {
  color: #5a7479;
  font-size: 11px;
}

.resume-summary {
  margin: 0;
  color: #2f494f;
  font-size: 12px;
  line-height: 1.55;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.highlight-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 7px;
}

.highlight-list li {
  display: grid;
  grid-template-columns: 7px 1fr;
  align-items: start;
  gap: 8px;
  color: #324f55;
  font-size: 11.5px;
  line-height: 1.48;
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
  padding: 3px 9px;
  border-radius: 999px;
  background: rgb(216 247 233 / 72%);
  color: #007443;
  font-size: 11px;
  font-weight: 600;
}

.card-foot {
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid rgb(16 42 48 / 7%);
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #008c50;
  font-size: 12px;
  font-weight: 600;
}

@keyframes pulse-ring {
  0% {
    transform: scale(0.92);
    opacity: 0.9;
  }
  100% {
    transform: scale(1.38);
    opacity: 0;
  }
}
</style>
