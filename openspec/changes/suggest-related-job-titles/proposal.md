## Why

意向解析会保留用户明确填写的职位和搜索词。用户希望看到市场上的同义职位和相近方向，尤其是输入 Java 全栈开发这类较宽的目标时。

## What Changes

- 模型在生成草稿时另给少量可选的相关岗位、理由和搜索词。
- 用户可勾选一个或多个候选，加入目标职位后继续编辑。

## Capabilities

### New Capabilities

- `intent-role-suggestions`: 在确认意向前浏览和采纳候选岗位。

### Modified Capabilities

无。

## Impact

影响意向解析提示词、草稿与确认卡。依据见本地体验记录中的候选岗位建议，以及现有 `RecruitmentIntentCard` 的职位和搜索词约定。
