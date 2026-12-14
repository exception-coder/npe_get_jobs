import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'patchright';

test('platform login restores an existing window and explains how to switch to it',
  { skip: !process.env.NPE_UI_TEST_URL }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 720 } });
      let opens = 0;
      let status = { authenticated: false, recoveryAction: 'COMPLETE_PLATFORM_GUIDE' };
      await page.route(url => url.pathname.startsWith('/api/'), route => {
        const url = new URL(route.request().url());
        if (url.pathname.endsWith('/boss/sessions/current')) return route.fulfill({ json: { sessionId: 'boss-window', status } });
        if (url.pathname.endsWith('/boss/sessions/boss-window/status')) return route.fulfill({ json: status });
        if (url.pathname.endsWith('/boss/sessions/open')) {
          opens++;
          return route.fulfill({ json: { sessionId: 'boss-window', reused: true } });
        }
        if (url.pathname.endsWith('/platforms')) {
          return route.fulfill({ json: [{ id: 'boss', displayName: 'BOSS直聘', icon: 'mdi-briefcase-outline' }] });
        }
        if (url.pathname.endsWith('/active')) return route.fulfill({ body: 'null' });
        return route.fulfill({ json: {} });
      });

      await page.goto(process.env.NPE_UI_TEST_URL + '/workspace');
      await page.getByText('请在独立 Chrome 窗口中完成 BOSS 的工作经历引导，再回到岗位页。').waitFor();
      assert.equal(opens, 0);
      await page.getByRole('button', { name: '切换到平台窗口' }).click();
      await page.getByText('已复用平台窗口。如果未显示，请从任务栏切换到独立 Chrome。').waitFor();
      assert.equal(opens, 1);

      status = { authenticated: true, recoveryAction: null };
      await page.reload();
      await page.getByRole('button', { name: 'BOSS直聘 已登录', exact: true }).waitFor();
      assert.equal(opens, 1);
      assert.equal(await page.getByRole('button', { name: '打开登录窗口' }).count(), 0);
    } finally { await browser.close(); }
  });

test('workspace tries its saved BOSS profile on entry and prompts only when needed',
  { skip: !process.env.NPE_UI_TEST_URL }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage();
      let cached = null;
      let attempts = 0;
      await page.route(url => url.pathname.startsWith('/api/'), route => {
        const { pathname } = new URL(route.request().url());
        if (pathname.endsWith('/boss/sessions/current')) return route.fulfill({ status: 204 });
        if (pathname.endsWith('/boss/sessions/restore')) {
          assert.equal(route.request().method(), 'POST');
          attempts++;
          return cached ? route.fulfill({ json: { sessionId: 'cached-boss', status: cached } }) : route.fulfill({ status: 204 });
        }
        if (pathname.endsWith('/boss/sessions/open')) assert.fail('Opening a login window requires an explicit click');
        if (pathname.endsWith('/active')) return route.fulfill({ body: 'null' });
        if (pathname.endsWith('/platforms')) return route.fulfill({ json: [{ id: 'boss', displayName: 'BOSS直聘', icon: '' }] });
        return route.fulfill({ json: {} });
      });
      await page.goto(process.env.NPE_UI_TEST_URL + '/workspace?platform=boss');
      await page.getByRole('button', { name: '打开登录窗口', exact: true }).waitFor();
      assert.equal(attempts, 1);

      cached = { authenticated: true, recoveryAction: null };
      await page.reload();
      await page.getByRole('button', { name: 'BOSS直聘 已登录', exact: true }).waitFor();
      assert.equal(attempts, 2);

      cached = { authenticated: false, recoveryAction: 'OPEN_LOGIN_SESSION' };
      await page.reload();
      await page.getByRole('button', { name: 'BOSS直聘 待登录', exact: true }).waitFor();
      await page.getByRole('button', { name: '切换到平台窗口' }).waitFor();
      assert.equal(attempts, 3);
    } finally { await browser.close(); }
  });

test('reselecting BOSS in sources updates a stale waiting status without opening another window',
  { skip: !process.env.NPE_UI_TEST_URL }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 720 } });
      let workbenchWindowOpen = false;
      await page.route(url => url.pathname.startsWith('/api/'), route => {
        const { pathname } = new URL(route.request().url());
        if (pathname.endsWith('/boss/sessions/current')) {
          return workbenchWindowOpen ? route.fulfill({ json: { sessionId: 'boss-window', status: { authenticated: true } } })
            : route.fulfill({ status: 204 });
        }
        if (pathname.endsWith('/boss/sessions/restore')) return route.fulfill({ status: 204 });
        if (pathname.endsWith('/boss/sessions/open')) assert.fail('Selecting the current source should detect its existing window');
        if (pathname.endsWith('/platforms')) return route.fulfill({ json: [{ id: 'boss', displayName: 'BOSS直聘', icon: '' }] });
        if (pathname.endsWith('/active')) return route.fulfill({ body: 'null' });
        return route.fulfill({ json: {} });
      });
      await page.goto(process.env.NPE_UI_TEST_URL + '/workspace?sources=open&platform=boss');
      const sources = page.getByRole('region', { name: '从哪里找' });
      const card = sources.getByRole('button', { name: /BOSS直聘/ });
      await card.filter({ hasText: '登录窗口未打开' }).waitFor();
      await sources.getByRole('button', { name: '重新检测登录', exact: true }).waitFor();
      workbenchWindowOpen = true;
      await card.click();
      await card.filter({ hasText: '已登录' }).waitFor();
      await sources.getByRole('button', { name: '切换到平台窗口', exact: true }).waitFor();
    } finally { await browser.close(); }
  });
