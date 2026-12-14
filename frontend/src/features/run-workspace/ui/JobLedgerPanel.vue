<template>
  <section class="ledger" aria-labelledby="ledger-title">
    <header>
      <div><h3 id="ledger-title">筛选与投递</h3></div>
      <div class="ledger-actions">
        <label>来源<select :value="platform" @change="changePlatform"><option v-for="item in platforms" :key="item.id" :value="item.id">{{ item.title }}</option></select></label>
        <button class="get-jobs" type="button" @click="emit('open-search')"><i class="mdi mdi-magnify" aria-hidden="true" />获取岗位</button>
      </div>
    </header>

    <form class="filters" aria-label="岗位筛选" @submit.prevent="load(0)">
      <div class="filter-row">
        <label class="keyword-field">岗位或公司<input v-model.trim="filters.keyword" placeholder="搜索岗位或公司" maxlength="100" /></label>
        <label>工作城市<input v-model.trim="filters.city" placeholder="例如：广州" maxlength="50" /></label>
        <button class="apply-filters" type="submit">筛选</button>
      </div>
      <details class="more-filters">
        <summary>薪资、经验与更多条件</summary>
        <div class="filter-options">
          <label>月薪范围<select v-model="filters.salaryBand" aria-label="月薪范围">
            <option value="">不限</option>
            <option v-for="band in monthlySalaryBands" :key="band.label">{{ band.label }}</option>
          </select></label>
          <label>工作经验<select v-model="filters.experience" aria-label="工作经验"><option value="">不限</option><option v-for="option in experienceOptions" :key="option">{{ option }}</option></select></label>
          <label>学历要求<select v-model="filters.degree" aria-label="学历要求"><option value="">不限</option><option v-for="option in degreeOptions" :key="option">{{ option }}</option></select></label>
          <label>公司行业<input v-model.trim="filters.industry" placeholder="例如：互联网" maxlength="100" /></label>
        </div>
      </details>
      <div v-if="filterTags.length" class="active-filters">
        <span v-for="tag in filterTags" :key="tag">{{ tag }}</span>
        <button type="button" @click="clearFilters">重置条件</button>
      </div>
    </form>
    <div class="ledger-toolbar">
      <div class="status-tabs" role="group" aria-label="投递状态">
        <button v-for="option in deliveryStates" :key="option.value" type="button" :aria-pressed="appliedFilters.status === option.value"
          @click="changeStatus(option.value)">{{ option.label }}</button>
      </div>
      <span aria-live="polite">{{ loading ? '正在筛选…' : `${total} 个岗位` }}</span>
    </div>
    <slot name="delivery" />

    <div v-if="error" class="state error" role="alert"><strong>岗位库暂时不可用</strong><span>{{ error }}</span><button type="button" @click="load(page)">再试一次</button></div>
    <div v-else-if="loading" class="state" role="status">正在整理岗位…</div>
    <div v-else-if="!jobs.length" class="state">
      <strong>{{ emptyState.title }}</strong>
      <span>{{ emptyState.detail }}</span>
      <button v-if="hasAppliedFilters" type="button" @click="clearFilters">清除筛选</button>
      <button v-else-if="emptyState.action" type="button" @click="emit('open-search')">{{ emptyState.action }}</button>
    </div>
    <template v-else>
      <div class="job-list">
        <article v-for="job in jobs" :key="job.id">
          <div class="job-core"><span>{{ platformTitle }} · {{ statusLabel(job.status) }}</span><h4>{{ job.jobTitle }}</h4><p>{{ job.companyName || '未知公司' }} · {{ job.workCity || '地点待确认' }}</p>
            <p v-if="job.jobExperience || job.jobDegree">{{ [job.jobExperience, job.jobDegree].filter(Boolean).join(' · ') }}</p></div>
          <div class="job-meta">
            <strong>{{ job.salaryDesc || job.salaryRange || '薪资面议' }}</strong>
            <span :class="matchTone(job)">{{ matchLabel(job) }}</span>
            <span v-if="hasHistory(job)">已投递 / 已联系 · 后续自动跳过</span>
            <button class="job-delivery" type="button" :disabled="hasHistory(job) || contactBusy || marking !== null"
              @click="emit('contact', job.id)">{{ hasHistory(job) ? '已投递' : contactBusy ? '正在准备…' : '投递' }}</button>
            <button v-if="job.status !== 3" class="job-history-marker" type="button" :disabled="marking !== null"
              @click="markContacted(job, !job.isContacted)">
              {{ marking === job.id ? '正在保存…' : job.isContacted ? '撤回补记' : '补记为已投递' }}
            </button>
            <span v-else>投递成功记录不可撤回</span>
          </div>
          <details class="job-details">
            <summary>招聘者与岗位详情</summary>
            <JobDecisionFacts
            :experience="job.jobExperience" :degree="job.jobDegree"
            :company-industry="job.companyIndustry" :company-stage="job.companyStage" :company-scale="job.companyScale"
            :recruiter-name="job.hrName" :recruiter-title="job.hrTitle"
            :recruiter-online="job.hrOnline" :recruiter-active-text="job.hrActiveTime"
            :skills="job.skills" :benefits="job.welfareList"
            />
          </details>
          <div v-if="job.aiMatchReason || job.filterReason" class="decision-note"><small>{{ job.filterReason ? '过滤原因' : '匹配结论' }}</small><p>{{ job.filterReason || job.aiMatchReason }}</p></div>
          <a v-if="job.jobUrl" :href="job.jobUrl" target="_blank" rel="noreferrer" aria-label="查看岗位详情"><i class="mdi mdi-arrow-top-right" /></a>
        </article>
      </div>
      <footer><span>第 {{ page + 1 }} 页</span><div><button type="button" :disabled="page === 0" @click="load(page - 1, appliedFilters)">上一页</button><button type="button" :disabled="(page + 1) * size >= total" @click="load(page + 1, appliedFilters)">下一页</button></div></footer>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { RecruitmentPlatform } from '@/entities/recruitment-platform/model/platforms';
import { fetchJobRecords, updateContacted, type JobRecord } from '@/modules/intelligent-job-search/api/jobRecordsApi';
import type { PlatformCode } from '@/entities/recruitment-platform/model/platforms';
import JobDecisionFacts from './JobDecisionFacts.vue';
import { monthlySalaryBands } from '../model/monthlySalaryBands';

const props = defineProps<{ platform: PlatformCode; platformTitle: string; platforms: RecruitmentPlatform[];
  contactBusy?: boolean; searchState?: 'running' | 'failed' | 'empty'; revision?: number }>();
const emit = defineEmits<{ 'update:platform': [value: PlatformCode]; contact: [jobId: string]; 'open-search': [] }>();
const jobs = ref<JobRecord[]>([]);
const total = ref(0);
const page = ref(0);
const size = 20;
const experienceOptions = ['经验不限', '在校/应届', '1年以内', '1-3年', '3-5年', '5-10年', '10年以上'];
const degreeOptions = ['学历不限', '初中及以下', '中专/中技', '高中', '大专', '本科', '硕士', '博士'];
const deliveryStates = [{ value: '', label: '全部岗位' }, { value: 'uncontacted', label: '待投递' },
  { value: 'history', label: '已投递 / 联系' }, { value: '2', label: '已过滤' }, { value: '4', label: '联系失败' }];
const emptyFilters = { keyword: '', city: '', status: '', experience: '', degree: '', industry: '', salaryBand: '' };
const filters = ref({ ...emptyFilters });
const loading = ref(false);
const error = ref('');
const marking = ref<string | null>(null);
const appliedFilters = ref({ ...emptyFilters });
const filterTags = computed(() => {
  const { keyword, city, experience, degree, industry, salaryBand } = appliedFilters.value;
  return [keyword && `关键词 · ${keyword}`, city, salaryBand && `月薪 · ${salaryBand}`, experience, degree, industry].filter(Boolean);
});
const hasAppliedFilters = computed(() => Boolean(filterTags.value.length || appliedFilters.value.status));
const emptyState = computed(() => {
  if (hasAppliedFilters.value) return { title: '没有符合筛选条件的岗位', detail: '可以清除筛选，查看这个来源的全部岗位。' };
  if (props.searchState === 'running') return { title: '正在寻找岗位', detail: '已入库的岗位会在这里显示。', action: '查看寻找进度' };
  if (props.searchState === 'failed') return { title: '本次搜索失败', detail: '可以回到「获取岗位」查看原因或重新寻找。', action: '查看失败原因' };
  if (props.searchState === 'empty') return { title: '本次没有找到岗位', detail: '试试调整目标岗位或城市后再找一次。', action: '修改搜索条件' };
  return { title: `${props.platformTitle} 暂无入库岗位`, detail: '点击「获取岗位」设置求职条件，找到的岗位会显示在这里。' };
});
let latestRequest = 0;

function hasHistory(job: JobRecord) { return job.status === 3 || job.isContacted === true; }
async function markContacted(job: JobRecord, contacted: boolean) {
  marking.value = job.id;
  error.value = '';
  try {
    const result = await updateContacted(job.id, contacted);
    if (!result.success) throw new Error('未能更新：岗位不存在或已确认投递成功，请刷新后查看');
    await load(page.value, appliedFilters.value);
  } catch (reason) { error.value = reason instanceof Error ? reason.message : '更新投递标记失败，请重试'; }
  finally { marking.value = null; }
}

async function load(target = 0, query = { ...filters.value }) {
  const { status, salaryBand, ...fields } = query;
  const band = monthlySalaryBands.find(option => option.label === salaryBand);
  const request = ++latestRequest;
  loading.value = true;
  error.value = '';
  try {
    const result = await fetchJobRecords({ platform: props.platform, page: target, size, ...fields,
      contactedOnly: status === 'history' || undefined, uncontactedOnly: status === 'uncontacted' || undefined,
      status: status && /^\d+$/.test(status) ? Number(status) : undefined,
      minSalary: band?.min ?? undefined,
      maxSalary: band?.max ?? undefined,
    });
    if (request !== latestRequest) return;
    jobs.value = result.content ?? [];
    total.value = result.totalElements ?? 0;
    page.value = result.number ?? target;
    appliedFilters.value = query;
  } catch (reason) {
    if (request === latestRequest) error.value = reason instanceof Error ? reason.message : '加载失败';
  } finally {
    if (request === latestRequest) loading.value = false;
  }
}
function changeStatus(status: string) {
  filters.value.status = status;
  void load(0, { ...appliedFilters.value, status });
}
function clearFilters() { filters.value = { ...emptyFilters }; void load(0); }
function changePlatform(event: Event) { emit('update:platform', (event.target as HTMLSelectElement).value as PlatformCode); }
function statusLabel(value?: number) { return ({ 0: '待处理', 1: '待联系', 2: '已过滤', 3: '联系成功', 4: '联系失败' } as Record<number, string>)[value ?? 0] ?? '未知'; }
function matchLabel(job: JobRecord) { return hasHistory(job) ? '历史记录命中' : job.aiMatched === true ? '符合当前偏好' : job.aiMatched === false ? '未通过匹配' : '等待判断'; }
function matchTone(job: JobRecord) { return job.aiMatched === false || job.filterReason ? 'negative' : job.aiMatched === true ? 'positive' : 'neutral'; }
watch(() => props.platform, () => load(0, appliedFilters.value), { immediate: true });
watch(() => props.revision, () => load(page.value, appliedFilters.value));
watch(() => props.searchState, (state, previous) => {
  if (previous === 'running' && state !== 'running') void load(page.value, appliedFilters.value);
});
</script>

<style scoped lang="scss">
.job-meta button { border: 1px solid var(--line); border-radius: var(--radius-control); padding: 6px 10px; background: var(--surface-subtle); color: var(--ink); cursor: pointer; }
.ledger { margin: 0 auto; padding-top: 8px; }.ledger header { display: flex; align-items: end; justify-content: space-between; gap: 20px; margin-bottom: 16px; }.ledger h3 { margin: 0; color: var(--ink-strong); font: 650 var(--page-title)/1.4 var(--font-display); }.ledger header span { display: block; margin-top: 8px; color: var(--ink-muted); font-size: var(--meta-size); }.ledger header label { display: grid; gap: 5px; color: var(--ink-faint); font-size: var(--meta-size); }.ledger select, .ledger input { height: var(--control-height); border: 0; outline: 0; background: transparent; color: var(--ink); font-size: var(--meta-size); }.ledger header select { min-width: 130px; border-radius: 19px; background: var(--surface); padding: 0 13px; }.state button, footer button { min-height: 42px; border: 0; border-radius: 21px; background: var(--surface); padding: 0 14px; color: var(--ink); font-size: var(--meta-size); font-weight: 700; cursor: pointer; }.state { display: flex; min-height: 260px; align-items: center; justify-content: center; flex-direction: column; gap: 8px; color: var(--ink-muted); text-align: center; }.state strong { color: var(--ink-strong); font: 560 21px var(--font-display); }.state span { font-size: var(--meta-size); }.state.error strong { color: var(--danger); }.job-list { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-panel); }.job-list article { display: grid; grid-template-columns: minmax(0, 1fr) auto 34px; align-items: start; gap: 6px 16px; padding: 16px; }
.job-list article + article { border-top: 1px solid var(--line); }.job-core { min-width: 0; overflow-wrap: anywhere; }
.job-core > span { color: var(--ink-faint); font-size: var(--meta-size); }.job-core h4 { margin: 6px 0 4px; color: var(--ink-strong); font-size: var(--body-size); }.job-core p { margin: 0; color: var(--ink-muted); font-size: var(--meta-size); }.job-meta { display: grid; justify-items: end; gap: 5px; }.job-meta strong { color: var(--ink-strong); font-size: var(--meta-size); }.job-meta span { font-size: var(--meta-size); }.job-meta .positive { color: var(--success); }.job-meta .negative { color: var(--danger); }.job-meta .neutral { color: var(--ink-faint); }.job-details { grid-column: 1 / 3; font-size: var(--meta-size); }
.job-details summary { cursor: pointer; color: var(--accent); padding-block: 6px; }.decision-note { grid-column: 1 / 3; border-left: 2px solid var(--accent); padding-left: 10px; }.decision-note small { color: var(--ink-faint); font-size: var(--meta-size); }.decision-note p { margin: 3px 0 0; color: var(--ink-muted); font-size: var(--meta-size); line-height: 1.5; }.job-list a { display: grid; grid-column: 3; grid-row: 1; width: 32px; height: 32px; place-items: center; border-radius: 50%; background: var(--surface-subtle); color: var(--accent); text-decoration: none; }.ledger footer { display: flex; align-items: center; justify-content: space-between; padding: 16px 0; color: var(--ink-faint); font-size: var(--meta-size); }.ledger footer div { display: flex; gap: 7px; }.ledger footer button { min-height: 32px; }.ledger button:disabled { cursor: not-allowed; opacity: .4; }
@media (max-width: 720px) { .ledger header { align-items: flex-start; flex-direction: column; }.ledger header label, .ledger header select { width: 100%; }.job-list article { grid-template-columns: minmax(0, 1fr) auto; gap: 6px; }.job-meta { grid-column: 1; justify-items: start; }.job-details, .decision-note { grid-column: 1 / -1; }.job-list a { grid-column: 2; grid-row: 1; }.ledger footer { align-items: flex-start; flex-direction: column; gap: 10px; } }
.ledger-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; }
.get-jobs { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: var(--control-height); border: 0; border-radius: 19px; padding: 0 16px; background: var(--accent); color: var(--surface); font-size: var(--meta-size); font-weight: 700; cursor: pointer; }
.get-jobs:hover { background: var(--accent); }
.ledger h3 { font-size: var(--page-title); }
.ledger header span { font-size: var(--meta-size); }
.ledger header label { font-size: var(--meta-size); }
.job-core h4 { font-size: 16px; }
.job-core p, .job-meta span { font-size: var(--meta-size); }
.job-meta strong { font-size: var(--body-size); }
.job-meta .job-delivery { min-width: 72px; background: var(--accent); color: var(--surface); }
.job-meta .job-history-marker { border-color: transparent; background: transparent; color: var(--ink-muted); }
.filters {
  display: block;
  margin-bottom: 14px;
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--surface);
}
.filter-row { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) auto; gap: 12px; align-items: end; }
.filters label { display: grid; gap: 6px; min-width: 0; color: var(--ink); font-size: var(--meta-size); }
.filters input, .filters select {
  min-width: 0;
  width: 100%;
  padding: 0 10px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-control);
  background: var(--surface);
  font-size: var(--meta-size);
}
.filters .apply-filters, .active-filters button {
  min-height: var(--control-height);
  border: 0;
  border-radius: var(--radius-control);
  padding: 0 16px;
  cursor: pointer;
}
.filters .apply-filters { background: var(--accent); color: var(--surface); }
.more-filters { margin-top: 14px; }
.more-filters summary { color: var(--accent); font-size: var(--meta-size); cursor: pointer; }
.filter-options { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); align-items: start; gap: 12px; padding-top: 12px; }
.active-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 12px; font-size: var(--meta-size); }
.active-filters span { padding: 4px 8px; border-radius: 6px; background: var(--surface-subtle); overflow-wrap: anywhere; }
.active-filters button { min-height: 30px; padding: 0 8px; background: transparent; color: var(--accent); }
.ledger-toolbar { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 12px; color: var(--ink-muted); font-size: var(--meta-size); }
.status-tabs { display: flex; flex-wrap: wrap; gap: 4px; }
.status-tabs button { border: 1px solid transparent; border-radius: var(--radius-control); padding: 7px 9px; background: transparent; color: var(--ink-muted); cursor: pointer; }
.status-tabs button[aria-pressed='true'] { border-color: var(--line); background: var(--surface); color: var(--ink-strong); font-weight: 700; }
.ledger :is(input, select, button, summary):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@media (max-width: 720px) {
  .ledger-actions { width: 100%; flex-wrap: nowrap; }
  .ledger-actions label { flex: 1; min-width: 0; }
  .get-jobs { flex-shrink: 0; }
}
@media (max-width: 580px) {
  .filters { padding: 12px; }
  .filter-row { grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
  .keyword-field { grid-column: 1 / -1; }
  .filter-options { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .status-tabs button { padding: 6px; }
}
</style>
