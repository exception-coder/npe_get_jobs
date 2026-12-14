## Why

填写自定义兼容服务时需要手工查模型 ID，配置问题通常等到解析求职意向后才发现。

## What Changes

- 填好自定义服务地址和 API Key 后，自动从当前服务读取模型 ID，并保留手填入口。
- 在保存前可测试当前模型的 Chat Completions 和 JSON 输出，显示地址、鉴权、模型和服务限制等结果。
- 测试只发送固定短消息。读取列表和测试均不保存表单，不切换当前模型。

## Capabilities

### New Capabilities

- `model-connection-verification`: 用当前表单检查模型列表和模型连接。

### Modified Capabilities

无。

## Impact

影响模型设置页面、招聘模型设置接口和 OpenAI 兼容 HTTP 诊断。现有模型活动配置、求职意向、简历和岗位数据保持原样。依据为工作台体验记录、现有模型设置服务和兼容服务接口。
