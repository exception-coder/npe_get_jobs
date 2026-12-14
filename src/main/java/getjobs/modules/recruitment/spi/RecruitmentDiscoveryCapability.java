package getjobs.modules.recruitment.spi;

import getjobs.modules.recruitment.application.RecruitmentSearchPlan;
import getjobs.modules.recruitment.browser.BrowserJobDiscoveryResult;

import java.util.function.BooleanSupplier;

/** Platform job discovery capability. */
public interface RecruitmentDiscoveryCapability {
    BrowserJobDiscoveryResult discover(String sessionId, RecruitmentSearchPlan plan);

    default BrowserJobDiscoveryResult discover(String sessionId, RecruitmentSearchPlan plan,
            BooleanSupplier stopRequested) {
        return discover(sessionId, plan);
    }
}
