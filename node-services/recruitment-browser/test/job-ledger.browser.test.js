import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'patchright';

test('job ledger distinguishes empty data, applied filters and the current search outcome',
  { skip: !process.env.NPE_UI_TEST_URL }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 750 } });
      let runningSearch = null;
      let searchResult = null;
      const queriedKeywords = [];
      await page.route(url => url.pathname.startsWith('/api/'), route => {
        const url = new URL(route.request().url());
        if (url.pathname === '/api/jobs') {
          queriedKeywords.push(url.searchParams.get('keyword'));
          return route.fulfill({ json: { content: [], totalElements: 0, number: 0 } });
        }
        if (url.pathname.endsWith('/workflows/active')) return route.fulfill({ body: JSON.stringify(runningSearch) });
        if (url.pathname.endsWith('/workflows/example-task')) {
          return route.fulfill({ body: JSON.stringify(searchResult ?? runningSearch) });
        }
        if (url.pathname.endsWith('/platforms')) {
          return route.fulfill({ json: [{ id: 'boss', displayName: 'BOSS直聘', icon: 'mdi-briefcase-outline' }] });
        }
        return route.fulfill({ body: 'null' });
      });

      const url = process.env.NPE_UI_TEST_URL + '/workspace?view=history';
      await page.goto(url);
      const ledger = page.getByRole('region', { name: '筛选与投递', exact: true });
      await ledger.getByText('BOSS直聘 暂无入库岗位', { exact: true }).waitFor();
      const keyword = ledger.getByPlaceholder('搜索岗位或公司');
      await keyword.fill('Java');
      await ledger.getByText('BOSS直聘 暂无入库岗位', { exact: true }).waitFor();
      await ledger.getByRole('button', { name: '筛选', exact: true }).click();
      await ledger.getByText('没有符合筛选条件的岗位', { exact: true }).waitFor();
      await ledger.getByRole('button', { name: '清除筛选' }).click();
      await ledger.getByText('BOSS直聘 暂无入库岗位', { exact: true }).waitFor();
      assert.deepEqual(queriedKeywords, [null, 'Java', null]);
      await ledger.getByRole('button', { name: '获取岗位', exact: true }).click();
      await page.getByRole('heading', { name: '今天想找什么工作？' }).waitFor();

      runningSearch = { taskId: 'example-task', status: 'RUNNING', stage: 'DISCOVER', discovered: 0,
        jobs: [], contactResults: [] };
      for (const outcome of ['FAILED', 'COMPLETED']) {
        searchResult = null;
        await page.goto(url);
        await ledger.getByText('正在寻找岗位', { exact: true }).waitFor();
        searchResult = { ...runningSearch, status: outcome, error: outcome === 'FAILED' ? '模拟寻找失败' : null };
        const failed = outcome === 'FAILED';
        await ledger.getByText(failed ? '本次搜索失败' : '本次没有找到岗位', { exact: true }).waitFor();
        await ledger.getByRole('button', { name: failed ? '查看失败原因' : '修改搜索条件' }).click();
        await page.getByRole('heading', { name: failed ? '本次搜索失败' : '本次没有找到岗位' }).waitFor();
        if (failed) await page.getByText('模拟寻找失败', { exact: true }).waitFor();
        await page.getByRole('button', { name: '查看岗位库' }).click();
        await ledger.waitFor();
      }
    } finally { await browser.close(); }
  });

test('ledger applies job criteria and opens delivery confirmation without leaving the results',
  { skip: !process.env.NPE_UI_TEST_URL }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 750 } });
      const queries = [];
      let sendRequests = 0;
      await page.route(url => url.pathname.startsWith('/api/'), route => {
        const url = new URL(route.request().url());
        if (url.pathname === '/api/jobs') {
          queries.push(url.searchParams);
          return route.fulfill({ json: { content: [{ id: '1', jobTitle: 'Java 开发', companyName: '测试公司',
            workCity: '广州', salaryDesc: '20-30K', jobExperience: '3-5年', jobDegree: '本科', status: 0 }], totalElements: 30, number: Number(url.searchParams.get('page')) } });
        }
        if (url.pathname.endsWith('/platforms')) return route.fulfill({ json: [{ id: 'boss', displayName: 'BOSS直聘' }] });
        if (url.pathname.endsWith('/profile')) return route.fulfill({ json: { introductionRequired: false } });
        if (url.pathname.endsWith('/from-job')) return route.fulfill({ json: { taskId: 'test-task', stage: 'MATCH',
          status: 'AWAITING_CONFIRMATION', contactResults: [], jobs: [{ platformJobId: 'job-1', title: 'Java 开发', company: '测试公司' }] } });
        if (url.pathname.endsWith('/contact/prepare')) return route.fulfill({ json: { results: [{ status: 'READY' }] } });
        if (url.pathname.endsWith('/contact')) sendRequests++;
        return route.fulfill({ body: 'null' });
      });
      await page.goto(process.env.NPE_UI_TEST_URL + '/workspace?view=history&platform=boss');
      await page.getByLabel('工作城市').fill('广州');
      await page.getByText('薪资、经验与更多条件', { exact: true }).click();
      await page.getByLabel('月薪范围', { exact: true }).selectOption('50K以上');
      await page.getByLabel('工作经验', { exact: true }).selectOption('3-5年');
      await page.getByRole('button', { name: '筛选', exact: true }).click();
      await page.getByText('月薪 · 50K以上', { exact: true }).waitFor();
      await page.getByRole('button', { name: '待投递', exact: true }).click();
      await page.getByRole('button', { name: '待投递', exact: true, pressed: true }).waitFor();
      await page.getByRole('button', { name: '下一页', exact: true }).click();
      await page.getByText('第 2 页').waitFor();
      const query = queries.at(-1);
      assert.equal(query.get('city'), '广州');
      assert.equal(query.get('minSalary'), '50000');
      assert.equal(query.has('maxSalary'), false);
      assert.equal(query.get('experience'), '3-5年');
      assert.equal(query.get('uncontactedOnly'), 'true');
      await page.getByRole('button', { name: '投递', exact: true }).click();
      await page.getByRole('dialog').waitFor();
      assert.equal(new URL(page.url()).searchParams.get('view'), 'history');
      assert.equal(sendRequests, 0);
      await page.getByRole('button', { name: '再看一眼' }).click();
      await page.getByText('第 2 页').waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    } finally { await browser.close(); }
  });
