package getjobs.modules.recruitment.application;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import getjobs.infrastructure.ai.config.DeepseekConfigRefreshService;
import getjobs.infrastructure.ai.llm.ModelEndpointClient;
import getjobs.modules.recruitment.application.DeepseekSettingsService.SettingsUpdate;
import getjobs.modules.recruitment.domain.ModelProviderCatalog;
import getjobs.infrastructure.persistence.UserProfileRepository;
import getjobs.infrastructure.persistence.entity.UserProfile;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ModelConnectionServiceTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final UserProfileRepository repository = mock(UserProfileRepository.class);
    private final DeepseekConfigRefreshService refresh = mock(DeepseekConfigRefreshService.class);
    private final AtomicReference<FixtureResponse> reply = new AtomicReference<>();
    private final AtomicReference<FixtureRequest> request = new AtomicReference<>();
    private ModelConnectionService connection;
    private HttpServer server;
    private String baseUrl;

    @BeforeEach
    void startCompatibleServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            try (exchange) {
                request.set(new FixtureRequest(exchange.getRequestURI().getPath(), exchange.getRequestMethod(),
                        exchange.getRequestHeaders().getFirst("Authorization"),
                        new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8)));
                FixtureResponse response = reply.get();
                byte[] content = response.body().getBytes(StandardCharsets.UTF_8);
                if (response.status() == 302) {
                    exchange.getResponseHeaders().add("Location", "/unexpected");
                }
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(response.status(), content.length);
                exchange.getResponseBody().write(content);
            }
        });
        server.start();
        baseUrl = "http://127.0.0.1:" + server.getAddress().getPort() + "/v1";
        var settings = new DeepseekSettingsService(repository, refresh, new MockEnvironment(), mock(TransactionTemplate.class));
        connection = new ModelConnectionService(settings, new ModelEndpointClient(mapper), mapper);
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
        verify(repository, never()).saveAndFlush(any());
        verifyNoInteractions(refresh);
    }

    @Test
    void findsModelIdsAndChecksJsonWithTheCurrentForm() throws IOException {
        respond(200, """
                {"data":[{"id":"org/model-b"},{"id":"model-a"},{"id":"model-a"},{"id":"invalid id"},{"id":"test-only"}]}
                """);
        assertThat(connection.models(input("test-only", "")).models()).isEqualTo(List.of("model-a", "org/model-b"));
        assertThat(request.get()).isEqualTo(new FixtureRequest("/v1/models", "GET", "Bearer test-only", ""));

        respond(200, """
                {"choices":[{"finish_reason":"stop","message":{"content":"{\\"ok\\":true}"}}]}
                """);
        assertThat(connection.test(input("test-only", "org/model-b")).ok()).isTrue();
        assertThat(request.get().path()).isEqualTo("/v1/chat/completions");
        assertThat(request.get().method()).isEqualTo("POST");
        assertThat(request.get().authorization()).isEqualTo("Bearer test-only");
        var payload = mapper.readTree(request.get().body());
        assertThat(payload.path("model").asText()).isEqualTo("org/model-b");
        assertThat(payload.path("response_format").path("type").asText()).isEqualTo("json_object");
        assertThat(payload.path("messages").size()).isEqualTo(1);
        assertThat(payload.path("messages").path(0).path("content").asText())
                .isEqualTo("Return only this JSON object: {\"ok\":true}");
    }

    @Test
    void reusesSavedKeyOnlyForTheSavedServiceAddress() {
        var profile = new UserProfile();
        profile.setAiPlatformConfigs(Map.of("custom-url", baseUrl, "custom", "saved-test-key"));
        when(repository.findFirstByOrderByIdAsc()).thenReturn(Optional.of(profile));
        respond(200, "{\"data\":[{\"id\":\"model-a\"}]}");
        assertThat(connection.models(input("", "")).ok()).isTrue();
        assertThat(request.get().authorization()).isEqualTo("Bearer saved-test-key");

        request.set(null);
        assertThatThrownBy(() -> connection.models(new SettingsUpdate("custom", baseUrl + "/other", "", "")))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("API Key");
        assertThat(request.get()).isNull();
    }

    @Test
    void reportsFailuresWithoutFollowingRedirectsOrReturningRemoteErrorContent() {
        var input = input("test-only", "model-a");
        respond(302, "{}");
        assertThat(connection.models(input).message()).contains("重定向");
        assertThat(request.get().path()).isEqualTo("/v1/models");

        respond(401, "{\"error\":{\"message\":\"test-only\"}}");
        var authentication = connection.test(input);
        assertThat(authentication.field()).isEqualTo("apiKey");
        assertThat(authentication.toString()).doesNotContain("test-only");

        respond(429, "{\"error\":{\"code\":\"insufficient_quota\"}}");
        assertThat(connection.test(input).message()).contains("额度不足");
        respond(429, "{}");
        assertThat(connection.test(input).message()).contains("请求过于频繁");
        respond(404, "{\"error\":{\"code\":\"model_not_found\"}}");
        assertThat(connection.test(input).field()).isEqualTo("model");
        respond(404, "{}");
        assertThat(connection.models(input).message()).contains("手工填写");

        respond(200, "{\"choices\":[{\"finish_reason\":\"stop\",\"message\":{\"content\":\"plain text\"}}]}");
        assertThat(connection.test(input).message()).contains("未返回完整的 JSON");
    }

    @Test
    void autoDetectsWorkingCandidateAndPicksRecommendedModel() {
        respond(200, "{\"data\":[{\"id\":\"text-embedding-v3\"},{\"id\":\"qwen-plus\"},{\"id\":\"qwen-turbo\"}]}");
        var badCandidate = new ModelProviderCatalog.ProviderPreset(
                "bad", "无效服务", "custom", "http://127.0.0.1:1/v1", "bad-model", List.of("bad-model"));
        var workingCandidate = new ModelProviderCatalog.ProviderPreset(
                "qwen", "通义千问（百炼）", "custom", baseUrl, "qwen-plus", List.of("qwen-plus", "qwen-turbo"));

        var detected = connection.autoDetectCandidates("sk-test-auto-key", List.of(badCandidate, workingCandidate));

        assertThat(detected.ok()).isTrue();
        assertThat(detected.provider()).isEqualTo("custom");
        assertThat(detected.providerId()).isEqualTo("qwen");
        assertThat(detected.providerName()).isEqualTo("通义千问（百炼）");
        assertThat(detected.baseUrl()).isEqualTo(baseUrl);
        assertThat(detected.recommendedModel()).isEqualTo("qwen-plus");
        assertThat(detected.models()).containsExactly("qwen-plus", "qwen-turbo", "text-embedding-v3");
        assertThat(detected.toString()).doesNotContain("sk-test-auto-key");
    }

    @Test
    void autoDetectsExplicitBaseUrlDirectly() {
        respond(200, "{\"data\":[{\"id\":\"custom-chat-v1\"}]}");
        var detected = connection.autoDetect("sk-custom-key", baseUrl);

        assertThat(detected.ok()).isTrue();
        assertThat(detected.provider()).isEqualTo("custom");
        assertThat(detected.baseUrl()).isEqualTo(baseUrl);
        assertThat(detected.recommendedModel()).isEqualTo("custom-chat-v1");
    }

    private SettingsUpdate input(String key, String model) {
        return new SettingsUpdate("custom", baseUrl, key, model);
    }

    private void respond(int status, String body) {
        reply.set(new FixtureResponse(status, body));
    }

    private record FixtureResponse(int status, String body) { }
    private record FixtureRequest(String path, String method, String authorization, String body) { }
}
