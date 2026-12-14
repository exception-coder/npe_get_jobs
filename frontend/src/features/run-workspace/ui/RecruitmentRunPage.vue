<template>
  <section class="workspace" :aria-labelledby="activeView === 'operate' ? 'workspace-title' : undefined">
    <template v-if="activeView === 'operate'">
      <div class="hero">
        <p class="eyebrow">{{ greeting }}</p>
        <h2 id="workspace-title">今天想找什么工作？</h2>
        <p class="hero-copy">选择招聘平台，填写目标岗位和城市。搜索结果将保存到岗位库。</p>

        <CareerGuide :key="selectedPlatformCode" :platform="selectedPlatformCode"
          @choose="goal = $event; focusGoal()" />
        <DeepseekSettings @ready="modelReady = $event" />

        <form class="intent-composer" @submit.prevent="start">
          <label class="sr-only" for="job-goal">目标岗位</label>
          <textarea id="job-goal" ref="goalInput" v-model="goal" rows="3" placeholder="例如：广州 Java 高级工程师，偏电商或供应链方向" @keydown.meta.enter="start" @keydown.ctrl.enter="start" />
          <div class="composer-foot">
            <button class="source-trigger" type="button" :aria-expanded="showSources" @click="setSources(!showSources)">
              <span :class="['source-dot', authenticated ? 'connected' : '']" aria-hidden="true" />{{ platformName }} {{ platformStatusLabel }}<i class="mdi mdi-chevron-down" aria-hidden="true" />
            </button>
            <button v-if="canStopSearch" class="find-button" type="button" :disabled="stopping" @click="stopCurrentSearch">
              {{ stopping ? '正在请求停止' : '停止寻找' }}
            </button>
            <button v-else class="find-button" type="submit" :disabled="busy || startingSearch || interpreting || !goal.trim() || !modelReady" :title="modelReady ? '' : '请先在上方配置模型服务'">
              <i :class="busy || startingSearch || interpreting ? 'mdi mdi-loading mdi-spin' : 'mdi mdi-arrow-up'" />{{ interpreting ? '正在理解' : snapshot?.status === 'STOPPING' ? '正在停止' : busy || startingSearch ? '正在寻找' : interpretedGoal?.confirmed && !intentDirty && interpretedGoal.rawGoal === goal.trim() ? '开始寻找' : '解析求职意向' }}
            </button>
          </div>
        </form>

        <RecruitmentIntentCard v-if="interpretedGoal?.card && interpretedGoal.rawGoal === goal.trim()"
          :goal="interpretedGoal" :saving="interpreting || busy" @dirty="intentDirty = true" @confirm="confirmIntent" />

        <div class="suggestions" aria-label="常用目标">
          <button v-for="item in suggestions" :key="item" type="button" @click="goal = item">{{ item }}</button>
        </div>
      </div>

      <Transition name="reveal">
        <section v-if="showSources" class="source-drawer" aria-labelledby="source-title">
          <div class="drawer-heading"><div><span>来源与条件</span><h3 id="source-title">从哪里找</h3></div><button type="button" aria-label="关闭" @click="setSources(false)"><i class="mdi mdi-close" /></button></div>
          <PlatformRail :model-value="selectedPlatform" :platforms="platforms" :status-label="platformStatusLabel" @update:model-value="selectPlatformSource" />
          <div class="platform-window">
            <div aria-live="polite">
              <p>{{ authenticated ? '工作台在独立 Chrome 窗口中使用此账号。' : sessionDescription }}</p>
              <p v-if="sessionWindowMessage">{{ sessionWindowMessage }}</p>
            </div>
            <div class="platform-window-actions">
              <button type="button" :disabled="sessionControlsBusy" @click="refreshSourceSession">重新检测登录</button>
              <button type="button" :disabled="sessionControlsBusy" @click="openSession">{{ sessionWindowAction }}</button>
            </div>
          </div>
          <div class="drawer-foot"><p>仅按意向卡中的目标职位搜索；区域、薪资等要求会与采集的岗位逐项匹配。</p></div>
        </section>
      </Transition>

      <section v-if="!authenticated && !showSources" class="login-notice" aria-live="polite">
        <span class="login-icon"><i class="mdi mdi-qrcode-scan" /></span>
        <div><strong>{{ platformName }} {{ platformStatusLabel }}</strong><p>{{ sessionDescription }}</p><p v-if="sessionWindowMessage">{{ sessionWindowMessage }}</p></div>
        <button type="button" :disabled="sessionControlsBusy" @click="openSession">{{ sessionWindowAction }}</button>
      </section>

      <section v-if="(snapshot && snapshot.stage !== 'CONTACT') || error" class="result-area" aria-live="polite">
        <div v-if="error" class="empty-result error" role="alert"><span>尚未开始搜索</span><h3>{{ error }}</h3><button type="button" @click="start">再试一次</button></div>

        <template v-else-if="snapshot">
          <div v-if="busy" class="searching-state">
            <span class="search-orbit"><i class="mdi mdi-sparkles" /></span>
            <div>
              <h3>{{ snapshot.status === 'STOPPING' ? '正在停止寻找…' : '正在寻找合适的岗位…' }}</h3>
              <p>已查看 {{ snapshot.discovered }} 个机会</p>
              <p v-if="snapshot.status === 'STOPPING'">当前操作结束后停止，已入库的岗位会保留。</p>
              <p v-if="progressUnavailable" role="status">暂时无法读取进度，正在重试。</p>
              <p v-if="stopError" role="alert">{{ stopError }}</p>
            </div>
          </div>

          <div v-else-if="snapshot.status === 'CANCELLED'" class="empty-result">
            <h3>已停止寻找</h3>
            <p>已入库的岗位可以在岗位库查看。</p>
            <button type="button" @click="activeView = 'history'">查看岗位库</button>
          </div>

          <div v-else-if="searchState === 'failed'" class="empty-result error" role="alert">
            <h3>本次搜索失败</h3>
            <p>{{ snapshot.error || '请检查平台连接和搜索条件后重试。' }}</p>
            <button type="button" :disabled="!modelReady" @click="start">再试一次</button>
            <button type="button" @click="activeView = 'history'">查看岗位库</button>
          </div>

          <template v-else>
            <header class="result-heading">
              <div>
                <h3>{{ snapshot.discovered ? "本次已查看 " + snapshot.discovered + " 个岗位" : "本次没有找到岗位" }}</h3>
              </div>
              <div class="result-actions">
                <button class="process-button" type="button" @click="activeView = 'history'">查看岗位库</button>
                <button class="process-button" type="button" @click="showProcess = !showProcess">{{ showProcess ? '收起过程' : '查看过程' }}<i class="mdi mdi-chevron-down" /></button>
              </div>
            </header>

            <div v-if="showProcess" class="process-strip">
              <span><i class="mdi mdi-check" />浏览 {{ snapshot.discovered }}</span><span><i class="mdi mdi-check" />通过过滤 {{ snapshot.filtered }}</span><span><i class="mdi mdi-check" />推荐 {{ snapshot.matched }}</span>
            </div>

            <div v-if="!snapshot.discovered" class="empty-result"><p>可以调整岗位关键词、城市后重新寻找。</p><button type="button" @click="focusGoal">调整求职意向</button></div>
          </template>
        </template>
      </section>
    </template>

    <JobLedgerPanel v-else-if="activeView === 'history'" :platform="selectedPlatformCode" :platform-title="platformName" :platforms="platforms"
      :search-state="searchState" :contact-busy="preparingContact || confirmingContact || busy" :revision="ledgerRevision"
      @contact="contactStoredJob" @update:platform="selectedPlatform = $event" @open-search="activeView = 'operate'">
      <template #delivery>
        <details v-if="selectedPlatform === 'boss'" class="delivery-tools">
          <summary>自动投递</summary>
          <TodayAutoDelivery :platform="selectedPlatform" @settled="ledgerRevision++" />
        </details>
        <p v-if="contactError" class="delivery-feedback" role="alert">{{ contactError }}</p>
        <p v-else-if="preparingContact" class="delivery-feedback" role="status">正在检查该岗位的投递入口…</p>
        <p v-else-if="snapshot?.stage === 'CONTACT' && busy" class="delivery-feedback" role="status">{{ progressUnavailable ? '暂时无法读取投递进度，正在重试。' : '正在投递并核对平台结果…' }}</p>
        <div v-if="snapshot?.stage === 'CONTACT' && (snapshot.error || snapshot.contactResults.length)" class="decision-bar" role="status">
          <div>
            <strong>{{ snapshot.error ? '投递未完成，请核对平台记录' : '沟通处理结果（文字与图片分别记录）' }}</strong>
            <span v-if="snapshot.error">{{ snapshot.error }}</span>
            <span v-if="snapshot.contactResults.some(result => result.reason === 'DRAFT_FILLED_NOT_SENT')">消息已填入 Boss 输入框，尚未发送，请在 Boss 中手动发送。</span>
            <span v-for="result in snapshot.contactResults.filter(result => result.reason !== 'DRAFT_FILLED_NOT_SENT')" :key="result.platformJobId">
              {{ result.reason === 'IMAGE_DELIVERED_TEXT_DRAFT_ONLY' ? '简历图片已送达，文字仅填入草稿' : result.reason === 'CONVERSATION_ESTABLISHED_TEXT_DRAFT_ONLY' ? '已建立沟通，文字仅填入草稿，未发送图片' : result.status === 'SUCCEEDED' ? '处理成功' : result.status === 'SKIPPED' ? '已跳过' : result.status === 'BLOCKED' ? '被平台阻止' : '未完成，请核对平台记录' }}{{ result.status !== 'SUCCEEDED' && result.reason ? `：${result.reason}` : '' }}
            </span>
          </div>
        </div>
      </template>
    </JobLedgerPanel>
    <CareerCapabilitiesPanel v-else :view="activeView" />

    <ContactConfirmationDialog
      :open="confirmDialog" :job="selectedJob" :platform-name="platformName" :draft-only="selectedPlatform === 'boss'"
      :greeting="contactGreeting" :preparation="contactPreparation" :submitting="confirmingContact"
      :error="contactError" @close="confirmDialog = false" @update:greeting="contactGreeting = $event" @confirm="confirmContact"
    />
    <CandidateIntroductionDialog
      :open="candidateIntroduction.dialogOpen.value" :initial-value="candidateIntroduction.introduction.value"
      :saving="candidateIntroduction.saving.value" :error="candidateIntroduction.error.value"
      @close="candidateIntroduction.dismiss" @save="candidateIntroduction.save" @clear-error="candidateIntroduction.clearError"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { workspaceView, type WorkspaceView } from '@/app/workspaceView';
import { builtInPlatforms, loadRecruitmentPlatforms, type PlatformCode } from '@/entities/recruitment-platform/model/platforms';
import DeepseekSettings from './DeepseekSettings.vue';
import TodayAutoDelivery from './TodayAutoDelivery.vue';
import { useCandidateIntroduction } from '@/features/candidate-introduction/model/useCandidateIntroduction';
import CandidateIntroductionDialog from '@/features/candidate-introduction/ui/CandidateIntroductionDialog.vue';
import {
  confirmWorkflowContact,
  confirmRecruitmentGoal,
  interpretRecruitmentGoal,
  loadActiveRecruitmentGoal,
  loadActiveSearch,
  loadCurrentPlatformSession,
  restoreCachedPlatformSession,
  loadPlatformSessionStatus,
  loadWorkflow,
  openPlatformSession,
  prepareWorkflowContact,
  startWorkflow,
  stopSearch,
  startJobWorkflow,
  type ContactPreparation,
  type BrowserSessionStatus,
  type RecruitmentJob,
  type RecruitmentGoal,
  type WorkflowSnapshot,
} from '@/shared/api/recruitment';
import CareerCapabilitiesPanel from './CareerCapabilitiesPanel.vue';
import ContactConfirmationDialog from './ContactConfirmationDialog.vue';
import JobLedgerPanel from './JobLedgerPanel.vue';
import CareerGuide from './CareerGuide.vue';
import PlatformRail from './PlatformRail.vue';
import RecruitmentIntentCard from './RecruitmentIntentCard.vue';

type SessionState = 'checking' | 'closed' | 'login' | 'guide' | 'unknown' | 'authenticated' | 'unavailable';
const route = useRoute();
const router = useRouter();
const CONTACT_GREETING_STORAGE_KEY = 'career-flow:last-contact-greeting';
const candidateIntroduction = useCandidateIntroduction();
const platforms = ref(builtInPlatforms);
const modelReady = ref(false);
const selectedPlatform = computed({
  get: () => typeof route.query.platform === 'string' ? route.query.platform : 'boss',
  set: (platform) => { void router.replace({ query: { ...route.query, platform } }); },
});
const activeView = computed<WorkspaceView>({
  get: () => workspaceView(route.query),
  set: (view) => {
    if (view !== activeView.value) void router.push({ query: { ...route.query, view, platform: selectedPlatform.value } });
  },
});
const showSources = computed(() => route.query.sources === 'open');
const showProcess = ref(false);
const goalInput = ref<HTMLTextAreaElement | null>(null);
const goal = ref(localStorage.getItem('career-flow:last-goal') ?? '');
const interpretedGoal = ref<RecruitmentGoal | null>(null);
const interpreting = ref(false);
const startingSearch = ref(false);
const stopping = ref(false);
const stopError = ref('');
const progressUnavailable = ref(false);
const intentDirty = ref(false);
const snapshot = ref<WorkflowSnapshot | null>(null);
const error = ref('');
const openingSession = ref(false);
const sessionWindowMessage = ref('');
const sessionId = ref('');
const sessionState = ref<SessionState>('checking');
const authenticated = computed(() => sessionState.value === 'authenticated');
const pendingStart = ref(false);
const confirmDialog = ref(false);
const selectedJobId = ref('');
const contactGreeting = ref(loadSavedContactGreeting());
const contactPreparation = ref<ContactPreparation | null>(null);
const preparingContact = ref(false);
const confirmingContact = ref(false);
const contactError = ref('');
const ledgerRevision = ref(0);
let pollTimer: number | undefined;
let sessionPollTimer: number | undefined;
let sessionCheck = 0;
let disposed = false;

const suggestions = ['Java 高级工程师', '产品经理', '前端工程师'];
const busy = computed(() => ['QUEUED', 'RUNNING', 'STOPPING'].includes(snapshot.value?.status ?? ''));
const searchState = computed(() => {
  const current = snapshot.value;
  if (!current || current.stage === 'CONTACT') return;
  if (busy.value) return 'running';
  if (current.status === 'FAILED' || current.status === 'BLOCKED') return 'failed';
  if (current.status === 'COMPLETED' && current.discovered === 0) return 'empty';
});
const canStopSearch = computed(() => busy.value && snapshot.value?.stage !== 'CONTACT'
  && snapshot.value?.status !== 'STOPPING');
const platformName = computed(() => platforms.value.find(({ id }) => id === selectedPlatform.value)?.title ?? selectedPlatform.value);
const selectedPlatformCode = computed(() => selectedPlatform.value as PlatformCode);
const platformStatusLabel = computed(() => ({ checking: '正在检查', closed: '登录窗口未打开', login: '待登录',
  guide: '待完成平台引导', unknown: '登录状态待确认', authenticated: '已登录', unavailable: '登录状态暂不可查' })[sessionState.value]);
const sessionControlsBusy = computed(() => openingSession.value || sessionState.value === 'checking');
const sessionWindowAction = computed(() => {
  if (openingSession.value) return '正在打开…';
  if (sessionState.value === 'checking') return '正在检查…';
  return sessionId.value ? '切换到平台窗口' : '打开登录窗口';
});
const sessionDescription = computed(() => ({
  checking: '正在检查工作台的独立 Chrome 窗口和登录缓存。',
  closed: '请使用工作台打开的独立 Chrome 登录。其他浏览器的登录状态各自保存。',
  login: pendingStart.value ? '请在独立 Chrome 窗口中登录，确认后将继续本次寻找。' : '请在独立 Chrome 窗口中完成登录。',
  guide: '请在独立 Chrome 窗口中完成 BOSS 的工作经历引导，再回到岗位页。',
  unknown: '请切到工作台的独立 Chrome 窗口，确认是否已进入平台的岗位页。',
  authenticated: '',
  unavailable: '暂时无法检查登录状态，可以尝试打开平台窗口。',
})[sessionState.value]);
const hour = new Date().getHours();
const greeting = hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好';
const selectedJob = computed(() => snapshot.value?.jobs.find((job) => job.platformJobId === selectedJobId.value) ?? null);

function loadSavedContactGreeting() {
  try { return localStorage.getItem(CONTACT_GREETING_STORAGE_KEY) ?? ''; }
  catch { return ''; }
}

loadRecruitmentPlatforms().then((value) => { platforms.value = value; }).catch(() => undefined);

async function start() {
  if (!modelReady.value) return;
  if (!goal.value.trim() || busy.value || startingSearch.value || interpreting.value) return;
  error.value = '';
  localStorage.setItem('career-flow:last-goal', goal.value.trim());
  if (!interpretedGoal.value?.card || interpretedGoal.value.rawGoal !== goal.value.trim()) {
    const submitted = goal.value.trim();
    interpreting.value = true;
    try {
      const parsed = await interpretRecruitmentGoal(submitted);
      if (submitted === goal.value.trim()) { interpretedGoal.value = parsed; intentDirty.value = false; }
    } catch (reason) {
      error.value = reason instanceof Error ? reason.message : '解析失败，请检查模型设置后重试';
    } finally { interpreting.value = false; }
    return;
  }
  if (!interpretedGoal.value.confirmed || intentDirty.value) {
    error.value = '请先在意向卡中确认条件'; return;
  }
  if (!authenticated.value) {
    pendingStart.value = true;
    if (sessionState.value !== 'checking') await openSession();
    return;
  }
  pendingStart.value = false;
  stopPolling(); resetContactSelection();
  startingSearch.value = true; stopError.value = ''; progressUnavailable.value = false;
  try {
    snapshot.value = await startWorkflow(selectedPlatform.value, interpretedGoal.value.id);
    schedulePoll();
  } catch (reason) {
    handleAuthenticationFailure(reason);
    error.value = reason instanceof Error ? reason.message : '暂时无法开始寻找';
  } finally { startingSearch.value = false; }
}

async function confirmIntent(card: import('@/shared/api/recruitment').IntentCard) {
  if (!interpretedGoal.value || interpreting.value || busy.value) return;
  const source = interpretedGoal.value;
  interpreting.value = true; error.value = '';
  try {
    const saved = await confirmRecruitmentGoal(source.id, card);
    if (source.rawGoal !== goal.value.trim()) return;
    interpretedGoal.value = saved; intentDirty.value = false;
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : '意向保存失败，请重试';
    return;
  } finally { interpreting.value = false; }
  await start();
}

async function openSession() {
  if (openingSession.value) return;
  const platform = selectedPlatform.value;
  const check = ++sessionCheck;
  stopSessionPolling();
  openingSession.value = true;
  sessionWindowMessage.value = '';
  try {
    const session = await openPlatformSession(platform);
    if (!isCurrentSessionCheck(platform, check)) return;
    sessionId.value = session.sessionId;
    sessionWindowMessage.value = session.reused ? '已复用平台窗口。如果未显示，请从任务栏切换到独立 Chrome。'
      : '已打开独立 Chrome 窗口。如果未显示，请从任务栏切换。';
    if (!authenticated.value) sessionState.value = 'checking';
    void pollSessionStatus(platform, session.sessionId, check);
  } catch {
    if (!isCurrentSessionCheck(platform, check)) return;
    sessionWindowMessage.value = '未能打开平台窗口，请检查浏览器服务后重试。';
    if (!authenticated.value) sessionState.value = 'unavailable';
  } finally {
    if (isCurrentSessionCheck(platform, check)) openingSession.value = false;
  }
}

function isCurrentSessionCheck(platform: string, check: number) {
  return !disposed && platform === selectedPlatform.value && check === sessionCheck;
}

function applySessionStatus(status: BrowserSessionStatus) {
  if (status.authenticated) sessionState.value = 'authenticated';
  else if (status.recoveryAction === 'OPEN_LOGIN_SESSION') sessionState.value = 'login';
  else if (status.recoveryAction === 'COMPLETE_PLATFORM_GUIDE') sessionState.value = 'guide';
  else sessionState.value = 'unknown';
}

async function restorePlatformSession(resumeStart = true) {
  const platform = selectedPlatform.value;
  const check = ++sessionCheck;
  stopSessionPolling();
  sessionState.value = 'checking';
  try {
    let current = await loadCurrentPlatformSession(platform);
    if (!isCurrentSessionCheck(platform, check)) return;
    if (!current?.sessionId && resumeStart && platform === 'boss') {
      current = await restoreCachedPlatformSession(platform);
    }
    if (!isCurrentSessionCheck(platform, check)) return;
    sessionId.value = current?.sessionId ?? '';
    if (current?.status) applySessionStatus(current.status);
    else sessionState.value = 'closed';
  } catch {
    if (!isCurrentSessionCheck(platform, check)) return;
    sessionState.value = 'unavailable';
  }
  if (pendingStart.value && (resumeStart || authenticated.value)) await start();
  if (isCurrentSessionCheck(platform, check)) scheduleSessionPoll(platform, sessionId.value, check);
}

async function pollSessionStatus(platform: string, id: string, check: number) {
  try {
    const status = await loadPlatformSessionStatus(platform, id);
    if (!isCurrentSessionCheck(platform, check)) return;
    applySessionStatus(status);
    if (authenticated.value && pendingStart.value) await start();
  } catch {
    if (!isCurrentSessionCheck(platform, check)) return;
    await restorePlatformSession(false);
    return;
  }
  if (isCurrentSessionCheck(platform, check)) scheduleSessionPoll(platform, id, check);
}

function scheduleSessionPoll(platform: string, id: string, check: number) {
  stopSessionPolling();
  if (!id) return;
  const delay = authenticated.value ? 5000 : 1500;
  sessionPollTimer = window.setTimeout(() => void pollSessionStatus(platform, id, check), delay);
}

async function contactStoredJob(jobId: string) {
  if (preparingContact.value || confirmingContact.value || busy.value) return;
  error.value = '';
  preparingContact.value = true;
  resetContactSelection();
  try {
    stopPolling();
    snapshot.value = await startJobWorkflow(jobId);
    selectedJobId.value = snapshot.value.jobs[0]?.platformJobId ?? '';
    if (!selectedJobId.value) contactError.value = snapshot.value.error || '该岗位暂时无法投递。';
  } catch (reason) {
    handleAuthenticationFailure(reason);
    contactError.value = reason instanceof Error ? reason.message : '无法准备岗位投递';
    return;
  } finally {
    preparingContact.value = false;
  }
  await prepareSelectedContact();
}

async function prepareSelectedContact() {
  if (!snapshot.value || !selectedJob.value || preparingContact.value) return;
  preparingContact.value = true;
  contactError.value = '';
  try {
    const result = await prepareWorkflowContact(snapshot.value.taskId, selectedJob.value.platformJobId);
    contactPreparation.value = result.results[0] ?? null;
    contactGreeting.value = contactGreeting.value || snapshot.value.contactGreeting || defaultGreeting(selectedJob.value);
    confirmDialog.value = true;
  } catch (reason) {
    handleAuthenticationFailure(reason);
    contactError.value = reason instanceof Error ? reason.message : '暂时无法检查沟通入口';
  } finally {
    preparingContact.value = false;
  }
}

async function confirmContact(options: import('@/shared/api/recruitment').ContactDeliveryOptions) {
  if (!snapshot.value || !selectedJob.value || contactPreparation.value?.status !== 'READY' || confirmingContact.value) return;
  const greetingText = contactGreeting.value.trim();
  if (!greetingText) return;
  confirmingContact.value = true;
  contactError.value = '';
  try {
    snapshot.value = await confirmWorkflowContact(snapshot.value.taskId, selectedJob.value.platformJobId, greetingText, options);
    confirmDialog.value = false;
    if (!busy.value) ledgerRevision.value++;
    schedulePoll();
  } catch (reason) {
    handleAuthenticationFailure(reason);
    contactError.value = reason instanceof Error ? reason.message : '暂时无法联系岗位';
  } finally {
    confirmingContact.value = false;
  }
}

function schedulePoll() {
  stopPolling();
  const current = snapshot.value;
  if (disposed || !current || !busy.value) return;
  pollTimer = window.setTimeout(async () => {
    try {
      const next = await loadWorkflow(current.taskId);
      if (snapshot.value !== current || disposed) return;
      snapshot.value = next;
      if (next.stage === 'CONTACT' && !busy.value) ledgerRevision.value++;
      progressUnavailable.value = false;
    } catch {
      if (snapshot.value !== current || disposed) return;
      progressUnavailable.value = true;
    }
    schedulePoll();
  }, progressUnavailable.value ? 2500 : 1200);
}

async function restoreActiveSearch(platform: string) {
  try {
    const active = await loadActiveSearch(platform);
    if (disposed || platform !== selectedPlatform.value || snapshot.value || startingSearch.value) return;
    snapshot.value = active;
    schedulePoll();
  } catch {
    if (disposed || platform !== selectedPlatform.value || snapshot.value || startingSearch.value) return;
    stopPolling();
    pollTimer = window.setTimeout(() => void restoreActiveSearch(platform), 2500);
  }
}

async function stopCurrentSearch() {
  const taskId = snapshot.value?.taskId;
  if (!taskId || !canStopSearch.value || stopping.value) return;
  stopping.value = true;
  stopError.value = '';
  try {
    const next = await stopSearch(taskId);
    if (disposed || snapshot.value?.taskId !== taskId || !busy.value) return;
    snapshot.value = next;
    progressUnavailable.value = false;
    schedulePoll();
  } catch {
    if (snapshot.value?.taskId === taskId) stopError.value = '未能提交停止请求，请再试一次。';
  } finally { stopping.value = false; }
}

function setSources(open: boolean) {
  void router.replace({ query: { ...route.query, sources: open ? 'open' : undefined } });
}

function refreshSourceSession() {
  if (!sessionControlsBusy.value) void restorePlatformSession();
}

function selectPlatformSource(platform: string) {
  if (platform === selectedPlatform.value) refreshSourceSession();
  else selectedPlatform.value = platform;
}
function focusGoal() { goalInput.value?.focus(); }
function stopPolling() { if (pollTimer) window.clearTimeout(pollTimer); pollTimer = undefined; }
function stopSessionPolling() { if (sessionPollTimer) window.clearTimeout(sessionPollTimer); sessionPollTimer = undefined; }
function resetContactSelection() {
  selectedJobId.value = '';
  contactGreeting.value = '';
  contactPreparation.value = null;
  contactError.value = '';
  confirmDialog.value = false;
}

function defaultGreeting(job: RecruitmentJob): string {
  const company = job.company ? `贵公司（${job.company}）` : '贵公司';
  return `您好，我关注到${company}的${job.title || '这个'}岗位，我的经验与岗位方向较匹配，希望进一步了解岗位职责与团队情况，谢谢。`;
}

function handleAuthenticationFailure(reason: unknown) {
  const message = reason instanceof Error ? reason.message : '';
  if (!message.includes('not authenticated') && !message.includes('AUTHENTICATION_REQUIRED')) return;
  sessionState.value = 'login';
  sessionWindowMessage.value = '平台登录已失效，请重新登录后继续。';
  scheduleSessionPoll(selectedPlatform.value, sessionId.value, sessionCheck);
}

watch(selectedPlatform, () => {
  stopPolling(); sessionId.value = ''; openingSession.value = false; pendingStart.value = false; sessionWindowMessage.value = ''; snapshot.value = null;
  error.value = ''; stopError.value = ''; progressUnavailable.value = false; resetContactSelection();
  void restorePlatformSession();
  void restoreActiveSearch(selectedPlatform.value);
});
watch(showSources, (open) => {
  if (open && (sessionState.value === 'closed' || sessionState.value === 'unavailable')) refreshSourceSession();
});
watch(goal, (value) => {
  if (interpretedGoal.value && interpretedGoal.value.rawGoal !== value.trim()) {
    interpretedGoal.value = null;
    pendingStart.value = false;
  }
});
watch(contactGreeting, value => {
  try { localStorage.setItem(CONTACT_GREETING_STORAGE_KEY, value); }
  catch { /* Keep contact flow usable if browser storage is disabled. */ }
});

onMounted(async () => {
  void candidateIntroduction.load();
  void restorePlatformSession();
  void restoreActiveSearch(selectedPlatform.value);
  const initialInput = goal.value;
  try {
    const activeGoal = await loadActiveRecruitmentGoal();
    if (activeGoal && goal.value === initialInput && (!initialInput || initialInput === activeGoal.rawGoal)) {
      goal.value = activeGoal.rawGoal;
      interpretedGoal.value = activeGoal;
    }
  } catch {
    // The editor remains usable when no backend goal exists yet.
  }
});
onBeforeUnmount(() => { disposed = true; stopPolling(); stopSessionPolling(); });
</script>

<style scoped lang="scss">
.workspace { width: min(1200px, 100% - 2 * var(--page-padding)); margin: 0 auto; padding: 12px 0 80px; }.hero { max-width: 880px; margin: 0 auto; padding-top: 8px; }.eyebrow { margin: 0 0 10px; color: var(--accent); font-size: var(--meta-size); font-weight: 700; }.hero h2 { margin: 0; color: var(--ink-strong); font: 650 var(--page-title)/1.4 var(--font-display); }.hero-copy { margin: 6px 0 16px; color: var(--ink-muted); font-size: var(--body-size); }.intent-composer { padding: 18px; border-radius: var(--radius-panel); background: var(--surface); border: 1px solid var(--line); }.intent-composer textarea { display: block; width: 100%; min-height: 92px; resize: vertical; border: 0; outline: 0; background: transparent; color: var(--ink-strong); font-size: 18px; line-height: 1.55; }.intent-composer textarea::placeholder { color: var(--ink-faint); }.composer-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; }.source-trigger { display: inline-flex; min-height: 34px; align-items: center; gap: 7px; border: 0; border-radius: 17px; background: var(--surface-subtle); padding: 0 11px; color: var(--ink-muted); font-size: var(--meta-size); cursor: pointer; }.source-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--warning); }.source-dot.connected { background: var(--success); }.find-button { display: inline-flex; min-height: max(40px, var(--control-height)); align-items: center; gap: 8px; border: 0; border-radius: 20px; background: var(--ink-strong); padding: 0 17px; color: white; font-size: var(--meta-size); font-weight: 700; cursor: pointer; }.find-button i { display: grid; width: 22px; height: 22px; place-items: center; border-radius: 50%; background: rgb(255 255 255 / 13%); }.find-button:disabled { cursor: not-allowed; opacity: .38; }.suggestions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 13px; }.suggestions button { min-height: 30px; border: 0; border-radius: 15px; background: transparent; padding: 0 11px; color: var(--ink-faint); font-size: var(--meta-size); cursor: pointer; }.suggestions button:hover { background: var(--selection); color: var(--ink); }
.goal-config { margin-top: 12px; padding: 13px 15px; border: 1px solid color-mix(in srgb, var(--success) 20%, transparent); border-radius: 13px; background: color-mix(in srgb, var(--surface) 78%, transparent); }.goal-config-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; }.goal-config-heading span { color: var(--success); font-size: var(--meta-size); font-weight: 700; }.goal-config-heading small { color: var(--ink-faint); font-size: var(--meta-size); }.goal-config > p { margin: 8px 0 10px; color: var(--ink-muted); font-size: var(--meta-size); line-height: 1.5; }.goal-chips { display: flex; flex-wrap: wrap; gap: 6px; }.goal-chips span { border-radius: 11px; background: var(--surface-subtle); padding: 5px 9px; color: var(--ink-muted); font-size: var(--meta-size); }
.source-drawer { max-width: 760px; margin: 18px auto 0; padding: 22px; border-radius: 14px; background: color-mix(in srgb, var(--surface) 72%, transparent); }.drawer-heading { display: flex; align-items: flex-start; justify-content: space-between; }.drawer-heading span { color: var(--ink-faint); font-size: var(--meta-size); font-weight: 700; letter-spacing: .1em; }.drawer-heading h3 { margin: 4px 0 18px; color: var(--ink-strong); font: 560 20px var(--font-display); }.drawer-heading > button { border: 0; background: transparent; color: var(--ink-faint); cursor: pointer; }.source-drawer :deep(.platform-rail) { margin-bottom: 16px; }.drawer-foot { display: flex; align-items: center; justify-content: space-between; gap: 18px; }.drawer-foot p { max-width: 520px; margin: 0; color: var(--ink-faint); font-size: var(--meta-size); line-height: 1.55; }
.login-notice { display: grid; grid-template-columns: auto 1fr auto; max-width: 760px; align-items: center; gap: 14px; margin: 28px auto 0; padding: 14px 16px; border-radius: 12px; background: #f0e8da; }.login-icon { display: grid; width: 38px; height: 38px; place-items: center; border-radius: 50%; background: var(--surface); color: var(--warning); }.login-notice strong { color: var(--ink-strong); font-size: var(--meta-size); }.login-notice p { margin: 3px 0 0; color: var(--ink-muted); font-size: var(--meta-size); }.login-notice button, .empty-result button { min-height: 34px; border: 0; border-radius: 17px; background: var(--surface); padding: 0 13px; color: var(--ink); font-size: var(--meta-size); font-weight: 700; cursor: pointer; }
.result-area { max-width: 900px; margin: 72px auto 0; }.searching-state { display: flex; align-items: center; justify-content: center; gap: 18px; min-height: 180px; }.search-orbit { display: grid; width: 54px; height: 54px; place-items: center; border-radius: 50%; background: var(--selection); color: var(--accent); animation: breathe 1.8s ease-in-out infinite; }.searching-state h3 { margin: 0; color: var(--ink-strong); font: 560 20px var(--font-display); }.searching-state p { margin: 5px 0 0; color: var(--ink-faint); font-size: var(--meta-size); }.result-heading { display: flex; align-items: end; justify-content: space-between; gap: 20px; margin-bottom: 24px; }.result-heading span, .empty-result > span { color: var(--accent); font-size: var(--meta-size); font-weight: 750; letter-spacing: .1em; }.result-heading h3, .empty-result h3 { margin: 6px 0 0; color: var(--ink-strong); font: 560 27px var(--font-display); letter-spacing: -.02em; }.process-button { border: 0; background: transparent; color: var(--ink-faint); font-size: var(--meta-size); cursor: pointer; }.process-strip { display: flex; flex-wrap: wrap; gap: 17px; margin: -7px 0 22px; color: var(--ink-faint); font-size: var(--meta-size); }.process-strip i { color: var(--success); }.job-cards { display: grid; gap: 12px; }.empty-result { padding: 44px 0; text-align: center; }.empty-result p { color: var(--ink-muted); font-size: var(--meta-size); }.empty-result button { margin-top: 10px; }.empty-result.error { color: var(--danger); }.decision-bar { position: sticky; z-index: 20; bottom: 18px; display: flex; align-items: center; justify-content: space-between; gap: 20px; margin-top: 18px; padding: 15px 18px; border-radius: 14px; background: var(--accent); color: white; box-shadow: var(--shadow-elevated); }.decision-bar div { display: grid; gap: 3px; }.decision-bar strong { font-size: var(--meta-size); }.decision-bar span { color: rgb(255 255 255 / 62%); font-size: var(--meta-size); }.decision-bar button { display: inline-flex; min-height: 36px; align-items: center; gap: 6px; border: 0; border-radius: 18px; background: white; padding: 0 14px; color: var(--ink-strong); font-size: var(--meta-size); font-weight: 750; cursor: pointer; }.decision-bar button:disabled { cursor: not-allowed; opacity: .4; }
.reveal-enter-active, .reveal-leave-active { transition: opacity var(--motion-normal), transform var(--motion-normal); }.reveal-enter-from, .reveal-leave-to { opacity: 0; transform: translateY(-8px); }@keyframes breathe { 50% { transform: scale(1.08); } }
@media (max-width: 760px) { .workspace { padding-top: 6px; }.hero h2 { font-size: var(--page-title); }.hero-copy { margin-bottom: 22px; }.intent-composer { padding: 15px; border-radius: 15px; }.intent-composer textarea { min-height: 110px; font-size: 16px; }.composer-foot { align-items: stretch; flex-direction: column; }.find-button { justify-content: center; }.login-notice { grid-template-columns: auto 1fr; }.login-notice button { grid-column: 1 / -1; width: 100%; }.source-drawer { padding: 17px; }.drawer-foot, .result-heading, .decision-bar { align-items: flex-start; flex-direction: column; }.decision-bar button { width: 100%; justify-content: center; }.result-area { margin-top: 52px; } }

.result-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.empty-result.error button + button { margin-left: 8px; }
.platform-window { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; }
.platform-window p { color: var(--ink-muted); font-size: var(--meta-size); }
.platform-window button { min-height: 34px; padding: 0 12px; border: 1px solid var(--line); border-radius: 8px; color: var(--ink); background: var(--surface); cursor: pointer; }
.platform-window-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.platform-window button:disabled { cursor: wait; opacity: .55; }
.delivery-tools { margin-bottom: 14px; }
.delivery-tools > summary { width: fit-content; padding: 8px 12px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--surface); color: var(--accent); cursor: pointer; font-size: var(--meta-size); }
.delivery-feedback { color: var(--ink-muted); margin: 8px 0 14px; font-size: var(--meta-size); }
.delivery-feedback[role='alert'] { color: var(--danger); }
.decision-bar { position: static; margin: 0 0 14px; }
</style>
