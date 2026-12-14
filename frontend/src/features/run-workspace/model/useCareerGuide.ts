import { computed, ref, watch } from 'vue';
import { httpJson } from '@/api/http';
import { getResume, listResumes, type ResumeDraft } from '@/features/resume-optimizer/public-api';
import { fetchJobRecords, type JobRecord } from '@/modules/intelligent-job-search/api/jobRecordsApi';
import { compareSkills, titleMatches, uniqueJobs } from './careerGuide';

export function useCareerGuide(platform: string) {
  const mode = ref<'explore' | 'compare'>();
  const jobs = ref<JobRecord[]>([]);
  const total = ref(0);
  const resumes = ref<ResumeDraft[]>([]);
  const resume = ref<ResumeDraft>();
  const resumeId = ref<number>();
  const busy = ref(false);
  const jobError = ref(false);
  const resumeError = ref(false);
  const city = ref('');
  const role = ref('');
  const band = ref('');
  const notes = ref<Record<string, string>>({});
  const example = ref('');
  const advice = ref('');
  const generating = ref(false);
  const failed = ref(false);
  let initialized = false;

  async function selectResume(id?: number) {
    busy.value = true;
    resume.value = undefined;
    resumeId.value = id;
    example.value = '';
    notes.value = {};
    try {
      const value = id ? await getResume(id) : undefined;
      resume.value = value;
      const title = value?.desiredRole?.title || value?.personalInfo?.title || '';
      role.value = title.match(/Java(?!Script)|全栈|前端|测试|产品经理|运营|会计|数据分析|Python/i)?.[0] || title.split(/[/，、]/)[0].trim();
      city.value = value?.desiredRole?.location?.split(/[、，,]/)[0] || '';
      const years = Number(value?.personalInfo?.experience?.match(/(\d+)\s*年/)?.[1]);
      band.value = !Number.isFinite(years) ? '' : years < 1 ? '1年以内' : years < 3 ? '1-3年' : years < 5 ? '3-5年' : years < 10 ? '5-10年' : '10年以上';
      resumeError.value = false;
    } catch {
      resumeError.value = true;
    } finally { busy.value = false; }
  }

  async function refresh() {
    busy.value = true;
    jobError.value = false;
    try {
      const page = await fetchJobRecords({ platform, page: 0, size: 100 });
      jobs.value = uniqueJobs(page.content);
      total.value = page.totalElements;
    } catch { jobError.value = true; jobs.value = []; }
    if (!initialized || resumeError.value) {
      try {
        resumes.value = await listResumes();
        if (resumes.value.length) await selectResume(resumeId.value ?? resumes.value[0].id);
      } catch { resumeError.value = true; }
    }
    busy.value = false;
    initialized = true;
  }

  function toggle(next: 'compare' | 'explore') {
    mode.value = mode.value === next ? undefined : next;
    if (mode.value === 'compare' && !initialized && !busy.value) void refresh();
  }

  const local = computed(() => jobs.value.filter(job => (job.workCity || '').includes(city.value.trim().replace(/市$/, ''))));
  const cohort = computed(() => local.value.filter(job => !band.value || job.jobExperience === band.value));
  const selected = computed(() => cohort.value.filter(job => titleMatches(job, role.value)));
  const report = computed(() => compareSkills(selected.value, resume.value));
  const popular = computed(() => {
    const titles = cohort.value.map(job => job.jobTitle).filter((t): t is string => !!t);
    return [...new Set(titles)].sort((a,b) => titles.filter(t => t === b).length - titles.filter(t => t === a).length).slice(0, 3);
  });
  watch([role, city, band, jobs], () => { notes.value = {}; });
  const summary = computed(() => JSON.stringify({ 岗位: role.value, 城市: city.value, 年限档: band.value, 样本数: selected.value.length,
      技能: report.value.rows.map(r => [r.name, r.hits.length, r.status, notes.value[r.name] || '']),
      补充案例: example.value }));
  watch(summary, () => { advice.value = ''; failed.value = false; });
  async function generate() {
    const input = summary.value;
    generating.value = true;
    failed.value = false;
    try {
      const result = await httpJson<{ advice: string }>('/api/resume/career-advice', {
        method: 'POST', headers: { 'X-Career-Advice': 'review' }, body: JSON.stringify({ summary: input }),
      });
      if (input === summary.value) advice.value = result.advice;
    } catch { if (input === summary.value) failed.value = true; }
    finally { generating.value = false; }
  }
  return { mode, toggle, refresh, busy, jobError, resumeError, resumes, resumeId, selectResume, resume,
    city, role, band, jobs, total, selected, report, popular, notes, example,
    advice, generating, failed, generate };
}
