import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BrowserSessionRegistry } from '../src/runtime/session-registry.js';

test('looking up an existing default session does not focus or navigate the tab', async () => {
  const profileRoot = await mkdtemp(join(tmpdir(), 'npe-session-test-'));
  try {
    let focusCount = 0;
    const page = { isClosed: () => false, url: () => 'https://platform.example/jobs',
      bringToFront: async () => { focusCount++; } };
    const registry = {
      require: id => assert.equal(id, 'boss'),
      validateUrl: (id, url) => url,
      execute: (id, action, { page: actualPage }) => {
        assert.equal(action, 'sessionStatus');
        assert.equal(actualPage, page);
        return { authenticated: true, currentUrl: page.url(), recoveryAction: null };
      },
    };
    const sessions = new BrowserSessionRegistry({ profileRoot, registry });
    assert.equal(await sessions.current('boss'), null);
    sessions.sessions.set('fixture-session', { page, platformId: 'boss', profileName: 'default' });
    sessions.sessionIdsByProfile.set('boss:default', 'fixture-session');
    const current = await sessions.current('boss');
    assert.equal(current.sessionId, 'fixture-session');
    assert.equal(current.status.authenticated, true);
    assert.equal(focusCount, 0);

    const command = { platformId: 'boss', initialUrl: 'https://platform.example/login' };
    await sessions.open(command);
    assert.equal(focusCount, 0);
    const reused = await sessions.open({ ...command, foreground: true });
    assert.equal(reused.reused, true);
    assert.equal(reused.currentUrl, 'https://platform.example/jobs');
    assert.equal(focusCount, 1);
  } finally { await rm(profileRoot, { recursive: true, force: true }); }
});

test('uses its own profile once for concurrent restores and checks whether login actually succeeded', async () => {
  const profileRoot = await mkdtemp(join(tmpdir(), 'npe-resume-test-'));
  const resumeUrl = 'https://www.zhipin.com/web/geek/jobs';
  const visits = [];
  let launches = 0;
  let authenticated = false;
  const page = { isClosed: () => false, url: () => resumeUrl, goto: async url => { visits.push(url); } };
  const sessions = new BrowserSessionRegistry({ profileRoot,
    registry: {
      require: () => ({ resumeUrl }),
      validateUrl: (id, url) => url,
      execute: () => ({ authenticated, currentUrl: resumeUrl, recoveryAction: authenticated ? null : 'OPEN_LOGIN_SESSION' }),
    },
    launchContext: async path => {
      assert.equal(path, join(profileRoot, 'boss', 'default'));
      launches++;
      return { pages: () => [page], on: () => {}, close: async () => {} };
    },
  });
  try {
    assert.equal(await sessions.restoreCached('boss'), null);
    assert.equal(launches, 0);
    const cacheDir = join(profileRoot, 'boss', 'default', 'Default', 'Network');
    await mkdir(cacheDir, { recursive: true });
    await writeFile(join(cacheDir, 'Cookies'), 'fixture, never read by the application');
    const [first, second] = await Promise.all([sessions.restoreCached('boss'), sessions.restoreCached('boss')]);
    assert.equal(first.sessionId, second.sessionId);
    assert.equal(first.status.authenticated, false);
    assert.equal(first.status.recoveryAction, 'OPEN_LOGIN_SESSION');
    assert.equal(launches, 1);
    assert.deepEqual(visits, [resumeUrl]);
    authenticated = true;
    assert.equal((await sessions.restoreCached('boss')).status.authenticated, true);
    assert.equal(launches, 1);
  } finally { await sessions.closeAll(); await rm(profileRoot, { recursive: true, force: true }); }
});
