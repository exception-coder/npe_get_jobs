<template>
  <section class="running-scene" aria-labelledby="running-scene-title">
    <div class="running-main">
      <header class="running-header">
        <div class="status-pill" :class="store.phase">
          <span class="live-dot" aria-hidden="true" />
          <span>{{ statusBadgeText }}</span>
          <span class="mode-chip">{{ store.mode === 'demo' ? '演示事件流' : '真实后端引擎' }}</span>
        </div>
        <h1 id="running-scene-title">{{ heroTitle }}</h1>
        <p class="running-subtitle">
          {{ store.phase === 'completed' ? store.completionSummary : runningSubtitle }}
        </p>
      </header>

      <!-- Live Animated Job Spotlight Card -->
      <div class="job-stage" aria-live="polite">
        <Transition name="job-glide" mode="out-in">
          <article
            v-if="spotlightJob"
            :key="spotlightJob.id"
            class="live-job-card"
            :class="[spotlightJob.stage]"
            tabindex="0"
            role="button"
            :aria-label="`查看 ${spotlightJob.company} ${spotlightJob.title} 详情`"
            @click="$emit('inspectJob', spotlightJob)"
            @keydown.enter.prevent="$emit('inspectJob', spotlightJob)"
            @keydown.space.prevent="$emit('inspectJob', spotlightJob)"
          >
            <div class="job-card-head">
              <div class="job-title-wrap">
                <span class="platform-pill">{{ spotlightJob.platformName }}</span>
                <h2>{{ spotlightJob.title }}</h2>
              </div>
              <span class="stage-chip" :class="spotlightJob.stage">
                <span v-if="spotlightJob.stage === 'applying'" class="mini-spin" aria-hidden="true" />
                <i v-else-if="spotlightJob.stage === 'applied' || spotlightJob.stage === 'replied'" class="mdi mdi-check-circle" aria-hidden="true" />
                <i v-else class="mdi mdi-radar" aria-hidden="true" />
                {{ stageLabel(spotlightJob.stage) }}
              </span>
            </div>

            <div class="job-facts">
              <span class="salary-text">{{ spotlightJob.salary }}</span>
              <span>{{ spotlightJob.education }}</span>
              <span>{{ spotlightJob.experience }}</span>
              <span>{{ spotlightJob.city }}</span>
            </div>

            <div class="company-row">
              <div>
                <strong>{{ spotlightJob.company }}</strong>
                <small>{{ spotlightJob.industry }} · {{ spotlightJob.companyScale }}</small>
              </div>
              <span class="match-pill">匹配度 {{ spotlightJob.matchScore }}%</span>
            </div>

            <ul v-if="spotlightJob.matchReasons.length" class="reason-pills">
              <li v-for="(reason, idx) in spotlightJob.matchReasons.slice(0, 2)" :key="idx">
                <i class="mdi mdi-check" aria-hidden="true" />{{ reason }}
              </li>
            </ul>

            <footer class="job-card-foot">
              <span>{{ spotlightJob.recruiterName }} · {{ spotlightJob.recruiterTitle }}</span>
              <span class="detail-cta">点击查看公司与岗位详情 <i class="mdi mdi-chevron-right" aria-hidden="true" /></span>
            </footer>
          </article>

          <div v-else class="live-job-card empty-wave">
            <div class="radar-ring" aria-hidden="true" />
            <strong>正在连接招聘平台并扫描最新岗位…</strong>
            <p>发现高匹配机会后将自动浮现并向已授权平台发送简历</p>
          </div>
        </Transition>

        <!-- Compact recent processed job capsules (clickable, never a dense table) -->
        <div v-if="recentJobs.length" class="recent-ribbon" aria-label="近期处理的岗位">
          <button
            v-for="job in recentJobs"
            :key="job.id"
            type="button"
            class="recent-pill"
            :class="job.stage"
            @click="$emit('inspectJob', job)"
          >
            <i :class="job.stage === 'replied' ? 'mdi mdi-message-badge' : 'mdi mdi-check-circle'" aria-hidden="true" />
            <span>{{ job.company }} · {{ job.title }}</span>
          </button>
        </div>
      </div>

      <!-- 4 Key Numeric Stats -->
      <ApplicationStats @select="$emit('openRecords', $event)" />

      <!-- Controls -->
      <div class="running-actions">
        <button
          v-if="store.phase === 'delivering'"
          type="button"
          class="action-pill secondary"
          @click="store.pauseDelivery()"
        >
          <i class="mdi mdi-pause-circle-outline" aria-hidden="true" />
          暂停投递
        </button>

        <button
          v-else-if="store.phase === 'paused'"
          type="button"
          class="action-pill primary"
          @click="store.resumeDelivery()"
        >
          <i class="mdi mdi-play-circle-outline" aria-hidden="true" />
          继续投递
        </button>

        <button
          v-else-if="store.phase === 'completed'"
          type="button"
          class="action-pill primary"
          @click="store.launchDelivery()"
        >
          <i class="mdi mdi-refresh" aria-hidden="true" />
          再跑一轮投递
        </button>

        <button
          type="button"
          class="action-pill ghost"
          @click="$emit('openRecords', 'applied')"
        >
          <i class="mdi mdi-format-list-bulleted" aria-hidden="true" />
          查看投递记录 · {{ store.mode === 'demo' ? '演示数据' : '真实记录' }}
        </button>

        <button
          type="button"
          class="action-pill subtle"
          @click="store.returnToSelection()"
        >
          <i class="mdi mdi-arrow-left" aria-hidden="true" />
          调整方向或简历
        </button>
      </div>
    </div>

    <!-- Keep Platform Orbit live on the right -->
    <PlatformOrbit class="running-orbit" compact />
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { LiveJobOpportunity } from '@/api/careerStream';
import { useCareerWorkspaceStore } from '@/stores/careerWorkspace';
import ApplicationStats, { type StatFilterKey } from './ApplicationStats.vue';
import PlatformOrbit from './PlatformOrbit.vue';

defineEmits<{
  inspectJob: [job: LiveJobOpportunity];
  openRecords: [filter: StatFilterKey];
}>();

const store = useCareerWorkspaceStore();

const spotlightJob = computed(() => store.activeJob);
const recentJobs = computed(() =>
  store.jobs.filter((job) => job.id !== spotlightJob.value?.id).slice(0, 3),
);

const statusBadgeText = computed(() => {
  if (store.phase === 'paused') return 'NextMe AI · 求职任务已暂停';
  if (store.phase === 'completed') return 'NextMe AI · 本轮投递已完成';
  if (store.phase === 'failed') return 'NextMe AI · 任务需要处理';
  return 'NextMe AI · 求职任务运行中';
});

const heroTitle = computed(() => {
  if (store.phase === 'paused') return '投递已暂停，随时可恢复';
  if (store.phase === 'completed') return '本轮机会已全部投递完成';
  return '正在为你寻找机会';
});

const runningSubtitle = computed(() => {
  const career = store.activeCareer;
  if (!career) return 'AI 正在按你的简历优势持续扫描并匹配高回复率机会';
  return `定向投递：${career.title}（${career.salary} · ${career.experience} · ${career.city}）`;
});

function stageLabel(stage: LiveJobOpportunity['stage']): string {
  switch (stage) {
    case 'discovered':
      return '正在评估';
    case 'matched':
      return '高度匹配';
    case 'applying':
      return '投递中...';
    case 'applied':
      return '已投递';
    case 'replied':
      return '已收到回复';
    default:
      return '已跳过';
  }
}
</script>

<style scoped lang="scss">
.running-scene {
  width: min(1240px, 100%);
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 1.85fr) minmax(280px, 0.92fr);
  align-items: center;
  gap: 28px;
}

.running-main {
  min-width: 0;
  display: grid;
  gap: 20px;
}

.running-header {
  display: grid;
  gap: 8px;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  justify-self: start;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgb(255 255 255 / 90%);
  background: rgb(255 255 255 / 78%);
  backdrop-filter: blur(14px);
  color: #102a30;
  font-size: 12px;
  font-weight: 700;
}

.live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #00c875;
  box-shadow: 0 0 10px #00c875;
}

.status-pill.paused .live-dot {
  background: #7c979c;
  box-shadow: none;
}

.mode-chip {
  padding: 2px 8px;
  border-radius: 999px;
  background: #d8f7e9;
  color: #007d48;
  font-size: 11px;
  font-weight: 700;
}

.running-header h1 {
  margin: 0;
  color: #102a30;
  font-size: clamp(28px, 3.6vw, 44px);
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.12;
}

.running-subtitle {
  margin: 0;
  color: #4b676d;
  font-size: 14px;
  line-height: 1.5;
}

.job-stage {
  display: grid;
  gap: 12px;
}

.live-job-card {
  padding: 22px 24px;
  border-radius: 26px;
  border: 1.5px solid rgb(255 255 255 / 92%);
  background: linear-gradient(155deg, rgb(255 255 255 / 84%) 0%, rgb(236 251 245 / 78%) 100%);
  backdrop-filter: blur(22px);
  box-shadow:
    0 24px 48px rgb(16 42 48 / 9%),
    0 0 32px rgb(0 200 117 / 12%),
    inset 0 1px 0 rgb(255 255 255 / 95%);
  display: grid;
  gap: 14px;
  cursor: pointer;
  transition: transform 200ms ease, border-color 220ms ease, box-shadow 220ms ease;
}

.live-job-card:hover,
.live-job-card:focus-visible {
  transform: translateY(-2px);
  border-color: #00c875;
  box-shadow: 0 28px 54px rgb(0 140 80 / 16%);
}

.live-job-card.matched,
.live-job-card.applying,
.live-job-card.applied,
.live-job-card.replied {
  border-color: rgb(0 200 117 / 68%);
  box-shadow: 0 22px 46px rgb(0 200 117 / 18%), inset 0 1px 0 rgb(255 255 255 / 95%);
}

.live-job-card.empty-wave {
  min-height: 196px;
  place-items: center;
  text-align: center;
  cursor: default;
}

.radar-ring {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 3px solid rgb(0 200 117 / 24%);
  border-top-color: #00c875;
  animation: spin 1s linear infinite;
}

.live-job-card.empty-wave p {
  margin: 0;
  color: #536f74;
  font-size: 13px;
}

.job-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}

.job-title-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.platform-pill {
  padding: 3px 9px;
  border-radius: 999px;
  background: #e3f5ee;
  color: #007f49;
  font-size: 11px;
  font-weight: 700;
}

.job-title-wrap h2 {
  margin: 0;
  color: #102a30;
  font-size: 21px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.stage-chip {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgb(255 255 255 / 92%);
  border: 1px solid rgb(0 200 117 / 36%);
  color: #00854c;
  font-size: 12px;
  font-weight: 700;
}

.stage-chip.applied,
.stage-chip.replied {
  background: linear-gradient(135deg, #00c875, #008c50);
  border-color: transparent;
  color: #ffffff;
}

.mini-spin {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  border: 2px solid rgb(0 200 117 / 25%);
  border-top-color: #00c875;
  animation: spin 800ms linear infinite;
}

.job-facts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  color: #3f5c62;
  font-size: 14px;
  font-weight: 600;
}

.salary-text {
  color: #008c50;
  font-size: 17px;
  font-weight: 800;
}

.job-facts span:not(:first-child)::before {
  content: '·';
  margin-right: 10px;
  color: rgb(16 42 48 / 25%);
}

.company-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 14px;
  border-radius: 15px;
  background: rgb(255 255 255 / 72%);
}

.company-row strong {
  display: block;
  color: #102a30;
  font-size: 14px;
}

.company-row small {
  color: #5b777c;
  font-size: 12px;
}

.match-pill {
  padding: 4px 10px;
  border-radius: 999px;
  background: #d8f7e9;
  color: #007845;
  font-size: 12px;
  font-weight: 700;
}

.reason-pills {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.reason-pills li {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgb(255 255 255 / 78%);
  color: #2f4b51;
  font-size: 12px;
}

.reason-pills i {
  color: #00b86b;
}

.job-card-foot {
  padding-top: 10px;
  border-top: 1px solid rgb(16 42 48 / 7%);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  color: #557075;
  font-size: 12px;
}

.detail-cta {
  color: #008c50;
  font-weight: 650;
}

.recent-ribbon {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.recent-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgb(255 255 255 / 88%);
  background: rgb(255 255 255 / 68%);
  backdrop-filter: blur(12px);
  color: #27444a;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.recent-pill i {
  color: #00b86b;
}

.recent-pill.replied {
  border-color: rgb(0 200 117 / 52%);
  background: rgb(216 247 233 / 82%);
  color: #007443;
}

.running-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.action-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 44px;
  padding: 0 20px;
  border-radius: 999px;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 160ms ease, box-shadow 160ms ease, background 160ms ease;
}

.action-pill.primary {
  border: 0;
  background: linear-gradient(135deg, #00c875, #008c50);
  color: #ffffff;
  box-shadow: 0 10px 24px rgb(0 140 80 / 28%);
}

.action-pill.secondary {
  border: 1.5px solid rgb(16 42 48 / 14%);
  background: rgb(255 255 255 / 88%);
  color: #102a30;
}

.action-pill.ghost {
  border: 1px solid rgb(0 200 117 / 36%);
  background: rgb(216 247 233 / 58%);
  color: #007744;
}

.action-pill.subtle {
  border: 1px solid rgb(255 255 255 / 84%);
  background: rgb(255 255 255 / 55%);
  color: #486469;
}

.action-pill:hover {
  transform: translateY(-1px);
}

.job-glide-enter-active,
.job-glide-leave-active {
  transition: opacity 280ms ease, transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

.job-glide-enter-from {
  opacity: 0;
  transform: translateX(-22px) scale(0.97);
}

.job-glide-leave-to {
  opacity: 0;
  transform: translateX(26px) scale(0.97);
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 1024px) {
  .running-scene {
    grid-template-columns: 1fr;
  }
}
</style>
