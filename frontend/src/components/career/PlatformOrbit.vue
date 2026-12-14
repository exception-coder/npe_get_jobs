<template>
  <aside class="orbit-panel" :class="{ compact }" aria-label="AI 助手与招聘平台状态">
    <div ref="orbitCardEl" class="orbit-card">
      <span class="glass-glare" aria-hidden="true" />
      <!-- Real Three.js 3D Porcelain AI Assistant Robot with Swirling Glass Ribbons -->
      <AiRobotCanvas :mood="botMood" />

      <div class="status-head">
        <h3>{{ headline }}</h3>
        <div class="progress-row">
          <div class="progress-track" role="progressbar" :aria-valuenow="displayProgress" aria-valuemin="0" aria-valuemax="100">
            <div class="progress-fill" :style="{ width: `${displayProgress}%` }">
              <span class="progress-orb" v-if="displayProgress > 6" />
            </div>
          </div>
          <span class="progress-pct">{{ displayProgress }}%</span>
        </div>
      </div>

      <ul class="platform-list">
        <li
          v-for="platform in store.platforms"
          :key="platform.id"
          class="platform-item"
          :class="[platform.status, { pulsing: pulsingPlatformId === platform.id }]"
        >
          <div class="platform-left">
            <span class="platform-badge" :style="{ background: platform.accent }">
              {{ platform.shortCode }}
            </span>
            <div class="platform-meta">
              <strong>{{ platform.name }}</strong>
              <small v-if="platform.appliedCount > 0">已投 {{ platform.appliedCount }} 份</small>
            </div>
          </div>

          <div class="platform-state">
            <span class="state-text">{{ statusText(platform) }}</span>
            <span v-if="platform.status === 'delivering' || platform.status === 'connecting'" class="ring-loader" aria-hidden="true" />
            <span v-else-if="platform.status === 'applied'" class="check-badge" aria-hidden="true">
              <i class="mdi mdi-check" />
            </span>
            <span v-else-if="platform.status === 'queued'" class="queue-dot" aria-hidden="true" />
            <span v-else-if="platform.status === 'paused'" class="pause-badge" aria-hidden="true">
              <i class="mdi mdi-pause" />
            </span>
            <span v-else-if="platform.enabled" class="ready-dot" aria-hidden="true" />
            <span v-else class="idle-ring" aria-hidden="true" />
          </div>
        </li>
      </ul>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { PlatformStatusItem } from '@/api/careerStream';
import { useSpatialTilt } from '@/effects/useSpatialTilt';
import { useCareerWorkspaceStore } from '@/stores/careerWorkspace';
import AiRobotCanvas from './AiRobotCanvas.vue';

defineProps<{ compact?: boolean }>();

const store = useCareerWorkspaceStore();
const orbitCardEl = ref<HTMLElement | null>(null);
const pulsingPlatformId = ref('');

useSpatialTilt(orbitCardEl, {
  baseRotateY: -7,
  maxTilt: 5.5,
  disabled: () => store.reducedMotion,
});
let pulseTimer: number | undefined;

const botMood = computed(() => {
  if (store.phase === 'delivering' || store.phase === 'launching') return 'delivering';
  if (store.phase === 'parsing' || store.phase === 'optimizing') return 'scanning';
  if (store.phase === 'completed') return 'completed';
  if (store.phase === 'paused') return 'paused';
  return 'idle';
});

const headline = computed(() => {
  switch (store.phase) {
    case 'absorbing':
    case 'parsing':
      return 'AI 正在解析简历 ...';
    case 'optimizing':
      return 'AI 正在重塑简历 ...';
    case 'ready':
      return '平台通道已就绪';
    case 'launching':
    case 'delivering':
      return '正在自动投递 ...';
    case 'paused':
      return '投递已暂停';
    case 'completed':
      return '本轮投递完成';
    case 'failed':
      return '通道等待恢复';
    default:
      return 'AI 投递引擎待命';
  }
});

const displayProgress = computed(() => {
  if (store.phase === 'delivering' || store.phase === 'paused' || store.phase === 'completed') {
    return store.deliveryProgress;
  }
  if (store.phase === 'optimizing' || store.phase === 'parsing') {
    return store.optimizationProgress;
  }
  if (store.phase === 'ready') return 100;
  return 63;
});

function statusText(platform: PlatformStatusItem): string {
  if (platform.id === 'more') return platform.status === 'queued' ? '排队中 ...' : '排队扩展';
  switch (platform.status) {
    case 'delivering':
      return '投递中 ...';
    case 'applied':
      return '已投递';
    case 'queued':
      return '排队中 ...';
    case 'connecting':
      return '激活中 ...';
    case 'paused':
      return '已暂停';
    case 'error':
      return '需核对';
    default:
      return platform.enabled ? '通道就绪' : '未启用';
  }
}

watch(
  () => store.effectSignal,
  (signal) => {
    if ((signal.type === 'beam' || signal.type === 'applied') && signal.platformId) {
      pulsingPlatformId.value = signal.platformId;
      window.clearTimeout(pulseTimer);
      pulseTimer = window.setTimeout(() => {
        pulsingPlatformId.value = '';
      }, 650);
    }
  },
);
</script>

<style scoped lang="scss">
.orbit-panel {
  min-width: 0;
  height: 100%;
  display: flex;
  align-items: center;
  perspective: 1200px;
}

.orbit-card {
  position: relative;
  overflow: hidden;
  width: 100%;
  min-height: 468px;
  padding: 16px 18px 18px;
  border-radius: 28px;
  border: 1.5px solid rgb(255 255 255 / 94%);
  background: linear-gradient(168deg, rgb(255 255 255 / 86%) 0%, rgb(238 248 247 / 74%) 100%);
  backdrop-filter: blur(26px) saturate(1.35);
  box-shadow:
    0 30px 58px rgb(16 42 48 / 11%),
    0 0 40px rgb(0 200 117 / 12%),
    inset 0 1.5px 0 rgb(255 255 255 / 100%);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
  transform: rotateY(-7deg);
  transform-style: preserve-3d;
  will-change: transform;
  transition: box-shadow 280ms ease;
}

.glass-glare {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  z-index: 2;
  opacity: var(--glare-opacity, 0);
  background: radial-gradient(
    340px circle at var(--glare-x, 50%) var(--glare-y, 20%),
    rgb(255 255 255 / 58%) 0%,
    rgb(216 247 233 / 22%) 36%,
    transparent 70%
  );
  transition: opacity 260ms ease;
}

.bot-stage {
  position: relative;
  height: 102px;
  display: grid;
  place-items: center;
}

.bot-orbit-ring {
  position: absolute;
  border-radius: 50%;
  border: 2px solid rgb(0 200 117 / 24%);
}

.bot-orbit-ring.outer {
  width: 96px;
  height: 96px;
  border-top-color: #00c875;
  border-right-color: rgb(0 200 117 / 55%);
  animation: orbit-spin 7s linear infinite;
}

.bot-orbit-ring.inner {
  width: 78px;
  height: 78px;
  border-bottom-color: #6ff2bd;
  animation: orbit-spin 4.8s linear infinite reverse;
}

.bot-stage.paused .bot-orbit-ring {
  animation-play-state: paused;
}

.bot-body {
  position: relative;
  width: 68px;
  height: 58px;
  border-radius: 28px 28px 24px 24px;
  background: linear-gradient(155deg, #ffffff 0%, #e5f1f2 62%, #cde2e2 100%);
  box-shadow:
    0 12px 24px rgb(0 140 80 / 16%),
    inset 0 2px 4px #ffffff;
  display: grid;
  place-items: center;
  animation: bot-float 3.2s ease-in-out infinite;
}

.bot-stage.delivering .bot-body {
  animation-duration: 1.8s;
  box-shadow: 0 14px 30px rgb(0 200 117 / 28%), inset 0 2px 4px #ffffff;
}

.bot-stage.paused .bot-body {
  animation-play-state: paused;
}

.bot-antenna {
  position: absolute;
  top: -11px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #00d980;
  box-shadow: 0 0 12px #00c875;
}

.bot-visor {
  position: relative;
  width: 50px;
  height: 30px;
  border-radius: 15px;
  background: linear-gradient(180deg, #102a30 0%, #173a42 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  box-shadow: inset 0 0 10px rgb(0 200 117 / 32%);
}

.eye {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #3bffab;
  box-shadow: 0 0 10px #00e887;
  margin-bottom: 4px;
}

.bot-stage.delivering .eye,
.bot-stage.completed .eye {
  height: 5px;
  border-radius: 8px 8px 0 0;
  background: transparent;
  border-top: 2.5px solid #48ffb2;
  box-shadow: none;
}

.smile {
  position: absolute;
  bottom: 5px;
  width: 12px;
  height: 5px;
  border-bottom: 2px solid #48ffb2;
  border-radius: 0 0 12px 12px;
}

.status-head {
  display: grid;
  gap: 10px;
  text-align: center;
}

.status-head h3 {
  margin: 0;
  color: #102a30;
  font-size: 16px;
  font-weight: 700;
}

.progress-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.progress-track {
  position: relative;
  flex: 1;
  height: 12px;
  border-radius: 999px;
  background: linear-gradient(180deg, #dbe8e8 0%, #eaf3f3 100%);
  overflow: hidden;
  box-shadow: inset 0 1.5px 3px rgb(16 42 48 / 12%);
}

.progress-fill {
  position: relative;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #19e68e 0%, #00b86b 65%, #009c5a 100%);
  transition: width 420ms cubic-bezier(0.22, 1, 0.36, 1);
  box-shadow:
    0 0 14px rgb(0 200 117 / 52%),
    inset 0 2px 3px rgb(255 255 255 / 45%);
}

.progress-orb {
  position: absolute;
  top: 50%;
  right: 2px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: radial-gradient(circle, #ffffff 30%, #9dffda 100%);
  box-shadow: 0 0 10px #ffffff;
  transform: translateY(-50%);
}

.progress-pct {
  min-width: 36px;
  text-align: right;
  color: #102a30;
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.platform-list {
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 8px;
}

.platform-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 15px;
  border: 1px solid rgb(255 255 255 / 85%);
  background: rgb(255 255 255 / 72%);
  transition: border-color 220ms ease, background 220ms ease, box-shadow 220ms ease, transform 220ms ease;
}

.platform-item.delivering {
  border-color: rgb(0 200 117 / 52%);
  background: rgb(255 255 255 / 92%);
  box-shadow: 0 6px 18px rgb(0 200 117 / 12%);
}

.platform-item.applied {
  border-color: rgb(0 200 117 / 32%);
  background: linear-gradient(135deg, rgb(255 255 255 / 88%), rgb(225 250 239 / 76%));
}

.platform-item.pulsing {
  transform: scale(1.025);
  box-shadow: 0 0 22px rgb(0 200 117 / 34%);
}

.platform-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.platform-badge {
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border-radius: 9px;
  color: #ffffff;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: -0.02em;
  display: grid;
  place-items: center;
  box-shadow: 0 4px 10px rgb(16 42 48 / 12%);
}

.platform-meta {
  display: grid;
  min-width: 0;
}

.platform-meta strong {
  color: #102a30;
  font-size: 13px;
  font-weight: 650;
}

.platform-meta small {
  color: #008c50;
  font-size: 10.5px;
  font-weight: 600;
}

.platform-state {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.state-text {
  color: #4f6a6f;
  font-size: 11.5px;
  font-weight: 600;
}

.platform-item.delivering .state-text,
.platform-item.applied .state-text {
  color: #007f49;
}

.ring-loader {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid rgb(0 200 117 / 22%);
  border-top-color: #00c875;
  animation: orbit-spin 850ms linear infinite;
}

.check-badge {
  width: 19px;
  height: 19px;
  border-radius: 50%;
  background: linear-gradient(135deg, #00c875, #008c50);
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 12px;
}

.queue-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid rgb(0 200 117 / 36%);
  background: rgb(216 247 233 / 75%);
}

.pause-badge {
  width: 19px;
  height: 19px;
  border-radius: 50%;
  background: #e1ecee;
  color: #46646a;
  display: grid;
  place-items: center;
  font-size: 12px;
}

.ready-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #00d27b;
  box-shadow: 0 0 0 4px rgb(0 200 117 / 16%);
}

.idle-ring {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1.5px solid rgb(16 42 48 / 16%);
}

@keyframes orbit-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes bot-float {
  0%, 100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-6px);
  }
}
</style>
