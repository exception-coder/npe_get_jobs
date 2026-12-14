<template>
  <section class="guide" aria-label="求职指引">
    <div class="paths">
      <button v-for="item in paths" :key="item.id" type="button" :aria-expanded="mode === item.id" @click="toggle(item.id)">
        <i :class="'mdi mdi-' + item.icon" aria-hidden="true" />
        <span><strong>{{ item.label }}</strong><small>{{ item.hint }}</small></span>
        <i :class="mode === item.id ? 'mdi mdi-chevron-up' : 'mdi mdi-chevron-down'" aria-hidden="true" />
      </button>
    </div>
    <CareerExplorer v-show="mode === 'explore'" @choose="emit('choose', $event); mode = undefined" />
    <div v-if="mode === 'compare'" class="panel">
      <div class="line"><h3>对照岗位要求</h3>
        <button type="button" :disabled="busy" @click="refresh">刷新岗位库</button></div>
      <p v-if="busy" role="status">正在读取岗位和简历…</p>
      <template v-else>
        <p v-if="jobError" role="alert">岗位读取失败，请刷新岗位库重试。</p>
        <p v-else-if="!jobs.length">该来源还没有岗位。可以先选方向，再到下方获取岗位。</p>
        <p v-else>当前来源共 {{ total }} 条，取首批最多 100 条，去重后 {{ jobs.length }} 条。仅代表本机样本。</p>
        <p v-if="resumeError" role="alert">简历读取失败，请刷新重试。仍可查看岗位需求。</p>
        <div class="fields">
          <label v-if="resumes.length">对照简历
            <select :value="resumeId || ''" @change="selectResume(Number(($event.target as HTMLSelectElement).value) || undefined)">
              <option value="">不使用简历</option>
              <option v-for="r in resumes" :key="r.id" :value="r.id">{{ r.personalInfo?.name || '简历' }} · {{ r.personalInfo?.title || r.id }}</option>
            </select>
          </label>
          <label>岗位关键词<input v-model="role" maxlength="100" placeholder="空格分隔，匹配任一词" /></label>
          <label>城市<input v-model="city" maxlength="30" placeholder="全部城市" /></label>
          <label>招聘经验档
            <select v-model="band"><option value="">不限档位</option>
              <option v-for="b in bands" :key="b">{{ b }}</option>
            </select>
          </label>
        </div>
          <p v-if="resume">工作经验 {{ experienceLabel(resume.personalInfo?.experience) || '未填写' }}，请核对经验档位。搜索多个岗位时，用空格分隔关键词。</p>
          <router-link v-else :to="{query:{view:'resume',platform}}">去我的简历上传或保存简历</router-link>
          <div class="chips"><button v-for="title in popular" :key="title" @click="role = title">{{ title }}</button></div>
          <div class="line"><strong>匹配 {{ selected.length }} 岗 · 识别到技能 {{ report.covered }} 岗</strong>
            <button v-if="role.trim()" @click="choose(role)">填入目标</button></div>
          <p v-if="!selected.length">暂无匹配，试试缩短关键词、放宽经验档或获取更多岗位。</p>
          <template v-else>
            <details><summary>查看样本岗位</summary><GuideJobs :jobs="selected" /></details>
            <p v-if="report.covered < 10">技能样本不足 10 条，建议补充岗位后再判断。</p>
            <p v-if="!report.rows.length">未识别到技能，请查看岗位详情。简略标签可能缺少要求。</p>
            <template v-else>
              <p>按关键词统计，每岗只计一次。仅标记原文明确的必需和加分信号。未写进简历的技能，可展开自行核对。</p>
              <div v-if="resume" class="brief">
                <strong>优先展示</strong> {{ strengths || '暂未找到经历证据' }}
                <br /><strong>先核对</strong> {{ gaps || '暂无待核对项' }}
              </div>
              <details v-for="row in report.rows" :key="row.name">
                <summary><strong>{{ row.name }}</strong>　{{ row.hits.length }}/{{ selected.length }} 岗
                  <span class="tag">{{ notes[row.name] || row.status }}</span>
                  <small>必需 {{ row.required }} · 加分 {{ row.plus }} · 仅提及 {{ row.hits.length-row.required-row.plus }}</small>
                  <meter min="0" :max="selected.length" :value="row.hits.length" :aria-label="row.name + ' 提及数'" />
                </summary>
                <p v-if="row.proof">简历原文 · {{ row.proof }}</p>
                <label v-if="resume">实际掌握情况
                  <select v-model="notes[row.name]"><option value="">待核对</option><option>做过</option><option>了解</option><option>待学习</option></select>
                </label>
                <p v-if="notes[row.name] === '待学习' || notes[row.name] === '了解'">选下方一条需求，用 {{ row.name }} 做一个可演示的小任务，记录结果和遇到的问题。</p>
                <p v-else-if="resume">回忆一次使用 {{ row.name }} 的实际场景，写清你负责的部分和可验证结果，可在下方补充案例。</p>
                <p v-for="hit in row.hits" :key="hit.job.id">{{ hit.kind }} · {{ hit.job.companyName }} / {{ hit.job.jobTitle }} — {{ hit.quote }}</p>
              </details>
              <label>补充真实案例（可选）<textarea v-model="example" maxlength="500" placeholder="例如，我用什么方法解决了哪个问题，结果如何？" /></label>
            </template>
          </template>
        <div v-if="selected.length" class="ai">
          <small>点击后将岗位、城市、年限档、技能统计、核对状态与补充案例发送给当前模型。核对和案例仅本页保留。</small>
          <button :disabled="generating" @click="generate">{{ generating ? '生成中…' : '获取 AI 建议' }}</button>
          <p v-if="failed" role="alert">生成失败，请检查模型配置后重试。本地结果已保留。</p>
          <p v-if="advice" class="answer">{{ advice }}</p>
        </div>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { experienceLabel } from '@/features/resume-optimizer/public-api';
import CareerExplorer from './CareerExplorer.vue';
import { useCareerGuide } from '../model/useCareerGuide';
import GuideJobs from './GuideJobs.vue';

const props = defineProps<{ platform: string }>();
const emit = defineEmits<{ choose: [value: string] }>();
const paths = [
  { id: 'explore', icon: 'compass-outline', label: '我还没想好做什么', hint: '从专业和兴趣找方向' },
  { id: 'compare', icon: 'chart-bar', label: '我有工作经验', hint: '对照岗位，找出优势与差距' },
] as const;
const bands = ['在校/应届','1年以内','1-3年','3-5年','5-10年','10年以上','经验不限'];
const { mode, toggle, refresh, busy, jobError, resumeError, resumes, resumeId, selectResume, resume,
  city, role, band, jobs, total, selected, report, popular, notes, example,
  advice, generating, failed, generate } = useCareerGuide(props.platform);
const strengths = computed(() => report.value.rows.filter(r => notes.value[r.name] ? notes.value[r.name] === '做过' : r.status === '经历已体现').slice(0,3).map(r => r.name).join('、'));
const gaps = computed(() => report.value.rows.filter(r => !notes.value[r.name] && r.status !== '经历已体现').slice(0,3).map(r => r.name).join('、'));
function choose(title: string) {
  emit('choose', [city.value.trim(), title, band.value].filter(Boolean).join(' '));
  mode.value = undefined;
}
</script>

<style scoped>
.guide { margin-bottom: 16px; font-size: var(--body-size); color: var(--ink-strong); overflow-wrap: anywhere; }
.paths,.fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
.guide button,.panel input,.panel select,.panel textarea { background:var(--surface); color:inherit; border:1px solid var(--line); border-radius:10px; padding:8px 12px; min-height:36px; max-width:100%; }
.guide button,summary { cursor:pointer; }
.paths button,.line,.chips { display:flex; align-items:center; gap:10px; text-align:left; }
.paths button { padding:14px; }
.paths i:first-child { color:var(--success); font-size:1.5rem; }
.paths i:last-child { margin-left:auto; }
.guide button:is(:hover,[aria-expanded=true],[aria-pressed=true]) { border-color:var(--success); background:color-mix(in srgb,var(--success) 9%,var(--surface)); }
.panel { background:var(--surface); border:1px solid var(--line); border-radius:var(--radius-panel); margin-top:10px; padding:16px; display:grid; gap:12px; grid-template-columns:minmax(0,1fr); }
.panel h3 { font-size:1rem; }
.guide small,.panel p { display:block; color:var(--ink-muted); font-size:var(--meta-size); line-height:1.7; margin:4px 0; }
.panel label { display:grid; grid-template-columns:minmax(0,1fr); gap:6px; min-width:0; }
.panel select,.panel input,.panel textarea { min-width:0; width:100%; }
.line,.chips { flex-wrap:wrap; }
.line { justify-content:space-between; }
article,details,.ai { border-top:1px solid var(--line); padding-top:10px; }
.brief { padding:12px; border-left:3px solid var(--success); line-height:2; }
.tag { float:right; color:var(--success); }
meter { width:100%; display:block; }
.ai button { background:var(--accent); color:var(--surface); }
.ai button:hover { color:var(--ink-strong); }
.answer { white-space:pre-wrap; }
@media(max-width:600px) {
  .paths,.fields { grid-template-columns:minmax(0,1fr); }
  .guide button,.panel input,.panel select,summary { min-height:44px; }
  .paths button { padding:8px 12px; }
}
</style>
