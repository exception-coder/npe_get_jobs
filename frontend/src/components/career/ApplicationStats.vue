<template>
  <div class="stats-grid" role="group" aria-label="实时投递统计">
    <button
      v-for="item in items"
      :key="item.key"
      type="button"
      class="stat-tile"
      :class="{ highlight: item.highlight }"
      @click="$emit('select', item.key)"
    >
      <strong class="stat-number">{{ formatNumber(item.value) }}</strong>
      <span class="stat-label">{{ item.label }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import gsap from 'gsap';
import { useCareerWorkspaceStore } from '@/stores/careerWorkspace';

export type StatFilterKey = 'scanned' | 'matched' | 'applied' | 'replied';

defineEmits<{ select: [key: StatFilterKey] }>();

const store = useCareerWorkspaceStore();
const animated = reactive({
  scanned: store.stats.scanned,
  matched: store.stats.matched,
  applied: store.stats.applied,
  replied: store.stats.replied,
});

watch(
  () => ({ ...store.stats }),
  (next) => {
    if (store.reducedMotion) {
      Object.assign(animated, next);
      return;
    }
    gsap.to(animated, {
      scanned: next.scanned,
      matched: next.matched,
      applied: next.applied,
      replied: next.replied,
      duration: 0.45,
      ease: 'power2.out',
      overwrite: true,
    });
  },
  { deep: true },
);

const items = computed(() => [
  { key: 'scanned' as const, label: '已扫描', value: animated.scanned, highlight: false },
  { key: 'matched' as const, label: '已匹配', value: animated.matched, highlight: false },
  { key: 'applied' as const, label: '已投递', value: animated.applied, highlight: true },
  { key: 'replied' as const, label: '收到回复', value: animated.replied, highlight: store.stats.replied > 0 },
]);

function formatNumber(val: number): string {
  return Math.round(val).toLocaleString('zh-CN');
}
</script>

<style scoped lang="scss">
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.stat-tile {
  padding: 16px 14px;
  border-radius: 20px;
  border: 1.5px solid rgb(255 255 255 / 86%);
  background: rgb(255 255 255 / 70%);
  backdrop-filter: blur(18px);
  box-shadow: 0 12px 28px rgb(16 42 48 / 6%), inset 0 1px 0 rgb(255 255 255 / 95%);
  display: grid;
  gap: 4px;
  text-align: center;
  cursor: pointer;
  transition: transform 180ms ease, border-color 180ms ease, background 180ms ease, box-shadow 180ms ease;
}

.stat-tile:hover,
.stat-tile:focus-visible {
  transform: translateY(-2px);
  border-color: rgb(0 200 117 / 55%);
  background: rgb(255 255 255 / 92%);
  box-shadow: 0 14px 30px rgb(0 200 117 / 14%);
}

.stat-tile.highlight {
  border-color: rgb(0 200 117 / 42%);
  background: linear-gradient(160deg, rgb(255 255 255 / 92%), rgb(216 247 233 / 72%));
}

.stat-number {
  color: #102a30;
  font-size: clamp(24px, 2.8vw, 34px);
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
}

.stat-tile.highlight .stat-number {
  color: #008c50;
}

.stat-label {
  color: #536e73;
  font-size: 12px;
  font-weight: 600;
}

@media (max-width: 680px) {
  .stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
