import type { JobRecord } from '@/modules/intelligent-job-search/api/jobRecordsApi';
import type { ResumeDraft } from '@/features/resume-optimizer/public-api';

export function titleMatches(job: JobRecord, term: string) {
  const title = job.jobTitle || '';
  return term.trim().split(/[,，、\s]+/).some(word => word.toLowerCase() === 'java'
    ? /java(?!script)/i.test(title) : title.toLowerCase().includes(word.toLowerCase()));
}

export function uniqueJobs(rows: JobRecord[]) {
  const seen = new Set<string>();
  return rows.filter(row => {
    const key = String(row.encryptJobId || row.jobUrl?.split('?')[0] || row.id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const terms = [
  'Java(?!script)', 'JavaScript|\\bJS\\b', 'TypeScript|\\bTS\\b', 'Vue(?:\\.js|[23])?', 'React', 'Python',
  'Go(?:lang)?', 'C\\+\\+', 'C#', '\\.NET', 'PHP', 'Spring\\s*Boot', 'Spring\\s*Cloud', 'MyBatis',
  'MySQL', 'SQL', 'Redis', 'Kafka', 'RabbitMQ', 'Docker', 'Kubernetes|K8s', 'Linux', 'Git',
  'Node\\.?js', 'LLM|大模型', 'RAG', 'Agent|智能体', 'AI', 'Excel', 'Power\\s*BI', 'CAD', 'Figma',
  '微服务','分布式','消息队列','性能优化','项目管理','数据分析','需求分析','用户运营','视频剪辑','英语','财务分析','沟通能力',
].map(pattern => ({
  name: pattern.split('|')[0].replace(/\\s\*/g, ' ').replace(/\(.*|\\/g, ''),
  test: new RegExp('(?<![a-z])(?:' + pattern + ')(?![a-z])', 'i'),
}));

export function compareSkills(jobs: JobRecord[], resume?: ResumeDraft) {
  const experience = [...(resume?.workExperiences || []), ...(resume?.projects || [])]
    .flatMap(item => [item.role, item.summary, ...(item.highlights || [])]).filter(Boolean);
  const profile = [...(resume?.personalInfo?.coreSkills || []), ...(resume?.strengths || [])];
  const samples = jobs.map(job => ({ job, lines: [job.jobTitle, job.skills, job.jobLabels,
    job.jobDescription, job.description, job.jobRequirements].flat().filter(Boolean).join('。').split(/[。；;，,\n]/) }));
  const covered = new Set<JobRecord>();
  const rows = terms.map(({ name, test }) => {
    const hits = samples.flatMap(({ job, lines }) => {
      const evidence = lines.filter(line => test.test(line));
      if (!evidence.length) return [];
      covered.add(job);
      const required = evidence.find(line => /必须|必备|硬性要求|至少掌握/.test(line) && !/非必|不必|无需/.test(line));
      const plus = evidence.find(line => /优先|加分/.test(line));
      return [{ job, kind: required ? '必需' : plus ? '加分' : '提及', quote: required || plus || evidence.at(-1) }];
    });
    const proof = experience.find(line => test.test(line));
    const mention = profile.find(line => test.test(line));
    return { name, hits, proof: proof || mention, status: !resume ? '未选简历' : proof ? '经历已体现' : mention ? '待补案例' : '待确认',
      required: hits.filter(h => h.kind === '必需').length, plus: hits.filter(h => h.kind === '加分').length };
  }).filter(row => row.hits.length).sort((a,b) => b.hits.length - a.hits.length);
  return { rows, covered: covered.size };
}
