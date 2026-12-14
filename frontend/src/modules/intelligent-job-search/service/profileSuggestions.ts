import { httpJson } from '@/api/http';
import { experienceLabel, type ResumeDraft } from '@/features/resume-optimizer/public-api';
import type { FormModel } from '../state/commonConfigState';

const labels = {
  careerIntent: '职业方向', sayHiContent: '默认招呼语', selfIntroduction: '自我介绍',
  skills: '核心技能', domainExperience: '领域经验', highlights: '个人亮点',
};
type Field = keyof typeof labels;

function blank(value: string | string[]) {
  return Array.isArray(value) ? !value.some(s => s.trim()) : !value.trim();
}

function careerSummary(resume: ResumeDraft) {
  const info = resume.personalInfo;
  const lines = [info?.title, experienceLabel(info?.experience), resume.desiredRole?.title,
    ...(info?.coreSkills ?? []), ...(resume.strengths ?? []),
    ...(resume.education ?? []).map(item => item.major),
    ...[...(resume.workExperiences ?? []), ...(resume.projects ?? [])].flatMap(item =>
      [item.role, item.summary, ...(item.highlights ?? [])])];
  return lines.filter(Boolean).map(s => s.slice(0, 240)).join(' ')
    .replace(/[\w.+-]+@[\w.-]+|\+?\d[\d -]{8,}\d/g, '')
    .replaceAll(info?.name?.trim() || '\0', '').replace(/\s+/g, ' ').trim().slice(0, 6000);
}

export async function suggestProfile(form: FormModel, resume: ResumeDraft) {
  const requested = (Object.keys(labels) as Field[]).filter(key => blank(form[key]));
  if (!requested.length) return '可补充的内容已填好，已保留现有文字。';
  const facts = careerSummary(resume);
  if (!facts) return '简历信息不足，请先补充技能或经历。';
  const { advice } = await httpJson<{ advice: string }>('/api/resume/profile-suggestions', {
    method: 'POST', headers: { 'X-Career-Advice': 'review' },
    body: JSON.stringify({ summary: JSON.stringify({ requested, facts }) }),
  });
  const result = JSON.parse(advice);
  const filled: string[] = [];
  for (const key of requested) {
    if (!blank(form[key])) continue;
    const value = result?.[key];
    if (key === 'skills' || key === 'domainExperience' || key === 'highlights') {
      if (!Array.isArray(value)) continue;
      const items = value.filter((s): s is string => typeof s === 'string' && !!s.trim() && facts.includes(s));
      if (!items.length) continue;
      form[key] = [...new Set(items)].slice(0, 5);
    } else {
      if (typeof value?.text !== 'string' || typeof value.evidence !== 'string'
          || value.evidence.trim().length < 2 || !facts.includes(value.evidence.trim().replace(/\s+/g, ' '))) continue;
      const text = value.text.trim();
      if (!text || text.length > 500 || (key === 'careerIntent' && (text.length < 10 || text.length > 120))
          || (key === 'sayHiContent' && text.length > 150) || /@|1[3-9]\d{9}/.test(text)) continue;
      form[key] = text;
    }
    filled.push(labels[key]);
  }
  return filled.length ? 'AI 已补充' + filled.join('、') + '，请核对后保存。' : '没有可核实的新建议，已保留原内容。';
}
