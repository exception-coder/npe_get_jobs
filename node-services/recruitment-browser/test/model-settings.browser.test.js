import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'patchright';

test('homepage model setup retains input on failure and clears key after saving',
  { skip: !process.env.NPE_UI_TEST_URL }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      let fail = true;
      await page.route('**/api/recruitment/profile', route => route.fulfill({ contentType: 'application/json',
        body: JSON.stringify({ selfIntroduction: '', introductionRequired: false }) }));
      await page.route('**/api/recruitment/model-settings', async route => {
        if (route.request().method() === 'PUT') {
          const body = route.request().postDataJSON();
          assert.equal(body.model, 'deepseek-v4-flash');
          assert.equal(body.apiKey, 'test-only-key');
          if (fail) { fail = false; return route.fulfill({ status: 503, body: '{}' }); }
        }
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify({
          configured: route.request().method() === 'PUT', model: 'deepseek-v4-flash',
          models: ['deepseek-v4-flash', 'deepseek-v4-pro'],
        }) });
      });
      await page.goto(process.env.NPE_UI_TEST_URL + '/workspace?view=operate');
      await page.getByLabel('API Key', { exact: true }).fill('test-only-key');
      await page.getByRole('button', { name: '保存模型配置' }).click();
      await page.locator('.model-settings [role=alert]').waitFor();
      assert.equal(await page.getByLabel('API Key', { exact: true }).inputValue(), 'test-only-key');
      await page.getByRole('button', { name: '保存模型配置' }).click();
      await page.locator('.model-settings [role=status]').waitFor();
      assert.equal(await page.getByLabel('API Key', { exact: true }).inputValue(), '');
      await page.screenshot({ path: process.env.TEMP + '/npe-model-desktop.png', fullPage: true });
      await page.setViewportSize({ width: 375, height: 812 });
      await page.screenshot({ path: process.env.TEMP + '/npe-model-mobile.png', fullPage: true });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    } finally { await browser.close(); }
  });

test('custom provider uses its own URL key and model and does not activate on selection',
  { skip: !process.env.NPE_UI_TEST_URL }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      let activeProvider = 'deepseek';
      let writes = 0;
      await page.route('**/api/recruitment/profile', route => route.fulfill({ contentType: 'application/json',
        body: JSON.stringify({ selfIntroduction: '', introductionRequired: false }) }));
      await page.route('**/api/recruitment/model-settings*', async route => {
        const query = new URL(route.request().url()).searchParams;
        let provider = query.get('provider') ?? activeProvider;
        if (route.request().method() === 'PUT') {
          const payload = route.request().postDataJSON();
          assert.deepEqual(payload, { apiKey: 'custom-test', model: 'org/model', provider: 'custom', baseUrl: 'https://example.com/v1' });
          activeProvider = provider = payload.provider; writes++;
        }
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ provider, activeProvider,
          configured: provider === 'deepseek' || writes > 0, model: provider === 'deepseek' ? 'deepseek-chat' : 'org/model',
          baseUrl: provider === 'deepseek' ? 'https://api.deepseek.com' : '', models: ['deepseek-chat'] }) });
      });
      await page.goto(process.env.NPE_UI_TEST_URL + '/workspace?view=operate');
      await page.getByRole('button', { name: '配置模型', exact: true }).click();
      await page.getByLabel('服务类型', { exact: true }).selectOption('custom');
      await page.getByLabel('Base URL', { exact: false }).fill('https://example.com/v1');
      const providerBox = await page.getByLabel('服务类型', { exact: true }).boundingBox();
      const urlBox = await page.getByLabel('Base URL', { exact: false }).boundingBox();
      assert.ok(Math.abs(providerBox.y - urlBox.y) <= 1, 'custom provider controls align at the top');
      assert.ok(Math.abs(providerBox.height - urlBox.height) <= 2, 'help text does not stretch the provider control');
      assert.equal(writes, 0);
      assert.equal(await page.getByLabel('API Key', { exact: true }).inputValue(), '');
      await page.getByLabel('API Key', { exact: true }).fill('custom-test');
      await page.getByLabel('模型 ID', { exact: true }).fill('org/model');
      await page.getByRole('button', { name: '保存模型配置' }).click();
      await page.locator('.model-settings [role=status]').waitFor();
      assert.equal(writes, 1);
      await page.screenshot({ path: process.env.TEMP + '/npe-custom-model.png', fullPage: true });
    } finally { await browser.close(); }
  });

test('custom settings discover models and test only the current form without saving',
  { skip: !process.env.NPE_UI_TEST_URL }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 750 } });
      let writes = 0;
      let releaseFirstList;
      const firstList = new Promise(resolve => { releaseFirstList = resolve; });
      await page.route(url => url.pathname.startsWith('/api/'), async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.pathname.endsWith('/model-settings')) {
          if (request.method() === 'PUT') writes++;
          const provider = url.searchParams.get('provider') ?? 'deepseek';
          return route.fulfill({ json: { provider, activeProvider: 'deepseek', configured: true, model: 'saved-model',
            baseUrl: provider === 'custom' ? 'https://old.example/v1' : 'https://api.deepseek.com', models: ['saved-model'] } });
        }
        if (url.pathname.endsWith('/model-settings/models')) {
          const { baseUrl, apiKey } = request.postDataJSON();
          if (baseUrl === 'https://old.example/v1') {
            assert.equal(apiKey, 'old-test-key');
            await firstList;
            return route.fulfill({ json: { ok: true, field: null, message: '旧模型列表', models: ['old-model'] } }).catch(() => {});
          }
          assert.equal(baseUrl, 'https://new.example/v1');
          assert.equal(apiKey, 'new-test-key');
          return route.fulfill({ json: { ok: true, field: null, message: '已读取可选模型。', models: ['new-model'] } });
        }
        if (url.pathname.endsWith('/model-settings/test-connection')) {
          const payload = request.postDataJSON();
          assert.equal(payload.baseUrl, 'https://new.example/v1');
          assert.equal(payload.apiKey, 'new-test-key');
          const ok = payload.model === 'manual-model';
          return route.fulfill({ json: { ok, field: ok ? null : 'model', models: [],
            message: ok ? '连接成功，当前模型支持 JSON 输出。' : '当前服务无法使用该模型。' } });
        }
        if (url.pathname.endsWith('/active')) return route.fulfill({ body: 'null' });
        return route.fulfill({ json: url.pathname.endsWith('/health') ? { available: false } : {} });
      });

      await page.goto(process.env.NPE_UI_TEST_URL + '/workspace');
      await page.getByRole('button', { name: '配置模型', exact: true }).click();
      await page.getByLabel('服务类型', { exact: true }).selectOption('custom');
      const key = page.getByLabel('API Key', { exact: true });
      const address = page.getByLabel('Base URL', { exact: false });
      const discoverFirst = page.waitForRequest(request => request.url().endsWith('/model-settings/models'));
      await key.fill('old-test-key');
      await discoverFirst;
      await address.fill('https://new.example/v1');
      assert.equal(await key.inputValue(), '');
      const model = page.getByLabel('模型 ID', { exact: true });
      await model.fill('');
      await key.fill('new-test-key');
      const discovered = page.getByLabel('服务返回的模型');
      await discovered.waitFor();
      releaseFirstList();
      assert.equal(await discovered.locator('option[value="old-model"]').count(), 0);
      assert.equal(await model.inputValue(), 'new-model');

      const check = page.getByRole('button', { name: '测试连接', exact: true });
      await check.click();
      await page.getByText('当前服务无法使用该模型。', { exact: true }).waitFor();
      assert.equal(await model.getAttribute('aria-invalid'), 'true');
      await model.fill('manual-model');
      await page.getByText('当前服务无法使用该模型。', { exact: true }).waitFor({ state: 'hidden' });
      await check.click();
      await page.getByText('连接成功，当前模型支持 JSON 输出。', { exact: true }).waitFor();
      assert.equal(writes, 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    } finally { await browser.close(); }
  });
