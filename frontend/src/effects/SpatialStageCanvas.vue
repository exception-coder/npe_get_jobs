<template>
  <div class="spatial-stage" aria-hidden="true">
    <div class="spatial-backdrop">
      <div class="arc arc-left" />
      <div class="arc arc-right" />
      <div class="ambient-glow glow-chamber" :class="{ intense: isScanning }" />
      <div class="ambient-glow glow-center" :class="{ intense: isReadyOrRunning }" />
      <!-- Luminous emerald wave ribbon connecting chamber to center cards -->
      <svg class="energy-ribbon-svg" :class="{ active: isScanning || isReadyOrRunning }" viewBox="0 0 1440 520" fill="none" preserveAspectRatio="none">
        <defs>
          <linearGradient id="ribbon-flow" x1="12%" y1="50%" x2="88%" y2="50%">
            <stop offset="0%" stop-color="#00C875" stop-opacity="0" />
            <stop offset="22%" stop-color="#00D980" stop-opacity="0.62" />
            <stop offset="50%" stop-color="#6AF5BC" stop-opacity="0.52" />
            <stop offset="78%" stop-color="#00C875" stop-opacity="0.34" />
            <stop offset="100%" stop-color="#00C875" stop-opacity="0" />
          </linearGradient>
        </defs>
        <path class="ribbon-strand s1" d="M180 285 C 360 175, 510 380, 740 250 C 960 130, 1100 320, 1280 240" stroke="url(#ribbon-flow)" stroke-width="3.5" />
        <path class="ribbon-strand s2" d="M190 255 C 380 365, 530 165, 760 275 C 980 375, 1120 190, 1270 268" stroke="url(#ribbon-flow)" stroke-width="2.2" />
        <path class="ribbon-strand s3" d="M210 270 C 410 230, 560 325, 750 260 C 940 200, 1080 285, 1260 254" stroke="url(#ribbon-flow)" stroke-width="1.4" />
      </svg>
      <div class="floor-plane">
        <div class="floor-ring floor-ring-outer" />
        <div class="floor-ring floor-ring-inner" />
      </div>
    </div>
    <div ref="canvasHost" class="webgl-layer" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useCareerWorkspaceStore } from '@/stores/careerWorkspace';
import { SpatialVisualEngine } from './spatialEngine';

const store = useCareerWorkspaceStore();
const canvasHost = ref<HTMLElement | null>(null);
let engine: SpatialVisualEngine | null = null;

const isScanning = computed(() => ['absorbing', 'parsing', 'optimizing'].includes(store.phase));
const isReadyOrRunning = computed(() => ['ready', 'launching', 'delivering', 'completed'].includes(store.phase));

onMounted(() => {
  if (!canvasHost.value) return;
  engine = new SpatialVisualEngine(canvasHost.value, {
    phase: store.phase,
    scene: store.scene,
    tier: store.performanceTier,
    reducedMotion: store.reducedMotion,
  });
});

watch(
  () => [store.phase, store.scene, store.performanceTier, store.reducedMotion] as const,
  ([phase, scene, tier, reducedMotion]) => {
    engine?.syncState({ phase, scene, tier, reducedMotion });
  },
);

watch(
  () => store.effectSignal,
  (signal) => {
    if (signal.id > 0) engine?.trigger(signal.type, signal.platformId);
  },
);

onBeforeUnmount(() => {
  engine?.dispose();
  engine = null;
});
</script>

<style scoped lang="scss">
.spatial-stage {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  background:
    radial-gradient(circle at 22% 44%, rgb(216 247 233 / 72%) 0%, rgb(243 247 248 / 0%) 42%),
    radial-gradient(circle at 78% 34%, rgb(216 247 233 / 52%) 0%, rgb(243 247 248 / 0%) 38%),
    linear-gradient(180deg, #f3f7f8 0%, #e7f0f1 56%, #dce8e8 100%);
}

.spatial-backdrop {
  position: absolute;
  inset: 0;
}

.arc {
  position: absolute;
  border-radius: 50%;
  border: 1px solid rgb(255 255 255 / 72%);
  background: radial-gradient(circle at 50% 0%, rgb(255 255 255 / 55%), rgb(255 255 255 / 0%) 70%);
  filter: blur(0.5px);
}

.arc-left {
  top: -22%;
  left: -14%;
  width: 68vw;
  height: 68vw;
  opacity: 0.62;
}

.arc-right {
  top: -18%;
  right: -18%;
  width: 64vw;
  height: 64vw;
  opacity: 0.56;
}

.ambient-glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(56px);
  transition: opacity 480ms ease, transform 480ms ease;
}

.glow-chamber {
  top: 26%;
  left: 6%;
  width: 340px;
  height: 340px;
  background: radial-gradient(circle, rgb(0 200 117 / 24%) 0%, rgb(216 247 233 / 0%) 72%);
  opacity: 0.72;
}

.glow-chamber.intense {
  opacity: 1;
  transform: scale(1.12);
}

.glow-center {
  top: 22%;
  left: 44%;
  width: 480px;
  height: 420px;
  background: radial-gradient(circle, rgb(0 200 117 / 18%) 0%, rgb(216 247 233 / 0%) 70%);
  opacity: 0.5;
}

.glow-center.intense {
  opacity: 0.92;
  transform: scale(1.08);
}

.energy-ribbon-svg {
  position: absolute;
  top: 50%;
  left: 0;
  width: 100%;
  height: 520px;
  transform: translateY(-54%);
  opacity: 0.45;
  transition: opacity 420ms ease;
}

.energy-ribbon-svg.active {
  opacity: 0.92;
}

.ribbon-strand {
  stroke-dasharray: 18 10;
  animation: ribbon-drift 12s linear infinite;
}

.ribbon-strand.s2 {
  stroke-dasharray: 10 12;
  animation-duration: 16s;
  animation-direction: reverse;
}

.ribbon-strand.s3 {
  stroke-dasharray: 4 10;
  animation-duration: 9s;
}

@keyframes ribbon-drift {
  to {
    stroke-dashoffset: -280;
  }
}

.floor-plane {
  position: absolute;
  right: -8%;
  bottom: -110px;
  left: -8%;
  height: 280px;
  background: linear-gradient(180deg, rgb(255 255 255 / 0%) 0%, rgb(255 255 255 / 55%) 38%, rgb(220 232 232 / 78%) 100%);
}

.floor-ring {
  position: absolute;
  left: 50%;
  bottom: 92px;
  transform: translateX(-50%);
  border-radius: 50%;
  border: 1.5px solid rgb(255 255 255 / 88%);
  box-shadow: 0 0 28px rgb(0 200 117 / 14%), inset 0 0 22px rgb(255 255 255 / 72%);
}

.floor-ring-outer {
  width: min(1160px, 92vw);
  height: 120px;
}

.floor-ring-inner {
  width: min(820px, 70vw);
  height: 76px;
  bottom: 112px;
  border-color: rgb(216 247 233 / 95%);
}

.webgl-layer {
  position: absolute;
  inset: 0;
}

.webgl-layer :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}
</style>
