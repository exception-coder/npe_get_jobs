## Why

在内置浏览器登录后，工作台仍可能显示需要登录。工作台使用单独的招聘平台窗口，刷新时未查询已有窗口。再次打开已有窗口也没有可见说明。

## What Changes

- 进入工作台时查询当前平台已经打开的默认会话。
- 区分已有会话、已确认登录、待登录、无法确认和已识别的平台引导。
- 手动打开已有窗口时尝试激活标签，并提示如何切换到独立 Chrome。

## Capabilities

### New Capabilities

- `workspace-platform-login`: 查看并恢复工作台自己的招聘平台会话。

### Modified Capabilities

无。

## Impact

涉及工作台、Spring Boot 平台端点和招聘浏览器服务，继续使用原有独立 Chrome 会话。现场依据见本地体验记录中 BOSS 登录状态和打开窗口反馈。
