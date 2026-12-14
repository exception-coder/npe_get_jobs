package getjobs.infrastructure.ai.llm;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/** HTTP transport for diagnostics with an explicitly selected OpenAI-compatible endpoint. */
@Component
public class ModelEndpointClient {
    private static final int MAX_RESPONSE_BYTES = 1_048_576;
    private final ObjectMapper mapper;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4))
            .followRedirects(HttpClient.Redirect.NEVER).build();

    public ModelEndpointClient(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    public Reply getModels(String baseUrl, String apiKey) {
        return request(baseUrl + "/models", apiKey, null);
    }

    public Reply complete(String baseUrl, String apiKey, JsonNode payload) {
        return request(baseUrl + "/chat/completions", apiKey, payload);
    }

    private Reply request(String url, String apiKey, JsonNode payload) {
        try {
            var request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(12))
                    .header("Authorization", "Bearer " + apiKey).header("Accept", "application/json");
            if (payload != null) {
                request.header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofByteArray(mapper.writeValueAsBytes(payload)));
            }
            var body = new ByteArrayOutputStream();
            var pending = client.sendAsync(request.build(), HttpResponse.BodyHandlers.ofByteArrayConsumer(chunk ->
                    chunk.ifPresent(bytes -> {
                        if (bytes.length > MAX_RESPONSE_BYTES - body.size()) {
                            throw new IllegalStateException("Model response exceeded its size limit");
                        }
                        body.writeBytes(bytes);
                    })));
            try {
                var response = pending.get(12, TimeUnit.SECONDS);
                return new Reply(response.statusCode(), parseBody(body.toByteArray()));
            } catch (InterruptedException interrupted) {
                pending.cancel(true);
                Thread.currentThread().interrupt();
            } catch (TimeoutException timeout) {
                pending.cancel(true);
            }
            return new Reply(0, mapper.missingNode());
        } catch (ExecutionException | IOException | IllegalArgumentException failure) {
            return new Reply(0, mapper.missingNode());
        }
    }

    private JsonNode parseBody(byte[] body) {
        try {
            JsonNode json = mapper.readTree(body);
            return json == null ? mapper.missingNode() : json;
        } catch (IOException invalidJson) {
            return mapper.missingNode();
        }
    }

    public record Reply(int status, JsonNode body) {
        @Override
        public String toString() { return "Reply[status=" + status + "]"; }
    }
}
