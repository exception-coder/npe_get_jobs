# npe_get_jobs 项目开发指南

## 权威入口

- 项目规则与上下文路由：[`AGENTS.md`](AGENTS.md)
- 文档注册表：[`docs/INDEX.md`](docs/INDEX.md)
- 工程宪法与服务端结构规范（同步自中台基准）：[`docs/development/backend-constitution.md`](docs/development/backend-constitution.md)

## 技术栈概览

- **后端**：Java 21 + Spring Boot 3 + Spring Data JPA / SQLite + Spring AI + Patchright 浏览器自动化
- **前端**：Vue 3 + TypeScript + Pinia + Vite + Three.js / GSAP（统一 NextMe AI 沉浸式单空间架构）

## 核心硬约束摘要（完整正文见工程宪法）

- **分层边界**：Controller（`modules/*/web/`）仅做协议适配与参数绑定，禁止直调 `*Repository`、挂 `@Transactional` 或承载业务规则。
- **按需建包**：严格按业务能力分模块（`modules/{recruitment,getjobs}`），技术装配与持久化统一归 `infrastructure/`（含 `infrastructure/persistence/`），禁止预建空目录骨架。
- **最小充分**：默认 D1 最小充分实现；重构优先删除、简化与复用，保持既有 HTTP API 与数据库契约兼容。
- **验证与提交**：后端改动须通过 `mvn test-compile surefire:test`；遵循团队提交规范与本仓自动推送约定（见 `AGENTS.md`）。
