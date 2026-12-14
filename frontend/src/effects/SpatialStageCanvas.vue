<template>
  <div class="spatial-stage" aria-hidden="true">
    <!-- Studio Silver-White Architectural Space with Volumetric Light Shafts -->
    <div class="spatial-backdrop">
      <div class="light-shaft shaft-left" />
      <div class="light-shaft shaft-right" />
      <div class="studio-arch arch-1" />
      <div class="studio-arch arch-2" />
      <div class="studio-arch arch-3" />

      <div class="ambient-glow glow-chamber" :class="{ intense: isScanning }" />
      <div class="ambient-glow glow-center" :class="{ intense: isReadyOrRunning }" />
      <div class="ambient-glow glow-orbit" :class="{ intense: isReadyOrRunning }" />

      <!-- Grounded Glossy Reflective Studio Floor Plane -->
      <div class="floor-horizon">
        <div class="floor-surface" />
        <div class="floor-spotlight" />
        <div class="floor-ring floor-ring-outer" />
        <div class="floor-ring floor-ring-mid" />
        <div class="floor-ring floor-ring-inner" />
      </div>
    </div>

    <!-- Real Three.js Volumetric Silk Ribbon + Star Sparkles + Shockwaves -->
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

function onPointerMove(event: PointerEvent) {
  if (!engine || store.reducedMotion) return;
  const nx = (event.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
  const ny = (event.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
  engine.setPointer(nx, ny);
}

onMounted(() => {
  if (!canvasHost.value) return;
  engine = new SpatialVisualEngine(canvasHost.value, {
    phase: store.phase,
    scene: store.scene,
    tier: store.performanceTier,
    reducedMotion: store.reducedMotion,
  });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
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
  window.removeEventListener('pointermove', onPointerMove);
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
    radial-gradient(ellipse 46% 42% at 18% 54%, rgb(176 244 214 / 68%) 0%, rgb(243 247 248 / 0%) 72%),
    radial-gradient(ellipse 52% 46% at 50% 50%, rgb(206 248 230 / 56%) 0%, rgb(243 247 248 / 0%) 70%),
    radial-gradient(ellipse 40% 42% at 84% 46%, rgb(198 242 225 / 44%) 0%, rgb(243 247 248 / 0%) 68%),
    radial-gradient(ellipse 68% 36% at 50% 0%, rgb(255 255 255 / 92%) 0%, rgb(235 243 245 / 0%) 78%),
    linear-gradient(180deg, #eff5f7 0%, #e4eef1 52%, #d4e3e6 100%);
}

.spatial-backdrop {
  position: absolute;
  inset: 0;
}

.light-shaft {
  position: absolute;
  top: -18%;
  width: 34vw;
  height: 92vh;
  background: linear-gradient(180deg, rgb(255 255 255 / 72%) 0%, rgb(216 247 233 / 18%) 48%, transparent 100%);
  filter: blur(28px);
}

.shaft-left {
  left: 6%;
  transform: rotate(-16deg);
}

.shaft-right {
  right: 8%;
  transform: rotate(15deg);
  opacity: 0.75;
}

.studio-arch {
  position: absolute;
  border-radius: 50%;
  border: 1.5px solid rgb(255 255 255 / 82%);
  background: linear-gradient(155deg, rgb(255 255 255 / 64%) 0%, rgb(255 255 255 / 0%) 52%);
}

.arch-1 {
  top: -36%;
  left: -14%;
  width: 66vw;
  height: 66vw;
  opacity: 0.8;
}

.arch-2 {
  top: -30%;
  left: 17%;
  width: 68vw;
  height: 68vw;
  opacity: 0.6;
}

.arch-3 {
  top: -24%;
  right: -16%;
  width: 60vw;
  height: 60vw;
  opacity: 0.72;
}

.ambient-glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(66px);
  transition: opacity 480ms ease, transform 480ms ease;
}

.glow-chamber {
  top: 30%;
  left: 5%;
  width: 400px;
  height: 400px;
  background: radial-gradient(circle, rgb(0 208 122 / 36%) 0%, rgb(216 247 233 / 0%) 72%);
  opacity: 0.82;
}

.glow-chamber.intense {
  opacity: 1;
  transform: scale(1.12);
}

.glow-center {
  top: 28%;
  left: 34%;
  width: 600px;
  height: 440px;
  background: radial-gradient(circle, rgb(0 200 117 / 26%) 0%, rgb(216 247 233 / 0%) 70%);
  opacity: 0.68;
}

.glow-center.intense {
  opacity: 1;
  transform: scale(1.06);
}

.glow-orbit {
  top: 26%;
  right: 4%;
  width: 380px;
  height: 380px;
  background: radial-gradient(circle, rgb(0 200 117 / 22%) 0%, rgb(216 247 233 / 0%) 72%);
  opacity: 0.6;
}

.glow-orbit.intense {
  opacity: 0.92;
}

.floor-horizon {
  position: absolute;
  right: -12%;
  bottom: -60px;
  left: -12%;
  height: 320px;
}

.floor-surface {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg, rgb(255 255 255 / 0%) 0%, rgb(255 255 255 / 72%) 28%, rgb(208 225 229 / 88%) 68%, rgb(192 214 219 / 94%) 100%);
}

.floor-spotlight {
  position: absolute;
  top: 46px;
  left: 50%;
  width: min(1420px, 96vw);
  height: 170px;
  transform: translateX(-50%);
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgb(255 255 255 / 94%) 0%, rgb(216 247 233 / 46%) 46%, transparent 74%);
}

.floor-ring {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  border-radius: 50%;
  border: 1.5px solid rgb(255 255 255 / 92%);
  box-shadow: 0 0 34px rgb(0 200 117 / 18%), inset 0 0 22px rgb(255 255 255 / 80%);
}

.floor-ring-outer {
  bottom: 42px;
  width: min(1340px, 94vw);
  height: 156px;
}

.floor-ring-mid {
  bottom: 62px;
  width: min(1040px, 78vw);
  height: 112px;
  border-color: rgb(164 246 210 / 72%);
}

.floor-ring-inner {
  bottom: 80px;
  width: min(780px, 60vw);
  height: 76px;
  border-color: rgb(255 255 255 / 96%);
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
