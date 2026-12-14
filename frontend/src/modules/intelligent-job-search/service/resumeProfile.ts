import { ref } from 'vue';
import { experienceLabel, getResume, listResumes, type ResumeDraft } from '@/features/resume-optimizer/public-api';
import type { FormModel } from '../state/commonConfigState';
import { suggestProfile } from './profileSuggestions';

function supplement(form: FormModel, resume: ResumeDraft) {
  const info = resume.personalInfo;
  const work = resume.workExperiences ?? [];
  const projects = resume.projects ?? [];
  const title = info?.title?.trim() || work[0]?.role?.trim() || '';
  const years = experienceLabel(info?.experience);
  const skills = info?.coreSkills?.filter(s => s.trim()) ?? [];
  const role = resume.desiredRole?.title?.trim();
  const projectNames = projects.map(item => item.name).join(' ');
  const domains = [...new Set(projectNames.match(/供应链|电商|零售|外卖|医疗器械|物流|金融|教育|制造业|房地产|餐饮/g) ?? [])];
  const highlights = [...new Set([...(resume.strengths ?? []),
    ...[...work, ...projects].flatMap(item => item.highlights ?? [])].filter(s => s.trim()))].slice(0, 5);
  const context = [title, years, skills.length ? '主要技能包括' + skills.join('、') : '',
    projects[0]?.name ? '参与过' + projects[0].name : ''].filter(Boolean);
  const fields = {
    jobTitle: title,
    yearsOfExperience: years,
    skills,
    domainExperience: domains,
    selfIntroduction: context.length ? (context.join('。') + '。').slice(0, 500) : '',
    careerIntent: role ? ('希望从事' + role + '相关工作。').slice(0, 120) : '',
    highlights,
  };
  const labels = { jobTitle: '当前职位', yearsOfExperience: '工作经验', skills: '核心技能',
    selfIntroduction: '自我介绍', careerIntent: '职业方向', highlights: '个人亮点', domainExperience: '领域经验' };
  const filled: string[] = [];
  for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
    const current = form[key];
    if ((typeof current === 'string' ? current.trim() : current.some(s => s.trim())) || !fields[key].length) continue;
    Object.assign(form, { [key]: fields[key] });
    filled.push(labels[key]);
  }
  return filled;
}

export function useResumeProfile(form: FormModel) {
  const sources = ref<ResumeDraft[]>([]);
  const sourceId = ref<number>();
  const pending = ref(false);
  const feedback = ref('');
  const failed = ref(false);
  const generating = ref(false);

  async function helpFill() {
    if (pending.value || !sourceId.value) return;
    pending.value = generating.value = true;
    failed.value = false;
    try {
      const resume = await getResume(sourceId.value);
      const note = await suggestProfile(form, resume);
      supplement(form, resume);
      feedback.value = note;
    } catch {
      feedback.value = 'AI 补充失败，原内容已保留。请检查模型配置或稍后重试。';
    } finally {
      pending.value = generating.value = false;
    }
  }

  async function fill() {
    if (pending.value) return;
    pending.value = true;
    failed.value = false;
    feedback.value = '';
    try {
      if (!sources.value.length) {
        sources.value = (await listResumes()).filter(r => r.id);
        if (sources.value.length === 1) sourceId.value = sources.value[0].id;
      }
      if (!sourceId.value) return;
      const resume = await getResume(sourceId.value);
      const filled = supplement(form, resume);
      feedback.value = filled.length ? '已补充' + filled.join('、') + '。请核对后保存。'
        : '没有可补充的空白项，已保留当前内容。';
    } catch {
      failed.value = true;
      feedback.value = '简历读取失败，可重试或手动填写。';
    } finally { pending.value = false; }
  }
  return { sources, sourceId, pending, feedback, failed, fill, generating, helpFill };
}
