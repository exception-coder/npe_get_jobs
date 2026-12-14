<template>
  <div class="nextme-space" :class="{ 'reduced-motion': store.reducedMotion }">
    <!-- Unified WebGL Spatial Atmosphere + GLSL Particle Stream -->
    <SpatialStageCanvas />

    <!-- Minimal Floating Header (No Sidebar, No Heavy Chrome) -->
    <header class="space-topbar">
      <button type="button" class="brand-mark" aria-label="NextMe AI 首页" @click="store.returnToSelection()">
        <svg class="brand-glyph" viewBox="0 0 36 28" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="nextme-ribbon" x1="0" y1="0" x2="36" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#4DF2AB" />
              <stop offset="55%" stop-color="#00C875" />
              <stop offset="100%" stop-color="#008C50" />
            </linearGradient>
          </defs>
          <path
            d="M4 21C4 12.2 9.4 6 15.8 6C20.5 6 22.8 11.4 25.4 16.5C27.1 19.8 29.3 21.5 32 21.5"
            stroke="url(#nextme-ribbon)"
            stroke-width="6.2"
            stroke-linecap="round"
          />
          <circle cx="9" cy="19.5" r="4.5" fill="#7BFAC4" />
        </svg>
        <span class="brand-text">NextMe <strong>AI</strong></span>
      </button>

      <div class="topbar-right">
        <button
          type="button"
          class="mode-switch-chip"
          :title="store.mode === 'demo' ? '当前为演示事件流，点击切换真实后端引擎' : '当前连接本地后端服务，点击切回演示事件流'"
          @click="toggleEngineMode"
        >
          <span class="mode-dot" :class="store.mode" />
          <span>{{ store.mode === 'demo' ? '演示事件流' : '真实后端引擎' }}</span>
        </button>

        <button
          type="button"
          class="icon-btn"
          aria-label="消息通知"
          :aria-expanded="drawer === 'notifications'"
          @click="openNotifications"
        >
          <i class="mdi mdi-bell-outline" aria-hidden="true" />
          <span v-if="store.unreadCount > 0" class="unread-badge">{{ store.unreadCount }}</span>
        </button>

        <div class="avatar-menu-wrap">
          <button
            type="button"
            class="avatar-btn"
            aria-label="个人菜单与高级工具"
            :aria-expanded="menuOpen"
            @click="menuOpen = !menuOpen"
          >
            <span>张</span>
          </button>

          <Transition name="fade-pop">
            <div v-if="menuOpen" class="glass-menu" role="menu">
              <div class="menu-head">
                <strong>NextMe AI 空间</strong>
                <small>性能档位：{{ tierLabel }}</small>
              </div>
              <button type="button" role="menuitem" @click="toggleEngineMode(); menuOpen = false">
                <i class="mdi mdi-swap-horizontal" aria-hidden="true" />
                {{ store.mode === 'demo' ? '切换到真实后端引擎' : '切换到演示事件流' }}
              </button>
              <button type="button" role="menuitem" @click="store.toggleReducedMotion(); menuOpen = false">
                <i class="mdi mdi-motion-pause-outline" aria-hidden="true" />
                {{ store.reducedMotion ? '恢复空间动效' : '减少动态效果' }}
              </button>
              <button type="button" role="menuitem" @click="goClassic('/workspace')">
                <i class="mdi mdi-view-dashboard-outline" aria-hidden="true" />
                经典求职工作台
              </button>
              <button type="button" role="menuitem" @click="goClassic('/workspace?view=history')">
                <i class="mdi mdi-briefcase-clock-outline" aria-hidden="true" />
                岗位库与历史记录
              </button>
              <button type="button" role="menuitem" @click="goClassic('/workspace?view=assets&capability=resume')">
                <i class="mdi mdi-file-document-edit-outline" aria-hidden="true" />
                完整简历编辑器
              </button>
              <button type="button" role="menuitem" @click="goClassic('/workspace?view=assets&capability=settings')">
                <i class="mdi mdi-tune-variant" aria-hidden="true" />
                模型与投递配置
              </button>
              <button v-if="store.phase !== 'idle'" type="button" role="menuitem" class="danger" @click="store.resetSession(); menuOpen = false">
                <i class="mdi mdi-restart" aria-hidden="true" />
                重置当前空间
              </button>
            </div>
          </Transition>
        </div>
      </div>
    </header>

    <!-- Recoverable Error Banner (never blocks context) -->
    <Transition name="fade-pop">
      <div v-if="store.errorState" class="error-toast" role="alert">
        <i class="mdi mdi-alert-circle-outline" aria-hidden="true" />
        <div>
          <strong>{{ store.errorState.message }}</strong>
          <p>{{ store.errorState.recoveryHint }}</p>
        </div>
        <div class="error-actions">
          <button v-if="store.mode === 'live'" type="button" @click="store.setMode('demo')">切到演示体验</button>
          <button type="button" @click="store.clearError()">知道了</button>
        </div>
      </div>
    </Transition>

    <!-- Main Single-Space Canvas -->
    <main id="main-content" class="space-canvas">
      <Transition name="scene-morph" mode="out-in">
        <!-- SCENE 1: Hero Quick-Launch + 4-Module Panoramic 3D Spatial Stage (24 : 22 : 28 : 26) -->
        <div
          v-if="store.scene === 'onboarding'"
          key="onboarding"
          class="onboarding-wrapper"
        >
          <HeroLaunchStrip />

          <div
            class="onboarding-grid"
            :class="{
              'stage-idle': store.phase === 'idle',
              'stage-processing': ['absorbing', 'parsing', 'optimizing'].includes(store.phase),
              'stage-ready': store.hasResumeReady,
            }"
          >
            <!-- Module 1 (24.5%): 3D Cylindrical Resume Chamber -->
            <ResumeChamber class="slot-chamber" />

            <!-- Module 2 (22%): AI Optimized Resume (always full height & rich) -->
            <ResumePreview
              class="slot-resume revealed"
              @inspect="openResumeDrawer"
            />

            <!-- Module 3 (27.5%): Recommended Careers + Glossy Start CTA -->
            <CareerRecommendations
              class="slot-careers revealed"
              @inspect-resume="openResumeDrawer"
            />

            <!-- Module 4 (26%): 3D AI Assistant Robot + Platform Status Orbit -->
            <PlatformOrbit class="slot-orbit revealed" />
          </div>
        </div>

        <!-- SCENE 2: Live Auto-Delivery Scene -->
        <ApplicationScene
          v-else
          key="running"
          @inspect-job="openJobDrawer"
          @open-records="openRecordsDrawer"
        />
      </Transition>
    </main>

    <!-- Floating Bottom Workflow Track -->
    <footer class="space-footer">
      <WorkflowTrack @open-records="openRecordsDrawer('applied')" />
    </footer>

    <!-- Unified Liquid-Glass Side Drawer (Resume Editor / Job Detail / Delivery Records / Notifications) -->
    <Transition name="drawer-slide">
      <div v-if="drawer" class="drawer-backdrop" @click.self="closeDrawer">
        <aside class="glass-drawer" role="dialog" aria-modal="true" :aria-label="drawerTitle">
          <header class="drawer-head">
            <h3>{{ drawerTitle }}</h3>
            <button type="button" class="drawer-close" aria-label="关闭面板" @click="closeDrawer">
              <i class="mdi mdi-close" />
            </button>
          </header>

          <!-- Resume Detail & Inline Tuning -->
          <div v-if="drawer === 'resume' && store.activeResumeVersion" class="drawer-body">
            <div class="drawer-card">
              <span class="drawer-tag">{{ store.activeResumeVersion.badge }} · 匹配 {{ store.activeResumeVersion.matchScore }}%</span>
              <h4>{{ store.activeResumeVersion.headline }}</h4>
              <div class="chip-wrap">
                <span v-for="skill in store.activeResumeVersion.skills" :key="skill">{{ skill }}</span>
              </div>
            </div>

            <label class="drawer-field">
              <span>AI 提炼的核心摘要（可就地微调）</span>
              <textarea v-model="editSummary" rows="3" maxlength="400" />
            </label>

            <label class="drawer-field">
              <span>自动打招呼话术</span>
              <textarea v-model="editGreeting" rows="4" maxlength="500" />
            </label>

            <div class="drawer-card">
              <h5>AI 优化要点</h5>
              <ul class="drawer-bullets">
                <li v-for="(item, idx) in store.activeResumeVersion.highlights" :key="idx">{{ item }}</li>
              </ul>
            </div>

            <div class="drawer-foot-actions">
              <button type="button" class="drawer-btn secondary" @click="goClassic('/workspace?view=assets&capability=resume')">
                打开完整简历排版器
              </button>
              <button type="button" class="drawer-btn primary" @click="saveResumeTweaks">
                保存微调
              </button>
            </div>
          </div>

          <!-- Job & Company Detail Inspector -->
          <div v-else-if="drawer === 'job' && inspectedJob" class="drawer-body">
            <div class="drawer-card">
              <span class="drawer-tag">{{ inspectedJob.platformName }} · 匹配度 {{ inspectedJob.matchScore }}%</span>
              <h4>{{ inspectedJob.title }}</h4>
              <p class="drawer-salary">{{ inspectedJob.salary }} · {{ inspectedJob.city }} · {{ inspectedJob.experience }} · {{ inspectedJob.education }}</p>
              <p class="drawer-company">{{ inspectedJob.company }}（{{ inspectedJob.industry }} · {{ inspectedJob.companyScale }}）</p>
            </div>

            <div class="drawer-card">
              <h5>AI 匹配依据</h5>
              <ul class="drawer-bullets">
                <li v-for="(reason, idx) in inspectedJob.matchReasons" :key="idx">{{ reason }}</li>
              </ul>
            </div>

            <div class="drawer-card" v-if="inspectedJob.jdHighlights.length">
              <h5>岗位核心亮点</h5>
              <ul class="drawer-bullets">
                <li v-for="(point, idx) in inspectedJob.jdHighlights" :key="idx">{{ point }}</li>
              </ul>
            </div>

            <div class="drawer-card reply-box" v-if="inspectedJob.replyMessage">
              <h5>{{ inspectedJob.recruiterName }} · {{ inspectedJob.recruiterTitle }} 回复</h5>
              <p>{{ inspectedJob.replyMessage }}</p>
            </div>
          </div>

          <!-- Delivery Records List (Filtered by Clicked Stat) -->
          <div v-else-if="drawer === 'records'" class="drawer-body">
            <div class="record-tabs" role="tablist">
              <button
                v-for="tab in recordTabs"
                :key="tab.key"
                type="button"
                role="tab"
                :aria-selected="recordFilter === tab.key"
                :class="{ active: recordFilter === tab.key }"
                @click="recordFilter = tab.key"
              >
                {{ tab.label }}
              </button>
            </div>

            <p v-if="!filteredJobs.length" class="drawer-empty">当前分类暂无记录，任务推进后将自动更新。</p>

            <ul v-else class="record-list">
              <li v-for="job in filteredJobs" :key="job.id">
                <button type="button" class="record-item" @click="openJobDrawer(job)">
                  <div>
                    <strong>{{ job.title }}</strong>
                    <small>{{ job.company }} · {{ job.salary }} · {{ job.platformName }}</small>
                  </div>
                  <span class="record-badge" :class="job.stage">{{ jobStageShort(job.stage) }}</span>
                </button>
              </li>
            </ul>
          </div>

          <!-- Notifications Feed -->
          <div v-else-if="drawer === 'notifications'" class="drawer-body">
            <p v-if="!store.notifications.length" class="drawer-empty">暂无新通知。上传简历或启动投递后，进度与回复会实时推送到这里。</p>
            <ul v-else class="notify-list">
              <li v-for="note in store.notifications" :key="note.id" class="notify-item" :class="note.tone">
                <div>
                  <strong>{{ note.title }}</strong>
                  <p>{{ note.detail }}</p>
                </div>
                <time>{{ note.time }}</time>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import gsap from 'gsap';
import type { LiveJobOpportunity } from '@/api/careerStream';
import type { StatFilterKey } from '@/components/career/ApplicationStats.vue';
import ApplicationScene from '@/components/career/ApplicationScene.vue';
import CareerRecommendations from '@/components/career/CareerRecommendations.vue';
import HeroLaunchStrip from '@/components/career/HeroLaunchStrip.vue';
import PlatformOrbit from '@/components/career/PlatformOrbit.vue';
import ResumeChamber from '@/components/career/ResumeChamber.vue';
import ResumePreview from '@/components/career/ResumePreview.vue';
import WorkflowTrack from '@/components/career/WorkflowTrack.vue';
import SpatialStageCanvas from '@/effects/SpatialStageCanvas.vue';
import { useCareerWorkspaceStore } from '@/stores/careerWorkspace';

const router = useRouter();
const store = useCareerWorkspaceStore();

const menuOpen = ref(false);
const drawer = ref<'resume' | 'job' | 'records' | 'notifications' | null>(null);
const inspectedJob = ref<LiveJobOpportunity | null>(null);
const recordFilter = ref<StatFilterKey>('applied');
const editSummary = ref('');
const editGreeting = ref('');

const tierLabel = computed(() => ({ high: '高画质', medium: '均衡', low: '节能/降动效' })[store.performanceTier]);

const drawerTitle = computed(() => {
  switch (drawer.value) {
    case 'resume':
      return 'AI 优化简历与打招呼语';
    case 'job':
      return '岗位与公司详情';
    case 'records':
      return `投递记录（${store.mode === 'demo' ? '演示数据' : '真实任务'}）`;
    case 'notifications':
      return '实时消息与回复';
    default:
      return '';
  }
});

const recordTabs: Array<{ key: StatFilterKey; label: string }> = [
  { key: 'scanned', label: '已扫描' },
  { key: 'matched', label: '已匹配' },
  { key: 'applied', label: '已投递' },
  { key: 'replied', label: '收到回复' },
];

const filteredJobs = computed(() => {
  if (recordFilter.value === 'scanned') return store.jobs;
  if (recordFilter.value === 'matched') {
    return store.jobs.filter((job) => ['matched', 'applying', 'applied', 'replied'].includes(job.stage));
  }
  if (recordFilter.value === 'applied') {
    return store.jobs.filter((job) => ['applied', 'replied'].includes(job.stage));
  }
  return store.jobs.filter((job) => job.stage === 'replied');
});

function toggleEngineMode() {
  store.setMode(store.mode === 'demo' ? 'live' : 'demo');
}

function goClassic(path: string) {
  menuOpen.value = false;
  closeDrawer();
  void router.push(path);
}

function openResumeDrawer() {
  if (!store.activeResumeVersion) return;
  editSummary.value = store.activeResumeVersion.summary;
  editGreeting.value = store.customGreeting || store.activeResumeVersion.greetingDraft;
  drawer.value = 'resume';
}

function saveResumeTweaks() {
  store.updateResumeSummary(editSummary.value.trim(), editGreeting.value.trim());
  closeDrawer();
}

function openJobDrawer(job: LiveJobOpportunity) {
  inspectedJob.value = job;
  drawer.value = 'job';
}

function openRecordsDrawer(filter: StatFilterKey) {
  recordFilter.value = filter;
  drawer.value = 'records';
}

function openNotifications() {
  menuOpen.value = false;
  store.markNotificationsRead();
  drawer.value = 'notifications';
}

function closeDrawer() {
  drawer.value = null;
}

function jobStageShort(stage: LiveJobOpportunity['stage']): string {
  return ({
    discovered: '已扫描',
    matched: '已匹配',
    applying: '投递中',
    applied: '已投递',
    replied: '已回复',
    skipped: '已跳过',
  })[stage];
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    if (drawer.value) closeDrawer();
    else if (menuOpen.value) menuOpen.value = false;
  }
}

function onDocumentClick(event: MouseEvent) {
  if (!menuOpen.value) return;
  const target = event.target as HTMLElement | null;
  if (!target?.closest('.avatar-menu-wrap')) {
    menuOpen.value = false;
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown);
  window.addEventListener('click', onDocumentClick);

  if (!store.reducedMotion) {
    // Choreographed editorial entrance cascade on first load
    gsap.from('.hero-launch', {
      opacity: 0,
      y: -16,
      duration: 0.72,
      ease: 'expo.out',
      clearProps: 'transform,opacity',
    });
    gsap.from('.onboarding-grid > *', {
      opacity: 0,
      y: 26,
      scale: 0.96,
      duration: 0.85,
      stagger: 0.09,
      delay: 0.1,
      ease: 'expo.out',
      clearProps: 'transform,opacity',
    });
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
  window.removeEventListener('click', onDocumentClick);
});
</script>

<style scoped lang="scss">
.nextme-space {
  position: relative;
  min-height: 100dvh;
  display: grid;
  grid-template-rows: auto 1fr auto;
  color: #102a30;
  font-family: Inter, 'PingFang SC', 'Microsoft YaHei', sans-serif;
  overflow-x: hidden;
}

.space-topbar {
  position: relative;
  z-index: 20;
  height: 62px;
  padding: 0 clamp(18px, 3vw, 42px);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.brand-mark {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  border: 0;
  background: transparent;
  padding: 4px;
  cursor: pointer;
}

.brand-glyph {
  width: 34px;
  height: 26px;
  filter: drop-shadow(0 4px 10px rgb(0 200 117 / 32%));
}

.brand-text {
  color: #102a30;
  font-size: 21px;
  font-weight: 800;
  letter-spacing: -0.025em;
}

.brand-text strong {
  color: #00a862;
  font-weight: 800;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.mode-switch-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 36px;
  padding: 0 13px;
  border-radius: 999px;
  border: 1px solid rgb(255 255 255 / 88%);
  background: rgb(255 255 255 / 70%);
  backdrop-filter: blur(14px);
  color: #27444a;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
  transition: background 160ms ease, border-color 160ms ease;
}

.mode-switch-chip:hover {
  background: rgb(255 255 255 / 92%);
  border-color: rgb(0 200 117 / 45%);
}

.mode-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.mode-dot.demo {
  background: #00c875;
  box-shadow: 0 0 8px rgb(0 200 117 / 65%);
}

.mode-dot.live {
  background: #008c50;
}

.icon-btn {
  position: relative;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 1px solid rgb(255 255 255 / 88%);
  background: rgb(255 255 255 / 72%);
  backdrop-filter: blur(14px);
  color: #102a30;
  font-size: 19px;
  display: grid;
  place-items: center;
  cursor: pointer;
}

.unread-badge {
  position: absolute;
  top: -2px;
  right: -2px;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 999px;
  background: #00b86b;
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
  display: grid;
  place-items: center;
}

.avatar-menu-wrap {
  position: relative;
}

.avatar-btn {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 2px solid rgb(255 255 255 / 92%);
  background: linear-gradient(145deg, #d7e7e8, #9bb9be);
  color: #102a30;
  font-size: 14px;
  font-weight: 750;
  display: grid;
  place-items: center;
  cursor: pointer;
  box-shadow: 0 6px 16px rgb(16 42 48 / 12%);
}

.glass-menu {
  position: absolute;
  top: 46px;
  right: 0;
  width: 224px;
  padding: 8px;
  border-radius: 20px;
  border: 1.5px solid rgb(255 255 255 / 92%);
  background: rgb(255 255 255 / 90%);
  backdrop-filter: blur(22px);
  box-shadow: 0 22px 48px rgb(16 42 48 / 14%);
  display: grid;
  gap: 2px;
}

.menu-head {
  padding: 8px 10px 10px;
  border-bottom: 1px solid rgb(16 42 48 / 8%);
  margin-bottom: 4px;
  display: grid;
  gap: 2px;
}

.menu-head strong {
  font-size: 13px;
  color: #102a30;
}

.menu-head small {
  font-size: 11px;
  color: #5b777c;
}

.glass-menu button {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 9px 10px;
  border: 0;
  border-radius: 11px;
  background: transparent;
  color: #203d43;
  font-size: 12.5px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.glass-menu button:hover {
  background: rgb(216 247 233 / 62%);
  color: #007744;
}

.glass-menu button.danger {
  color: #b4433a;
}

.error-toast {
  position: fixed;
  z-index: 35;
  top: 76px;
  left: 50%;
  transform: translateX(-50%);
  width: min(640px, calc(100% - 28px));
  padding: 13px 16px;
  border-radius: 18px;
  border: 1px solid rgb(212 96 86 / 35%);
  background: rgb(255 250 249 / 94%);
  backdrop-filter: blur(18px);
  box-shadow: 0 18px 36px rgb(16 42 48 / 12%);
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 12px;
}

.error-toast > i {
  color: #c7473e;
  font-size: 22px;
}

.error-toast strong {
  display: block;
  color: #7d2620;
  font-size: 13px;
}

.error-toast p {
  margin: 2px 0 0;
  color: #5b4341;
  font-size: 11.5px;
}

.error-actions {
  display: flex;
  gap: 6px;
}

.error-actions button {
  padding: 6px 11px;
  border-radius: 999px;
  border: 1px solid rgb(16 42 48 / 14%);
  background: #ffffff;
  color: #102a30;
  font-size: 11.5px;
  font-weight: 650;
  cursor: pointer;
}

.space-canvas {
  position: relative;
  z-index: 5;
  width: min(1560px, 100%);
  margin: 0 auto;
  padding: 2px clamp(16px, 2.4vw, 36px) 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
}

.onboarding-wrapper {
  width: 100%;
  display: grid;
  gap: clamp(14px, 2vh, 26px);
  align-items: center;
}

/* 4-module panoramic 3D spatial proportions: 24 : 22 : 28 : 26 */
.onboarding-grid {
  width: 100%;
  display: grid;
  grid-template-columns: 24.5fr 22fr 27.5fr 26fr;
  align-items: center;
  gap: clamp(10px, 1.3vw, 20px);
  perspective: 1600px;
}

.onboarding-grid.stage-idle .slot-resume,
.onboarding-grid.stage-idle .slot-careers,
.onboarding-grid.stage-idle .slot-orbit {
  opacity: 0.96;
  transform: translateY(0) scale(1);
  transition: opacity 420ms ease, transform 420ms ease;
}

.onboarding-grid .slot-resume.revealed,
.onboarding-grid .slot-careers.revealed,
.onboarding-grid .slot-orbit.revealed {
  opacity: 1;
  transform: translateY(0) scale(1);
}

.space-footer {
  position: relative;
  z-index: 6;
  padding: 4px 12px 14px;
}

/* Glass Side Drawer */
.drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: rgb(16 42 48 / 22%);
  backdrop-filter: blur(4px);
  display: flex;
  justify-content: flex-end;
}

.glass-drawer {
  width: min(440px, 94vw);
  height: 100%;
  padding: 22px 22px 26px;
  background: linear-gradient(170deg, rgb(255 255 255 / 92%) 0%, rgb(239 248 247 / 94%) 100%);
  backdrop-filter: blur(26px);
  border-left: 1.5px solid rgb(255 255 255 / 95%);
  box-shadow: -20px 0 50px rgb(16 42 48 / 14%);
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow: hidden;
}

.drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.drawer-head h3 {
  margin: 0;
  color: #102a30;
  font-size: 18px;
  font-weight: 800;
}

.drawer-close {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid rgb(16 42 48 / 12%);
  background: rgb(255 255 255 / 85%);
  color: #102a30;
  display: grid;
  place-items: center;
  cursor: pointer;
}

.drawer-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  display: grid;
  align-content: start;
  gap: 14px;
  padding-right: 4px;
}

.drawer-card {
  padding: 16px;
  border-radius: 18px;
  border: 1px solid rgb(255 255 255 / 92%);
  background: rgb(255 255 255 / 78%);
  display: grid;
  gap: 8px;
}

.drawer-tag {
  justify-self: start;
  padding: 3px 9px;
  border-radius: 999px;
  background: #d8f7e9;
  color: #007d48;
  font-size: 11px;
  font-weight: 700;
}

.drawer-card h4,
.drawer-card h5 {
  margin: 0;
  color: #102a30;
}

.drawer-salary {
  margin: 0;
  color: #008c50;
  font-weight: 700;
  font-size: 14px;
}

.drawer-company {
  margin: 0;
  color: #4b676d;
  font-size: 13px;
}

.chip-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip-wrap span {
  padding: 4px 10px;
  border-radius: 999px;
  background: #eef6f4;
  color: #204147;
  font-size: 11.5px;
  font-weight: 600;
}

.drawer-field {
  display: grid;
  gap: 6px;
}

.drawer-field span {
  color: #365258;
  font-size: 12px;
  font-weight: 700;
}

.drawer-field textarea {
  width: 100%;
  padding: 11px 12px;
  border-radius: 14px;
  border: 1px solid rgb(16 42 48 / 14%);
  background: rgb(255 255 255 / 92%);
  color: #102a30;
  font-size: 13px;
  line-height: 1.55;
  resize: vertical;
}

.drawer-bullets {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 6px;
  color: #335056;
  font-size: 13px;
  line-height: 1.55;
}

.reply-box {
  border-color: rgb(0 200 117 / 48%);
  background: rgb(225 250 239 / 75%);
}

.reply-box p {
  margin: 0;
  color: #102a30;
  font-size: 13px;
  line-height: 1.6;
}

.drawer-foot-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
}

.drawer-btn {
  height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.drawer-btn.primary {
  border: 0;
  background: linear-gradient(135deg, #00c875, #008c50);
  color: #ffffff;
}

.drawer-btn.secondary {
  border: 1px solid rgb(16 42 48 / 16%);
  background: #ffffff;
  color: #102a30;
}

.record-tabs {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  padding: 4px;
  border-radius: 999px;
  background: rgb(16 42 48 / 6%);
}

.record-tabs button {
  height: 32px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #4c686d;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}

.record-tabs button.active {
  background: #ffffff;
  color: #008c50;
  box-shadow: 0 4px 10px rgb(16 42 48 / 8%);
}

.drawer-empty {
  margin: 24px 0;
  text-align: center;
  color: #5b777c;
  font-size: 13px;
}

.record-list,
.notify-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 8px;
}

.record-item {
  width: 100%;
  padding: 12px 14px;
  border-radius: 15px;
  border: 1px solid rgb(255 255 255 / 92%);
  background: rgb(255 255 255 / 80%);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  text-align: left;
  cursor: pointer;
}

.record-item strong {
  display: block;
  color: #102a30;
  font-size: 13.5px;
}

.record-item small {
  color: #567378;
  font-size: 11.5px;
}

.record-badge {
  flex-shrink: 0;
  padding: 3px 9px;
  border-radius: 999px;
  background: #e6f2f1;
  color: #365258;
  font-size: 11px;
  font-weight: 700;
}

.record-badge.applied,
.record-badge.replied {
  background: #d8f7e9;
  color: #007d48;
}

.notify-item {
  padding: 13px 14px;
  border-radius: 15px;
  border: 1px solid rgb(255 255 255 / 92%);
  background: rgb(255 255 255 / 82%);
  display: flex;
  justify-content: space-between;
  gap: 10px;
}

.notify-item strong {
  display: block;
  color: #102a30;
  font-size: 13px;
}

.notify-item p {
  margin: 4px 0 0;
  color: #4f6a6f;
  font-size: 12px;
  line-height: 1.5;
}

.notify-item time {
  color: #779297;
  font-size: 11px;
  white-space: nowrap;
}

/* Transitions */
.scene-morph-enter-active,
.scene-morph-leave-active {
  transition: opacity 420ms ease, transform 460ms cubic-bezier(0.22, 1, 0.36, 1), filter 420ms ease;
}

.scene-morph-enter-from {
  opacity: 0;
  transform: scale(0.96) translateY(12px);
  filter: blur(6px);
}

.scene-morph-leave-to {
  opacity: 0;
  transform: scale(0.93);
  filter: blur(6px);
}

.fade-pop-enter-active,
.fade-pop-leave-active {
  transition: opacity 180ms ease, transform 180ms ease;
}

.fade-pop-enter-from,
.fade-pop-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

.drawer-slide-enter-active,
.drawer-slide-leave-active {
  transition: opacity 220ms ease;
}

.drawer-slide-enter-active .glass-drawer,
.drawer-slide-leave-active .glass-drawer {
  transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
}

.drawer-slide-enter-from,
.drawer-slide-leave-to {
  opacity: 0;
}

.drawer-slide-enter-from .glass-drawer,
.drawer-slide-leave-to .glass-drawer {
  transform: translateX(100%);
}

@media (max-width: 1180px) {
  .onboarding-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px;
  }
}

@media (max-width: 720px) {
  .space-topbar {
    height: 60px;
    padding: 0 14px;
  }

  .mode-switch-chip span:last-child {
    display: none;
  }

  .onboarding-grid {
    grid-template-columns: 1fr;
    gap: 16px;
  }

  .space-canvas {
    align-items: start;
    padding-top: 6px;
  }
}
</style>
