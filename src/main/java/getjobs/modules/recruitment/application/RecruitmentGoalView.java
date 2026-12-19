package getjobs.modules.recruitment.application;

import getjobs.modules.recruitment.domain.RecruitmentIntentCard;

import java.util.List;
import java.util.Map;

/**
 * 求职目标对外只读视图，避免 Web 层直接接触持久化实体。
 */
public record RecruitmentGoalView(
        Long id,
        String rawGoal,
        String summary,
        List<String> keywords,
        List<String> cities,
        Integer minSalaryK,
        Integer maxSalaryK,
        Integer minExperienceYears,
        Integer maxExperienceYears,
        List<String> industries,
        List<String> skills,
        List<String> excludedKeywords,
        List<String> preferredCompanyTypes,
        String jobType,
        Map<String, String> additionalConditions,
        String interpreterVersion,
        boolean active,
        RecruitmentIntentCard card,
        boolean confirmed
) {
}
