import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'patchright';

test('workspace navigation keeps the current view and opens existing personal assets',
  { skip: !process.env.NPE_UI_TEST_URL }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.route(url => url.pathname.startsWith('/api/'), route => route.fulfill({ status: 503, json: {} }));
      await page.goto(process.env.NPE_UI_TEST_URL + '/workspace');
      const mainNav = page.getByRole('navigation', { name: '主导航' });
      const activeLink = mainNav.locator('[aria-current="page"]');
      const personalCenter = page.getByLabel('个人中心', { exact: true });

      await activeLink.filter({ hasText: '获取岗位' }).waitFor();
      await page.getByRole('heading', { name: '今天想找什么工作？' }).waitFor();
      assert.equal(await page.getByRole('navigation', { name: '求职工作台' }).count(), 0);
      assert.doesNotMatch(await page.locator('body').innerText(), /张凯/);
      await page.getByText('浏览器服务暂不可用', { exact: true }).waitFor();
      await page.getByRole('link', { name: '查看平台登录' }).click();
      await page.getByRole('heading', { name: '从哪里找' }).waitFor();

      await personalCenter.click();
      await page.getByRole('link', { name: '个人配置' }).click();
      const profile = page.getByRole('heading', { name: '个人配置', exact: true });
      const resume = page.getByRole('heading', { name: '我的简历', exact: true });
      await profile.waitFor();
      await personalCenter.click();
      await page.getByRole('link', { name: '我的简历' }).click();
      await resume.waitFor();
      assert.equal(await activeLink.count(), 0);
      await page.goBack();
      await profile.waitFor();
      await personalCenter.click();
      await page.keyboard.press('Escape');
      await page.getByRole('link', { name: '我的简历' }).waitFor({ state: 'hidden' });

      await mainNav.getByRole('link', { name: '求职策略' }).click();
      await activeLink.filter({ hasText: '求职策略' }).waitFor();
      const strategy = page.getByRole('navigation', { name: '求职策略分类' });
      assert.deepEqual(await strategy.getByRole('button').allTextContents(), ['判断规则', '企业判断']);
      await strategy.getByRole('button', { name: '企业判断' }).click();
      await strategy.locator('[aria-current="page"]').filter({ hasText: '企业判断' }).waitFor();
      await page.goto(process.env.NPE_UI_TEST_URL + '/workspace?view=assets&capability=resume');
      await resume.waitFor();
      await strategy.waitFor({ state: 'hidden' });

      await page.getByRole('button', { name: '收起导航' }).click();
      await page.setViewportSize({ width: 375, height: 600 });
      const openNavigation = page.getByRole('button', { name: '打开导航' });
      await openNavigation.click();
      await mainNav.getByText('筛选与投递', { exact: true }).click();
      await mainNav.waitFor({ state: 'hidden' });
      await page.getByRole('heading', { name: '筛选与投递', exact: true }).waitFor();
      await openNavigation.click();
      await activeLink.filter({ hasText: '筛选与投递' }).waitFor();
      assert.equal(await activeLink.count(), 1);
      await mainNav.getByRole('link', { name: '筛选与投递' }).click();
      await mainNav.waitFor({ state: 'hidden' });
      await openNavigation.click();
      await page.keyboard.press('Escape');
      await mainNav.waitFor({ state: 'hidden' });
      assert.equal(await openNavigation.evaluate(button => button === document.activeElement), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    } finally { await browser.close(); }
  });
