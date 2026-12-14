<template>
  <section class="explorer" aria-label="探索职业方向">
    <div class="top"><strong>探索职业方向</strong><small>第 {{ step + 1 }} / 3 步</small></div>
    <div class="steps" aria-hidden="true"><b v-for="i in 3" :key="i" :class="{ active: step >= i-1 }"></b></div>
    <h3 ref="heading" tabindex="-1">{{ step === 0 ? '你学过什么，平时喜欢做什么？' : step === 1 ? questions[current][0] : '想先尝试哪份工作？' }}</h3>
    <template v-if="step === 0">
      <p>专业和爱好至少填一项。无需简历，也不用先获取岗位。</p>
      <label>所学专业<input v-model="major" maxlength="100" placeholder="例如：计算机科学与技术" /></label>
      <label>兴趣爱好<textarea v-model="hobbies" rows="2" maxlength="300" placeholder="例如：喜欢拍旅行视频、剪片，也常帮朋友修电脑" /></label>
      <div class="tags"><button v-for="tag in tags" :key="tag" type="button" :aria-pressed="selected.includes(tag)" @click="toggleTag(tag)">{{ tag }}</button></div>
      <div class="actions"><button class="primary" :disabled="!ready" @click="go(1)">做 6 道兴趣题 <i class="mdi mdi-arrow-right" /></button>
        <button :disabled="!ready" @click="go(2)">直接看推荐</button></div>
    </template>
    <template v-else-if="step === 1">
      <p>兴趣题 {{ current+1 }} / 6　选最接近的一项，可跳过。仅用于探索职业偏好。</p>
      <div class="answers">
        <button v-for="(answer,i) in questions[current].slice(1)" :key="answer" :aria-pressed="answers[current] === i" @click="answers[current] = i">
          <i :class="answers[current] === i ? 'mdi mdi-check-circle' : 'mdi mdi-circle-outline'" /> {{ answer }}
        </button>
      </div>
      <div class="actions">
        <button @click="back">上一步</button><button @click="answers[current] = -1; advance()">跳过本题</button>
        <button class="primary" :disabled="answers[current] < 0" @click="advance">{{ current === 5 ? '查看推荐' : '下一题' }}</button>
      </div>
    </template>
    <template v-else>
      <p>{{ [major, interests, profile].filter(Boolean).join(' · ') }}</p>
      <div class="actions"><button @click="go(0)">修改专业和爱好</button><button @click="go(1)">回看兴趣题</button></div>
      <small>按专业、爱好关键词和选择的偏好排序，仅供试选。选定后会填入目标，由你确认搜索。</small>
      <p v-if="!local.length">本地暂未匹配到具体方向。可尝试补充爱好、回答兴趣题，或让 AI 结合你的专业推荐。</p>
      <div class="more">
        <button @click="generate" :disabled="busy">{{ busy ? '正在分析…' : '让 AI 推荐 3 个岗位' }}</button>
        <small>点击后仅发送专业、爱好和已选答案给当前模型。</small>
        <p v-if="failed" role="alert">未能获取 AI 推荐，请检查模型配置后重试。</p>
      </div>
      <article v-for="(item,i) in choices" :key="item.title">
        <small>{{ i < ai.length ? 'AI 推荐' : '本地推荐' }} · {{ item.reason }}</small>
        <h4>{{ item.title }}</h4>
        <p>{{ item.task }}</p>
        <p><strong>试一试</strong>　{{ item.trial }}</p>
        <button :class="{primary:i===0}" @click="emit('choose',item.title)">选择{{ item.title }}</button>
      </article>
    </template>
  </section>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { moreRoles, questions, recommend, themes, type Choice } from '../model/careerExplorer';

const emit = defineEmits<{choose:[title:string]}>();
const step = ref(0);
const current = ref(0);
const heading = ref<HTMLElement>();
const major = ref('');
const hobbies = ref('');
const tags = ['编程','摄影剪辑','游戏','绘画设计','写作','数据分析','手工','运动','志愿服务','组织活动','阅读','外语'];
const selected = ref<string[]>([]);
const interests = computed(() => [hobbies.value.trim(),...selected.value].filter(Boolean).join('、'));
const answers = ref<number[]>(questions.map(() => -1));
const ready = computed(() => !!(major.value.trim() || interests.value));
const profile = computed(() => themes.map((name,i) => ({ name, count:answers.value.filter(v => v===i).length }))
  .filter(row => row.count).sort((a,b) => b.count-a.count).map(row => row.name+' × '+row.count).join('、'));
const local = computed(() => recommend(major.value, interests.value, answers.value));
const ai = ref<Choice[]>([]);
const choices = computed(() => [...ai.value,...local.value.filter(item => !ai.value.some(other => item.title === other.title))]);
const failed = ref(false);
const busy = ref(false);
let version = 0;
watch([major, interests, answers], () => { version++; ai.value = []; failed.value = false; }, { deep:true });
async function generate() {
  const request = version;
  failed.value = false;
  busy.value = true;
  try {
    const result = await moreRoles(major.value, interests.value, answers.value);
    if (request === version) ai.value = result;
  } catch { if (request === version) failed.value = true; }
  finally { busy.value = false; }
}
function toggleTag(tag:string) {
  selected.value = selected.value.includes(tag) ? selected.value.filter(t => t !== tag) : [...selected.value,tag];
}
function go(target:number, index = 0) {
  step.value = target;
  current.value = index;
  void nextTick(() => heading.value?.focus());
}
function advance() {
  if (current.value === questions.length-1) go(2);
  else go(1,current.value+1);
}
function back() {
  if (current.value === 0) go(0);
  else go(1,current.value-1);
}
</script>
<style scoped>
.explorer { margin-top:12px; padding:20px; border:1px solid var(--line); border-radius:var(--radius-panel); background:var(--surface); display:grid; grid-template-columns:minmax(0,1fr); gap:14px; overflow-wrap:anywhere; }
.top,.actions,.tags,.more { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
.top { justify-content:space-between; }
.steps,.answers { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; }
.steps b { height:4px; background:var(--line); border-radius:4px; }
.steps .active { background:var(--success); }
h3,h4 { font-size:1rem; line-height:1.5; margin:0; }
h3:focus { outline:none; }
small,p { font-size:var(--meta-size); color:var(--ink-muted); margin:0; line-height:1.65; }
label,article { display:grid; gap:8px; }
article { padding-top:16px; border-top:1px solid var(--line); }
article button { justify-self:start; }
input,textarea,button { border:1px solid var(--line); border-radius:10px; padding:9px 12px; min-width:0; color:inherit; background:var(--surface); font:inherit; }
button { cursor:pointer; }
button:disabled { opacity:.5; cursor:default; }
button:enabled:hover,button[aria-pressed=true] { border-color:var(--success); background:color-mix(in srgb,var(--success) 10%,var(--surface)); }
button.primary,button.primary:enabled:hover { background:var(--accent); color:var(--surface); }
.tags button { border-radius:24px; font-size:var(--meta-size); }
.answers { grid-template-columns:repeat(2,minmax(0,1fr)); }
.answers button { text-align:left; padding:14px; }
.answers i { color:var(--success); }
@media(max-width:600px) {
  .explorer { padding:12px; }
  .answers { grid-template-columns:1fr; }
  button { min-height:44px; }
}
</style>
