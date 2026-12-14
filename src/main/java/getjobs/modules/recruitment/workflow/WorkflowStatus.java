package getjobs.modules.recruitment.workflow;

public enum WorkflowStatus {
    QUEUED,
    RUNNING,
    STOPPING,
    CANCELLED,
    AWAITING_CONFIRMATION,
    BLOCKED,
    COMPLETED,
    FAILED
}
