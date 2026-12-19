package getjobs.modules.getjobs.web;

import getjobs.modules.getjobs.service.CommonConfigService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;

/**
 * 公共配置控制器
 * 负责 HTTP 协议适配，具体配置合并与落库编排由 {@link CommonConfigService} 承担。
 */
@Slf4j
@RestController
@RequestMapping("/api/common/config")
@RequiredArgsConstructor
public class CommonConfigController {

    private final CommonConfigService commonConfigService;

    @PostMapping("/save")
    public ResponseEntity<Map<String, Object>> saveCommonConfig(@RequestBody Map<String, Object> configData) {
        if (configData == null || configData.isEmpty()) {
            Map<String, Object> response = new HashMap<>();
            response.put("success", false);
            response.put("message", "配置数据不能为空");
            return ResponseEntity.badRequest().body(response);
        }
        try {
            return ResponseEntity.ok(commonConfigService.saveCommonConfig(configData));
        } catch (Exception e) {
            log.error("保存公共配置失败", e);
            Map<String, Object> response = new HashMap<>();
            response.put("success", false);
            response.put("message", "保存配置失败: " + e.getMessage());
            return ResponseEntity.internalServerError().body(response);
        }
    }

    @GetMapping("/get")
    public ResponseEntity<Map<String, Object>> getCommonConfig() {
        try {
            return ResponseEntity.ok(commonConfigService.getCommonConfig());
        } catch (Exception e) {
            log.error("获取公共配置失败", e);
            Map<String, Object> response = new HashMap<>();
            response.put("success", false);
            response.put("message", "获取配置失败: " + e.getMessage());
            return ResponseEntity.internalServerError().body(response);
        }
    }
}
