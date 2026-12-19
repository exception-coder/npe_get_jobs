package getjobs.modules.recruitment.domain;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class ModelProviderCatalogTest {

    @Test
    void infersExactHighConfidenceProvidersFromKeyFormat() {
        assertThat(ModelProviderCatalog.candidatesForKey("sk-or-v1-abcdef123456"))
                .containsExactly(ModelProviderCatalog.OPENROUTER);
        assertThat(ModelProviderCatalog.candidatesForKey("AIzaSyD-exampleKeyValue12345"))
                .containsExactly(ModelProviderCatalog.GEMINI);
        assertThat(ModelProviderCatalog.candidatesForKey("gsk_exampleGroqSecretKey123"))
                .containsExactly(ModelProviderCatalog.GROQ);
        assertThat(ModelProviderCatalog.candidatesForKey("sk-proj-exampleOpenAiKey123"))
                .containsExactly(ModelProviderCatalog.OPENAI);
        assertThat(ModelProviderCatalog.candidatesForKey("123e4567-e89b-12d3-a456-426614174000"))
                .containsExactly(ModelProviderCatalog.VOLCENGINE);
        assertThat(ModelProviderCatalog.candidatesForKey("a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4.AbCdEfGh123456"))
                .containsExactly(ModelProviderCatalog.ZHIPU);
    }

    @Test
    void returnsOrderedCommonCandidatesForGenericSkPrefix() {
        assertThat(ModelProviderCatalog.candidatesForKey("sk-1234567890abcdef1234567890"))
                .containsExactly(
                        ModelProviderCatalog.DEEPSEEK,
                        ModelProviderCatalog.QWEN,
                        ModelProviderCatalog.SILICONFLOW,
                        ModelProviderCatalog.MOONSHOT,
                        ModelProviderCatalog.OPENAI);
    }

    @Test
    void picksPreferredChatModelAndSkipsNonChatModels() {
        assertThat(ModelProviderCatalog.pickRecommendedModel(
                ModelProviderCatalog.QWEN,
                List.of("text-embedding-v3", "qwen-turbo", "qwen-plus")))
                .isEqualTo("qwen-plus");

        assertThat(ModelProviderCatalog.pickRecommendedModel(
                ModelProviderCatalog.OPENAI,
                List.of("text-embedding-3-small", "whisper-1", "custom-chat-model")))
                .isEqualTo("custom-chat-model");
    }

    @Test
    void matchesSavedBaseUrlIgnoringTrailingSlash() {
        assertThat(ModelProviderCatalog.matchByBaseUrl("https://dashscope.aliyuncs.com/compatible-mode/v1/"))
                .contains(ModelProviderCatalog.QWEN);
    }
}
