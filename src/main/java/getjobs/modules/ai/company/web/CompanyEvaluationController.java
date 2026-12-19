package getjobs.modules.ai.company.web;

import getjobs.infrastructure.ai.enums.AiPlatform;
import getjobs.modules.ai.company.dto.CompanyEvaluationDeleteResponse;
import getjobs.modules.ai.company.dto.CompanyEvaluationEvaluateResponse;
import getjobs.modules.ai.company.dto.CompanyEvaluationPageResponse;
import getjobs.modules.ai.company.dto.CompanyEvaluationRequest;
import getjobs.modules.ai.company.service.CompanyEvaluationAiService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.util.CollectionUtils;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * 公司质量评估 API
 */
@RestController
@RequestMapping("/api/ai/company")
@RequiredArgsConstructor
public class CompanyEvaluationController {

    private final CompanyEvaluationAiService companyEvaluationAiService;

    @PostMapping("/evaluate")
    public ResponseEntity<CompanyEvaluationEvaluateResponse> evaluate(@RequestBody CompanyEvaluationRequest request) {
        String name = request != null ? request.getCompanyName() : null;
        String trimmed = name != null ? name.trim() : "";
        if (!StringUtils.hasText(trimmed)) {
            return ResponseEntity.badRequest().build();
        }
        String model = request != null && StringUtils.hasText(request.getModel()) ? request.getModel().trim() : null;
        AiPlatform platform = parsePlatform(request != null ? request.getPlatform() : null);
        CompanyEvaluationEvaluateResponse response = companyEvaluationAiService.evaluate(
                trimmed,
                "company-evaluation-v1",
                model,
                platform
        );
        return ResponseEntity.ok(response);
    }

    @DeleteMapping("/records")
    public ResponseEntity<CompanyEvaluationDeleteResponse> deleteByIds(
            @RequestParam(value = "ids", required = false) List<Long> ids) {
        if (CollectionUtils.isEmpty(ids)) {
            return ResponseEntity.badRequest().build();
        }
        int deleted = companyEvaluationAiService.deleteByIds(ids);
        return ResponseEntity.ok(new CompanyEvaluationDeleteResponse(deleted));
    }

    @DeleteMapping("/records/all")
    public ResponseEntity<CompanyEvaluationDeleteResponse> deleteAll() {
        int deleted = companyEvaluationAiService.deleteAll();
        return ResponseEntity.ok(new CompanyEvaluationDeleteResponse(deleted));
    }

    @GetMapping("/list")
    public ResponseEntity<CompanyEvaluationPageResponse> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(companyEvaluationAiService.listRecords(page, size));
    }

    @GetMapping("/extra-rules")
    public Map<String, List<String>> getExtraRules() {
        return companyEvaluationAiService.getExtraRules();
    }

    @PostMapping("/extra-rules")
    public Map<String, Object> saveExtraRules(@RequestBody Map<String, List<String>> body) {
        List<String> deductions = body != null ? body.getOrDefault("deductions", List.of()) : List.of();
        List<String> bonuses = body != null ? body.getOrDefault("bonuses", List.of()) : List.of();
        companyEvaluationAiService.saveExtraRules(deductions, bonuses);
        return Map.of("success", true);
    }

    private static AiPlatform parsePlatform(String platform) {
        if (!StringUtils.hasText(platform)) {
            return null;
        }
        try {
            return AiPlatform.valueOf(platform.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
