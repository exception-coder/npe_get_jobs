package getjobs.modules.resume.service;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

@Component
public class ResumePdfTextReader {
    public static final int MAX_FILE_BYTES = 5 * 1024 * 1024;
    private static final int MAX_PAGES = 12;
    private static final int MAX_TEXT_LENGTH = 24_000;
    private static final byte[] PDF_HEADER = "%PDF-".getBytes(StandardCharsets.US_ASCII);

    public String read(byte[] bytes) {
        if (bytes.length > MAX_FILE_BYTES) {
            throw new IllegalArgumentException("PDF 不能超过 5 MB。");
        }
        if (bytes.length < PDF_HEADER.length || !Arrays.equals(bytes, 0, PDF_HEADER.length,
                PDF_HEADER, 0, PDF_HEADER.length)) {
            throw new IllegalArgumentException("请选择有效的 PDF 文件。");
        }
        try (var document = Loader.loadPDF(bytes)) {
            if (document.isEncrypted()) {
                throw new IllegalArgumentException("请先解除 PDF 密码保护再上传。");
            }
            if (document.getNumberOfPages() > MAX_PAGES) {
                throw new IllegalArgumentException("PDF 最多支持 12 页。请保留简历正文后重试。");
            }
            var stripper = new PDFTextStripper();
            stripper.setSortByPosition(true);
            var writer = new BoundedTextWriter();
            stripper.writeText(document, writer);
            var text = writer.text.toString().strip();
            if (text.isBlank()) {
                throw new IllegalArgumentException("PDF 中没有可读取的文字。请上传能复制文字的版本。");
            }
            return text;
        } catch (InvalidPasswordException exception) {
            throw new IllegalArgumentException("请先解除 PDF 密码保护再上传。");
        } catch (TextLimitExceeded exception) {
            throw new IllegalArgumentException("简历正文太长。请缩短 PDF 后重试。");
        } catch (IOException exception) {
            throw new IllegalArgumentException("无法读取 PDF。请检查文件是否损坏。");
        }
    }

    private static class BoundedTextWriter extends Writer {
        private final StringBuilder text = new StringBuilder();

        @Override
        public void write(char[] chars, int offset, int length) throws IOException {
            if (length > MAX_TEXT_LENGTH - text.length()) {
                throw new TextLimitExceeded();
            }
            text.append(chars, offset, length);
        }

        @Override public void flush() { }
        @Override public void close() { }
    }

    private static class TextLimitExceeded extends IOException { }
}
