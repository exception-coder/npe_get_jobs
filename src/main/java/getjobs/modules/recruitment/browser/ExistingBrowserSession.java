package getjobs.modules.recruitment.browser;

/** Current default session and the authentication status observed in its open tab. */
public record ExistingBrowserSession(String sessionId, BrowserSessionStatus status) {
}
