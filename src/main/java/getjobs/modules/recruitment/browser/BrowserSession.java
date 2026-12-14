package getjobs.modules.recruitment.browser;

public record BrowserSession(String sessionId, String platformId, String currentUrl, boolean reused) {
    public BrowserSession(String sessionId, String platformId, String currentUrl) {
        this(sessionId, platformId, currentUrl, false);
    }
}
