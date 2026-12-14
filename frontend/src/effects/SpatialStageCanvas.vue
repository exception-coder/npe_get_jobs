<template>
  <div class="spatial-stage" aria-hidden="true">
    <!-- Studio Silver-White Architectural Space -->
    <div class="spatial-backdrop">
      <div class="studio-arch arch-1" />
      <div class="studio-arch arch-2" />
      <div class="studio-arch arch-3" />

      <div class="ambient-glow glow-chamber" :class="{ intense: isScanning }" />
      <div class="ambient-glow glow-center" :class="{ intense: isReadyOrRunning }" />
      <div class="ambient-glow glow-orbit" :class="{ intense: isReadyOrRunning }" />

      <!-- Glossy Reflective Pedestal Floor Plane -->
      <div class="floor-plane">
        <div class="floor-sheen" />
        <div class="floor-ring floor-ring-outer" />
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
    radial-gradient(ellipse 42% 48% at 17% 48%, rgb(210 247 231 / 78%) 0%, rgb(243 247 248 / 0%) 72%),
    radial-gradient(ellipse 46% 44% at 50% 46%, rgb(216 247 233 / 64%) 0%, rgb(243 247 248 / 0%) 70%),
    radial-gradient(ellipse 36% 42% at 84% 38%, rgb(216 247 233 / 48%) 0%, rgb(243 247 248 / 0%) 68%),
    linear-gradient(180deg, #f3f7f8 0%, #eaf1f3 48%, #dce8e8 100%);
}

.spatial-backdrop {
  position: absolute;
  inset: 0;
}

.studio-arch {
  position: absolute;
  border-radius: 50%;
  border: 1.5px solid rgb(255 255 255 / 76%);
  background: linear-gradient(145deg, rgb(255 255 255 / 58%) 0%, rgb(255 255 255 / 0%) 56%);
}

.arch-1 {
  top: -32%;
  left: -12%;
  width: 66vw;
  height: 66vw;
  opacity: 0.72;
}

.arch-2 {
  top: -28%;
  left: 16%;
  width: 68vw;
  height: 68vw;
  opacity: 0.56;
}

.arch-3 {
  top: -22%;
  right: -18%;
  width: 62vw;
  height: 62vw;
  opacity: 0.62;
}

.ambient-glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(62px);
  transition: opacity 480ms ease, transform 480ms ease;
}

.glow-chamber {
  top: 22%;
  left: 4%;
  width: 380px;
  height: 400px;
  background: radial-gradient(circle, rgb(0 200 117 / 32%) 0%, rgb(216 247 233 / 0%) 72%);
  opacity: 0.78;
}

.glow-chamber.intense {
  opacity: 1;
  transform: scale(1.12);
}

.glow-center {
  top: 22%;
  left: 36%;
  width: 560px;
  height: 440px;
  background: radial-gradient(circle, rgb(0 200 117 / 24%) 0%, rgb(216 247 233 / 0%) 70%);
  opacity: 0.62;
}

.glow-center.intense {
  opacity: 0.96;
  transform: scale(1.06);
}

.glow-orbit {
  top: 18%;
  right: 4%;
  width: 360px;
  height: 360px;
  background: radial-gradient(circle, rgb(0 200 117 / 18%) 0%, rgb(216 247 233 / 0%) 72%);
  opacity: 0.55;
}

.glow-orbit.intense {
  opacity: 0.88;
}

.floor-plane {
  position: absolute;
  right: -10%;
  bottom: -95px;
  left: -10%;
  height: 300px;
  background: linear-gradient(180deg, rgb(255 255 255 / 0%) 0%, rgb(255 255 255 / 66%) 34%, rgb(214 229 231 / 88%) 100%);
}

.floor-sheen {
  position: absolute;
  top: 52px;
  left: 50%;
  width: min(1320px, 96vw);
  height: 150px;
  transform: translateX(-50%);
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgb(255 255 255 / 88%) 0%, rgb(216 247 233 / 36%) 48%, transparent 74%);
}

.floor-ring {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  border-radius: 50%;
  border: 1.5px solid rgb(255 255 255 / 92%);
  box-shadow: 0 0 32px rgb(0 200 117 / 16%), inset 0 0 24px rgb(255 255 255 / 78%);
}

.floor-ring-outer {
  bottom: 72px;
  width: min(1240px, 94vw);
  height: 138px;
}

.floor-ring-inner {
  bottom: 94px;
  width: min(860px, 72vw);
  height: 86px;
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
