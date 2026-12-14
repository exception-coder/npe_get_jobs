## Why

普通寻找缺少停止入口，进度查询报错后也可能一直显示「正在寻找」。用户需要结束本次搜索，并能继续使用工作台。

## What Changes

- 增加普通搜索的停止请求、停止中和已停止状态。
- 切回工作台或刷新后可查看当前平台仍在运行的搜索。
- 进度请求失败时恢复查询并持续显示可操作的停止入口。
- 保留已经入库的岗位和原有的投递确认。

## Capabilities

### New Capabilities

- `recruitment-search-cancellation`：停止搜索、恢复进度和保留已入库结果。

### Modified Capabilities

无。

## Impact

影响求职工作台、Java 搜索工作流及 Patchright 岗位发现动作。无需数据库迁移。
