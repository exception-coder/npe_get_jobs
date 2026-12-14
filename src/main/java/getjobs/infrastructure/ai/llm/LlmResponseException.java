package getjobs.infrastructure.ai.llm;

/** 模型请求或输出失败，仅携带可安全展示的分类提示。 */
public class LlmResponseException extends IllegalStateException {
    public static final class Truncated extends LlmResponseException {
        public Truncated() {
            super("模型输出达到 token 或上下文上限，未返回完整 JSON；请缩短需求后重试");
        }
    }

    public LlmResponseException(String message) {
        super(message);
    }

    public LlmResponseException(String message, Throwable cause) {
        super(message, cause);
    }
}
