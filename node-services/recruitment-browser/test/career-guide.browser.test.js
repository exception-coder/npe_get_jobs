import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'patchright';

test('career exploration, local evidence and optional AI', { skip: !process.env.NPE_UI_TEST_URL }, async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 720 } });
    page.setDefaultTimeout(6000);
    const resume = { id: 4, personalInfo: { name: '示例', title: 'Java 开发'.repeat(12), experience: '8 年+ (2018 年 4 月入行)', coreSkills: ['Redis'] },
      education: [{ major: '计算机' }], projects: [{ summary: 'Java 实现查询' }] };
    let rows = [];
    let reads = 0;
    let advice = 0;
    await page.route(url => url.pathname.startsWith('/api/'), route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/jobs' || path === '/api/resume/list') reads++;
      if (path === '/api/jobs') return route.fulfill({ json: { content: rows, totalElements: rows.length } });
      if (path === '/api/resume/list') return route.fulfill({ json: [resume] });
      if (path === '/api/resume/4') return route.fulfill({ json: resume });
      if (path === '/api/resume/career-advice') {
        if (route.request().postDataJSON().explore) {
          const roles = [{ title:'摄影助理',reason:'喜欢摄影',task:'灯光布置',trial:'拍摄静物' }];
          return route.fulfill({ json:{ advice:JSON.stringify({ roles }) } });
        }
        assert.ok(!route.request().postData().includes('示例'));
        return ++advice === 1 ? route.fulfill({ status: 503 }) : route.fulfill({ json: { advice: '模拟建议' } });
      }
      return route.fulfill({ status: 204 });
    });
    await page.goto(process.env.NPE_UI_TEST_URL + '/workspace?platform=boss');
    const guide = page.locator('.guide');
    await guide.getByText('我还没想好做什么').click();
    await guide.getByLabel('所学专业').fill('计算机科学与技术');
    await guide.getByText('摄影剪辑').click();
    await guide.getByText('直接看推荐').click();
    assert.equal(await guide.locator('article h4').first().innerText(), '视频剪辑师');
    await guide.getByText('回看兴趣题').click();
    for (let i = 0; i < 6; i++) {
      await guide.locator('.answers button').nth(2).click();
      await guide.getByText(i === 5 ? '查看推荐' : '下一题').click();
    }
    await guide.getByText(/创意表达 × 6/).waitFor();
    await guide.getByText('让 AI 推荐 3 个岗位').click();
    await guide.getByText('选择摄影助理').click();
    assert.equal(await page.locator('#job-goal').inputValue(), '摄影助理');
    assert.equal(reads, 0);
    rows = [
      { id: '1', jobTitle: 'Java', jobExperience: '5-10年', jobDescription: '必须熟悉 Java，Redis 优先' },
      { id: '1', jobTitle: 'Java', jobExperience: '5-10年' },
      { id: '2', jobTitle: 'JavaScript', jobExperience: '5-10年' },
      { id: '3', jobTitle: 'Java', jobExperience: '3-5年' },
    ];
    await guide.getByText('我有工作经验').click();
    await guide.getByText('刷新岗位库').click();
    await guide.getByText(/工作经验 8年，/).waitFor();
    await guide.getByText(/匹配 1 岗/).waitFor();
    await guide.getByText(/必需 1/).waitFor();
    await guide.getByText(/加分 1/).waitFor();
    await guide.getByText('待补案例').click();
    await guide.locator('details[open]').getByLabel('实际掌握情况').selectOption('做过');
    assert.equal(advice, 0);
    await guide.getByText('获取 AI 建议').click();
    await guide.getByRole('alert').waitFor();
    await guide.getByText('获取 AI 建议').click();
    await guide.getByText('模拟建议').waitFor();
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 720 });
      await page.waitForFunction(() => document.body.scrollWidth <= innerWidth);
    }
  } finally { await browser.close(); }
});
