package getjobs.modules.getjobs.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import getjobs.common.dto.UserProfileDTO;
import getjobs.infrastructure.ai.config.DeepseekConfigRefreshService;
import getjobs.infrastructure.ai.enums.AiPlatform;
import getjobs.modules.ai.job_skill.service.JobSkillAnalysisAsyncService;
import getjobs.repository.UserProfileRepository;
import getjobs.repository.entity.UserProfile;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * 公共配置业务服务
 * 负责候选人画像与全局运行配置的合并落库、DeepSeek 运行时刷新与异步技能分析编排。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CommonConfigService {

    private final UserProfileRepository userProfileRepository;
    private final ObjectMapper objectMapper;
    private final JobSkillAnalysisAsyncService jobSkillAnalysisAsyncService;
    private final DeepseekConfigRefreshService deepseekConfigRefreshService;

    @Transactional
    public Map<String, Object> saveCommonConfig(Map<String, Object> configData) {
        UserProfile userProfile = userProfileRepository.findAll().stream()
                .findFirst()
                .orElse(new UserProfile());

        applyConfigUpdates(userProfile, configData);

        UserProfile saved = userProfileRepository.save(userProfile);
        jobSkillAnalysisAsyncService.analyzeJobSkillAsync(saved.getId());

        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "公共配置保存成功");
        response.put("timestamp", LocalDateTime.now());
        response.put("profileId", saved.getId());
        return response;
    }

    public Map<String, Object> getCommonConfig() {
        UserProfile userProfile = userProfileRepository.findAll().stream()
                .findFirst()
                .orElse(null);

        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("aiPlatforms", getAiPlatformsList());

        if (userProfile == null) {
            response.put("message", "暂无配置数据");
            response.put("data", null);
            return response;
        }

        response.put("message", "获取配置成功");
        response.put("data", convertToDTO(userProfile));
        response.put("timestamp", LocalDateTime.now());
        return response;
    }

    private void applyConfigUpdates(UserProfile userProfile, Map<String, Object> configData) {
        if (configData.containsKey("jobBlacklistKeywords")) {
            userProfile.setPositionBlacklist(convertToList(configData.get("jobBlacklistKeywords")));
        }
        if (configData.containsKey("companyBlacklistKeywords")) {
            userProfile.setCompanyBlacklist(convertToList(configData.get("companyBlacklistKeywords")));
        }

        if (configData.containsKey("jobTitle")) {
            String jobTitle = String.valueOf(configData.get("jobTitle"));
            userProfile.setJobTitle(jobTitle);
            userProfile.setRole(jobTitle);
        }
        if (configData.containsKey("skills")) {
            List<String> skills = convertToList(configData.get("skills"));
            userProfile.setSkills(skills);
            userProfile.setCoreStack(skills);
        }
        if (configData.containsKey("yearsOfExperience")) {
            userProfile.setYearsOfExperience(String.valueOf(configData.get("yearsOfExperience")));
        }
        if (configData.containsKey("careerIntent")) {
            userProfile.setCareerIntent(String.valueOf(configData.get("careerIntent")));
        }
        if (configData.containsKey("domainExperience")) {
            userProfile.setDomainExperience(String.valueOf(configData.get("domainExperience")));
        }
        if (configData.containsKey("location")) {
            userProfile.setLocation(String.valueOf(configData.get("location")));
        }
        if (configData.containsKey("tone")) {
            userProfile.setTone(String.valueOf(configData.get("tone")));
        }
        if (configData.containsKey("language")) {
            userProfile.setLanguage(String.valueOf(configData.get("language")));
        }
        if (configData.containsKey("highlights")) {
            userProfile.setHighlights(convertToList(configData.get("highlights")));
        }
        if (configData.containsKey("maxChars")) {
            Integer parsed = parseOptionalInt(configData.get("maxChars"));
            if (parsed != null) {
                userProfile.setMaxChars(parsed);
            }
        }
        if (configData.containsKey("dedupeKeywords")) {
            userProfile.setDedupeKeywords(convertToList(configData.get("dedupeKeywords")));
        }

        if (configData.containsKey("role") && !configData.containsKey("jobTitle")) {
            userProfile.setRole(String.valueOf(configData.get("role")));
        }
        if (configData.containsKey("years")) {
            Integer parsed = parseOptionalInt(configData.get("years"));
            if (parsed != null) {
                userProfile.setYears(parsed);
            }
        }
        if (configData.containsKey("domains")) {
            userProfile.setDomains(convertToList(configData.get("domains")));
        }
        if (configData.containsKey("coreStack") && !configData.containsKey("skills")) {
            userProfile.setCoreStack(convertToList(configData.get("coreStack")));
        }
        if (configData.containsKey("achievements")) {
            userProfile.setAchievements(convertToList(configData.get("achievements")));
        }
        if (configData.containsKey("strengths")) {
            userProfile.setStrengths(convertToList(configData.get("strengths")));
        }
        if (configData.containsKey("improvements")) {
            userProfile.setImprovements(convertToList(configData.get("improvements")));
        }
        if (configData.containsKey("availability")) {
            userProfile.setAvailability(String.valueOf(configData.get("availability")));
        }

        if (configData.containsKey("scale")) {
            userProfile.setScale(convertToMap(configData.get("scale")));
        }
        if (configData.containsKey("links")) {
            userProfile.setLinks(convertToMap(configData.get("links")));
        }

        if (configData.containsKey("aiPlatformConfigs")) {
            Object aiPlatformConfigsRaw = configData.get("aiPlatformConfigs");
            userProfile.setAiPlatformConfigs(convertToMap(aiPlatformConfigsRaw));
            String deepseekApiKey = extractDeepseekApiKey(aiPlatformConfigsRaw);
            if (deepseekApiKey != null && !deepseekApiKey.isBlank()) {
                deepseekConfigRefreshService.updateApiKey(deepseekApiKey.trim());
            }
        }

        if (configData.containsKey("sayHi") || configData.containsKey("sayHiContent")) {
            String sayHi = String.valueOf(configData.getOrDefault("sayHiContent", configData.get("sayHi")));
            userProfile.setSayHi(sayHi);
        }
        if (configData.containsKey("resumeImagePath")) {
            userProfile.setResumeImagePath(String.valueOf(configData.get("resumeImagePath")));
        }

        if (configData.containsKey("enableAIGreeting")) {
            userProfile.setEnableAIGreeting(convertToBoolean(configData.get("enableAIGreeting")));
        }
        if (configData.containsKey("enableAIJobMatch") || configData.containsKey("enableAIJobMatchDetection")) {
            Object value = configData.getOrDefault("enableAIJobMatch",
                    configData.get("enableAIJobMatchDetection"));
            userProfile.setEnableAIJobMatchDetection(convertToBoolean(value));
        }

        if (configData.containsKey("recommendJobs")) {
            userProfile.setRecommendJobs(convertToBoolean(configData.get("recommendJobs")));
        }
        if (configData.containsKey("sendImgResume")) {
            userProfile.setSendImgResume(convertToBoolean(configData.get("sendImgResume")));
        }
        if (configData.containsKey("filterDeadHR")) {
            userProfile.setFilterDeadHR(convertToBoolean(configData.get("filterDeadHR")));
        }
        if (configData.containsKey("hrStatusKeywords")) {
            userProfile.setHrStatusKeywords(convertToList(configData.get("hrStatusKeywords")));
        }

        if (configData.containsKey("minSalary")) {
            Integer parsed = parseOptionalInt(configData.get("minSalary"));
            if (parsed != null) {
                userProfile.setMinSalary(parsed);
            }
        }
        if (configData.containsKey("maxSalary")) {
            Integer parsed = parseOptionalInt(configData.get("maxSalary"));
            if (parsed != null) {
                userProfile.setMaxSalary(parsed);
            }
        }
    }

    private Integer parseOptionalInt(Object value) {
        if (value instanceof Number number) {
            return number.intValue();
        }
        if (value instanceof String str) {
            try {
                return Integer.parseInt(str);
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    private List<Map<String, String>> getAiPlatformsList() {
        return Arrays.stream(AiPlatform.values())
                .map(platform -> {
                    Map<String, String> platformInfo = new HashMap<>();
                    platformInfo.put("value", platform.name().toLowerCase());
                    platformInfo.put("label", getPlatformLabel(platform));
                    return platformInfo;
                })
                .collect(Collectors.toList());
    }

    private String getPlatformLabel(AiPlatform platform) {
        return switch (platform) {
            case OPENAI -> "OpenAI (ChatGPT)";
            case DEEPSEEK -> "Deepseek";
            default -> platform.name();
        };
    }

    @SuppressWarnings("unchecked")
    private List<String> convertToList(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof List) {
            return (List<String>) value;
        }
        if (value instanceof String strValue) {
            if (strValue.trim().isEmpty()) {
                return List.of();
            }
            return Arrays.stream(strValue.split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .collect(Collectors.toList());
        }
        return objectMapper.convertValue(value, List.class);
    }

    @SuppressWarnings("unchecked")
    private String extractDeepseekApiKey(Object aiPlatformConfigs) {
        if (!(aiPlatformConfigs instanceof Map)) {
            return null;
        }
        Map<String, Object> map = (Map<String, Object>) aiPlatformConfigs;
        Object direct = map.get("deepseek");
        if (direct instanceof String s) {
            return s.isBlank() ? null : s;
        }
        Object nested = map.get("aiPlatformConfigs");
        if (nested instanceof Map<?, ?> nestedMap) {
            Object inner = nestedMap.get("deepseek");
            if (inner instanceof String s) {
                return s.isBlank() ? null : s;
            }
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    private Map<String, String> convertToMap(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof Map) {
            return (Map<String, String>) value;
        }
        return objectMapper.convertValue(value, Map.class);
    }

    private UserProfileDTO convertToDTO(UserProfile userProfile) {
        UserProfileDTO dto = new UserProfileDTO();
        dto.setId(userProfile.getId());

        dto.setRole(userProfile.getRole());
        dto.setYears(userProfile.getYears());
        dto.setDomains(userProfile.getDomains());
        dto.setCoreStack(userProfile.getCoreStack());
        dto.setScale(userProfile.getScale());
        dto.setAchievements(userProfile.getAchievements());
        dto.setStrengths(userProfile.getStrengths());
        dto.setImprovements(userProfile.getImprovements());
        dto.setAvailability(userProfile.getAvailability());
        dto.setLinks(userProfile.getLinks());

        dto.setJobTitle(userProfile.getJobTitle());
        dto.setSkills(userProfile.getSkills());
        dto.setYearsOfExperience(userProfile.getYearsOfExperience());
        dto.setCareerIntent(userProfile.getCareerIntent());
        dto.setDomainExperience(userProfile.getDomainExperience());
        dto.setLocation(userProfile.getLocation());
        dto.setTone(userProfile.getTone());
        dto.setLanguage(userProfile.getLanguage());
        dto.setHighlights(userProfile.getHighlights());
        dto.setMaxChars(userProfile.getMaxChars());
        dto.setDedupeKeywords(userProfile.getDedupeKeywords());

        dto.setJobBlacklistKeywords(userProfile.getPositionBlacklist());
        dto.setCompanyBlacklistKeywords(userProfile.getCompanyBlacklist());
        dto.setAiPlatformConfigs(userProfile.getAiPlatformConfigs());

        dto.setSayHi(userProfile.getSayHi());
        dto.setResumeImagePath(userProfile.getResumeImagePath());
        dto.setSendImgResume(userProfile.getSendImgResume());

        dto.setEnableAIGreeting(userProfile.getEnableAIGreeting());
        dto.setEnableAIJobMatchDetection(userProfile.getEnableAIJobMatchDetection());

        dto.setRecommendJobs(userProfile.getRecommendJobs());
        dto.setFilterDeadHR(userProfile.getFilterDeadHR());
        dto.setHrStatusKeywords(userProfile.getHrStatusKeywords());

        dto.setAiInferredJobTitle(userProfile.getAiInferredJobTitle());
        dto.setAiJobLevel(userProfile.getAiJobLevel());
        dto.setAiTechStack(userProfile.getAiTechStack());
        dto.setAiHotIndustries(userProfile.getAiHotIndustries());
        dto.setAiRelatedDomains(userProfile.getAiRelatedDomains());
        dto.setAiGreetingMessage(userProfile.getAiGreetingMessage());

        dto.setMinSalary(userProfile.getMinSalary());
        dto.setMaxSalary(userProfile.getMaxSalary());

        return dto;
    }

    private Boolean convertToBoolean(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof Boolean bool) {
            return bool;
        }
        if (value instanceof String str) {
            String strValue = str.trim().toLowerCase();
            return "true".equals(strValue) || "1".equals(strValue) || "yes".equals(strValue);
        }
        if (value instanceof Number number) {
            return number.intValue() != 0;
        }
        return false;
    }
}
