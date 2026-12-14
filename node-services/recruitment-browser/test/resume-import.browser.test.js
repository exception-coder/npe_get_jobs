import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'patchright';

test('PDF import keeps a separate editable draft and saves only after confirmation',
  { skip: !process.env.NPE_UI_TEST_URL }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 760 } });
      const original = { id: 1, personalInfo: { name: '原有简历', coreSkills: ['SQL'] }, workExperiences: [] };
      const parsed = { personalInfo: { name: '示例用户', coreSkills: ['Java'] }, workExperiences: [
        { company: '测试公司', role: '开发工程师', period: '', summary: '维护服务', highlights: [] },
      ], projects: [{ name: '订单系统', role: '开发', period: '', summary: '', highlights: ['优化查询'] }],
        education: [{ school: '示例大学', major: '计算机', degree: '本科', period: '2015-2019' }] };
      const file = { name: 'example.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 fixture') };
      let saved;
      let attempts = 0;
      await page.route(url => url.pathname.startsWith('/api/'), route => {
        const request = route.request();
        const path = new URL(request.url()).pathname;
        if (path === '/api/resume/list') return route.fulfill({ json: saved ? [original, saved] : [original] });
        if (path === '/api/resume/1') return route.fulfill({ json: original });
        if (path === '/api/resume/2') return route.fulfill({ json: saved });
        if (path === '/api/resume/import/pdf') {
          assert.equal(request.method(), 'POST');
          assert.equal(request.headers()['x-resume-import'], 'review');
          assert.ok(request.postData().includes('example.pdf'));
          attempts++;
          return attempts === 1 || attempts === 3 ? route.fulfill({ status: 409, json: { message: '请先配置模型和 API Key' } })
            : route.fulfill({ json: parsed });
        }
        if (path === '/api/resume/save') {
          const body = request.postDataJSON();
          assert.equal(body.id, undefined);
          assert.equal(body.personalInfo.name, '已核对示例');
          assert.deepEqual(body.personalInfo.coreSkills, ['Java', 'SQL']);
          assert.equal(body.workExperiences[0].company, '测试公司');
          assert.deepEqual(body.projects, parsed.projects);
          assert.equal(body.education[0].school, '核对后的学校');
          saved = { ...body, id: 2 };
          return route.fulfill({ json: saved });
        }
        if (path.endsWith('/active') || path.endsWith('/sessions/current') || path.endsWith('/sessions/restore')) {
          return route.fulfill({ status: 204 });
        }
        return route.fulfill({ json: {} });
      });
      await page.goto(process.env.NPE_UI_TEST_URL + '/workspace?view=resume');
      const name = page.getByLabel('姓名', { exact: true });
      const upload = async () => {
        await page.getByRole('button', { name: '导入 PDF', exact: true }).click();
        await page.getByLabel('简历 PDF', { exact: true }).setInputFiles(file);
      };
      const parse = page.getByRole('button', { name: '解析 PDF', exact: true });

      await name.waitFor();
      await upload();
      assert.equal(attempts, 0);
      await parse.click();
      await page.getByRole('alert').filter({ hasText: '请先配置模型和 API Key' }).waitFor();
      assert.equal(await name.inputValue(), '原有简历');
      await parse.click();
      await page.getByRole('heading', { name: '核对导入草稿' }).waitFor();
      assert.equal(await name.inputValue(), '示例用户');
      await name.fill('尚未保存');
      assert.equal(saved, undefined);
      await page.reload();
      await page.getByRole('heading', { name: '核对导入草稿' }).waitFor();
      assert.equal(await name.inputValue(), '尚未保存');
      assert.equal(attempts, 2);
      await page.getByRole('button', { name: '更换 PDF' }).click();
      await page.getByLabel('简历 PDF', { exact: true }).setInputFiles({ ...file, name: 'new-example.pdf' });
      await parse.click();
      await page.getByRole('alert').filter({ hasText: '请先配置模型和 API Key' }).waitFor();
      assert.equal(await name.inputValue(), '尚未保存');
      await parse.click();
      await page.getByLabel('简历 PDF', { exact: true }).waitFor({ state: 'hidden' });
      assert.equal(await name.inputValue(), '示例用户');
      await page.getByRole('button', { name: '取消导入', exact: true }).click();
      assert.equal(await name.inputValue(), '原有简历');
      assert.equal(saved, undefined);

      await page.reload();
      await upload();
      await parse.click();
      await page.getByRole('heading', { name: '核对导入草稿' }).waitFor();
      await name.fill('已核对示例');
      await page.getByLabel('学校', { exact: true }).fill('核对后的学校');
      await page.getByLabel('核心技能', { exact: true }).fill('Java\nSQL');
      await page.getByRole('button', { name: '确认并保存新简历', exact: true }).click();
      await page.getByText(/已保存 ·/).waitFor();
      await page.reload();
      const selector = page.getByLabel('当前简历', { exact: true });
      await selector.waitFor();
      assert.equal(await selector.inputValue(), '2');
      await selector.selectOption('1');
      await page.waitForFunction(() => document.querySelector('input[placeholder="姓名"]')?.value === '原有简历');
    } finally { await browser.close(); }
  });
