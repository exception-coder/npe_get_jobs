import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'patchright';

test('profile supplements blanks from confirmed resumes only', { skip: !process.env.NPE_UI_TEST_URL }, async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 760 } });
    page.setDefaultTimeout(5000);
    const resume = { id: 1, projects: [{ name: '供应链管理系统' }], personalInfo: { name: '示例用户', phone: '13800000000', title: '产品经理'.repeat(12), experience: '8 年+（2018 年 4 月入行）', coreSkills: ['原型设计'] } };
    let saved;
    let polishing = 0;
    let calls = 0;
    let many = false;
    let fail = true;
    await page.route(url => url.pathname.startsWith('/api/'), route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/resume/polish') {
        assert.deepEqual(route.request().postDataJSON(), { field: 'selfIntroduction', text: '原介绍' });
        if (++polishing === 1) return route.fulfill({ status: 503 });
        return route.fulfill({ json: { suggestion: '润色后的介绍' + polishing } });
      }
      if (path === '/api/resume/profile-suggestions') {
        calls++;
        const input = route.request().postDataJSON().summary;
        assert.doesNotMatch(input, /示例用户|13800000000|原介绍/);
        if (calls === 1) return route.fulfill({ status: 503 });
        const advice = JSON.stringify({
          selfIntroduction: { text: '改写后的介绍', evidence: '产品经理' },
          careerIntent: { text: '希望从事产品设计和用户研究工作', evidence: '产品经理' },
          sayHiContent: { text: '您好，我有产品设计经验。', evidence: '原型设计' },
          highlights: ['没有依据的内容'],
        });
        return route.fulfill({ json: { advice } });
      }
      if (path === '/api/common/config/save') {
        saved = route.request().postDataJSON();
        return route.fulfill({ json: { success: true } });
      }
      if (path === '/api/common/config/get') return route.fulfill({ json: { data: { jobTitle: '手填职位' } } });
      if (path === '/api/recruitment/profile') return route.fulfill({ json: { selfIntroduction: '原介绍' } });
      if (path === '/api/resume/list') return route.fulfill({ json: many ? [resume, { id: 2 }] : [resume] });
      if (path === '/api/resume/1') return fail ? route.fulfill({ status: 503 }) : route.fulfill({ json: resume });
      return route.fulfill({ status: 204 });
    });
    await page.goto(process.env.NPE_UI_TEST_URL + '/workspace?view=profile&platform=boss');
    const source = page.locator('.resume-source');
    await source.getByText('重试', { exact: true }).waitFor();
    fail = false;
    await source.getByText('重试', { exact: true }).click();
    await source.getByText(/已补充/).waitFor();
    const field = text => page.locator('.field').filter({ hasText: text }).locator('input,textarea').first().inputValue();
    assert.equal(await field('当前职位'), '手填职位');
    assert.equal(await field('自我介绍'), '原介绍');
    assert.equal(await field('工作经验'), '8年');
    assert.equal(await field('职业方向'), '');
    assert.equal(await field('领域经验'), '供应链');
    await page.waitForFunction(() => document.body.scrollWidth <= innerWidth);
    await page.locator('.editor-actions').getByText('恢复').click();
    assert.equal(await field('工作经验'), '');
    many = true;
    await page.reload();
    await source.locator('select').waitFor();
    assert.equal(await field('工作经验'), '');
    await source.locator('select').selectOption('1');
    await source.getByText('仅用简历').click();
    await source.getByText(/已补充/).waitFor();
    assert.equal(await field('核心技能'), '原型设计');
    assert.equal(calls, 0);
    const ai = source.getByRole('button', { name: 'AI 帮我填' });
    await ai.click();
    await source.getByText(/AI 补充失败/).waitFor();
    assert.equal(await field('职业方向'), '');
    await ai.click();
    await source.getByText(/AI 已补充/).waitFor();
    assert.equal(await field('自我介绍'), '原介绍');
    assert.equal(await field('职业方向'), '希望从事产品设计和用户研究工作');
    assert.equal(await field('默认招呼语'), '您好，我有产品设计经验。');
    assert.equal(await field('个人亮点'), '');
    const polish = page.getByRole('button', { name: 'AI 润色自我介绍' });
    await polish.click();
    await page.getByText(/暂时无法润色/).waitFor();
    await polish.click();
    await page.getByText('润色后的介绍2').waitFor();
    assert.equal(await field('自我介绍'), '原介绍');
    await page.getByText('保留原文', { exact: true }).click();
    await polish.click();
    await page.getByText('润色后的介绍3').waitFor();
    const intro = page.getByLabel(/^自我介绍/);
    await intro.fill('手动调整');
    assert.equal(await page.getByText('采纳', { exact: true }).count(), 0);
    await intro.fill('原介绍');
    await polish.click();
    await page.getByText('重新生成').click();
    await page.getByText('润色后的介绍5').waitFor();
    await page.getByText('采纳', { exact: true }).click();
    assert.equal(await field('自我介绍'), '润色后的介绍5');
    assert.equal(saved, undefined);
    await page.getByRole('button', { name: '保存个人配置' }).click();
    await page.getByText('个人配置已保存').waitFor();
    assert.equal(saved.yearsOfExperience, '8年');
    assert.equal(saved.jobTitle, '手填职位');
  } finally { await browser.close(); }
});
