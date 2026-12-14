import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'patchright';

test('intent card edits natural-language requirements and confirms without platform codes',
  { skip: !process.env.NPE_UI_TEST_URL }, async () => {
    const card = JSON.parse(await readFile(new URL('../../../src/test/resources/intent-card.json', import.meta.url), 'utf8'));
    card.requirements.salary = { state: 'specified', value: ['15.5–25 K/月'], range: { min: 15500, max: 25000, unit: 'CNY/month' },
      strength: 'prefer', evidence: '15.5–25 K/月' };
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/__intent_preview', route => route.fulfill({
        contentType: 'text/html; charset=utf-8', body: `<div id="app" style="max-width:1000px;margin:auto"></div><script type="module">
        import {createApp,h} from '/node_modules/.vite/deps/vue.js';
        import Card from '/src/features/run-workspace/ui/RecruitmentIntentCard.vue';
        import '/src/styles/main.scss';
        createApp({setup(){return ()=>h(Card,{goal:{id:1,confirmed:false,card:${JSON.stringify(card)}},saving:false,
          onConfirm:value=>document.body.dataset.confirmed=JSON.stringify(value)});}}).mount('#app');
        </script>`,
      }));
      await page.goto(process.env.NPE_UI_TEST_URL + '/__intent_preview');
      await page.getByLabel('工作城市').fill('广州、深圳');
      await page.getByLabel('城市要求').selectOption('must');
      const minSalary = page.getByLabel('最低月薪', { exact: true });
      const maxSalary = page.getByLabel('最高月薪', { exact: true });
      assert.equal(await minSalary.inputValue(), '15500');
      assert.equal(await maxSalary.inputValue(), '25000');
      await page.getByRole('button', { name: '确认意向并开始寻找' }).click();
      const original = JSON.parse(await page.locator('body').getAttribute('data-confirmed'));
      assert.deepEqual(original.requirements.salary, card.requirements.salary);
      await minSalary.selectOption('17000');
      await maxSalary.selectOption('12000');
      await page.getByRole('alert').getByText('最高月薪不能低于最低月薪。').waitFor();
      await page.getByRole('button', { name: '确认意向并开始寻找' }).click();
      assert.deepEqual(JSON.parse(await page.locator('body').getAttribute('data-confirmed')), original);
      await maxSalary.selectOption('28000');
      await page.getByText('补充求职偏好', { exact: true }).click();
      const addFilter = page.getByLabel('添加筛选', { exact: true });
      await addFilter.selectOption('companySizes');
      await page.getByLabel('公司规模状态').selectOption('unspecified');
      assert.equal(await page.locator('.requirement-summary').count(), 0);
      assert.equal(await addFilter.locator('option[value="regions"], option[value="salary"]').count(), 0);
      await addFilter.selectOption('custom');
      await page.getByLabel('条件说明').fill('排除外包');
      await page.getByLabel('自定义条件强度', { exact: true }).selectOption('exclude');
      await page.getByRole('button', { name: '确认意向并开始寻找' }).click();
      const saved = JSON.parse(await page.locator('body').getAttribute('data-confirmed'));
      assert.deepEqual(saved.requirements.regions.value, ['广州', '深圳']);
      assert.equal(saved.requirements.regions.strength, 'must');
      assert.deepEqual(saved.requirements.salary.range, { min: 17000, max: 28000, unit: 'CNY/month' });
      assert.equal(saved.requirements.educationRequirements.state, 'unspecified');
      assert.equal(saved.candidateContext.educationStatus, '在读');
      assert.equal(saved.additionalRequirements[0].description, '排除外包');
      assert.equal(saved.additionalRequirements[0].strength, 'exclude');
      assert.notEqual(await page.getByLabel('城市要求').evaluate(el => getComputedStyle(el).backgroundImage), 'none');
      await page.screenshot({ path: process.env.TEMP + '/npe-intent-desktop.png', fullPage: true });
      await page.setViewportSize({ width: 375, height: 812 });
      await page.screenshot({ path: process.env.TEMP + '/npe-intent-mobile.png', fullPage: true });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.locator('.position-summary').filter({ hasText: '疾病生物学' }).click();
      await page.getByRole('button', { name: '删除职位疾病生物学' }).click();
      await page.getByRole('button', { name: '确认意向并开始寻找' }).click();
      assert.equal(await page.getByRole('alert').innerText(), '请至少保留一个目标职位');
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

test('workspace parses first, requires confirmation, then starts with confirmed version',
  { skip: !process.env.NPE_UI_TEST_URL }, async () => {
    const card = JSON.parse(await readFile(new URL('../../../src/test/resources/intent-card.json', import.meta.url), 'utf8'));
    card.targetPositions = [{ id: 'java', name: 'Java 全栈开发', searchTerms: ['Java 全栈'], preference: 'preferred' }];
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      const calls = [];
      page.on('pageerror', error => console.error(error.message));
      let rawGoal = '';
      let confirmedCard;
      const suggestions = [
        { name: 'Java 全栈工程师', relation: 'synonym', reason: '职责方向相同', searchTerms: ['Java 全栈工程师'] },
        { name: 'Java 后端开发', relation: 'adjacent', reason: '更偏服务端', searchTerms: ['Java 后端'] },
      ];
      const result = confirmed => ({ id: confirmed ? 2 : 1, rawGoal, summary: card.summary, card: confirmed ? confirmedCard : card, confirmed,
        additionalConditions: confirmed ? {} : { positionSuggestions: JSON.stringify(suggestions) } });
      await page.route('**/api/**', async route => {
        const path = new URL(route.request().url()).pathname;
        if (!path.startsWith('/api/')) return route.continue();
        calls.push(path);
        let body = {};
        if (path.endsWith('/platforms')) body = [{ id: 'boss', displayName: 'BOSS直聘', icon: 'mdi-briefcase' }];
        else if (path.endsWith('/model-settings')) body = { configured: true, model: 'deepseek-chat', models: ['deepseek-chat'] };
        else if (path.endsWith('/profile')) body = { selfIntroduction: '', introductionRequired: false };
        else if (path.endsWith('/active')) body = null;
        else if (path.endsWith('/interpret')) { rawGoal = route.request().postDataJSON().goal; body = result(false); }
        else if (path.endsWith('/confirm')) {
          const request = route.request().postDataJSON();
          assert.equal(request.sourceId, 1);
          confirmedCard = request.card;
          assert.deepEqual(confirmedCard.targetPositions.map(position => position.name), ['Java 全栈开发', 'Java 后端开发']);
          assert.equal(confirmedCard.targetPositions[1].preference, 'conditional');
          body = result(true);
        }
        else if (path.endsWith('/sessions/open')) body = { sessionId: 'test-session', platformId: 'boss' };
        else if (path.endsWith('/status')) body = { authenticated: true };
        else if (path.endsWith('/workflows')) {
          assert.equal(route.request().postDataJSON().goalId, 2);
          body = { taskId: 'test', status: 'COMPLETED', jobs: [], contactResults: [], discovered: 0, filtered: 0, matched: 0, contacted: 0 };
        }
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
      });
      await page.goto(process.env.NPE_UI_TEST_URL + '/workspace?view=operate&platform=boss');
      await page.getByLabel('目标岗位', { exact: true }).fill('寻找 Java 全栈开发');
      await page.locator('.find-button').click();
      await page.getByRole('heading', { name: '请核对求职意向' }).waitFor();
      assert.equal(calls.some(path => path.endsWith('/workflows') || path.endsWith('/sessions/open')), false);
      await page.getByRole('heading', { name: '候选岗位' }).waitFor();
      await page.getByRole('checkbox', { name: '选择Java 后端开发' }).check();
      await page.getByRole('button', { name: '加入目标职位' }).click();
      await page.locator('.position-summary').filter({ hasText: 'Java 后端开发' }).waitFor();
      await page.getByRole('checkbox', { name: '选择Java 全栈工程师' }).check();
      await page.getByRole('button', { name: '确认意向并开始寻找' }).click();
      await page.getByRole('heading', { name: '本次没有找到岗位' }).waitFor();
      assert.equal(calls.filter(path => path.endsWith('/workflows')).length, 1);
      await page.screenshot({ path: process.env.TEMP + '/npe-intent-workspace.png', fullPage: true });
    } finally { await browser.close(); }
  });

test('workspace restores an active search, retries progress and stops it without blocking navigation',
  { skip: !process.env.NPE_UI_TEST_URL }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
      let status = 'RUNNING';
      let polls = 0;
      let stopCalls = 0;
      const snapshot = () => ({ taskId: 'search-1', platform: 'boss', goalId: 1, status, stage: 'DISCOVER',
        jobs: [], contactResults: [], discovered: 4, filtered: 0, matched: 0, contacted: 0 });
      await page.route('**/api/**', async route => {
        const path = new URL(route.request().url()).pathname;
        if (!path.startsWith('/api/')) return route.continue();
        let body = null;
        if (path.endsWith('/model-settings')) body = { configured: true, model: 'deepseek-chat', models: [] };
        else if (path.endsWith('/profile')) body = { selfIntroduction: '', introductionRequired: false };
        else if (path.endsWith('/workflows/active')) body = snapshot();
        else if (path.endsWith('/workflows/search-1/stop')) {
          stopCalls += 1;
          status = 'STOPPING';
          body = snapshot();
        } else if (path.endsWith('/workflows/search-1')) {
          if (++polls === 1) return route.fulfill({ status: 503, body: '{}' });
          if (status === 'STOPPING') status = 'CANCELLED';
          body = snapshot();
        } else if (path.endsWith('/jobs')) body = { content: [], totalElements: 0, number: 0 };
        else if (path.endsWith('/platforms')) body = [];
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
      });
      await page.goto(process.env.NPE_UI_TEST_URL + '/workspace?view=operate&platform=boss');
      await page.getByRole('button', { name: '停止寻找' }).waitFor();
      await page.getByText('暂时无法读取进度，正在重试。').waitFor();
      await page.getByRole('button', { name: '打开导航' }).click();
      await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '筛选与投递', exact: true }).click();
      await page.getByRole('heading', { name: '筛选与投递', exact: true }).waitFor();
      await page.getByRole('button', { name: '打开导航' }).click();
      await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '获取岗位', exact: true }).click();
      await page.getByRole('button', { name: '停止寻找' }).click();
      await page.getByRole('heading', { name: '正在停止寻找…' }).waitFor();
      await page.getByRole('heading', { name: '已停止寻找' }).waitFor();
      assert.equal(await page.getByRole('button', { name: '停止寻找' }).count(), 0);
      assert.equal(stopCalls, 1);
    } finally { await browser.close(); }
  });
