package getjobs.modules.recruitment.web;

import getjobs.modules.recruitment.application.DeepseekSettingsService;
import getjobs.modules.recruitment.application.ModelConnectionService;
import getjobs.modules.recruitment.domain.ModelProviderCatalog;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.server.ResponseStatusException;

import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Dedicated local model settings API; read responses never include credentials. */
@RestController
@RequestMapping("/api/recruitment/model-settings")
public class DeepseekSettingsController {
    private static final Set<String> LOCAL_HOSTS = Set.of("localhost", "127.0.0.1", "[::1]", "::1");
    private final DeepseekSettingsService settings;
    private final ModelConnectionService connection;

    public DeepseekSettingsController(DeepseekSettingsService settings, ModelConnectionService connection) {
        this.settings = settings;
        this.connection = connection;
    }

    @GetMapping
    public DeepseekSettingsService.Status get(@RequestParam(required = false) String provider) {
        return settings.status(provider);
    }

    @PutMapping
    public DeepseekSettingsService.Status save(@RequestBody Update request) {
        return settings.save(request.settingsUpdate());
    }

    @GetMapping("/providers")
    public List<ModelProviderCatalog.ProviderPreset> providers() {
        return ModelProviderCatalog.presets();
    }

    @PostMapping("/auto-detect")
    public ModelConnectionService.AutoDetectResult autoDetect(
            @RequestBody AutoDetectRequest body, HttpServletRequest request) {
        requireLocalRequest(request);
        return connection.autoDetect(body == null ? null : body.apiKey(), body == null ? null : body.baseUrl());
    }

    @PostMapping("/models")
    public ModelConnectionService.Diagnosis models(@RequestBody Update update, HttpServletRequest request) {
        requireLocalRequest(request);
        return connection.models(update.settingsUpdate());
    }

    @PostMapping("/test-connection")
    public ModelConnectionService.Diagnosis testConnection(@RequestBody Update update, HttpServletRequest request) {
        requireLocalRequest(request);
        return connection.test(update.settingsUpdate());
    }

    private static void requireLocalRequest(HttpServletRequest request) {
        if (isLoopback(request.getRemoteAddr()) && isLocalHost(request.getServerName())
                && isLocalOrigin(request.getHeader("Origin"))) {
            return;
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "请从本机工作台使用模型诊断");
    }

    private static boolean isLoopback(String address) {
        if (address == null || !address.matches("[0-9a-fA-F:.]+")) {
            return false;
        }
        try {
            return InetAddress.getByName(address).isLoopbackAddress();
        } catch (UnknownHostException invalidAddress) {
            return false;
        }
    }

    private static boolean isLocalOrigin(String origin) {
        if (origin == null) {
            return true;
        }
        try {
            URI uri = URI.create(origin);
            return ("http".equals(uri.getScheme()) || "https".equals(uri.getScheme())) && isLocalHost(uri.getHost());
        } catch (IllegalArgumentException invalidOrigin) {
            return false;
        }
    }

    private static boolean isLocalHost(String host) {
        return host != null && LOCAL_HOSTS.contains(host.toLowerCase(Locale.ROOT));
    }

    /** Key is write-only; empty means retain, model is the exact provider model ID. */
    public record Update(String apiKey, String model, String provider, String baseUrl) {
        private DeepseekSettingsService.SettingsUpdate settingsUpdate() {
            return new DeepseekSettingsService.SettingsUpdate(provider, baseUrl, apiKey, model);
        }

        @Override
        public String toString() {
            return "Update[credentials=REDACTED]";
        }
    }

    public record AutoDetectRequest(String apiKey, String baseUrl) {
        @Override
        public String toString() {
            return "AutoDetectRequest[credentials=REDACTED]";
        }
    }
}
