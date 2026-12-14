package getjobs.modules.resume.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import getjobs.infrastructure.ai.llm.LlmClient;
import getjobs.infrastructure.ai.llm.LlmMessage;
import getjobs.infrastructure.ai.llm.LlmResponseException;
import getjobs.modules.recruitment.application.DeepseekSettingsService;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ResumePdfImportServiceTest {
    private final DeepseekSettingsService settings = mock(DeepseekSettingsService.class);
    private final LlmClient model = mock(LlmClient.class);
    private final ResumePdfImportService importer = new ResumePdfImportService(
            new ResumePdfTextReader(), settings, model, new ObjectMapper());

    @Test
    void readsPdfAndKeepsOnlySupportedEvidenceInAnUnsavedDraft() throws IOException {
        configure(true);
        when(model.chatJson(anyList())).thenAnswer(call -> {
            List<LlmMessage> messages = call.getArgument(0);
            assertThat(messages.get(1).content()).contains("Alice Example", "Example Corp", "Java");
            return """
                    {"personalInfo":{"name":"Alice Example","email":"alice@example.test","title":"Chief Architect",
                    "coreSkills":["Java","Kubernetes","Java"]},"workExperiences":[
                    {"company":"Example Corp","role":"Developer","period":"2020-2024","summary":"Automated reports",
                    "highlights":["Automated reports","Doubled revenue"]}]}
                    """;
        });
        var draft = importer.parse(pdf("Alice Example | alice@example.test | Java",
                "Example Corp Developer 2020-2024", "Automated reports"));
        assertThat(draft.getId()).isNull();
        assertThat(draft.getPersonalInfo().getName()).isEqualTo("Alice Example");
        assertThat(draft.getPersonalInfo().getEmail()).isEqualTo("alice@example.test");
        assertThat(draft.getPersonalInfo().getTitle()).isEmpty();
        assertThat(draft.getPersonalInfo().getCoreSkills()).containsExactly("Java");
        assertThat(draft.getWorkExperiences()).singleElement().satisfies(work -> {
            assertThat(work.getCompany()).isEqualTo("Example Corp");
            assertThat(work.getPeriod()).isEqualTo("2020-2024");
            assertThat(work.getHighlights()).containsExactly("Automated reports");
        });
    }

    @Test
    void splitsTruncatedOutputAndChecksMergedDraftAgainstSource() throws IOException {
        configure(true);
        when(model.chatJson(anyList())).thenThrow(new LlmResponseException.Truncated())
                .thenReturn("""
                        {"personalInfo":{"name":"Alice"},"workExperiences":[]}
                        """, """
                        {"projects":[{"name":"Ledger"}],"education":[{"school":"College","degree":"Invented"}]}
                        """);
        var draft = importer.parse(pdf("Alice Ledger College"));
        assertThat(draft.getPersonalInfo().getName()).isEqualTo("Alice");
        assertThat(draft.getProjects().getFirst().getName()).isEqualTo("Ledger");
        assertThat(draft.getEducation().getFirst().getDegree()).isEmpty();
    }

    @Test
    void importsProjectsAndEducationWithoutEmploymentAndRejectsInventedFields() throws IOException {
        configure(true);
        when(model.chatJson(anyList())).thenReturn("""
                {"projects":[{"name":"Ledger","role":"Developer","summary":"Report export",
                  "highlights":["Faster queries","Invented"]},{"name":"Imaginary"}],
                 "education":[{"school":"Example College","major":"Computing","degree":"PhD",
                  "period":"2018-2022"},{"school":"Unknown University"}]}
                """);
        var draft = importer.parse(pdf("Ledger Developer Report export Faster queries",
                "Example College Computing 2018-2022"));
        assertThat(draft.getProjects()).singleElement().satisfies(project -> {
            assertThat(project.getName()).isEqualTo("Ledger");
            assertThat(project.getHighlights()).containsExactly("Faster queries");
        });
        assertThat(draft.getEducation()).singleElement().satisfies(entry -> {
            assertThat(entry.getSchool()).isEqualTo("Example College");
            assertThat(entry.getDegree()).isEmpty();
            assertThat(entry.getPeriod()).isEqualTo("2018-2022");
        });
    }

    @Test
    void rejectsUnreadablePdfAndDoesNotCallAnUnconfiguredModel() throws IOException {
        assertThatThrownBy(() -> importer.parse("plain text".getBytes(StandardCharsets.UTF_8)))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("有效的 PDF");
        assertThatThrownBy(() -> importer.parse(pdf())).isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("没有可读取的文字");
        configure(false);
        assertThatThrownBy(() -> importer.parse(pdf("Alice Example"))).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("API Key");
        verifyNoInteractions(model);
    }

    @Test
    void rejectsInvalidModelOutputInsteadOfReturningAnEmptyResume() throws IOException {
        configure(true);
        when(model.chatJson(anyList())).thenReturn("not JSON", "{\"personalInfo\":{\"name\":\"Unknown\"}}");
        byte[] input = pdf("Alice Example");
        assertThatThrownBy(() -> importer.parse(input)).isInstanceOf(LlmResponseException.class)
                .hasMessageContaining("格式不匹配");
        assertThatThrownBy(() -> importer.parse(input)).isInstanceOf(LlmResponseException.class)
                .hasMessageContaining("未找到可从原文核对");
    }

    private void configure(boolean configured) {
        when(settings.status()).thenReturn(new DeepseekSettingsService.Status(configured, "model-fixture", List.of(),
                "custom", "https://example.test/v1", "custom"));
    }

    private byte[] pdf(String... lines) throws IOException {
        try (var document = new PDDocument(); var bytes = new ByteArrayOutputStream()) {
            var page = new PDPage();
            document.addPage(page);
            try (var stream = new PDPageContentStream(document, page)) {
                stream.beginText();
                stream.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                stream.setLeading(16);
                stream.newLineAtOffset(36, 750);
                for (String line : lines) {
                    stream.showText(line);
                    stream.newLine();
                }
                stream.endText();
            }
            document.save(bytes);
            return bytes.toByteArray();
        }
    }
}
