<template>
  <form ref="formElement" class="asset-editor" :aria-busy="state.loading" @submit.prevent="save">
    <div v-if="state.loading" class="loading-line" />

    <section class="asset-section" aria-labelledby="profile-title">
      <header class="section-heading">
        <i aria-hidden="true" class="mdi mdi-account-outline" /><h4 id="profile-title">个人经历与技能</h4>
        <span>用于匹配岗位和起草招呼语</span>
      </header>
      <div v-if="state.initialSnapshot" class="resume-source">
        <template v-if="sources.length">
          <span class="source-label"><i class="mdi mdi-file-document-outline" aria-hidden="true" /> 简历来源</span>
          <select v-model="sourceId" aria-label="简历来源" :disabled="pending || state.saving" @change="feedback = ''">
            <option :value="undefined" disabled>选择已保存的简历</option>
            <option v-for="r in sources" :key="r.id" :value="r.id">简历 {{ r.id }} · {{ r.personalInfo?.name }} {{ r.personalInfo?.title }}</option>
          </select>
        </template>
        <button v-if="sources.length" type="button" class="save" :disabled="pending || state.saving || !sourceId" @click="helpFill"><i class="mdi mdi-auto-fix" aria-hidden="true" /> {{ generating ? '正在补充…' : 'AI 帮我填' }}</button>
        <button v-if="failed || sources.length" type="button" class="quiet" :disabled="pending || state.saving || (!failed && !sourceId)" @click="fill">{{ failed ? '重试' : '仅用简历' }}</button>
        <router-link v-else-if="!pending" :to="{ query: { ...$route.query, view: 'resume' } }">去「我的简历」确认保存 PDF 解析结果</router-link>
        <small v-if="sources.length">「AI 帮我填」仅补空白项，会发送职业摘要给当前模型。</small>
        <small v-if="pending || feedback" role="status">{{ generating ? '正在整理职业方向和招呼语…' : pending ? '正在读取简历…' : feedback }}</small>
      </div>
      <small>点击「AI 润色」仅将该栏文字发送给当前模型，采纳后再保存。</small>
      <div class="field-grid">
        <label class="field"><span>当前职位</span><textarea rows="1" v-model.trim="state.form.jobTitle" required placeholder="例如：Java 高级工程师" /></label>
        <label class="field"><span>工作经验</span><input v-model.trim="state.form.yearsOfExperience" required placeholder="例如：5 年" /></label>
        <div class="field field-wide">
          <label class="field"><span>自我介绍</span><textarea v-model="state.form.selfIntroduction" maxlength="500" rows="6" placeholder="写下工作年限、核心能力、代表项目和希望发展的方向" /><small>{{ state.form.selfIntroduction.trim().length }}/500</small></label>
          <ProfilePolish v-model="state.form.selfIntroduction" field="selfIntroduction" label="自我介绍" :disabled="state.loading || state.saving || pending" />
        </div>
        <label class="field field-wide"><span>核心技能</span><textarea rows="2" v-model="skillsText" placeholder="Java、Spring Boot、MySQL、Redis" /><small>多项用顿号或逗号分隔</small></label>
        <div class="field field-wide">
          <label class="field"><span>职业方向</span><textarea v-model.trim="state.form.careerIntent" required minlength="10" maxlength="120" rows="3" placeholder="简要说明你希望承担的职责和发展方向" /><small>{{ state.form.careerIntent.length }}/120</small></label>
          <ProfilePolish v-model="state.form.careerIntent" field="careerIntent" label="职业方向" :disabled="state.loading || state.saving || pending" />
        </div>
        <label class="field field-wide"><span>领域经验</span><input v-model="domainsText" placeholder="电商、供应链、SaaS" /></label>
        <label class="field field-wide"><span>个人亮点</span><textarea rows="4" v-model="highlightsText" placeholder="高并发、技术带队、复杂系统重构" /><small>最多 5 项</small></label>
      </div>
    </section>

    <section class="asset-section" aria-labelledby="preference-title">
      <header class="section-heading">
        <i aria-hidden="true" class="mdi mdi-filter-variant" /><h4 id="preference-title">排除关键词与期望月薪</h4>
        <span>搜索后按这些条件进一步筛选岗位</span>
      </header>
      <div class="field-grid">
        <label class="field"><span>排除岗位关键词</span><input v-model="jobsText" placeholder="销售、实施、驻场" /><small>多项用顿号或逗号分隔</small></label>
        <label class="field"><span>排除公司关键词</span><input v-model="companiesText" placeholder="外包、人力资源" /><small>多项用顿号或逗号分隔</small></label>
        <label class="field"><span>期望月薪下限</span><div class="input-suffix"><input v-model="state.form.minSalary" min="0" type="number" placeholder="25" /><span>K</span></div></label>
        <label class="field"><span>期望月薪上限</span><div class="input-suffix"><input v-model="state.form.maxSalary" min="0" type="number" placeholder="40" /><span>K</span></div></label>
      </div>
    </section>

    <section class="asset-section" aria-labelledby="contact-title">
      <header class="section-heading">
        <i aria-hidden="true" class="mdi mdi-message-text-outline" /><h4 id="contact-title">招呼语与图片简历</h4>
        <span>自动投递可在「筛选与投递」中设置</span>
      </header>
      <div class="field-grid">
        <div class="field field-wide">
          <label class="field"><span>默认招呼语</span><textarea v-model.trim="state.form.sayHiContent" rows="3" placeholder="简洁说明经验、匹配点和沟通意愿" /></label>
          <ProfilePolish v-model="state.form.sayHiContent" field="sayHiContent" label="默认招呼语" :disabled="state.loading || state.saving || pending" />
        </div>
        <label class="field field-wide"><span>图片简历路径</span><input v-model.trim="state.form.resumeImagePath" placeholder="粘贴本机简历图片的完整路径" /></label>
      </div>
      <div class="setting-list">
        <label><span><strong>岗位语义匹配</strong><small>结合你的经历和岗位要求判断匹配程度</small></span><input v-model="state.form.enableAIJobMatch" type="checkbox" /></label>
        <label><span><strong>生成个性化招呼语</strong><small>确认联系后再生成，不自动发送</small></span><input v-model="state.form.enableAIGreeting" type="checkbox" /></label>
        <label><span><strong>投递时附带图片简历</strong><small>仅在平台支持且路径有效时使用</small></span><input v-model="state.form.sendImgResume" type="checkbox" /></label>
      </div>
      <div v-if="state.aiGreetingMessage" class="generated-copy">
        <div><span>上次生成的招呼语</span><button type="button" @click="service.copyAIGreeting">复制</button></div>
        <p>{{ state.aiGreetingMessage }}</p>
      </div>
    </section>

    <p class="model-tip">如需修改 API Key 或切换模型，请前往「获取岗位」，点击「配置模型」。</p>

    <footer class="editor-actions">
      <span>保存后对新任务生效</span>
      <div><button type="button" class="quiet" :disabled="state.loading || state.saving || pending" @click="service.resetForm(); feedback = ''">恢复</button><button type="submit" class="save" :disabled="state.loading || state.saving || pending">{{ state.saving ? '正在保存…' : '保存个人配置' }}</button></div>
    </footer>
  </form>
</template>

<script setup lang="ts">
import ProfilePolish from './ProfilePolish.vue';
import { computed, ref, watch } from 'vue';
import { useSnackbarStore } from '@/stores/snackbar';
import { useCommonConfigState } from '../state/commonConfigState';
import { useCommonConfigService } from '../service/commonConfigService';
import { useResumeProfile } from '../service/resumeProfile';

const snackbar = useSnackbarStore();
const state = useCommonConfigState();
const { sources, sourceId, pending, feedback, failed, fill, generating, helpFill } = useResumeProfile(state.form);
const service = useCommonConfigService(state, snackbar);
const formElement = ref<HTMLFormElement | null>(null);

function listModel(read: () => string[], write: (value: string[]) => void) {
  return computed({
    get: () => read().join('、'),
    set: (value: string) => write(value.split(/[、,，\n]/).map((item) => item.trim()).filter(Boolean)),
  });
}

const skillsText = listModel(() => state.form.skills, (value) => { state.form.skills = value; });
const domainsText = listModel(() => state.form.domainExperience, (value) => { state.form.domainExperience = value; });
const highlightsText = listModel(() => state.form.highlights, (value) => { state.form.highlights = value.slice(0, 5); });
const jobsText = listModel(() => state.form.jobBlacklist, (value) => { state.form.jobBlacklist = value; });
const companiesText = listModel(() => state.form.companyBlacklist, (value) => { state.form.companyBlacklist = value; });

async function save() {
  if (pending.value || !formElement.value?.reportValidity()) return;
  await service.handleSave();
}

watch(() => state.form.aiPlatform, (platform) => {
  state.form.aiPlatformKey = state.aiConfigsCache[platform] ?? '';
});

watch(() => state.initialSnapshot, () => { feedback.value = ''; });
void service.loadConfig().then(() => { if (state.initialSnapshot) void fill(); });
</script>

<style scoped>
.asset-editor { display:grid; grid-template-columns:minmax(0,1fr); gap:16px; color:var(--ink-strong); font-size:var(--body-size); }
.loading-line { height:2px; background:var(--accent); }
.asset-section { display:grid; grid-template-columns:minmax(0,1fr); gap:18px; padding:clamp(16px,3vw,28px); border:1px solid var(--line); border-radius:var(--radius-panel); background:var(--surface); }
.section-heading,.editor-actions,.editor-actions div,.setting-list label,.generated-copy>div { display:flex; align-items:center; gap:10px; }
.section-heading i { display:grid; place-items:center; width:32px; height:32px; flex-shrink:0; font-size:1.25rem; color:var(--accent); background:color-mix(in srgb,var(--accent) 9%,var(--surface)); border-radius:10px; }
.section-heading h4 { margin:0; font-size:1rem; font-weight:650; }
.section-heading span { margin-left:auto; text-align:right; }
small,.section-heading span,.model-tip,.editor-actions>span { color:var(--ink-muted); font-size:var(--meta-size); line-height:1.5; }
.resume-source { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; padding:12px 14px; border-radius:12px; background:color-mix(in srgb,var(--accent) 5%,var(--surface)); }
.source-label { color:var(--accent); font-size:var(--meta-size); font-weight:600; }
.resume-source select { flex:1 1 180px; min-width:0; text-overflow:ellipsis; appearance:auto; }
.resume-source small { flex-basis:100%; }
.field-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; }
.asset-section:first-of-type .field-grid { grid-template-columns:minmax(0,3fr) minmax(120px,1fr); }
.field { display:grid; align-content:start; gap:6px; min-width:0; }
.field-wide { grid-column:1/-1; }
.field>span { font-weight:600; }
.field:has([required])>span::after { content:' *'; color:var(--danger); }
.field input,.field textarea,select,button { min-width:0; max-width:100%; border:1px solid var(--line-strong,var(--line)); border-radius:9px; background:var(--surface); padding:8px 12px; font:inherit; line-height:1.6; color:inherit; }
.field input,.field textarea { width:100%; }
textarea { resize:vertical; field-sizing:content; min-height:4.5em; max-height:24em; }
textarea[rows="1"] { min-height:2.9em; }
textarea[maxlength="500"] { min-height:8em; }
input:focus,textarea:focus,select:focus,button:focus-visible { outline:2px solid var(--accent); outline-offset:1px; }
.input-suffix { position:relative; }
.input-suffix input { padding-right:36px; }
.input-suffix span { position:absolute; top:50%; right:12px; transform:translateY(-50%); color:var(--ink-muted); }
.setting-list label,.generated-copy>div,.editor-actions { justify-content:space-between; }
.setting-list label { border-top:1px solid var(--line); padding:14px 0; cursor:pointer; }
.setting-list small { display:block; margin-top:4px; }
.setting-list input { appearance:auto; accent-color:var(--accent); width:18px; height:18px; flex-shrink:0; }
button { color:var(--accent); cursor:pointer; font-weight:600; }
button:hover { border-color:var(--accent); }
button:disabled { opacity:.5; cursor:default; }
.editor-actions { position:sticky; bottom:12px; z-index:2; padding:12px 16px; background:var(--surface); border-radius:var(--radius-panel); border:1px solid var(--line); box-shadow:var(--shadow-elevated); }
.save { background:var(--accent); color:white; border-color:transparent; }
.model-tip { margin:0; }
@media(max-width:640px) {
  .field-grid,.asset-section:first-of-type .field-grid { grid-template-columns:minmax(0,1fr); }
  .section-heading { flex-wrap:wrap; }
  .section-heading span { flex-basis:100%; text-align:left; }
  .source-label,.resume-source select { flex-basis:100%; }
  .editor-actions>span { display:none; }
  .editor-actions { justify-content:flex-end; }
  input:not([type=checkbox]),button,select { min-height:44px; }
}
</style>
