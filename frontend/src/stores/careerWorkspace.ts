import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import {
  createCareerStreamClient,
  DEFAULT_PLATFORMS,
  type CandidateSummary,
  type CareerStreamClient,
  type CareerStreamEvent,
  type IntakePayload,
  type LiveJobOpportunity,
  type PlatformStatusItem,
  type RecommendedCareer,
  type StreamMode,
  type TailoredResumeVersion,
} from '@/api/careerStream';

export type WorkspacePhase =
  | 'idle'
  | 'absorbing'
  | 'parsing'
  | 'optimizing'
  | 'ready'
  | 'launching'
  | 'delivering'
  | 'paused'
  | 'completed'
  | 'failed';

export type EffectSignalType =
  | 'idle'
  | 'absorb'
  | 'scan'
  | 'converge'
  | 'burst'
  | 'launch-wave'
  | 'beam'
  | 'matched'
  | 'applied'
  | 'pause'
  | 'complete';

export interface EffectSignal {
  id: number;
  type: EffectSignalType;
  platformId?: string;
}

export interface WorkspaceNotification {
  id: string;
  title: string;
  detail: string;
  time: string;
  unread: boolean;
  tone: 'emerald' | 'info' | 'warning';
}

export type PerformanceTier = 'high' | 'medium' | 'low';

function detectPerformanceTier(): PerformanceTier {
  if (typeof window === 'undefined') return 'medium';
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'low';
  const cores = navigator.hardwareConcurrency ?? 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  if (cores <= 2 || memory <= 2) return 'low';
  if (cores <= 4 || memory <= 4) return 'medium';
  return 'high';
}

export const useCareerWorkspaceStore = defineStore('careerWorkspace', () => {
  const mode = ref<StreamMode>('demo');
  const phase = ref<WorkspacePhase>('idle');
  const scene = ref<'onboarding' | 'running'>('onboarding');
  const inputMode = ref<'upload' | 'quick'>('upload');

  const uploadedFileName = ref('');
  const uploadedResumeText = ref('');
  const statusHint = ref('说一句求职意向与自我介绍，或拖入简历（可选）即刻启动');
  const optimizationProgress = ref(0);

  const naturalIntent = ref('');

  const profile = ref<CandidateSummary | null>(null);
  const resumeVersions = ref<TailoredResumeVersion[]>([]);
  const recommendations = ref<RecommendedCareer[]>([]);
  const selectedCareerId = ref<string>('');
  const customGreeting = ref('');

  const platforms = ref<PlatformStatusItem[]>(DEFAULT_PLATFORMS.map((item) => ({ ...item })));
  const deliveryProgress = ref(0);
  const completionSummary = ref('');

  const stats = ref({
    scanned: 0,
    matched: 0,
    applied: 0,
    replied: 0,
  });

  const jobs = ref<LiveJobOpportunity[]>([]);
  const activeJobId = ref<string>('');
  const notifications = ref<WorkspaceNotification[]>([]);
  const errorState = ref<{ message: string; recoveryHint: string } | null>(null);

  const performanceTier = ref<PerformanceTier>(detectPerformanceTier());
  const reducedMotion = ref(
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );

  const effectSignal = ref<EffectSignal>({ id: 0, type: 'idle' });
  let client: CareerStreamClient = createCareerStreamClient(mode.value);
  let unsubscribe: (() => void) | null = null;

  function triggerEffect(type: EffectSignalType, platformId?: string) {
    effectSignal.value = { id: effectSignal.value.id + 1, type, platformId };
  }

  function pushNotification(title: string, detail: string, tone: WorkspaceNotification['tone'] = 'emerald') {
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    notifications.value.unshift({
      id: `${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
      title,
      detail,
      time,
      unread: true,
      tone,
    });
    if (notifications.value.length > 24) notifications.value.pop();
  }

  const activeCareer = computed(
    () => recommendations.value.find((item) => item.id === selectedCareerId.value) ?? recommendations.value[0] ?? null,
  );

  const activeResumeVersion = computed(
    () => resumeVersions.value.find((item) => item.careerId === selectedCareerId.value) ?? resumeVersions.value[0] ?? null,
  );

  const activeJob = computed(
    () => jobs.value.find((item) => item.id === activeJobId.value) ?? jobs.value[0] ?? null,
  );

  const unreadCount = computed(() => notifications.value.filter((item) => item.unread).length);

  const workflowStep = computed<0 | 1 | 2 | 3>(() => {
    if (phase.value === 'completed') return 3;
    if (phase.value === 'launching' || phase.value === 'delivering' || phase.value === 'paused') return 2;
    if (phase.value === 'optimizing' || phase.value === 'ready') return 1;
    return 0;
  });

  const hasResumeReady = computed(() => resumeVersions.value.length > 0 && Boolean(activeResumeVersion.value));
  const hasRecommendations = computed(() => recommendations.value.length > 0);
  const canStartDelivery = computed(() => hasResumeReady.value && hasRecommendations.value && phase.value === 'ready');

  function bindClient(nextClient: CareerStreamClient) {
    unsubscribe?.();
    client.stopAll();
    client = nextClient;
    unsubscribe = client.subscribe(handleStreamEvent);
  }

  function handleStreamEvent(event: CareerStreamEvent) {
    switch (event.type) {
      case 'resume.parsing':
        phase.value = 'parsing';
        errorState.value = null;
        uploadedFileName.value = event.payload.fileName;
        statusHint.value = event.payload.hint;
        optimizationProgress.value = 18;
        triggerEffect('scan');
        break;

      case 'resume.optimizing':
        phase.value = 'optimizing';
        optimizationProgress.value = event.payload.progress;
        statusHint.value = event.payload.message;
        triggerEffect('converge');
        break;

      case 'resume.completed':
        profile.value = event.payload.profile;
        resumeVersions.value = event.payload.versions;
        optimizationProgress.value = 100;
        statusHint.value = 'AI 简历重塑完成，正在匹配最佳职业方向';
        if (event.payload.versions[0]) {
          selectedCareerId.value = event.payload.versions[0].careerId;
          customGreeting.value = event.payload.versions[0].greetingDraft;
        }
        triggerEffect('burst');
        pushNotification('AI 简历已优化', `已生成 ${event.payload.versions.length} 个定向求职版本`, 'emerald');
        break;

      case 'career.recommended':
        recommendations.value = event.payload.recommendations;
        if (!selectedCareerId.value && event.payload.recommendations[0]) {
          selectedCareerId.value = event.payload.recommendations[0].id;
        }
        phase.value = 'ready';
        statusHint.value = '确认推荐方向与简历版本，一键启动自动投递';
        break;

      case 'platform.connected': {
        const target = platforms.value.find((item) => item.id === event.payload.platformId);
        if (target) {
          target.status = event.payload.status;
          if (typeof event.payload.appliedCount === 'number') {
            target.appliedCount = event.payload.appliedCount;
          }
        }
        break;
      }

      case 'job.discovered':
        stats.value.scanned = event.payload.scannedTotal;
        if (!jobs.value.some((item) => item.id === event.payload.job.id)) {
          jobs.value.unshift(event.payload.job);
        }
        activeJobId.value = event.payload.job.id;
        break;

      case 'job.matched': {
        stats.value.matched = event.payload.matchedTotal;
        const job = jobs.value.find((item) => item.id === event.payload.jobId);
        if (job) {
          job.stage = 'matched';
          job.matchScore = event.payload.matchScore;
          job.matchReasons = event.payload.matchReasons;
        }
        activeJobId.value = event.payload.jobId;
        triggerEffect('matched');
        break;
      }

      case 'job.applying': {
        const job = jobs.value.find((item) => item.id === event.payload.jobId);
        if (job) job.stage = 'applying';
        activeJobId.value = event.payload.jobId;
        triggerEffect('beam', event.payload.platformId);
        break;
      }

      case 'job.applied': {
        stats.value.applied = event.payload.appliedTotal;
        deliveryProgress.value = event.payload.progress;
        const job = jobs.value.find((item) => item.id === event.payload.jobId);
        if (job) job.stage = 'applied';
        const platform = platforms.value.find((item) => item.id === event.payload.platformId);
        if (platform) {
          platform.appliedCount = event.payload.platformAppliedCount;
        }
        triggerEffect('applied', event.payload.platformId);
        break;
      }

      case 'job.replied': {
        stats.value.replied = event.payload.repliedTotal;
        const job = jobs.value.find((item) => item.id === event.payload.jobId);
        if (job) {
          job.stage = 'replied';
          job.replyMessage = event.payload.message;
        }
        pushNotification(
          `收到 ${event.payload.company} 回复`,
          `${event.payload.recruiterName}：${event.payload.message}`,
          'emerald',
        );
        break;
      }

      case 'task.paused':
        phase.value = 'paused';
        platforms.value.forEach((platform) => {
          if (platform.status === 'delivering') platform.status = 'paused';
        });
        statusHint.value = event.payload.reason;
        triggerEffect('pause');
        break;

      case 'task.completed':
        phase.value = 'completed';
        deliveryProgress.value = 100;
        completionSummary.value = event.payload.summary;
        statusHint.value = '本轮自动投递已完成';
        triggerEffect('complete');
        pushNotification('自动投递完成', event.payload.summary, 'emerald');
        break;

      case 'task.failed':
        phase.value = 'failed';
        errorState.value = event.payload;
        statusHint.value = event.payload.message;
        pushNotification('任务出现异常', event.payload.message, 'warning');
        break;
    }
  }

  bindClient(client);

  function setMode(nextMode: StreamMode) {
    if (mode.value === nextMode) return;
    mode.value = nextMode;
    resetSession();
    bindClient(createCareerStreamClient(nextMode));
  }

  function toggleReducedMotion() {
    reducedMotion.value = !reducedMotion.value;
    performanceTier.value = reducedMotion.value ? 'low' : detectPerformanceTier();
  }

  function selectCareer(careerId: string) {
    selectedCareerId.value = careerId;
    const matchedVersion = resumeVersions.value.find((item) => item.careerId === careerId);
    if (matchedVersion) {
      customGreeting.value = matchedVersion.greetingDraft;
    }
  }

  function togglePlatform(platformId: string) {
    const item = platforms.value.find((platform) => platform.id === platformId);
    if (!item || platformId === 'more') return;
    item.enabled = !item.enabled;
  }

  function updateResumeSummary(summary: string, greeting: string) {
    const version = activeResumeVersion.value;
    if (version) {
      version.summary = summary;
      version.greetingDraft = greeting;
    }
    customGreeting.value = greeting;
  }

  async function submitResumeFile(file: File) {
    errorState.value = null;
    scene.value = 'onboarding';
    phase.value = 'absorbing';
    uploadedFileName.value = file.name;
    statusHint.value = '解析舱已开启，正在吸入简历…';
    triggerEffect('absorb');

    let rawText = '';
    if (/\.(txt|md|json|csv)$/i.test(file.name) && file.size < 400_000) {
      try {
        rawText = await file.text();
      } catch {
        rawText = '';
      }
    }

    uploadedResumeText.value = rawText;

    await new Promise((resolve) => window.setTimeout(resolve, reducedMotion.value ? 120 : 600));
    await client.startIntake({
      sourceType: 'file',
      fileName: file.name,
      naturalIntent: naturalIntent.value.trim() || undefined,
      rawText,
    });
  }

  async function submitSampleResume() {
    errorState.value = null;
    scene.value = 'onboarding';
    phase.value = 'absorbing';
    uploadedFileName.value = '简历.pdf';
    uploadedResumeText.value = '5年 Java 后端与 AI 应用开发经验，主导 LLM Agent 与高并发系统交付，期望广州 FDE 工程师或 AI 应用工程师，25-45K';
    if (!naturalIntent.value.trim()) {
      naturalIntent.value = uploadedResumeText.value;
    }
    statusHint.value = '解析舱已开启，正在吸入示例简历…';
    triggerEffect('absorb');

    await new Promise((resolve) => window.setTimeout(resolve, reducedMotion.value ? 120 : 600));
    await client.startIntake({
      sourceType: 'file',
      fileName: '简历.pdf',
      naturalIntent: naturalIntent.value.trim(),
      rawText: uploadedResumeText.value,
    });
  }

  async function submitQuickStart() {
    const intent = naturalIntent.value.trim();
    if (!intent && !uploadedFileName.value) {
      errorState.value = {
        message: '请用一句话介绍自己和求职意向，或拖入左侧简历（可选）',
        recoveryHint: '例如：5年Java后端与AI应用开发经验，想在广州找AI应用工程师，25K+，不考虑外包',
      };
      return;
    }
    errorState.value = null;
    scene.value = 'onboarding';
    phase.value = 'absorbing';
    const displayLabel = uploadedFileName.value || (intent.length > 18 ? `${intent.slice(0, 18)}…` : intent);
    if (!uploadedFileName.value) {
      uploadedFileName.value = displayLabel;
    }
    statusHint.value = '已接收求职意向，正在自动判定岗位方向与年限区间…';
    triggerEffect('absorb');

    await new Promise((resolve) => window.setTimeout(resolve, reducedMotion.value ? 120 : 520));
    await client.startIntake({
      sourceType: uploadedResumeText.value ? 'file' : 'quick-start',
      fileName: displayLabel,
      naturalIntent: intent,
      rawText: uploadedResumeText.value || undefined,
    });
  }

  async function launchDelivery() {
    if (!activeCareer.value || !activeResumeVersion.value) return;
    errorState.value = null;
    deliveryProgress.value = 0;
    completionSummary.value = '';
    stats.value = { scanned: 0, matched: 0, applied: 0, replied: 0 };
    jobs.value = [];
    activeJobId.value = '';

    const enabledIds = platforms.value.filter((item) => item.enabled && item.id !== 'more').map((item) => item.id);
    if (!enabledIds.length) {
      platforms.value[0].enabled = true;
      enabledIds.push(platforms.value[0].id);
    }

    platforms.value.forEach((platform) => {
      platform.appliedCount = 0;
      platform.status = platform.enabled ? 'queued' : 'idle';
    });

    phase.value = 'launching';
    triggerEffect('launch-wave');

    await new Promise((resolve) => window.setTimeout(resolve, reducedMotion.value ? 80 : 480));
    scene.value = 'running';
    phase.value = 'delivering';

    await client.startDelivery({
      career: activeCareer.value,
      resumeVersion: activeResumeVersion.value,
      enabledPlatformIds: enabledIds,
      greeting: customGreeting.value.trim() || activeResumeVersion.value.greetingDraft,
      rawGoalText: naturalIntent.value.trim() || `${activeCareer.value.city} ${activeCareer.value.title} ${activeCareer.value.experience}`,
      goalId: client.getLiveGoal()?.id ?? null,
    });
  }

  async function pauseDelivery() {
    if (phase.value !== 'delivering') return;
    await client.pauseDelivery();
  }

  async function resumeDelivery() {
    if (phase.value !== 'paused') return;
    phase.value = 'delivering';
    statusHint.value = '已恢复自动投递…';
    platforms.value.forEach((platform) => {
      if (platform.status === 'paused') platform.status = 'delivering';
    });
    await client.resumeDelivery();
  }

  function returnToSelection() {
    client.stopAll();
    scene.value = 'onboarding';
    if (hasRecommendations.value) {
      phase.value = 'ready';
      statusHint.value = '可以切换目标方向或调整简历后再次启动投递';
    } else {
      phase.value = 'idle';
    }
    errorState.value = null;
  }

  function resetSession() {
    client.stopAll();
    phase.value = 'idle';
    scene.value = 'onboarding';
    uploadedFileName.value = '';
    uploadedResumeText.value = '';
    naturalIntent.value = '';
    statusHint.value = '说一句求职意向与自我介绍，或拖入简历（可选）即刻启动';
    optimizationProgress.value = 0;
    profile.value = null;
    resumeVersions.value = [];
    recommendations.value = [];
    selectedCareerId.value = '';
    deliveryProgress.value = 0;
    completionSummary.value = '';
    stats.value = { scanned: 0, matched: 0, applied: 0, replied: 0 };
    jobs.value = [];
    activeJobId.value = '';
    errorState.value = null;
    platforms.value = DEFAULT_PLATFORMS.map((item) => ({ ...item }));
    triggerEffect('idle');
  }

  function markNotificationsRead() {
    notifications.value.forEach((item) => { item.unread = false; });
  }

  function clearError() {
    errorState.value = null;
    if (phase.value === 'failed') {
      phase.value = hasRecommendations.value ? 'ready' : 'idle';
    }
  }

  return {
    mode,
    phase,
    scene,
    inputMode,
    uploadedFileName,
    uploadedResumeText,
    naturalIntent,
    statusHint,
    optimizationProgress,
    profile,
    resumeVersions,
    recommendations,
    selectedCareerId,
    customGreeting,
    platforms,
    deliveryProgress,
    completionSummary,
    stats,
    jobs,
    activeJobId,
    activeJob,
    notifications,
    unreadCount,
    errorState,
    performanceTier,
    reducedMotion,
    effectSignal,
    activeCareer,
    activeResumeVersion,
    workflowStep,
    hasResumeReady,
    hasRecommendations,
    canStartDelivery,
    setMode,
    toggleReducedMotion,
    selectCareer,
    togglePlatform,
    updateResumeSummary,
    submitResumeFile,
    submitSampleResume,
    submitQuickStart,
    launchDelivery,
    pauseDelivery,
    resumeDelivery,
    returnToSelection,
    resetSession,
    markNotificationsRead,
    clearError,
  };
});
