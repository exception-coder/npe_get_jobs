<template>
  <section class="recommendations-panel" aria-label="推荐岗位">
    <div class="glass-shell">
      <header class="panel-header">
        <div class="title-group">
          <span class="target-icon" aria-hidden="true"><i class="mdi mdi-bullseye-arrow" /></span>
          <h2>推荐岗位</h2>
        </div>
        <span v-if="store.hasRecommendations" class="count-tag">
          已为你筛选 {{ store.recommendations.length }} 个方向
        </span>
      </header>

      <!-- Empty / Waiting for intake state -->
      <div v-if="!store.hasRecommendations" class="waiting-state">
        <div class="waiting-cards" aria-hidden="true">
          <div class="ghost-row" v-for="n in 3" :key="n" />
        </div>
        <p>{{ waitingCopy }}</p>
      </div>

      <!-- Staggered Recommended Career Cards -->
      <div v-else ref="listEl" class="career-list" role="radiogroup" aria-label="选择投递方向">
        <button
          v-for="item in store.recommendations"
          :key="item.id"
          type="button"
          role="radio"
          class="career-card"
          :aria-checked="item.id === store.selectedCareerId"
          :class="{ selected: item.id === store.selectedCareerId }"
          @click="store.selectCareer(item.id)"
        >
          <div class="card-top">
            <div class="title-line">
              <strong>{{ item.title }}</strong>
              <span v-if="item.recommended" class="rec-tag">AI 优先</span>
            </div>
            <span class="check-circle" aria-hidden="true">
              <i v-if="item.id === store.selectedCareerId" class="mdi mdi-check" />
            </span>
          </div>

          <div class="meta-line">
            <span><i class="mdi mdi-cash-multiple" aria-hidden="true" />{{ item.salary }}</span>
            <span class="sep" aria-hidden="true">|</span>
            <span><i class="mdi mdi-school-outline" aria-hidden="true" />{{ item.education }}</span>
            <span class="sep" aria-hidden="true">|</span>
            <span><i class="mdi mdi-clock-outline" aria-hidden="true" />{{ item.experience }}</span>
            <span class="sep" aria-hidden="true">|</span>
            <span><i class="mdi mdi-map-marker-outline" aria-hidden="true" />{{ item.city }}</span>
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

      <!-- Primary Breathing Emerald CTA -->
      <div class="cta-wrap">
        <button
          type="button"
          class="start-cta"
          :class="{ ready: store.canStartDelivery }"
          :disabled="!store.canStartDelivery"
          @click="handlePrimaryClick"
        >
          <span class="cta-sheen" aria-hidden="true" />
          <i class="mdi mdi-send" aria-hidden="true" />
          <span>{{ ctaText }}</span>
        </button>
        <p v-if="store.mode === 'demo' && store.canStartDelivery" class="mode-footnote">
          当前为演示事件流模式，可在右上角切换真实后端引擎
        </p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import gsap from 'gsap';
import { useCareerWorkspaceStore } from '@/stores/careerWorkspace';

defineEmits<{ inspectResume: [] }>();

const store = useCareerWorkspaceStore();
const listEl = ref<HTMLElement | null>(null);
const confirmOpen = ref(false);

const selectablePlatforms = computed(() => store.platforms.filter((item) => item.id !== 'more'));

const waitingCopy = computed(() => {
  if (store.phase === 'parsing' || store.phase === 'optimizing') {
    return '正在从能量流中匹配最适合你的高回复率岗位…';
  }
  return '投入简历或填写岗位与工作年限，AI 将为你推荐高匹配职业方向';
});

const ctaText = computed(() => {
  if (store.phase === 'launching') return '正在启动空间引擎…';
  if (confirmOpen.value) return '请在上方确认投递范围';
  return '开始投递';
});

function handlePrimaryClick() {
  if (!store.canStartDelivery) return;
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
        { opacity: 0, y: 20, x: -12, scale: 0.96 },
        {
          opacity: 1,
          y: 0,
          x: 0,
          scale: 1,
          duration: 0.52,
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
}

.glass-shell {
  width: 100%;
  min-height: 468px;
  padding: 22px 20px 20px;
  border-radius: 28px;
  border: 1.5px solid rgb(255 255 255 / 92%);
  background: linear-gradient(160deg, rgb(255 255 255 / 80%) 0%, rgb(239 249 246 / 68%) 100%);
  backdrop-filter: blur(24px);
  box-shadow:
    0 26px 52px rgb(16 42 48 / 9%),
    0 0 44px rgb(0 200 117 / 14%),
    inset 0 1.5px 0 rgb(255 255 255 / 98%);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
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
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #d8f7e9;
  color: #009c5a;
  display: grid;
  place-items: center;
  font-size: 16px;
}

.panel-header h2 {
  margin: 0;
  color: #102a30;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.015em;
}

.count-tag {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgb(255 255 255 / 78%);
  color: #46646a;
  font-size: 11px;
  font-weight: 600;
}

.waiting-state {
  display: grid;
  gap: 12px;
  padding: 4px 0 6px;
}

.waiting-cards {
  display: grid;
  gap: 10px;
}

.ghost-row {
  height: 70px;
  border-radius: 16px;
  border: 1px solid rgb(255 255 255 / 75%);
  background: linear-gradient(90deg, rgb(255 255 255 / 45%), rgb(216 247 233 / 36%), rgb(255 255 255 / 45%));
}

.waiting-state p {
  margin: 0;
  color: #547075;
  font-size: 12px;
  text-align: center;
  line-height: 1.5;
}

.career-list {
  display: grid;
  gap: 10px;
}

.career-card {
  width: 100%;
  padding: 14px 15px;
  border-radius: 18px;
  border: 1.5px solid rgb(255 255 255 / 88%);
  background: rgb(255 255 255 / 76%);
  text-align: left;
  cursor: pointer;
  display: grid;
  gap: 8px;
  transition: border-color 180ms ease, background 180ms ease, box-shadow 180ms ease, transform 180ms ease;
}

.career-card:hover {
  background: rgb(255 255 255 / 92%);
  border-color: rgb(0 200 117 / 45%);
  transform: translateY(-1px);
}

.career-card.selected {
  border-color: #00c875;
  background: linear-gradient(135deg, rgb(255 255 255 / 96%) 0%, rgb(228 251 241 / 92%) 100%);
  box-shadow: 0 10px 24px rgb(0 200 117 / 16%), inset 0 0 0 1px rgb(0 200 117 / 14%);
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
  color: #102a30;
  font-size: 15px;
  font-weight: 700;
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
  font-weight: 700;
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
  background: linear-gradient(135deg, #00c875, #008c50);
  box-shadow: 0 4px 10px rgb(0 140 80 / 28%);
}

.meta-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  color: #4b656b;
  font-size: 12px;
}

.meta-line span {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.meta-line i {
  color: #6a868b;
  font-size: 13px;
}

.meta-line .sep {
  color: rgb(16 42 48 / 18%);
}

.auth-confirm-card {
  padding: 13px 14px;
  border-radius: 16px;
  border: 1px solid rgb(0 200 117 / 42%);
  background: rgb(255 255 255 / 92%);
  box-shadow: 0 12px 28px rgb(0 140 80 / 12%);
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
  color: #102a30;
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
  font-weight: 600;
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
  background: linear-gradient(135deg, #00c875, #008c50);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 8px 18px rgb(0 140 80 / 28%);
}

.cta-wrap {
  display: grid;
  gap: 6px;
  margin-top: 2px;
}

.start-cta {
  position: relative;
  width: 100%;
  height: 56px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(180deg, #16df89 0%, #00b367 48%, #00824b 100%);
  color: #ffffff;
  font-size: 17px;
  font-weight: 750;
  letter-spacing: 0.03em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  cursor: pointer;
  overflow: hidden;
  box-shadow:
    0 16px 34px rgb(0 168 98 / 42%),
    0 4px 12px rgb(0 200 117 / 32%),
    inset 0 2px 2px rgb(255 255 255 / 42%),
    inset 0 -3px 6px rgb(0 78 44 / 32%);
  transition: transform 180ms ease, box-shadow 180ms ease, opacity 180ms ease;
}

.start-cta.ready {
  animation: cta-breathe 2.6s ease-in-out infinite;
}

.start-cta:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow:
    0 18px 36px rgb(0 140 80 / 42%),
    0 0 28px rgb(0 200 117 / 38%);
}

.start-cta:disabled {
  cursor: not-allowed;
  opacity: 0.44;
  animation: none;
  box-shadow: none;
}

.cta-sheen {
  position: absolute;
  inset: 0;
  background: linear-gradient(110deg, transparent 22%, rgb(255 255 255 / 24%) 48%, transparent 72%);
  transform: translateX(-120%);
  transition: transform 650ms ease;
}

.start-cta.ready:hover .cta-sheen {
  transform: translateX(120%);
}

.mode-footnote {
  margin: 0;
  text-align: center;
  color: #5b777c;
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
    box-shadow: 0 14px 30px rgb(0 140 80 / 30%), 0 0 0 0 rgb(0 200 117 / 28%);
  }
  50% {
    box-shadow: 0 16px 36px rgb(0 140 80 / 42%), 0 0 0 10px rgb(0 200 117 / 0%);
  }
}
</style>
