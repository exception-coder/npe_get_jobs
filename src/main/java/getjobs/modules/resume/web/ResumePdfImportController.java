package getjobs.modules.resume.web;

import getjobs.infrastructure.ai.llm.LlmResponseException;
import getjobs.modules.resume.service.ResumePdfImportService;
import getjobs.modules.resume.service.ResumePdfTextReader;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;

@RestController
@RequestMapping("/api/resume/import")
public class ResumePdfImportController {
    private final ResumePdfImportService importer;

    public ResumePdfImportController(ResumePdfImportService importer) {
        this.importer = importer;
    }

    @PostMapping(value = "/pdf", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> parse(@RequestParam("file") MultipartFile file,
                                   @RequestHeader(value = "X-Resume-Import", required = false) String action) {
        if (!"review".equals(action)) {
            return error(HttpStatus.BAD_REQUEST, "请在「我的简历」发起解析。");
        }
        if (file.getSize() > ResumePdfTextReader.MAX_FILE_BYTES) {
            return error(HttpStatus.PAYLOAD_TOO_LARGE, "PDF 不能超过 5 MB。");
        }
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .body(importer.parse(file.getBytes()));
        } catch (IllegalArgumentException exception) {
            return error(HttpStatus.BAD_REQUEST, exception.getMessage());
        } catch (LlmResponseException exception) {
            return error(HttpStatus.BAD_GATEWAY, exception.getMessage());
        } catch (IllegalStateException exception) {
            return error(HttpStatus.CONFLICT, exception.getMessage());
        } catch (IOException exception) {
            return error(HttpStatus.BAD_REQUEST, "读取上传文件失败，请重新选择 PDF。");
        }
    }

    private ResponseEntity<Map<String, String>> error(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(Map.of("message", message));
    }
}
