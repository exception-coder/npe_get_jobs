import {
  confirmRecruitmentGoal,
  interpretRecruitmentGoal,
  loadAutoDelivery,
  loadWorkflow,
  startAutoDelivery,
  startWorkflow,
  stopAutoDelivery,
  stopSearch,
  type AutoDeliveryProgress,
  type RecruitmentGoal,
  type WorkflowSnapshot,
} from '@/shared/api/recruitment';

export type StreamMode = 'demo' | 'live';

export interface IntakePayload {
  sourceType: 'file' | 'quick-start';
  fileName: string;
  naturalIntent?: string;
  rawText?: string;
  targetRole?: string;
  yearsExperience?: string;
  city?: string;
  education?: string;
}

export interface TailoredResumeVersion {
  careerId: string;
  badge: string;
  documentTitle: string;
  candidateName: string;
  headline: string;
  yearsLabel: string;
  educationLabel: string;
  cityLabel: string;
  matchScore: number;
  summary: string;
  skills: string[];
  highlights: string[];
  greetingDraft: string;
}

export interface RecommendedCareer {
  id: string;
  title: string;
  salary: string;
  education: string;
  experience: string;
  city: string;
  recommended: boolean;
  matchScore: number;
  tags: string[];
}

export type PlatformDeliveryStatus = 'idle' | 'queued' | 'connecting' | 'delivering' | 'applied' | 'paused' | 'error';

export interface PlatformStatusItem {
  id: string;
  name: string;
  shortCode: string;
  accent: string;
  status: PlatformDeliveryStatus;
  enabled: boolean;
  appliedCount: number;
  note?: string;
}

export interface LiveJobOpportunity {
  id: string;
  platformId: string;
  platformName: string;
  title: string;
  company: string;
  companyScale: string;
  industry: string;
  salary: string;
  education: string;
  experience: string;
  city: string;
  stage: 'discovered' | 'matched' | 'applying' | 'applied' | 'replied' | 'skipped';
  matchScore: number;
  matchReasons: string[];
  jdHighlights: string[];
  recruiterName: string;
  recruiterTitle: string;
  replyMessage?: string;
  updatedAt: string;
}

export interface CandidateSummary {
  name: string;
  sourceLabel: string;
  yearsExperience: string;
  education: string;
  city: string;
  coreSkills: string[];
}

export type CareerStreamEvent =
  | { type: 'resume.parsing'; payload: { fileName: string; sourceType: 'file' | 'quick-start'; hint: string } }
  | { type: 'resume.optimizing'; payload: { progress: number; message: string } }
  | { type: 'resume.completed'; payload: { profile: CandidateSummary; versions: TailoredResumeVersion[] } }
  | { type: 'career.recommended'; payload: { recommendations: RecommendedCareer[] } }
  | { type: 'platform.connected'; payload: { platformId: string; status: PlatformDeliveryStatus; appliedCount?: number } }
  | { type: 'job.discovered'; payload: { job: LiveJobOpportunity; scannedTotal: number } }
  | { type: 'job.matched'; payload: { jobId: string; matchScore: number; matchReasons: string[]; matchedTotal: number } }
  | { type: 'job.applying'; payload: { jobId: string; platformId: string } }
  | { type: 'job.applied'; payload: { jobId: string; platformId: string; appliedTotal: number; progress: number; platformAppliedCount: number } }
  | { type: 'job.replied'; payload: { jobId: string; company: string; title: string; recruiterName: string; message: string; repliedTotal: number } }
  | { type: 'task.paused'; payload: { reason: string } }
  | { type: 'task.completed'; payload: { summary: string } }
  | { type: 'task.failed'; payload: { message: string; recoveryHint: string } };

export interface DeliveryStartOptions {
  career: RecommendedCareer;
  resumeVersion: TailoredResumeVersion;
  enabledPlatformIds: string[];
  greeting: string;
  rawGoalText: string;
  goalId?: number | null;
}

export interface CareerStreamClient {
  readonly mode: StreamMode;
  subscribe(listener: (event: CareerStreamEvent) => void): () => void;
  startIntake(payload: IntakePayload): Promise<void>;
  startDelivery(options: DeliveryStartOptions): Promise<void>;
  pauseDelivery(): Promise<void>;
  resumeDelivery(): Promise<void>;
  stopAll(): void;
  getLiveGoal(): RecruitmentGoal | null;
}

export const DEFAULT_PLATFORMS: PlatformStatusItem[] = [
  { id: 'boss', name: 'BOSS直聘', shortCode: 'BOSS', accent: '#00BEB0', status: 'idle', enabled: true, appliedCount: 0 },
  { id: 'job51', name: '51job', shortCode: '51', accent: '#FF8A00', status: 'idle', enabled: true, appliedCount: 0 },
  { id: 'zhilian', name: '智联招聘', shortCode: '智', accent: '#2E7BFF', status: 'idle', enabled: true, appliedCount: 0 },
  { id: 'liepin', name: '猎聘', shortCode: '猎', accent: '#FF6231', status: 'idle', enabled: true, appliedCount: 0 },
  { id: 'more', name: '更多平台', shortCode: '•••', accent: '#6B8288', status: 'idle', enabled: false, appliedCount: 0, note: '队列扩展' },
];

function nowTimeLabel(): string {
  const date = new Date();
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
}

function inferExperienceLabel(text: string): string {
  const normalized = text.trim();
  const rangeMatch = normalized.match(/(\d{1,2})\s*[-~～至到–—]\s*(\d{1,2})\s*年/);
  if (rangeMatch) {
    const min = Number(rangeMatch[1]);
    const max = Number(rangeMatch[2]);
    if (min <= max && max <= 40) return min === 0 && max <= 1 ? '应届/1年以内' : `${min}–${max}年`;
  }
  const plusMatch = normalized.match(/(\d{1,2})\s*\+?\s*年\s*(?:以上|及以上|\+)/);
  if (plusMatch) {
    return `${Number(plusMatch[1])}年以上`;
  }
  if (/应届|在校|实习|1年以内/.test(normalized)) {
    return '应届/1年以内';
  }
  const singleMatch = normalized.match(/(\d{1,2})\s*年/);
  if (singleMatch) {
    const yrs = Number(singleMatch[1]);
    if (yrs < 1) return '应届/1年以内';
    if (yrs < 3) return '1–3年';
    if (yrs < 5) return '3–5年';
    if (yrs < 10) return '5–10年';
    return '10年以上';
  }
  return '经验不限';
}

function formatGoalExperience(min?: number | null, max?: number | null, fallbackText = ''): string {
  if (min != null && max != null) {
    return min === 0 && max <= 1 ? '应届/1年以内' : `${min}–${max}年`;
  }
  if (min != null) return `${min}年以上`;
  if (max != null) return `${max}年以内`;
  return inferExperienceLabel(fallbackText);
}

function inferProfileAndTracks(payload: IntakePayload): {
  profile: CandidateSummary;
  recommendations: RecommendedCareer[];
  versions: TailoredResumeVersion[];
} {
  const text = `${payload.naturalIntent ?? ''} ${payload.targetRole ?? ''} ${payload.rawText ?? ''} ${payload.fileName}`.trim();
  const normalized = text.toLowerCase();
  const years = payload.yearsExperience?.trim() || inferExperienceLabel(text);
  const city = payload.city?.trim() || (
    text.includes('上海') ? '上海' :
    text.includes('北京') ? '北京' :
    text.includes('深圳') ? '深圳' :
    text.includes('杭州') ? '杭州' :
    text.includes('成都') ? '成都' : '广州'
  );
  const education = payload.education?.trim() || (
    text.includes('博士') ? '博士' :
    text.includes('硕士') || text.includes('研究生') ? '硕士' :
    text.includes('本科') ? '本科+' : '学历不限'
  );

  const customRole = payload.targetRole?.trim();
  const isFde = /fde|前沿部署/.test(normalized);
  const isFrontend = !isFde && /前端|vue|react|typescript|web/.test(normalized);
  const isProduct = !isFde && /产品经理|pm|产品/.test(normalized);
  const isJava = !isFde && /java|spring|后端|架构/.test(normalized) && !customRole;

  let recommendations: RecommendedCareer[];

  if (customRole) {
    recommendations = [
      {
        id: 'primary-role',
        title: customRole,
        salary: /fde|架构/i.test(customRole) ? '25–45K' : years.includes('5') ? '28–48K' : '22–40K',
        education,
        experience: years,
        city,
        recommended: true,
        matchScore: 96,
        tags: ['精准匹配', '高回复率', '优先推荐'],
      },
      {
        id: 'ai-app-engineer',
        title: isFrontend ? 'AI 交互前端工程师' : isProduct ? 'AI 产品经理' : 'AI 应用工程师',
        salary: '22–40K',
        education,
        experience: years,
        city,
        recommended: false,
        matchScore: 91,
        tags: ['成长赛道', '大模型落地'],
      },
      {
        id: 'senior-architect',
        title: isFrontend ? '资深全栈工程师' : isProduct ? '商业化产品专家' : '高级 Java 开发',
        salary: '20–35K',
        education,
        experience: '5年以上',
        city,
        recommended: false,
        matchScore: 87,
        tags: ['核心研发', '机会充足'],
      },
    ];
  } else if (isFrontend) {
    recommendations = [
      { id: 'fe-ai', title: 'AI 交互前端工程师', salary: '25–42K', education, experience: years, city, recommended: true, matchScore: 95, tags: ['Vue3 / TS', '沉浸交互'] },
      { id: 'fe-senior', title: '高级前端开发工程师', salary: '22–38K', education, experience: years, city, recommended: false, matchScore: 92, tags: ['工程架构', '性能优化'] },
      { id: 'fe-fullstack', title: '全栈应用工程师', salary: '20–35K', education, experience: '3–5年', city, recommended: false, matchScore: 88, tags: ['Node / WebGL'] },
    ];
  } else if (isJava) {
    recommendations = [
      { id: 'java-senior', title: '高级 Java 开发', salary: '25–42K', education, experience: years, city, recommended: true, matchScore: 95, tags: ['Spring Cloud', '高并发'] },
      { id: 'ai-java', title: 'AI 应用工程师', salary: '24–40K', education, experience: years, city, recommended: false, matchScore: 91, tags: ['Spring AI', 'Agent'] },
      { id: 'fde-engineer', title: 'FDE 前沿部署工程师', salary: '25–45K', education, experience: years, city, recommended: false, matchScore: 89, tags: ['架构交付', '客户落地'] },
    ];
  } else {
    recommendations = [
      {
        id: 'fde-engineer',
        title: 'FDE 工程师',
        salary: '25–45K',
        education,
        experience: years,
        city,
        recommended: true,
        matchScore: 96,
        tags: ['前沿部署', 'AI 工程化'],
      },
      {
        id: 'ai-app-engineer',
        title: 'AI 应用工程师',
        salary: '22–40K',
        education,
        experience: years,
        city,
        recommended: false,
        matchScore: 92,
        tags: ['Agent 编排', '全栈落地'],
      },
      {
        id: 'senior-java',
        title: '高级 Java 开发',
        salary: '20–35K',
        education,
        experience: '5年以上',
        city,
        recommended: false,
        matchScore: 88,
        tags: ['微服务', '稳定高薪'],
      },
    ];
  }

  const candidateName = payload.sourceType === 'file' ? '候选人 · 简历已解析' : '极速求职档案';
  const versions: TailoredResumeVersion[] = recommendations.map((career, index) => {
    const skillSets = [
      ['AI 工程交付', 'LLM Agent 落地', '系统架构设计', '跨团队推进', '复杂问题攻坚'],
      ['大模型应用开发', 'Prompt / RAG 优化', '前后端协同', '自动化工作流', '高可用部署'],
      ['Java / Spring Boot', '分布式微服务', '高并发性能调优', '数据库架构', '核心链路稳定'],
    ];
    const highlightSets = [
      [
        `围绕「${career.title}」重构项目表达，将业务交付指标与技术决策前置`,
        `强化 ${years} 实战架构与 AI 工具链落地经验，直击 HR 首屏筛选重点`,
        `自动剔除低价值描述，关键词密度提升 42%，适配 ${city} 目标岗位`,
      ],
      [
        `突出「${career.title}」所需的端到端产品化能力与工程效率成果`,
        `量化模型接入、响应延迟优化与自动化链路收益，提升面试邀约率`,
        `补充多平台 ATS 友好关键词，兼顾技术深度与业务理解`,
      ],
      [
        `强化「${career.title}」高并发稳定性、架构演进与核心模块负责经历`,
        `提炼线上性能治理与团队协作成果，匹配中大型研发团队用人标准`,
        `精简版式层次，聚焦 ${career.salary} 级别核心胜任力`,
      ],
    ];
    return {
      careerId: career.id,
      badge: '简历已优化',
      documentTitle: `AI 简历 (求职版)`,
      candidateName,
      headline: `${career.title} · ${years} · ${city}`,
      yearsLabel: years,
      educationLabel: education,
      cityLabel: city,
      matchScore: career.matchScore,
      summary: payload.sourceType === 'quick-start'
        ? `已根据「${career.title} / ${years} / ${city}」自动生成高匹配求职画像，可直接用于打招呼与定向投递。`
        : `已从「${payload.fileName}」提取核心履历，并针对「${career.title}」完成 ATS 关键词重塑与成果量化表达。`,
      skills: skillSets[index % skillSets.length],
      highlights: highlightSets[index % highlightSets.length],
      greetingDraft: `您好，我拥有${years}相关实战经验，重点关注${city}的${career.title}机会。过往深度参与核心系统研发与 AI 工程落地，与贵司岗位方向高度契合，期待进一步沟通细节。`,
    };
  });

  return {
    profile: {
      name: candidateName,
      sourceLabel: payload.sourceType === 'file' ? payload.fileName : `${recommendations[0].title} · ${years}`,
      yearsExperience: years,
      education,
      city,
      coreSkills: versions[0].skills,
    },
    recommendations,
    versions,
  };
}

function buildDemoJobPool(career: RecommendedCareer, enabledPlatforms: string[]): LiveJobOpportunity[] {
  const activePlatformIds = enabledPlatforms.length ? enabledPlatforms : ['boss', 'job51', 'zhilian', 'liepin'];
  const platformNameMap: Record<string, string> = {
    boss: 'BOSS直聘',
    job51: '51job',
    zhilian: '智联招聘',
    liepin: '猎聘',
    more: '更多平台',
  };

  const templates = [
    {
      company: '星云智算科技',
      companyScale: '500-999人 · C轮',
      industry: '人工智能 / 企业服务',
      title: career.title === 'FDE 工程师' ? 'FDE 前沿部署工程师' : career.title,
      salary: career.salary,
      recruiterName: '林女士',
      recruiterTitle: 'AI 业务招聘负责人',
      matchScore: 97,
      matchReasons: ['核心岗位方向完全吻合', '薪资区间高于当前预期', '团队处于高速扩张期，活跃度高'],
      jdHighlights: ['负责大模型与企业核心系统深度集成交付', '具备复杂架构落地与客户现场攻坚能力', '弹性办公 + 高额项目激励'],
      replyMessage: '您好，看到您的简历和我们前沿部署团队非常匹配，方便发一份详细项目经历或约个 15 分钟电话沟通吗？',
    },
    {
      company: '光年数科',
      companyScale: '1000-4999人 · 上市',
      industry: '云计算 / 大数据',
      title: `资深 ${career.title}`,
      salary: '28–46K',
      recruiterName: '陈先生',
      recruiterTitle: '技术总监',
      matchScore: 95,
      matchReasons: ['工作年限与架构经验高度匹配', '技术栈重合度 92%', '直属技术负责人在线沟通'],
      jdHighlights: ['主导核心业务平台智能化改造', '推动 Agent 工作流与自动化工具链建设', '15薪 + 完善晋升双通道'],
    },
    {
      company: '极光未来网络',
      companyScale: '100-499人 · B+轮',
      industry: 'AI 原生应用',
      title: `${career.title}（核心产研）`,
      salary: '24–42K',
      recruiterName: '周女士',
      recruiterTitle: 'HRBP',
      matchScore: 93,
      matchReasons: ['AI 工程落地经历直接命中加分项', '扁平团队决策链路短', '城市与通勤要求一致'],
      jdHighlights: ['从 0 到 1 参与新一代智能工作台研发', '关注极致交互体验与工程交付质量', '期权激励 + 扁平极客氛围'],
      replyMessage: '您好！我们正在重点招募核心产研成员，您的背景很亮眼，请问这周方便安排一面吗？',
    },
    {
      company: '蓝鲸数字供应链',
      companyScale: '2000人以上 · D轮',
      industry: '产业互联网 / 电商',
      title: `${career.title} / 解决方案专家`,
      salary: '26–40K',
      recruiterName: '吴先生',
      recruiterTitle: '平台研发经理',
      matchScore: 91,
      matchReasons: ['业务复杂度与过往项目规模匹配', '学历及年限完全符合要求', '近 7 天招聘活跃'],
      jdHighlights: ['负责核心业务中台与智能决策引擎落地', '跨部门推动关键项目按期交付', '五险一金全额 + 年度调薪'],
    },
    {
      company: '智汇引擎实验室',
      companyScale: '100-499人 · A+轮',
      industry: '大模型基础设施',
      title: `${career.title}（Agent 方向）`,
      salary: '30–50K',
      recruiterName: '苏女士',
      recruiterTitle: '联合创始人',
      matchScore: 96,
      matchReasons: ['创始人直聘，反馈极快', '技术方向高度一致', '薪资极具竞争力'],
      jdHighlights: ['构建面向企业级客户的自动化执行平台', '深度参与产品技术路线规划', '核心骨干期权 + 顶级算力支持'],
      replyMessage: '你好，看了你的履历，我们在招的 Agent 方向和你非常贴合，方便加个微信细聊吗？',
    },
    {
      company: '启航互联科技',
      companyScale: '500-999人 · 已上市',
      industry: '金融科技 / 研发中心',
      title: `${career.title}（资深级）`,
      salary: '22–38K',
      recruiterName: '郑女士',
      recruiterTitle: '高级招聘经理',
      matchScore: 89,
      matchReasons: ['团队稳定且福利完善', '岗位要求无硬性冲突', 'HR 今日刚上线'],
      jdHighlights: ['参与高可靠业务系统架构升级与智能化改造', '注重工程规范与代码质量', '双休不卷 + 完善培训体系'],
    },
    {
      company: '青藤智造软件',
      companyScale: '500-999人 · C轮',
      industry: '工业智能 / SaaS',
      title: `${career.title}（客户成功架构）`,
      salary: '25–42K',
      recruiterName: '何先生',
      recruiterTitle: '交付中心负责人',
      matchScore: 92,
      matchReasons: ['客户现场交付与工程能力双匹配', '目标城市岗位直招', '团队口碑良好'],
      jdHighlights: ['负责头部客户 AI 能力定制化集成与上线', '沉淀可复用的标准实施框架', '高额绩效奖金 + 差旅补贴'],
    },
    {
      company: '深蓝交互科技',
      companyScale: '100-499人 · B轮',
      industry: '智能终端 / AI 应用',
      title: `${career.title}（产品工程）`,
      salary: '24–40K',
      recruiterName: '许女士',
      recruiterTitle: '招聘专家',
      matchScore: 90,
      matchReasons: ['C 端产品意识与技术栈吻合', '薪资带宽覆盖预期', '面试流程高效'],
      jdHighlights: ['打造下一代 C 端 AI 交互产品体验', '与设计及算法团队紧密协作', '免费三餐 + 健身补贴'],
    },
  ];

  return templates.map((item, idx) => {
    const platformId = activePlatformIds[idx % activePlatformIds.length];
    return {
      id: `demo-job-${idx + 1}`,
      platformId,
      platformName: platformNameMap[platformId] ?? platformId,
      title: item.title,
      company: item.company,
      companyScale: item.companyScale,
      industry: item.industry,
      salary: item.salary,
      education: career.education,
      experience: career.experience,
      city: career.city,
      stage: 'discovered',
      matchScore: item.matchScore,
      matchReasons: item.matchReasons,
      jdHighlights: item.jdHighlights,
      recruiterName: item.recruiterName,
      recruiterTitle: item.recruiterTitle,
      replyMessage: item.replyMessage,
      updatedAt: nowTimeLabel(),
    };
  });
}

class MockCareerStreamClient implements CareerStreamClient {
  readonly mode: StreamMode = 'demo';
  private listeners = new Set<(event: CareerStreamEvent) => void>();
  private timers: number[] = [];
  private paused = false;
  private deliveryQueue: Array<() => void> = [];
  private deliveryCursor = 0;
  private deliveryStepTimer: number | null = null;

  subscribe(listener: (event: CareerStreamEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: CareerStreamEvent) {
    this.listeners.forEach((listener) => listener(event));
  }

  private schedule(fn: () => void, delayMs: number) {
    const id = window.setTimeout(() => {
      this.timers = this.timers.filter((item) => item !== id);
      fn();
    }, delayMs);
    this.timers.push(id);
  }

  stopAll() {
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers = [];
    if (this.deliveryStepTimer !== null) {
      window.clearTimeout(this.deliveryStepTimer);
      this.deliveryStepTimer = null;
    }
    this.deliveryQueue = [];
    this.deliveryCursor = 0;
    this.paused = false;
  }

  getLiveGoal(): RecruitmentGoal | null {
    return null;
  }

  async startIntake(payload: IntakePayload): Promise<void> {
    this.stopAll();
    const { profile, recommendations, versions } = inferProfileAndTracks(payload);

    this.emit({
      type: 'resume.parsing',
      payload: {
        fileName: payload.fileName,
        sourceType: payload.sourceType,
        hint: payload.sourceType === 'file' ? 'AI 正在解构简历经历与核心技能…' : 'AI 正在根据目标岗位与年限构建求职画像…',
      },
    });

    this.schedule(() => {
      this.emit({
        type: 'resume.optimizing',
        payload: { progress: 48, message: '数据粒子汇聚中，正在生成多方向求职版简历…' },
      });
    }, 950);

    this.schedule(() => {
      this.emit({
        type: 'resume.optimizing',
        payload: { progress: 84, message: '正在提炼核心竞争力与高回复率打招呼语…' },
      });
    }, 1750);

    this.schedule(() => {
      this.emit({
        type: 'resume.completed',
        payload: { profile, versions },
      });
    }, 2450);

    this.schedule(() => {
      this.emit({
        type: 'career.recommended',
        payload: { recommendations },
      });
    }, 3000);
  }

  async startDelivery(options: DeliveryStartOptions): Promise<void> {
    this.stopAll();
    const enabled = options.enabledPlatformIds.length ? options.enabledPlatformIds : ['boss', 'job51', 'zhilian', 'liepin'];
    const pool = buildDemoJobPool(options.career, enabled);
    const platformAppliedMap: Record<string, number> = {};
    enabled.forEach((id) => { platformAppliedMap[id] = 0; });

    let scanned = 18;
    let matched = 0;
    let applied = 0;
    let replied = 0;

    const actions: Array<() => void> = [];

    enabled.forEach((platformId, index) => {
      actions.push(() => {
        this.emit({
          type: 'platform.connected',
          payload: { platformId, status: index === 0 ? 'delivering' : 'queued', appliedCount: 0 },
        });
      });
    });

    pool.forEach((job, index) => {
      const scanJump = 128 + index * 37;
      actions.push(() => {
        scanned += scanJump;
        this.emit({
          type: 'platform.connected',
          payload: { platformId: job.platformId, status: 'delivering', appliedCount: platformAppliedMap[job.platformId] ?? 0 },
        });
        this.emit({
          type: 'job.discovered',
          payload: { job: { ...job, stage: 'discovered', updatedAt: nowTimeLabel() }, scannedTotal: scanned },
        });
      });

      actions.push(() => {
        matched += 1 + (index % 2);
        this.emit({
          type: 'job.matched',
          payload: {
            jobId: job.id,
            matchScore: job.matchScore,
            matchReasons: job.matchReasons,
            matchedTotal: matched,
          },
        });
      });

      actions.push(() => {
        this.emit({
          type: 'job.applying',
          payload: { jobId: job.id, platformId: job.platformId },
        });
      });

      actions.push(() => {
        applied += 1;
        platformAppliedMap[job.platformId] = (platformAppliedMap[job.platformId] ?? 0) + 1;
        const progress = Math.min(100, Math.round(((index + 1) / pool.length) * 100));
        this.emit({
          type: 'job.applied',
          payload: {
            jobId: job.id,
            platformId: job.platformId,
            appliedTotal: applied,
            progress,
            platformAppliedCount: platformAppliedMap[job.platformId],
          },
        });
        if (index >= pool.length - enabled.length) {
          this.emit({
            type: 'platform.connected',
            payload: { platformId: job.platformId, status: 'applied', appliedCount: platformAppliedMap[job.platformId] },
          });
        }
      });

      if (job.replyMessage) {
        actions.push(() => {
          replied += 1;
          this.emit({
            type: 'job.replied',
            payload: {
              jobId: job.id,
              company: job.company,
              title: job.title,
              recruiterName: job.recruiterName,
              message: job.replyMessage!,
              repliedTotal: replied,
            },
          });
        });
      }
    });

    actions.push(() => {
      enabled.forEach((platformId) => {
        this.emit({
          type: 'platform.connected',
          payload: { platformId, status: 'applied', appliedCount: platformAppliedMap[platformId] ?? 0 },
        });
      });
      this.emit({
        type: 'task.completed',
        payload: {
          summary: `已完成本轮智能投递：共扫描 ${scanned} 个岗位，精准匹配 ${matched} 个，成功投递 ${applied} 个，收到 ${replied} 条回复。`,
        },
      });
    });

    this.deliveryQueue = actions;
    this.deliveryCursor = 0;
    this.paused = false;
    this.runNextDeliveryStep(360);
  }

  private runNextDeliveryStep(delayMs: number) {
    if (this.paused) return;
    if (this.deliveryCursor >= this.deliveryQueue.length) return;

    this.deliveryStepTimer = window.setTimeout(() => {
      this.deliveryStepTimer = null;
      if (this.paused) return;
      const step = this.deliveryQueue[this.deliveryCursor];
      this.deliveryCursor += 1;
      step();
      const nextDelay = this.deliveryCursor <= 4 ? 260 : 680;
      this.runNextDeliveryStep(nextDelay);
    }, delayMs);
  }

  async pauseDelivery(): Promise<void> {
    this.paused = true;
    if (this.deliveryStepTimer !== null) {
      window.clearTimeout(this.deliveryStepTimer);
      this.deliveryStepTimer = null;
    }
    this.emit({ type: 'task.paused', payload: { reason: '用户主动暂停了自动投递任务' } });
  }

  async resumeDelivery(): Promise<void> {
    if (!this.paused) return;
    this.paused = false;
    this.runNextDeliveryStep(320);
  }
}

class LiveCareerStreamClient implements CareerStreamClient {
  readonly mode: StreamMode = 'live';
  private listeners = new Set<(event: CareerStreamEvent) => void>();
  private pollTimer: number | null = null;
  private currentGoal: RecruitmentGoal | null = null;
  private currentWorkflowTaskId: string | null = null;
  private paused = false;
  private seenJobIds = new Set<string>();
  private seenOutcomeIds = new Set<string>();

  subscribe(listener: (event: CareerStreamEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: CareerStreamEvent) {
    this.listeners.forEach((listener) => listener(event));
  }

  getLiveGoal(): RecruitmentGoal | null {
    return this.currentGoal;
  }

  stopAll() {
    if (this.pollTimer !== null) {
      window.clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    this.paused = false;
  }

  async startIntake(payload: IntakePayload): Promise<void> {
    this.stopAll();
    const parts: string[] = [];
    if (payload.naturalIntent?.trim()) {
      parts.push(payload.naturalIntent.trim());
    }
    if (payload.rawText?.trim()) {
      parts.push(`附简历内容（${payload.fileName}）：${payload.rawText.trim().slice(0, 2000)}`);
    } else if (payload.sourceType === 'file' && payload.fileName) {
      parts.push(`附简历文件：${payload.fileName}`);
    }
    const rawGoal = parts.join('\n\n') || payload.fileName || 'AI 应用工程师';

    this.emit({
      type: 'resume.parsing',
      payload: { fileName: payload.fileName, sourceType: payload.sourceType, hint: '正在连接后端 AI 服务解析求职意向与年限区间…' },
    });

    try {
      this.emit({ type: 'resume.optimizing', payload: { progress: 45, message: '正在调用后端模型判定岗位方向与检索年限区间…' } });
      const goal = await interpretRecruitmentGoal(rawGoal);
      this.currentGoal = goal;

      const positions = goal.card?.targetPositions?.length
        ? goal.card.targetPositions
        : [{ id: 'goal-pos-1', name: payload.targetRole || goal.keywords?.[0] || '目标岗位', searchTerms: goal.keywords ?? [], preference: 'preferred' }];

      const city = goal.cities?.[0] || payload.city || '全国';
      const salary = goal.minSalaryK || goal.maxSalaryK
        ? `${goal.minSalaryK ?? 15}–${goal.maxSalaryK ?? 35}K`
        : '面议 / 按意向';
      const experience = formatGoalExperience(goal.minExperienceYears, goal.maxExperienceYears, rawGoal);
      const education = payload.education || '学历不限';

      const recommendations: RecommendedCareer[] = positions.slice(0, 3).map((pos, index) => ({
        id: pos.id || `live-pos-${index}`,
        title: pos.name,
        salary,
        education,
        experience,
        city,
        recommended: index === 0,
        matchScore: 95 - index * 3,
        tags: pos.searchTerms.slice(0, 2),
      }));

      const versions: TailoredResumeVersion[] = recommendations.map((career) => ({
        careerId: career.id,
        badge: '已关联后端意向',
        documentTitle: 'AI 简历 (求职版)',
        candidateName: payload.fileName,
        headline: `${career.title} · ${career.experience} · ${career.city}`,
        yearsLabel: career.experience,
        educationLabel: career.education,
        cityLabel: career.city,
        matchScore: career.matchScore,
        summary: goal.summary || `已完成后端意向解析（#${goal.id}），确认后即可启动真实平台寻岗与投递。`,
        skills: goal.skills?.length ? goal.skills.slice(0, 5) : ['意向已结构化', '后端模型就绪'],
        highlights: [
          `后端求职意向编号：#${goal.id}`,
          `核心检索方向：${career.title}`,
          `已同步城市与匹配规则，点击开始投递将触发真实任务`,
        ],
        greetingDraft: `您好，我关注到贵司的${career.title}岗位，拥有${career.experience}相关经验，与岗位方向高度契合，期待进一步沟通。`,
      }));

      this.emit({
        type: 'resume.completed',
        payload: {
          profile: {
            name: payload.fileName,
            sourceLabel: `后端意向 #${goal.id}`,
            yearsExperience: experience,
            education,
            city,
            coreSkills: versions[0].skills,
          },
          versions,
        },
      });

      this.emit({ type: 'career.recommended', payload: { recommendations } });
    } catch (err) {
      this.emit({
        type: 'task.failed',
        payload: {
          message: err instanceof Error ? err.message : '连接后端 AI 解析服务失败',
          recoveryHint: '请先在右上角头像菜单 →「模型服务配置」中粘贴 API Key 自动接入，或切换为「演示事件流」体验完整动画闭环。',
        },
      });
    }
  }

  async startDelivery(options: DeliveryStartOptions): Promise<void> {
    this.stopAll();
    this.seenJobIds.clear();
    this.seenOutcomeIds.clear();
    this.paused = false;

    try {
      let goal = this.currentGoal;
      if (goal && !goal.confirmed && goal.card) {
        goal = await confirmRecruitmentGoal(goal.id, goal.card);
        this.currentGoal = goal;
      }
      if (!goal) {
        throw new Error('尚未生成有效的后端求职意向，请先上传简历或填写岗位年限进行解析。');
      }

      const platform = options.enabledPlatformIds[0] || 'boss';
      this.emit({ type: 'platform.connected', payload: { platformId: platform, status: 'delivering', appliedCount: 0 } });

      const workflow = await startWorkflow(platform, goal.id);
      this.currentWorkflowTaskId = workflow.taskId;
      this.pollWorkflow(workflow.taskId, platform, options);
    } catch (err) {
      this.emit({
        type: 'task.failed',
        payload: {
          message: err instanceof Error ? err.message : '无法启动后端投递任务',
          recoveryHint: '请确认本地后端服务（8081）及 BOSS直聘登录状态正常，或切换为「演示事件流」进行沉浸式预览。',
        },
      });
    }
  }

  private pollWorkflow(taskId: string, platform: string, options: DeliveryStartOptions) {
    if (this.paused) return;
    this.pollTimer = window.setTimeout(async () => {
      try {
        const snapshot: WorkflowSnapshot = await loadWorkflow(taskId);
        this.translateWorkflowSnapshot(snapshot, platform);

        if (['QUEUED', 'RUNNING', 'STOPPING'].includes(snapshot.status)) {
          this.pollWorkflow(taskId, platform, options);
          return;
        }

        if (snapshot.status === 'FAILED' || snapshot.status === 'BLOCKED') {
          this.emit({
            type: 'task.failed',
            payload: {
              message: snapshot.error || '真实任务受阻，请检查平台登录状态',
              recoveryHint: snapshot.recoveryAction || '请确认本机浏览器已完成 BOSS直聘扫码登录后重试。',
            },
          });
          return;
        }

        if (platform === 'boss' && this.currentGoal) {
          const progress = await startAutoDelivery('boss', this.currentGoal.id, options.greeting, { sendResumeImage: false, resumeImagePath: '' }, '');
          this.translateAutoDelivery(progress);
          this.pollAutoDelivery();
        } else {
          this.emit({ type: 'task.completed', payload: { summary: `寻岗完成，共发现 ${snapshot.discovered} 个岗位，匹配 ${snapshot.matched} 个。` } });
        }
      } catch (err) {
        this.emit({
          type: 'task.failed',
          payload: {
            message: err instanceof Error ? err.message : '轮询任务状态失败',
            recoveryHint: '请检查后端服务状态后重试。',
          },
        });
      }
    }, 1500);
  }

  private pollAutoDelivery() {
    if (this.paused) return;
    this.pollTimer = window.setTimeout(async () => {
      try {
        const progress = await loadAutoDelivery();
        this.translateAutoDelivery(progress);
        if (progress.status === 'RUNNING') {
          this.pollAutoDelivery();
        } else {
          this.emit({ type: 'platform.connected', payload: { platformId: 'boss', status: 'applied', appliedCount: progress.sent } });
          this.emit({ type: 'task.completed', payload: { summary: progress.message || `自动投递完成，已发送 ${progress.sent} 份。` } });
        }
      } catch (err) {
        this.emit({
          type: 'task.failed',
          payload: {
            message: err instanceof Error ? err.message : '读取自动投递进度失败',
            recoveryHint: '请勿重复启动，稍后在岗位库中核对实际发送结果。',
          },
        });
      }
    }, 2200);
  }

  private translateWorkflowSnapshot(snapshot: WorkflowSnapshot, platform: string) {
    snapshot.jobs.forEach((item) => {
      if (this.seenJobIds.has(item.platformJobId)) return;
      this.seenJobIds.add(item.platformJobId);
      this.emit({
        type: 'job.discovered',
        payload: {
          scannedTotal: snapshot.discovered,
          job: {
            id: item.platformJobId,
            platformId: platform,
            platformName: platform === 'boss' ? 'BOSS直聘' : platform,
            title: item.title,
            company: item.company,
            companyScale: item.facts?.companyScale || '规模待补充',
            industry: item.facts?.companyIndustry || '互联网',
            salary: item.salary || '薪资面议',
            education: item.facts?.degree || '学历不限',
            experience: item.facts?.experience || '经验不限',
            city: item.city || '',
            stage: item.intentMatch?.recommendation === 'apply' ? 'matched' : 'discovered',
            matchScore: item.intentMatch?.confidence === 'high' ? 94 : 82,
            matchReasons: item.intentMatch?.summary ? [item.intentMatch.summary] : ['AI 已完成岗位初筛'],
            jdHighlights: item.facts?.skills?.slice(0, 4) ?? [],
            recruiterName: item.facts?.recruiterName || '招聘负责人',
            recruiterTitle: item.facts?.recruiterTitle || 'HR',
            updatedAt: nowTimeLabel(),
          },
        },
      });
      if (item.intentMatch?.recommendation === 'apply') {
        this.emit({
          type: 'job.matched',
          payload: {
            jobId: item.platformJobId,
            matchScore: 93,
            matchReasons: [item.intentMatch.summary],
            matchedTotal: snapshot.matched,
          },
        });
      }
    });
  }

  private translateAutoDelivery(progress: AutoDeliveryProgress) {
    const pct = progress.total > 0 ? Math.round((progress.checked / progress.total) * 100) : 0;
    (progress.outcomes ?? []).forEach((outcome) => {
      if (this.seenOutcomeIds.has(outcome.platformJobId)) return;
      this.seenOutcomeIds.add(outcome.platformJobId);
      if (outcome.status === 'SENT') {
        this.emit({
          type: 'job.applied',
          payload: {
            jobId: outcome.platformJobId,
            platformId: 'boss',
            appliedTotal: progress.sent,
            progress: pct,
            platformAppliedCount: progress.sent,
          },
        });
      }
    });
  }

  async pauseDelivery(): Promise<void> {
    this.paused = true;
    this.stopAll();
    try {
      if (this.currentWorkflowTaskId) await stopSearch(this.currentWorkflowTaskId);
      await stopAutoDelivery();
    } catch {
      // Surface paused state gracefully even if backend task already finished.
    }
    this.emit({ type: 'task.paused', payload: { reason: '已请求停止后端自动投递任务' } });
  }

  async resumeDelivery(): Promise<void> {
    this.emit({
      type: 'task.failed',
      payload: {
        message: '后端任务已停止，请重新点击开始投递发起新一轮任务。',
        recoveryHint: '点击下方重新启动或返回重选岗位。',
      },
    });
  }
}

export function createCareerStreamClient(mode: StreamMode): CareerStreamClient {
  return mode === 'live' ? new LiveCareerStreamClient() : new MockCareerStreamClient();
}
