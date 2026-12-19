package getjobs.modules.recruitment.domain;

import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * 常见 OpenAI 兼容模型服务商目录与基于 API Key 特征的候选推测规则。
 */
public final class ModelProviderCatalog {

    private static final Pattern UUID_PATTERN = Pattern.compile(
            "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");
    private static final Pattern ZHIPU_PATTERN = Pattern.compile("^[0-9a-fA-F]{16,64}\\.[A-Za-z0-9_-]{8,}$");

    public static final ProviderPreset DEEPSEEK = new ProviderPreset(
            "deepseek", "DeepSeek", "deepseek", "https://api.deepseek.com",
            "deepseek-chat", List.of("deepseek-chat", "deepseek-v4-flash", "deepseek-v4-pro", "deepseek-reasoner"));

    public static final ProviderPreset QWEN = new ProviderPreset(
            "qwen", "通义千问（百炼）", "custom", "https://dashscope.aliyuncs.com/compatible-mode/v1",
            "qwen-plus", List.of("qwen-plus", "qwen-max", "qwen-turbo", "qwen2.5-72b-instruct"));

    public static final ProviderPreset SILICONFLOW = new ProviderPreset(
            "siliconflow", "硅基流动（SiliconFlow）", "custom", "https://api.siliconflow.cn/v1",
            "deepseek-ai/DeepSeek-V3", List.of("deepseek-ai/DeepSeek-V3", "Qwen/Qwen2.5-72B-Instruct", "Qwen/Qwen2.5-32B-Instruct"));

    public static final ProviderPreset MOONSHOT = new ProviderPreset(
            "moonshot", "Kimi（Moonshot）", "custom", "https://api.moonshot.cn/v1",
            "moonshot-v1-8k", List.of("kimi-k2-0711-preview", "moonshot-v1-8k", "moonshot-v1-32k"));

    public static final ProviderPreset ZHIPU = new ProviderPreset(
            "zhipu", "智谱 GLM", "custom", "https://open.bigmodel.cn/api/paas/v4",
            "glm-4-flash", List.of("glm-4-plus", "glm-4-flash", "glm-4-air"));

    public static final ProviderPreset OPENROUTER = new ProviderPreset(
            "openrouter", "OpenRouter", "custom", "https://openrouter.ai/api/v1",
            "deepseek/deepseek-chat", List.of("deepseek/deepseek-chat", "openai/gpt-4o-mini", "google/gemini-2.5-flash"));

    public static final ProviderPreset OPENAI = new ProviderPreset(
            "openai", "OpenAI", "custom", "https://api.openai.com/v1",
            "gpt-4o-mini", List.of("gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"));

    public static final ProviderPreset VOLCENGINE = new ProviderPreset(
            "volcengine", "火山方舟（豆包）", "custom", "https://ark.cn-beijing.volces.com/api/v3",
            "doubao-1-5-pro-32k-250115", List.of("doubao-1-5-pro-32k-250115", "doubao-1-5-lite-32k-250115"));

    public static final ProviderPreset GEMINI = new ProviderPreset(
            "gemini", "Google Gemini", "custom", "https://generativelanguage.googleapis.com/v1beta/openai",
            "gemini-2.5-flash", List.of("gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"));

    public static final ProviderPreset GROQ = new ProviderPreset(
            "groq", "Groq", "custom", "https://api.groq.com/openai/v1",
            "llama-3.3-70b-versatile", List.of("llama-3.3-70b-versatile", "llama-3.1-8b-instant"));

    private static final List<ProviderPreset> ALL_PRESETS = List.of(
            DEEPSEEK, QWEN, SILICONFLOW, MOONSHOT, ZHIPU, OPENROUTER, OPENAI, VOLCENGINE, GEMINI, GROQ);

    private ModelProviderCatalog() {
    }

    public static List<ProviderPreset> presets() {
        return ALL_PRESETS;
    }

    /**
     * 按 API Key 前缀或格式特征返回有序的候选服务商列表。
     * 高置信度特征只返回单一目标，通用 sk- 前缀返回按常见度排序的候选集供并发探测。
     */
    public static List<ProviderPreset> candidatesForKey(String apiKey) {
        if (apiKey == null || apiKey.isBlank()) {
            return List.of();
        }
        String key = apiKey.trim();
        if (key.startsWith("sk-or-v1-")) {
            return List.of(OPENROUTER);
        }
        if (key.startsWith("AIza")) {
            return List.of(GEMINI);
        }
        if (key.startsWith("gsk_")) {
            return List.of(GROQ);
        }
        if (key.startsWith("sk-proj-") || key.startsWith("sk-svcacct-")) {
            return List.of(OPENAI);
        }
        if (UUID_PATTERN.matcher(key).matches()) {
            return List.of(VOLCENGINE);
        }
        if (ZHIPU_PATTERN.matcher(key).matches()) {
            return List.of(ZHIPU);
        }
        if (key.startsWith("sk-")) {
            return List.of(DEEPSEEK, QWEN, SILICONFLOW, MOONSHOT, OPENAI);
        }
        return List.of(DEEPSEEK, QWEN, MOONSHOT, SILICONFLOW, ZHIPU, OPENAI);
    }

    public static Optional<ProviderPreset> matchByBaseUrl(String baseUrl) {
        if (baseUrl == null || baseUrl.isBlank()) {
            return Optional.empty();
        }
        String normalized = baseUrl.trim().replaceAll("/+$", "").toLowerCase(Locale.ROOT);
        return ALL_PRESETS.stream()
                .filter(preset -> preset.baseUrl().toLowerCase(Locale.ROOT).equals(normalized))
                .findFirst();
    }

    /**
     * 从服务商返回的模型列表中挑选最适合对话与结构化 JSON 输出的默认推荐模型。
     */
    public static String pickRecommendedModel(ProviderPreset preset, List<String> discoveredModels) {
        if (discoveredModels == null || discoveredModels.isEmpty()) {
            return preset != null ? preset.defaultModel() : "";
        }
        if (preset != null) {
            for (String preferred : preset.preferredModels()) {
                for (String discovered : discoveredModels) {
                    if (discovered.equalsIgnoreCase(preferred)) {
                        return discovered;
                    }
                }
            }
        }
        for (String discovered : discoveredModels) {
            String lower = discovered.toLowerCase(Locale.ROOT);
            if (!lower.contains("embed") && !lower.contains("whisper") && !lower.contains("tts")
                    && !lower.contains("dall-e") && !lower.contains("rerank") && !lower.contains("moderation")
                    && !lower.contains("audio") && !lower.contains("image")) {
                return discovered;
            }
        }
        return discoveredModels.get(0);
    }

    public record ProviderPreset(
            String id,
            String name,
            String storageProvider,
            String baseUrl,
            String defaultModel,
            List<String> preferredModels
    ) {
    }
}
