<template>
  <section class="intent-card" aria-labelledby="intent-card-title">
    <header><h3 id="intent-card-title">{{ goal.confirmed && !dirty ? '已确认的搜索条件' : '请核对求职意向' }}</h3></header>
    <form v-if="draft" @submit.prevent="submit" @input="markDirty" @change="markDirty">
      <fieldset :disabled="saving">
        <details class="intent-overview">
          <summary>{{ draft.summary || '意向概述' }}</summary>
          <label>编辑意向概述<input v-model="draft.summary" required maxlength="500" /></label>
        </details>
        <div class="search-filters">
          <div class="city-filter">
            <label>工作城市<input v-model="city" placeholder="例如：广州、深圳" aria-describedby="city-help" @input="cityEdited = true" /></label>
            <small id="city-help">填写明确的城市或区县，多个地点用顿号分隔。</small>
            <label v-if="city.trim()">城市要求<select v-model="cityStrength" @change="cityEdited = true"><option value="prefer">优先考虑</option><option value="must">必须满足</option><option value="exclude">排除</option></select></label>
          </div>
          <div class="salary-filter">
            <div class="salary-range">
              <label>最低月薪<select v-model="minSalary" aria-label="最低月薪" :aria-invalid="invalidSalary || undefined" @change="salaryEdited = true">
                <option :value="null">不限</option>
                <option v-for="amount in salaryOptions" :key="amount" :value="amount">{{ amount / 1000 }}K/月</option>
              </select></label>
              <label>最高月薪<select v-model="maxSalary" aria-label="最高月薪" :aria-invalid="invalidSalary || undefined" @change="salaryEdited = true">
                <option :value="null">不限</option>
                <option v-for="amount in salaryOptions" :key="amount" :value="amount">{{ amount / 1000 }}K/月</option>
              </select></label>
            </div>
            <small v-if="invalidSalary" class="error" role="alert">最高月薪不能低于最低月薪。</small>
            <div v-if="originalSalary && !salaryEdited" class="original-salary">
              <small>原薪资条件 · {{ originalSalary }}</small>
              <button type="button" @click="salaryEdited = true; markDirty()">清除</button>
            </div>
            <label v-if="minSalary !== null || maxSalary !== null || (originalSalary && !salaryEdited)">薪资要求<select v-model="salaryStrength"><option value="prefer">优先考虑</option><option value="must">必须满足</option><option value="exclude">排除</option></select></label>
          </div>
        </div>
        <div class="section-heading"><h4>目标职位 <small>{{ draft.targetPositions.length }} 个</small></h4><button type="button" @click="addPosition">添加职位</button></div>
        <div class="positions">
        <details v-for="(position, index) in draft.targetPositions" :key="position.id" class="position-item" :open="editingPosition === position.id" @toggle="onPositionToggle(position.id, $event)">
          <summary class="position-summary"><strong>{{ position.name || '新职位' }}</strong><small>{{ preferenceLabels[position.preference] }}</small><span class="edit-hint">编辑</span></summary>
          <div class="position-row">
          <label>职位名称<input v-model="position.name" required maxlength="80" /></label>
          <label>搜索词（顿号分隔）<input :value="position.searchTerms.join('、')" required maxlength="120" @input="position.searchTerms = split(($event.target as HTMLInputElement).value)" /></label>
          <label>考虑程度<select v-model="position.preference"><option value="preferred">优先考虑</option><option value="acceptable">可以考虑</option><option value="conditional">选择性考虑</option><option value="excluded">不考虑</option></select></label>
          <button type="button" :aria-label="`删除职位${position.name}`" @click="draft.targetPositions.splice(index, 1); markDirty()">移除</button>
          </div>
        </details>
        </div>
        <section v-if="visibleSuggestions.length" class="position-suggestions" aria-labelledby="position-suggestions-title">
          <div class="section-heading">
            <h4 id="position-suggestions-title">候选岗位</h4>
            <button type="button" :disabled="!selectedSuggestions.length" @click="adoptSuggestions">加入目标职位</button>
          </div>
          <p class="muted">选中后加入目标职位，还可以修改搜索词。</p>
          <label v-for="suggestion in visibleSuggestions" :key="suggestion.name" class="suggested-position">
            <input v-model="selectedSuggestions" type="checkbox" :value="suggestion.name" :aria-label="`选择${suggestion.name}`" @input.stop @change.stop />
            <span><strong>{{ suggestion.name }}</strong> <small>{{ suggestion.relation === 'synonym' ? '同义叫法' : '相近方向' }}</small>
              <span>{{ suggestion.reason }}</span><small>搜索词 {{ suggestion.searchTerms.join('、') }}</small>
            </span>
          </label>
        </section>
        <details class="advanced-intent">
        <summary>补充求职偏好 <small v-if="Object.keys(visibleLabels).length || draft.additionalRequirements.length">{{ Object.keys(visibleLabels).length + draft.additionalRequirements.length }} 项</small></summary>
        <div class="section-heading filter-heading">
          <label class="filter-picker"><span>添加筛选</span>
            <select ref="filterPicker" aria-label="添加筛选" @input.stop @change.stop="addFilter">
              <option value="" disabled selected>选择筛选项</option>
              <option v-for="(label, key) in availableLabels" :key="key" :value="key">{{ label }}</option>
              <option value="custom">自定义条件</option>
            </select>
          </label>
        </div>
        <div class="requirements">
          <details v-for="(label, key) in visibleLabels" :id="`requirement-${key}`" :key="key" class="requirement">
            <summary class="requirement-summary"><span>{{ label }}</span><strong>{{ draft.requirements[key].state === 'unrestricted' ? '不限' : draft.requirements[key].value.join('、') || '待补充' }}</strong><small>{{ draft.requirements[key].state === 'specified' ? strengthLabels[draft.requirements[key].strength || 'prefer'] : '' }}</small><span class="edit-hint">编辑</span></summary>
            <div class="requirement-editor">
            <div class="requirement-controls">
              <select :id="`intent-${key}`" v-model="draft.requirements[key].state" :aria-label="`${label}状态`" @change="changeState(key)"><option value="unspecified">暂不设置</option><option value="unrestricted">不限</option><option value="specified">设置要求</option></select>
              <select v-if="draft.requirements[key].state === 'specified'" v-model="draft.requirements[key].strength" :aria-label="`${label}强度`"><option value="must">必须满足</option><option value="prefer">优先考虑</option><option value="exclude">排除</option></select>
            </div>
            <input v-if="draft.requirements[key].state === 'specified'" :aria-label="`${label}内容`" :value="draft.requirements[key].value.join('、')" placeholder="填写自然语言要求，多个值用顿号分隔" required @input="updateValue(key, ($event.target as HTMLInputElement).value)" />
            <details v-if="draft.requirements[key].evidence" class="evidence"><summary>查看原文依据</summary><small>{{ draft.requirements[key].evidence }}</small></details>
            </div>
          </details>
        </div>
        <h4 v-if="draft.additionalRequirements.length">自定义条件</h4>
        <div v-for="(condition, index) in draft.additionalRequirements" :id="`condition-${condition.id}`" :key="condition.id" class="condition">
          <label>条件说明<textarea v-model="condition.description" required maxlength="1000" @input="condition.evidence = '用户编辑：' + condition.description" /></label>
          <label>强度<select v-model="condition.strength" aria-label="自定义条件强度"><option value="must">必须满足</option><option value="prefer">优先考虑</option><option value="exclude">排除</option></select></label>
          <label>适用职位（不选为全部）<select v-model="condition.appliesTo" multiple><option v-for="position in draft.targetPositions" :key="position.id" :value="position.id">{{ position.name }}</option></select></label>
          <button type="button" @click="draft.additionalRequirements.splice(index, 1); markDirty()">移除条件</button>
        </div>
        <details v-if="Object.keys(draft.candidateContext).length"><summary>个人背景 · 用于资格核验</summary><label v-for="(_, key) in draft.candidateContext" :key="key">{{ backgroundLabels[key] || key }}<input v-model="draft.candidateContext[key]" required maxlength="1000" /></label></details>
        </details>
      </fieldset>
      <p v-if="validationError" role="alert" class="error">{{ validationError }}</p>
      <footer><span>确认后将保存求职意向并按岗位关键词搜索，不会自动投递。</span><button type="submit" :disabled="saving">{{ saving ? '正在保存…' : '确认意向并开始寻找' }}</button></footer>
    </form>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import type { IntentCard, IntentRequirement, PositionSuggestion, RecruitmentGoal } from '@/shared/api/recruitment';
const props = defineProps<{ goal: RecruitmentGoal; saving: boolean }>();
const emit = defineEmits<{ confirm: [card: IntentCard]; dirty: [] }>();
const draft = ref<IntentCard | null>(null);
const dirty = ref(false);
const validationError = ref('');
const editingPosition = ref<string | null>(null);
const filterPicker = ref<HTMLSelectElement | null>(null);
const selectedSuggestions = ref<string[]>([]);
const city = ref('');
const cityStrength = ref<IntentRequirement['strength']>('prefer');
const cityEdited = ref(false);
const minSalary = ref<number | null>(null);
const maxSalary = ref<number | null>(null);
const salaryStrength = ref<IntentRequirement['strength']>('prefer');
const salaryEdited = ref(false);
const invalidSalary = computed(() => minSalary.value !== null && maxSalary.value !== null && minSalary.value > maxSalary.value);
const monthlySalary = computed(() => {
  const salary = draft.value?.requirements.salary;
  return salary?.state === 'specified' && salary.range?.unit === 'CNY/month' ? salary.range : null;
});
const salaryAmounts = [
  ...Array.from({ length: 100 }, (_, index) => (index + 1) * 1000),
  ...Array.from({ length: 10 }, (_, index) => (index + 11) * 10_000),
];
const salaryOptions = computed(() => {
  const bounds = [monthlySalary.value?.min, monthlySalary.value?.max].filter((value): value is number => value != null);
  return [...new Set([...salaryAmounts, ...bounds])].sort((left, right) => left - right);
});
const originalSalary = computed(() => {
  const salary = draft.value?.requirements.salary;
  if (salary?.state !== 'specified' || monthlySalary.value) return '';
  return salary.value.join('、') || salary.evidence || '按解析结果';
});
const preferenceLabels: Record<string, string> = { preferred: '优先考虑', acceptable: '可以考虑', conditional: '选择性考虑', excluded: '不考虑' };
function onPositionToggle(id: string, event: Event) {
  if ((event.target as HTMLDetailsElement).open) editingPosition.value = id;
  else if (editingPosition.value === id) editingPosition.value = null;
}
const strengthLabels: Record<string, string> = { must: '必须', prefer: '优先', exclude: '排除' };
const labels: Record<string, string> = { positionTypes: '职位类型', employmentTypes: '求职类型', experienceRequirements: '工作经验要求', educationRequirements: '学历要求', companyIndustries: '公司行业', companySizes: '公司规模', financingStages: '融资阶段' };
const backgroundLabels: Record<string, string> = { educationLevel: '学历层次', educationStatus: '在读状态', major: '专业', researchAreas: '研究方向', workExperience: '工作经验' };
const visibleLabels = computed(() => Object.fromEntries(Object.entries(labels).filter(([key]) => {
  const state = draft.value?.requirements[key]?.state;
  return state === 'specified' || state === 'unrestricted';
})));
const availableLabels = computed(() => Object.fromEntries(Object.entries(labels).filter(([key]) => !visibleLabels.value[key])));
function roleNameKey(name: string) { return name.toLowerCase().replace(/\s+/g, ''); }
const suggestions = computed<PositionSuggestion[]>(() => {
  const stored = props.goal.additionalConditions?.positionSuggestions;
  if (!stored || props.goal.confirmed) return [];
  try {
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
});
const visibleSuggestions = computed(() => {
  const existing = new Set(draft.value?.targetPositions.map(position => roleNameKey(position.name)));
  return suggestions.value.filter(suggestion => !existing.has(roleNameKey(suggestion.name)));
});
watch(() => props.goal, value => {
  draft.value = value.card ? JSON.parse(JSON.stringify(value.card)) : null;
  const regions = draft.value?.requirements.regions;
  city.value = regions?.state === 'specified' ? regions.value.join('、') : '';
  cityStrength.value = regions?.strength || 'prefer';
  cityEdited.value = false;
  const salary = draft.value?.requirements.salary;
  minSalary.value = monthlySalary.value?.min ?? null;
  maxSalary.value = monthlySalary.value?.max ?? null;
  salaryEdited.value = false;
  salaryStrength.value = salary?.strength || 'prefer';
  dirty.value = false;
  validationError.value = '';
  selectedSuggestions.value = [];
}, { immediate: true });
function split(value: string) { return value.split(/[、，,\n]/).map(item => item.trim()).filter(Boolean); }
function markDirty() { dirty.value = true; emit('dirty'); }
async function changeState(key: string) {
  const item = draft.value!.requirements[key];
  item.value = []; item.range = null;
  item.strength = item.state === 'specified' ? 'prefer' : null;
  item.evidence = item.state === 'unrestricted' ? '用户选择不限' : null;
  if (item.state === 'unspecified') {
    await nextTick();
    filterPicker.value?.focus();
  }
}
function updateValue(key: string, value: string) {
  const item = draft.value!.requirements[key];
  item.value = split(value); item.range = null; item.evidence = '用户编辑：' + value;
}
function addPosition() { const id = crypto.randomUUID(); draft.value!.targetPositions.push({ id, name: '', searchTerms: [], preference: 'acceptable' }); editingPosition.value = id; markDirty(); }
function adoptSuggestions() {
  if (!draft.value) return;
  const selected = visibleSuggestions.value.filter(suggestion => selectedSuggestions.value.includes(suggestion.name));
  if (!selected.length) return;
  const positions = draft.value.targetPositions;
  const terms = new Set(positions.filter(position => position.preference !== 'excluded')
    .flatMap(position => position.searchTerms).concat(selected.flatMap(suggestion => suggestion.searchTerms)));
  if (positions.length + selected.length > 20 || terms.size > 30) {
    validationError.value = '最多可保留 20 个目标职位和 30 个搜索词，请减少本次要加入的候选岗位。';
    return;
  }
  positions.push(...selected.map(({ name, relation, searchTerms }) => ({ id: crypto.randomUUID(), name,
    searchTerms: [...searchTerms], preference: relation === 'synonym' ? 'acceptable' : 'conditional' })));
  selectedSuggestions.value = [];
  validationError.value = '';
  markDirty();
}
async function addFilter(event: Event) {
  const picker = event.target as HTMLSelectElement;
  const key = picker.value;
  picker.value = '';
  if (!draft.value || !key) return;
  if (key === 'custom') {
    const id = crypto.randomUUID();
    draft.value.additionalRequirements.push({ id, appliesTo: [], description: '', strength: 'prefer', evidence: '' });
    markDirty();
    await nextTick();
    document.getElementById(`condition-${id}`)?.querySelector('textarea')?.focus();
    return;
  }
  draft.value.requirements[key] = { state: 'specified', value: [], range: null, strength: 'prefer', evidence: null };
  markDirty();
  await nextTick();
  const editor = document.getElementById(`requirement-${key}`);
  if (editor instanceof HTMLDetailsElement) {
    editor.open = true;
    editor.querySelector('input')?.focus();
  }
}
function submit() {
  if (invalidSalary.value) return;
  if (!draft.value?.targetPositions.length) { validationError.value = '请至少保留一个目标职位'; return; }
  const ids = new Set(draft.value.targetPositions.map(position => position.id));
  if (draft.value.additionalRequirements.some(condition => condition.appliesTo.some(id => !ids.has(id)))) {
    validationError.value = '补充条件引用了已移除的职位，请重新选择适用职位'; return;
  }
  const card: IntentCard = JSON.parse(JSON.stringify(draft.value));
  const unset: IntentRequirement = { state: 'unspecified', value: [], range: null, strength: null, evidence: null };
  if (cityEdited.value) {
    const cities = [...new Set(split(city.value))];
    card.requirements.regions = cities.length
      ? { state: 'specified', value: cities, range: null, strength: cityStrength.value, evidence: '用户编辑：' + cities.join('、') }
      : unset;
  }
  if (salaryEdited.value) {
    const min = minSalary.value;
    const max = maxSalary.value;
    if (min === null && max === null) {
      card.requirements.salary = { ...unset, state: 'unrestricted', evidence: '用户选择不限' };
    } else {
      const lower = min === null ? '' : String(min / 1000);
      const upper = max === null ? '' : String(max / 1000);
      const value = lower && upper ? `${lower}–${upper} K/月` : lower ? `最低 ${lower} K/月` : `最高 ${upper} K/月`;
      card.requirements.salary = {
        state: 'specified', value: [value], range: { min, max, unit: 'CNY/month' },
        strength: salaryStrength.value, evidence: '用户编辑：' + value,
      };
    }
  } else if (card.requirements.salary?.state === 'specified') {
    card.requirements.salary.strength = salaryStrength.value;
  }
  validationError.value = '';
  emit('confirm', card);
}
</script>

<style scoped lang="scss">
.intent-card { margin-top: var(--space-6); padding: var(--space-6); border: 1px solid var(--line); border-radius: var(--radius-panel); background: var(--surface); text-align: left; }
header, footer, .section-heading { display: flex; justify-content: space-between; align-items: center; gap: var(--space-4); flex-wrap: wrap; }
h3 { margin: 6px 0 var(--space-4); color: var(--ink-strong); font-size: 18px; } h4 { margin: var(--space-6) 0 var(--space-4); font-size: var(--body-size); }
small, header span, footer span, .muted { font-size: var(--meta-size); color: var(--ink-muted); line-height: 1.6; }
fieldset { border: 0; padding: 0; margin: 0; min-width: 0; } label { display: grid; gap: 8px; font-size: var(--meta-size); min-width: 0; }
input, select, textarea { width: 100%; min-width: 0; padding: 10px; border: 1px solid var(--line-strong); border-radius: var(--radius-control); color: var(--ink); background: var(--surface); font-size: var(--meta-size); }
textarea { resize: vertical; min-height: 70px; } button { cursor: pointer; border: 1px solid var(--line); border-radius: var(--radius-control); padding: 10px 14px; color: var(--accent); background: var(--surface); font-size: var(--meta-size); }
button:disabled { opacity: .5; cursor: wait; } button:hover:not(:disabled) { background: var(--surface-subtle); }
.position-row { display: grid; grid-template-columns: 1fr 1.3fr 1fr auto; align-items: end; gap: 12px; margin-bottom: 12px; }
.position-item { margin-top: 0; border-bottom: 1px solid var(--line); }
.position-summary { display: flex; align-items: baseline; gap: 12px; padding: 12px 0; list-style: none; }
.position-summary::-webkit-details-marker { display: none; }
.position-summary strong { flex: 1; font-size: var(--body-size); font-weight: 500; overflow-wrap: anywhere; }
.position-summary small { flex-shrink: 0; }
.position-summary .edit-hint { flex-shrink: 0; }
.position-item[open] .position-summary { color: var(--accent); }
.position-suggestions { margin-top: var(--space-5); padding: 12px 16px; border: 1px solid var(--line); border-radius: var(--radius-control); }
.position-suggestions h4 { margin: 0; }
.position-suggestions button:disabled { cursor: default; }
.suggested-position { display: grid; grid-template-columns: auto 1fr; align-items: start; gap: 10px; padding: 10px 0; cursor: pointer; }
.suggested-position + .suggested-position { border-top: 1px solid var(--line); }
.suggested-position input { width: auto; margin-top: 3px; accent-color: var(--accent); }
.suggested-position strong { font-size: var(--meta-size); }
.suggested-position strong + small { margin-left: 5px; }
.suggested-position > span > span { display: block; margin: 4px 0; line-height: 1.5; }
.requirements { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-5); }
.requirement { margin-top: 0; border-bottom: 1px solid var(--line); padding-bottom: 12px; min-width: 0; } .requirement-controls { display: flex; gap: 8px; }
.requirement-summary { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px; padding: 10px 0; list-style: none; }
.requirement-summary::-webkit-details-marker { display: none; }
.requirement-summary > span:first-child { width: 100%; color: var(--ink-muted); font-size: var(--meta-size); }
.requirement-summary strong { font-size: var(--body-size); font-weight: 500; overflow-wrap: anywhere; }
.edit-hint { margin-left: auto; color: var(--accent); font-size: var(--meta-size); }
.requirement-editor { display: grid; gap: 10px; padding-top: 8px; }
.requirement-editor .evidence { margin-top: 0; }
.filter-heading { margin: var(--space-6) 0 var(--space-4); }
.filter-heading h4 { margin: 0; }
.filter-picker { grid-template-columns: auto minmax(120px, 1fr); align-items: center; }
select:not([multiple]) { appearance: none; padding-right: 32px; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 16 16'%3E%3Cpath d='m4 6 4 4 4-4' fill='none' stroke='%23766b5e' stroke-width='1.5'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 10px center; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.condition { display: grid; grid-template-columns: 2fr 1fr 1fr auto; gap: 12px; align-items: end; margin-bottom: var(--space-4); }
details { margin-top: var(--space-6); } details label { margin-top: 12px; } summary { cursor: pointer; font-size: var(--meta-size); }
footer { border-top: 1px solid var(--line); padding-top: var(--space-5); margin-top: var(--space-6); } footer button { background: var(--accent); color: var(--surface); } footer button:hover:not(:disabled) { background: var(--accent); }
.error { color: var(--danger); }
.intent-overview { margin: 0; color: var(--ink-muted); }
.advanced-intent > summary { color: var(--accent); }
.search-filters { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr); gap: var(--space-5); margin-top: var(--space-5); }
.city-filter, .salary-filter { display: grid; align-content: start; gap: 8px; }
.salary-range { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.original-salary { display: flex; align-items: center; gap: 8px; }
@media (max-width: 580px) { .search-filters { grid-template-columns: 1fr; } }
@media (max-width: 760px) { .intent-card { padding: var(--space-4); } .requirements, .position-row, .condition { grid-template-columns: 1fr; } .position-row, .condition { padding-bottom: var(--space-4); border-bottom: 1px solid var(--line); } footer button { width: 100%; } }
</style>
