package getjobs.modules.recruitment.web;

import getjobs.modules.recruitment.application.DeepseekSettingsService;
import getjobs.modules.recruitment.application.ModelConnectionService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

class ModelDiagnosticsRequestTest {
    private final ModelConnectionService connection = mock(ModelConnectionService.class);
    private final DeepseekSettingsController controller = new DeepseekSettingsController(
            mock(DeepseekSettingsService.class), connection);
    private final DeepseekSettingsController.Update update = new DeepseekSettingsController.Update(
            "test-only", "example-model", "custom", "http://127.0.0.1:8010/v1");

    @Test
    void acceptsLocalWorkspaceRequests() {
        var request = new MockHttpServletRequest();
        request.setRemoteAddr("::1");
        request.setServerName("localhost");
        request.addHeader("Origin", "http://localhost:8081");

        controller.models(update, request);
        controller.testConnection(update, request);
        controller.autoDetect(new DeepseekSettingsController.AutoDetectRequest("sk-test", null), request);

        verify(connection).models(any());
        verify(connection).test(any());
        verify(connection).autoDetect("sk-test", null);
    }

    @Test
    void rejectsNonlocalClientHostOrOriginBeforeContactingProvider() {
        var remoteClient = new MockHttpServletRequest();
        remoteClient.setRemoteAddr("192.0.2.15");
        var remoteHost = new MockHttpServletRequest();
        remoteHost.setServerName("example.invalid");
        var remoteOrigin = new MockHttpServletRequest();
        remoteOrigin.addHeader("Origin", "https://example.invalid");

        for (var request : new MockHttpServletRequest[] { remoteClient, remoteHost, remoteOrigin }) {
            assertThatThrownBy(() -> controller.models(update, request)).isInstanceOfSatisfying(
                    ResponseStatusException.class, error -> org.assertj.core.api.Assertions.assertThat(error.getStatusCode())
                            .isEqualTo(HttpStatus.FORBIDDEN));
            assertThatThrownBy(() -> controller.testConnection(update, request)).isInstanceOf(ResponseStatusException.class);
            assertThatThrownBy(() -> controller.autoDetect(
                    new DeepseekSettingsController.AutoDetectRequest("sk-test", null), request))
                    .isInstanceOf(ResponseStatusException.class);
        }
        verifyNoInteractions(connection);
    }
}
