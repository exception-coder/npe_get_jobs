package getjobs.modules.recruitment.domain;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 根据自然语言求职意向、候选人背景或简历文本自动判定岗位检索年限区间。
 */
public final class ExperienceRangeResolver {

    private static final Pattern RANGE_PATTERN = Pattern.compile("(\\d{1,2})\\s*[-~～至到–—]\\s*(\\d{1,2})\\s*年");
    private static final Pattern PLUS_PATTERN = Pattern.compile("(\\d{1,2})\\s*\\+?\\s*年\\s*(?:以上|及以上|\\+)");
    private static final Pattern SINGLE_YEAR_PATTERN = Pattern.compile("(\\d{1,2})\\s*年(?:左右|多|工作|开发|研发|工程|架构|后端|前端|产品|设计|测试|运营|相关|经验|经历)?");

    private ExperienceRangeResolver() {
    }

    public static Optional<ExperienceRange> resolve(RecruitmentIntentCard card, String rawInput) {
        if (card != null) {
            if (card.requirements() != null) {
                var expReq = card.requirements().get("experienceRequirements");
                if (expReq != null && "specified".equals(expReq.state()) && !"exclude".equals(expReq.strength())) {
                    if (expReq.range() != null && (expReq.range().min() != null || expReq.range().max() != null)) {
                        Integer min = expReq.range().min() != null ? expReq.range().min().intValue() : null;
                        Integer max = expReq.range().max() != null ? expReq.range().max().intValue() : null;
                        return Optional.of(ExperienceRange.of(min, max));
                    }
                    Optional<ExperienceRange> fromReqText = parseText(String.join(" ", expReq.value()));
                    if (fromReqText.isPresent()) {
                        return fromReqText;
                    }
                }
            }
            if (card.candidateContext() != null) {
                Optional<ExperienceRange> fromContext = parseContext(card.candidateContext());
                if (fromContext.isPresent()) {
                    return fromContext;
                }
            }
        }
        return parseText(rawInput);
    }

    private static Optional<ExperienceRange> parseContext(Map<String, String> context) {
        for (String key : List.of("workExperience", "experience", "yearsOfExperience", "educationStatus")) {
            String value = context.get(key);
            Optional<ExperienceRange> parsed = parseText(value);
            if (parsed.isPresent()) {
                return parsed;
            }
        }
        return Optional.empty();
    }

    public static Optional<ExperienceRange> parseText(String text) {
        if (text == null || text.isBlank()) {
            return Optional.empty();
        }
        String normalized = text.trim();

        Matcher rangeMatcher = RANGE_PATTERN.matcher(normalized);
        if (rangeMatcher.find()) {
            int min = Integer.parseInt(rangeMatcher.group(1));
            int max = Integer.parseInt(rangeMatcher.group(2));
            if (min <= max && max <= 40) {
                return Optional.of(ExperienceRange.of(min, max));
            }
        }

        Matcher plusMatcher = PLUS_PATTERN.matcher(normalized);
        if (plusMatcher.find()) {
            int min = Integer.parseInt(plusMatcher.group(1));
            if (min <= 40) {
                return Optional.of(ExperienceRange.of(min, null));
            }
        }

        if (normalized.contains("应届") || normalized.contains("在校") || normalized.contains("实习") || normalized.contains("1年以内")) {
            return Optional.of(new ExperienceRange(0, 1, "应届/1年以内"));
        }

        Matcher singleMatcher = SINGLE_YEAR_PATTERN.matcher(normalized);
        if (singleMatcher.find()) {
            int years = Integer.parseInt(singleMatcher.group(1));
            if (years >= 0 && years <= 40) {
                return Optional.of(bucketForYears(years));
            }
        }
        return Optional.empty();
    }

    /**
     * 将候选人明确表达的个人工作年限自动映射到主流招聘平台检索年限区间。
     */
    public static ExperienceRange bucketForYears(int years) {
        if (years < 1) {
            return new ExperienceRange(0, 1, "应届/1年以内");
        }
        if (years < 3) {
            return new ExperienceRange(1, 3, "1–3年");
        }
        if (years < 5) {
            return new ExperienceRange(3, 5, "3–5年");
        }
        if (years < 10) {
            return new ExperienceRange(5, 10, "5–10年");
        }
        return new ExperienceRange(10, null, "10年以上");
    }

    public record ExperienceRange(Integer minYears, Integer maxYears, String label) {
        public static ExperienceRange of(Integer min, Integer max) {
            String label;
            if (min != null && max != null) {
                label = (min == 0 && max <= 1) ? "应届/1年以内" : min + "–" + max + "年";
            } else if (min != null) {
                label = min + "年以上";
            } else if (max != null) {
                label = max + "年以内";
            } else {
                label = "经验不限";
            }
            return new ExperienceRange(min, max, label);
        }
    }
}
