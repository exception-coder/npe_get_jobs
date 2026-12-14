<template>
  <nav class="workflow-track" aria-label="求职全流程进度">
    <ol class="track-list">
      <li
        v-for="(step, idx) in steps"
        :key="step.id"
        class="track-step"
        :class="{
          done: idx < currentStep || (idx === 3 && store.phase === 'completed'),
          active: idx === currentStep && !(idx === 3 && store.phase === 'completed'),
          clickable: canJumpTo(idx),
        }"
      >
        <div v-if="idx > 0" class="track-connector" :class="{ filled: idx <= currentStep }" aria-hidden="true" />
        <button
          type="button"
          class="step-button"
          :disabled="!canJumpTo(idx)"
          :aria-current="idx === currentStep ? 'step' : undefined"
          @click="handleStepClick(idx)"
        >
          <span class="step-node" aria-hidden="true">
            <i v-if="idx < currentStep || (idx === 3 && store.phase === 'completed')" class="mdi mdi-check" />
            <i v-else :class="step.icon" />
          </span>
          <span class="step-label">{{ step.label }}</span>
        </button>
      </li>
    </ol>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useCareerWorkspaceStore } from '@/stores/careerWorkspace';

const emit = defineEmits<{ openRecords: [] }>();
const store = useCareerWorkspaceStore();

const steps = [
  { id: 'upload', label: '上传简历', icon: 'mdi mdi-file-upload-outline' },
  { id: 'optimize', label: 'AI 优化', icon: 'mdi mdi-sparkles' },
  { id: 'deliver', label: '自动投递', icon: 'mdi mdi-send' },
  { id: 'result', label: '投递结果', icon: 'mdi mdi-chart-bar' },
] as const;

const currentStep = computed(() => store.workflowStep);

function canJumpTo(idx: number): boolean {
  if (idx === 0 || idx === 1) return store.scene === 'running' && store.phase !== 'delivering';
  if (idx === 3) return store.jobs.length > 0;
  return false;
}

function handleStepClick(idx: number) {
  if ((idx === 0 || idx === 1) && store.scene === 'running') {
    store.returnToSelection();
  } else if (idx === 3 && store.jobs.length > 0) {
    emit('openRecords');
  }
}
</script>

<style scoped lang="scss">
.workflow-track {
  position: relative;
  z-index: 4;
  width: min(820px, calc(100% - 24px));
  margin: 0 auto;
  padding: 12px 28px 11px;
  border-radius: 999px;
  border: 1.5px solid rgb(255 255 255 / 94%);
  background: linear-gradient(180deg, rgb(255 255 255 / 86%) 0%, rgb(238 247 247 / 78%) 100%);
  backdrop-filter: blur(22px) saturate(1.3);
  box-shadow:
    0 18px 42px rgb(16 42 48 / 9%),
    0 0 32px rgb(0 200 117 / 12%),
    inset 0 1.5px 0 rgb(255 255 255 / 100%);
}

.track-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  align-items: center;
}

.track-step {
  position: relative;
  display: flex;
  justify-content: center;
}

.track-connector {
  position: absolute;
  top: 16px;
  right: 50%;
  width: 100%;
  height: 2px;
  background: repeating-linear-gradient(
    90deg,
    rgb(16 42 48 / 16%) 0,
    rgb(16 42 48 / 16%) 4px,
    transparent 4px,
    transparent 8px
  );
  z-index: 0;
}

.track-connector.filled {
  background: linear-gradient(90deg, #00c875, #63ffbe, #009c5a);
  background-size: 200% 100%;
  box-shadow: 0 0 10px rgb(0 200 117 / 52%);
  animation: rail-pulse 2.4s linear infinite;
}

@keyframes rail-pulse {
  from {
    background-position: 100% 0;
  }
  to {
    background-position: -100% 0;
  }
}

.step-button {
  position: relative;
  z-index: 1;
  border: 0;
  background: transparent;
  padding: 0 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  color: #6b8388;
  cursor: default;
}

.track-step.clickable .step-button {
  cursor: pointer;
}

.step-node {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1.5px solid rgb(255 255 255 / 95%);
  background: #e7eff0;
  color: #7d969b;
  display: grid;
  place-items: center;
  font-size: 15px;
  transition: transform 220ms ease, background 220ms ease, box-shadow 220ms ease, color 220ms ease;
}

.track-step.done .step-node {
  background: linear-gradient(135deg, #00c875, #008c50);
  color: #ffffff;
  box-shadow: 0 6px 14px rgb(0 140 80 / 26%);
}

.track-step.active .step-node {
  background: linear-gradient(135deg, #10d884, #009a58);
  color: #ffffff;
  transform: scale(1.1);
  box-shadow: 0 0 0 5px rgb(0 200 117 / 18%), 0 8px 18px rgb(0 140 80 / 32%);
}

.step-label {
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.track-step.done .step-label,
.track-step.active .step-label {
  color: #102a30;
  font-weight: 700;
}

@media (max-width: 640px) {
  .workflow-track {
    padding: 10px 10px 8px;
    border-radius: 22px;
  }

  .step-label {
    font-size: 11px;
  }
}
</style>
