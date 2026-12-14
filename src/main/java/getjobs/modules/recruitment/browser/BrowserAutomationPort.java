package getjobs.modules.recruitment.browser;

import getjobs.modules.recruitment.domain.RecruitmentPlatformId;

import java.util.function.BooleanSupplier;

/** High-level browser boundary; no Playwright or Patchright types cross it. */
public interface BrowserAutomationPort {
    BrowserHealth health();

    BrowserSession openSession(OpenBrowserSessionCommand command);

    ExistingBrowserSession currentSession(RecruitmentPlatformId platformId);

    ExistingBrowserSession restoreCachedSession(RecruitmentPlatformId platformId);

    BrowserSessionStatus sessionStatus(RecruitmentPlatformId platformId, String sessionId);

    BrowserJobDiscoveryResult discoverJobs(DiscoverBrowserJobsCommand command);
    default BrowserJobDiscoveryResult discoverJobs(DiscoverBrowserJobsCommand command, BooleanSupplier stopRequested) {
        return discoverJobs(command);
    }

    BrowserContactPreparationResult prepareContacts(PrepareBrowserContactsCommand command);

    BrowserContactResult contactJobs(ContactBrowserJobsCommand command);
}
