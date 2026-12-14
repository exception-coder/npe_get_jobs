package getjobs.modules.recruitment.infrastructure.ai;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import getjobs.modules.recruitment.domain.RecruitmentIntentCard;
import getjobs.modules.recruitment.domain.IntentMatchResult;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/** Strict boundary for persisted and model-generated intent JSON. */
@Component
public class RecruitmentIntentCodec implements getjobs.modules.recruitment.spi.RecruitmentIntentSerialization {
    private static final int MAX_SUGGESTIONS = 6;
    private final ObjectMapper mapper;

    public RecruitmentIntentCodec(ObjectMapper mapper) {
        this.mapper = mapper.copy().enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
    }

    @Override
    public RecruitmentIntentCard read(String json) {
        RecruitmentIntentCard card = decode(json, RecruitmentIntentCard.class);
        card.validate();
        return card;
    }

    /** Optional model suggestions are kept beside the draft and cannot interrupt valid intent parsing. */
    public ProposedIntent readProposedIntent(String json) {
        ObjectNode value = decode(json, ObjectNode.class);
        if (value == null) {
            throw new IllegalArgumentException("模型返回了空意向");
        }
        JsonNode candidates = value.remove("positionSuggestions");
        RecruitmentIntentCard card = read(value.toString());
        if (candidates == null || !candidates.isArray()) {
            return new ProposedIntent(card, List.of());
        }
        Set<String> names = card.targetPositions().stream().map(position -> nameKey(position.name()))
                .collect(Collectors.toSet());
        var suggestions = new ArrayList<PositionSuggestion>();
        for (JsonNode candidate : candidates) {
            PositionSuggestion suggestion = readSuggestion(candidate);
            if (suggestion != null && names.add(nameKey(suggestion.name()))) {
                suggestions.add(suggestion);
                if (suggestions.size() == MAX_SUGGESTIONS) {
                    break;
                }
            }
        }
        return new ProposedIntent(card, List.copyOf(suggestions));
    }

    private PositionSuggestion readSuggestion(JsonNode candidate) {
        if (!candidate.isObject()) {
            return null;
        }
        try {
            var value = mapper.treeToValue(candidate, PositionSuggestion.class);
            if (!validText(value.name(), 80) || !validText(value.reason(), 160)
                    || !("synonym".equals(value.relation()) || "adjacent".equals(value.relation()))
                    || value.searchTerms() == null || value.searchTerms().isEmpty() || value.searchTerms().size() > 3
                    || value.searchTerms().stream().anyMatch(term -> !validText(term, 40))) {
                return null;
            }
            return new PositionSuggestion(value.name().trim(), value.relation(), value.reason().trim(),
                    value.searchTerms().stream().map(String::trim).distinct().toList());
        } catch (JsonProcessingException invalidSuggestion) {
            return null;
        }
    }

    private boolean validText(String value, int maxLength) {
        return value != null && !value.isBlank() && value.trim().length() <= maxLength;
    }

    private String nameKey(String name) {
        return name.toLowerCase(Locale.ROOT).replaceAll("\\s+", "");
    }

    public record PositionSuggestion(String name, String relation, String reason, List<String> searchTerms) { }

    public record ProposedIntent(RecruitmentIntentCard card, List<PositionSuggestion> suggestions) { }

    @Override
    public IntentMatchResult readMatch(String json) {
        return decode(json, IntentMatchResult.class);
    }

    public <T> T decode(String json, Class<T> type) {
        if (json == null || json.isBlank() || json.length() > 100000) {
            throw new IllegalArgumentException("模型返回内容为空或过长");
        }
        try {
            return mapper.readValue(json, type);
        } catch (JsonProcessingException exception) {
            throw new IllegalArgumentException("结构化内容格式无效", exception);
        }
    }

    @Override
    public String write(Object value) {
        try {
            return mapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new IllegalArgumentException("无法序列化意向内容", exception);
        }
    }

    @Override
    public String fingerprint(Object value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(write(value).getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("无法计算内容版本", exception);
        }
    }
}
