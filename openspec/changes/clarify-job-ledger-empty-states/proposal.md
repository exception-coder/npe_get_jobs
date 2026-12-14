## Why

岗位库显示 0 条时，用户不知道应该先去寻找、等待采集，还是清除筛选。普通寻找失败还可能显示投递错误标题。

## What Changes

- 岗位库在没有数据时说明下一步，显示当前可知的寻找状态或已应用的筛选。
- 使用搜索的状态和阶段区分寻找失败、完成但未找到及沟通失败。
- 可以从本次寻找结果直接打开岗位库。

## Capabilities

### New Capabilities

- `job-ledger-guidance`: 根据已有岗位记录、筛选和本次寻找状态给出下一步。

### Modified Capabilities

无。

## Impact

影响 `JobLedgerPanel.vue`、`RecruitmentRunPage.vue` 和浏览器测试。已有岗位采集、记录和流程契约继续使用。依据为本地体验记录中的岗位库问题及现有流程状态。
