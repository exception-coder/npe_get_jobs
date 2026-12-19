package getjobs.modules.getjobs.web;

import getjobs.modules.getjobs.service.JobService;
import getjobs.infrastructure.persistence.entity.JobEntity;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 职位台账查询与状态更新控制器
 */
@RestController
@RequestMapping("/api/jobs")
@RequiredArgsConstructor
public class JobController {

    private final JobService jobService;

    @GetMapping
    public Page<JobEntity> list(
            @RequestParam(value = "platform", required = false) String platform,
            @RequestParam(value = "status", required = false) Integer status,
            @RequestParam(value = "keyword", required = false) String keyword,
            @RequestParam(value = "contactedOnly", defaultValue = "false") boolean contactedOnly,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "10") int size) {
        return jobService.search(platform, status, keyword, page, size, contactedOnly);
    }

    @PutMapping("/{id}/contacted")
    public Map<String, Boolean> updateContacted(
            @PathVariable Long id,
            @RequestBody Map<String, Boolean> body) {
        Boolean isContacted = body != null ? body.get("isContacted") : null;
        boolean success = jobService.updateContacted(id, isContacted);
        return Map.of("success", success);
    }
}
