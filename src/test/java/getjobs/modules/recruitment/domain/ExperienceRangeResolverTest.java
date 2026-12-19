package getjobs.modules.recruitment.domain;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class ExperienceRangeResolverTest {

    @Test
    void mapsSingleCandidateYearsToStandardSearchBracket() {
        assertThat(ExperienceRangeResolver.parseText("5年Java后端与AI应用开发经验，想在广州找岗位"))
                .get()
                .isEqualTo(new ExperienceRangeResolver.ExperienceRange(5, 10, "5–10年"));

        assertThat(ExperienceRangeResolver.parseText("3年前端Vue3经验"))
                .get()
                .isEqualTo(new ExperienceRangeResolver.ExperienceRange(3, 5, "3–5年"));

        assertThat(ExperienceRangeResolver.parseText("应届硕士，做过LLM Agent项目"))
                .get()
                .isEqualTo(new ExperienceRangeResolver.ExperienceRange(0, 1, "应届/1年以内"));
    }

    @Test
    void preservesExplicitRangeOrPlusExpression() {
        assertThat(ExperienceRangeResolver.parseText("寻找3-8年经验的FDE工程师"))
                .get()
                .isEqualTo(new ExperienceRangeResolver.ExperienceRange(3, 8, "3–8年"));

        assertThat(ExperienceRangeResolver.parseText("资深架构师 8年以上"))
                .get()
                .isEqualTo(new ExperienceRangeResolver.ExperienceRange(8, null, "8年以上"));
    }

    @Test
    void prefersStructuredIntentCardRequirementOverRawText() {
        var card = new RecruitmentIntentCard(
                "1.0",
                "寻找AI应用工程师",
                Map.of("workExperience", "6年"),
                List.of(new RecruitmentIntentCard.Position("p1", "AI应用工程师", List.of("AI应用工程师"), "preferred")),
                Map.of("experienceRequirements", new RecruitmentIntentCard.Requirement(
                        "specified",
                        List.of("3-5年"),
                        new RecruitmentIntentCard.Range(BigDecimal.valueOf(3), BigDecimal.valueOf(5), "year"),
                        "prefer",
                        "3-5年")),
                List.of());

        assertThat(ExperienceRangeResolver.resolve(card, "10年经验"))
                .get()
                .isEqualTo(new ExperienceRangeResolver.ExperienceRange(3, 5, "3–5年"));
    }
}
