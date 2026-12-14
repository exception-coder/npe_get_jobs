import { randomUUID } from 'node:crypto';
import { mkdir, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'patchright';

export class BrowserSessionRegistry {
  constructor({ profileRoot, registry, launchContext = (path, options) => chromium.launchPersistentContext(path, options) }) {
    this.profileRoot = profileRoot;
    this.registry = registry;
    this.sessions = new Map();
    this.sessionIdsByProfile = new Map();
    this.openingByProfile = new Map();
    this.launchContext = launchContext;
  }

  async open({ platformId, profile, initialUrl, headless = false, foreground = false }) {
    const safeUrl = this.registry.validateUrl(platformId, initialUrl);
    const profileName = this.#profileName(profile || 'default');
    const profilePath = resolve(this.profileRoot, platformId, profileName);
    const profileKey = `${platformId}:${profileName}`;
    const opening = this.openingByProfile.get(profileKey);
    if (opening) return opening;
    const result = this.#openProfile({ platformId, profileName, profilePath, profileKey, safeUrl, headless, foreground });
    this.openingByProfile.set(profileKey, result);
    try {
      return await result;
    } finally {
      this.openingByProfile.delete(profileKey);
    }
  }

  async #openProfile({ platformId, profileName, profilePath, profileKey, safeUrl, headless, foreground }) {
    const existingSessionId = this.sessionIdsByProfile.get(profileKey);
    const existingSession = existingSessionId ? this.sessions.get(existingSessionId) : null;
    if (existingSession) {
      if (existingSession.page.isClosed()) {
        const remaining = existingSession.context.pages().find(page => !page.isClosed());
        existingSession.page = remaining || await existingSession.context.newPage();
        if (!remaining) await existingSession.page.goto(safeUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      }
      // Opening a known profile is a lookup, not a navigation command. Redirecting an
      // authenticated page back to initialUrl can destroy the login-state observation
      // immediately before a workflow starts.
      if (foreground && !headless) await existingSession.page.bringToFront().catch(() => {});
      return { ...this.#describe(existingSessionId, existingSession), reused: true };
    }

    await mkdir(profilePath, { recursive: true });
    const context = await this.launchContext(profilePath, {
      channel: 'chrome',
      headless: Boolean(headless),
      viewport: null,
      locale: 'zh-CN',
    });
    try {
      const page = context.pages()[0] || await context.newPage();
      await page.goto(safeUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });

      const sessionId = randomUUID();
      const session = { context, page, platformId, profileName, profileKey,
        state: { contactJournalDirectory: resolve(profilePath, 'contact-attempts') } };
      this.sessions.set(sessionId, session);
      this.sessionIdsByProfile.set(profileKey, sessionId);
      context.on('close', () => this.#forget(sessionId));
      return this.#describe(sessionId, session);
    } catch (error) {
      await context.close().catch(() => {});
      throw error;
    }
  }

  async restoreCached(platformId) {
    const { resumeUrl } = this.registry.require(platformId);
    if (!resumeUrl) return null;
    const existing = await this.current(platformId);
    if (existing) return existing;
    const profilePath = resolve(this.profileRoot, platformId, 'default');
    const cookieStorePaths = ['Default/Network/Cookies', 'Default/Cookies'];
    const stores = await Promise.all(cookieStorePaths.map(async path => {
      try {
        const info = await stat(resolve(profilePath, path));
        return info.isFile() && info.size > 0;
      } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false;
        throw error;
      }
    }));
    if (!stores.some(Boolean)) return null;
    // Let Chrome restore its own profile. The presence of its store alone cannot confirm a login.
    await this.open({ platformId, initialUrl: resumeUrl });
    return this.current(platformId);
  }

  async current(platformId) {
    this.registry.require(platformId);
    const sessionId = this.sessionIdsByProfile.get(`${platformId}:default`);
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    const page = session.page.isClosed() ? session.context.pages().find(candidate => !candidate.isClosed()) : session.page;
    if (!page) return null;
    session.page = page;
    const status = await this.execute({ sessionId, platformId, action: 'sessionStatus' });
    return { sessionId, status };
  }

  async execute({ sessionId, platformId, action, input = {} }) {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error(`Browser session not found: ${sessionId}`);
    if (session.platformId !== platformId) throw new Error('Session platform does not match action platform');
    return this.registry.execute(platformId, action, {
      page: session.page,
      context: session.context,
      state: session.state,
    }, input);
  }

  describe(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error(`Browser session not found: ${sessionId}`);
    return this.#describe(sessionId, session);
  }

  async closeAll() {
    await Promise.allSettled([...this.sessions.values()].map(({ context }) => context.close()));
    this.sessions.clear();
    this.sessionIdsByProfile.clear();
  }

  #describe(sessionId, session) {
    return {
      sessionId,
      platformId: session.platformId,
      profile: session.profileName,
      currentUrl: session.page.url(),
    };
  }

  #forget(sessionId) {
    const session = this.sessions.get(sessionId);
    if (session && this.sessionIdsByProfile.get(session.profileKey) === sessionId) {
      this.sessionIdsByProfile.delete(session.profileKey);
    }
    this.sessions.delete(sessionId);
  }

  #profileName(value) {
    if (!/^[a-zA-Z0-9_-]{1,48}$/.test(value)) {
      throw new Error('Profile must contain only letters, digits, underscores, or hyphens');
    }
    return value;
  }
}
