package getjobs.modules.resume.web;

import getjobs.modules.resume.service.CareerAdviceService;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/resume")
public class CareerAdviceController {
    private final CareerAdviceService service;

    public CareerAdviceController(CareerAdviceService service) {
        this.service = service;
    }

    public record Request(String summary, boolean explore) {}

    public record PolishRequest(CareerAdviceService.Passage field, String text) {}

    @PostMapping(value = "/polish", consumes = "application/json")
    public ResponseEntity<?> polish(@RequestBody PolishRequest request,
            @RequestHeader(value = "X-Career-Advice", required = false) String action) {
        if (!"review".equals(action) || request.field() == null || request.text() == null
                || request.text().isBlank() || request.text().length() > 2000) {
            return ResponseEntity.badRequest().build();
        }
        try {
            String suggestion = service.polish(request.field(), request.text());
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("suggestion", suggestion));
        } catch (RuntimeException failure) {
            return ResponseEntity.status(503).build();
        }
    }

    @PostMapping(value = "/profile-suggestions", consumes = "application/json")
    public ResponseEntity<?> profile(@RequestBody Request request,
            @RequestHeader(value = "X-Career-Advice", required = false) String action) {
        if (!"review".equals(action) || request.summary() == null || request.summary().isBlank()
                || request.summary().length() > 8000) {
            return ResponseEntity.badRequest().build();
        }
        try {
            String result = service.profileSuggestions(request.summary());
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("advice", result));
        } catch (RuntimeException failure) {
            return ResponseEntity.status(503).body(Map.of("message", "模型暂时不可用，请检查配置或稍后重试。"));
        }
    }

    @PostMapping(value = "/career-advice", consumes = "application/json")
    public ResponseEntity<?> advice(@RequestBody Request request,
            @RequestHeader(value = "X-Career-Advice", required = false) String action) {
        if (!"review".equals(action) || request.summary() == null || request.summary().isBlank()
                || request.summary().length() > 4000) {
            return ResponseEntity.badRequest().body(Map.of("message", "请检查分析内容，最多 4000 字。"));
        }
        try {
            String result = request.explore() ? service.explore(request.summary()) : service.advise(request.summary());
            if (result == null || result.isBlank()) throw new IllegalStateException();
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("advice", result));
        } catch (RuntimeException failure) {
            return ResponseEntity.status(503).body(Map.of("message", "暂时无法生成建议，请检查模型配置或稍后重试。"));
        }
    }
}
