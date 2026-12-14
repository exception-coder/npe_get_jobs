package getjobs.modules.recruitment.application;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import getjobs.infrastructure.ai.llm.ModelEndpointClient;
import getjobs.infrastructure.ai.llm.ModelEndpointClient.Reply;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Service
public class ModelConnectionService {
    private final DeepseekSettingsService settings;
    private final ModelEndpointClient client;
    private final ObjectMapper mapper;

    public ModelConnectionService(DeepseekSettingsService settings, ModelEndpointClient client, ObjectMapper mapper) {
        this.settings = settings;
        this.client = client;
        this.mapper = mapper;
    }

    public Diagnosis models(DeepseekSettingsService.SettingsUpdate input) {
        var target = settings.resolveProbeTarget(input);
        Reply reply = client.getModels(target.baseUrl(), target.apiKey());
        Diagnosis failure = diagnoseFailure(reply, true);
        if (failure != null) {
            return failure;
        }
        var models = new ArrayList<String>();
        JsonNode data = reply.body().path("data");
        if (data.isArray()) {
            for (JsonNode item : data) {
                String id = item.path("id").asText(null);
                if (DeepseekSettingsService.isValidModel(id) && !id.equals(target.apiKey())) {
                    models.add(id);
                }
            }
        }
        if (models.isEmpty()) {
            return message("baseUrl", "服务没有返回可选的模型 ID，可以手工填写后测试连接。");
        }
        return new Diagnosis(true, null, "已读取可选模型。", models.stream().distinct().sorted().toList());
    }

    public Diagnosis test(DeepseekSettingsService.SettingsUpdate input) {
        String model = input.model() == null ? "" : input.model().trim();
        if (!DeepseekSettingsService.isValidModel(model)) {
            return message("model", "请选择或填写有效的模型 ID。");
        }
        var target = settings.resolveProbeTarget(input);
        var payload = mapper.createObjectNode().put("model", model).put("max_tokens", 512);
        payload.putObject("response_format").put("type", "json_object");
        payload.putArray("messages").addObject().put("role", "user")
                .put("content", "Return only this JSON object: {\"ok\":true}");
        if ("api.deepseek.com".equals(URI.create(target.baseUrl()).getHost())) {
            payload.putObject("thinking").put("type", "disabled");
        }
        Reply reply = client.complete(target.baseUrl(), target.apiKey(), payload);
        Diagnosis failure = diagnoseFailure(reply, false);
        if (failure != null) {
            return failure;
        }
        JsonNode choice = reply.body().path("choices").path(0);
        if ("stop".equals(choice.path("finish_reason").asText())) {
            try {
                JsonNode result = mapper.reader().with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
                        .readTree(choice.path("message").path("content").asText());
                if (result != null && result.isObject()) {
                    return new Diagnosis(true, null, "连接成功，当前模型支持 JSON 输出。", List.of());
                }
            } catch (IOException invalidJson) {
                // A reachable endpoint can still return an unsupported response format.
            }
        }
        return message("model", "服务已响应，但当前模型未返回完整的 JSON 对象，请尝试其他模型。");
    }

    private Diagnosis diagnoseFailure(Reply reply, boolean listing) {
        int status = reply.status();
        if (status >= 200 && status < 300) {
            return null;
        }
        String code = reply.body().path("error").path("code").asText("").toLowerCase(Locale.ROOT);
        if (code.contains("quota") || code.contains("insufficient_balance") || status == 402) {
            return message("service", "服务额度不足，请检查余额或订阅用量。");
        }
        if (code.contains("model_not_found") || code.contains("model_not_supported") || code.contains("unpurchased")) {
            return message("model", "当前服务或账号无法使用该模型，请核对模型 ID 和订阅权限。");
        }
        return switch (status) {
            case 0 -> message("baseUrl", "无法连接服务，请检查 Base URL、网络或证书。");
            case 401, 403 -> message("apiKey", "服务拒绝了 API Key，请核对密钥、接入地址和权限。");
            case 404, 405, 501 -> listing
                    ? message("baseUrl", "该地址没有提供模型列表，请核对 Base URL，或手工填写模型 ID。")
                    : message("model", "找不到模型或接口，请核对模型 ID 和 Base URL。");
            case 400, 422 -> listing
                    ? message("baseUrl", "服务无法读取模型列表，可手工填写模型 ID 后测试连接。")
                    : message("model", "服务拒绝了 JSON 测试请求，请核对模型是否支持 Chat Completions 和 JSON 输出。");
            case 429 -> message("service", "模型服务请求过于频繁，请稍后重试。");
            default -> status >= 300 && status < 400
                    ? message("baseUrl", "服务地址要求重定向，请直接填写最终的 Base URL。")
                    : message("service", "模型服务暂时无法完成请求，请稍后重试。");
        };
    }

    private Diagnosis message(String field, String message) {
        return new Diagnosis(false, field, message, List.of());
    }

    public record Diagnosis(boolean ok, String field, String message, List<String> models) { }
}
