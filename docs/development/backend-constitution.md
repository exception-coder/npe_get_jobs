# npe_get_jobs 工程宪法与服务端结构规范

> 同步自中台基准 `yoooni-platform-suite`（AI-SOP 工程宪法、`layers-and-packages.md`、`java-and-spring.md`、`api-contracts.md`、`platform-development-constitution.md`），按本仓库技术栈（Spring Boot 3 + JPA/SQLite + Vue 3 单体应用）裁剪落位。本文为本仓后端工程约束的唯一权威正文，`AGENTS.md` 与 `CLAUDE.md` 仅做路由引用。

## 一、AI-SOP 工程宪法

1. **目标优先**：以真实业务目标和可验证结果确定范围，维护公开契约与业务不变量。
2. **最小充分（D1 默认）**：默认采用满足当前需求的最小可靠实现，只有已证实的扩展或治理需求才增加复杂度；禁止为假设的未来需求预建空层或抽象。
3. **尊重边界**：自主完成授权内的工作；鉴权与权限逻辑、密钥与凭据、数据迁移、破坏性变更须先取得人审授权；精简不得削弱安全、数据完整性或既定门禁。
4. **证据驱动**：变更前核对实际调用方、数据流与保留行为；变更后以编译、测试和实际运行证据验收，明确区分事实、推断与未验证项。
5. **风险匹配**：设计深度（D）、规格深度（L）与验证强度（V）独立判断，按风险执行定向验证并复用未变证据；不以告警清零、行数或层数机械验收。
6. **持续简化**：重构依次考虑**删除 → 简化 → 复用 → 替换 → 新增**；及时清理废弃骨架、无用转发层与重复数据载体。

## 二、服务端分层与包组织

本仓后端按业务能力模块化组织，核心复杂领域（如 `modules/recruitment`）采用 DDD-lite，普通业务模块采用标准 Spring Boot MVC，禁止预建空目录骨架。

### 权威目录结构

```text
src/main/java/getjobs/
├── GetJobsApplication.java            # 启动入口
├── bootstrap/                         # 应用启动初始化（如目录与运行环境引导）
├── common/                            # 跨模块稳定共享 DTO 与枚举（无业务归属）
│   ├── dto/
│   └── enums/
├── infrastructure/                    # 技术基础设施（不含业务决策）
│   ├── ai/                            # LLM 客户端、模型配置与提示词模板渲染
│   ├── config/                        # Spring WebMvc / Async 等运行时装配
│   ├── datasource/                    # 主数据源装配
│   └── webclient/                     # 外部 HTTP 客户端与代理配置
├── repository/                        # 持久化端口与 JPA 实体
│   └── entity/
└── modules/                           # 业务能力模块（按需创建子包，不建空层）
    ├── recruitment/                   # 招聘自动化核心领域（DDD-lite）
    │   ├── web/                       # HTTP 协议入口
    │   ├── application/               # 用例编排与事务边界
    │   ├── workflow/                  # 自动投递与工作流状态机
    │   ├── domain/                    # 领域模型、值对象与规则
    │   ├── spi/                       # 平台插件与能力端口
    │   ├── platform/                  # Boss / 51job / 智联 / 猎聘适配插件
    │   ├── browser/                   # Patchright 浏览器自动化端口与客户端
    │   └── infrastructure/ai/         # 意向解析与岗位匹配 AI 适配
    ├── ai/                            # AI 专项能力（company / job / job_skill）
    ├── resume/                        # 简历结构化管理
    └── getjobs/                       # 职位台账与公共配置能力（web / service）
```

### 分层职责与硬边界

| 层 | 包位置 | 职责 | 禁止 |
|---|---|---|---|
| **Web / Controller** | `modules/*/web/` | HTTP 协议适配、参数绑定与格式校验、调用本模块 Service、返回响应 | 承载业务规则、挂 `@Transactional`、直接注入或调用 `*Repository`、跨层拼装持久化逻辑 |
| **Application / Service** | `modules/*/application/`、`modules/*/service/`、`modules/*/workflow/` | 用例编排、本地事务边界、调用领域模型/仓储、协调异步任务 | 将外部网络调用放进本地数据库事务、在单一 Service 中混合无关业务域 |
| **Domain** | `modules/*/domain/`、`modules/*/spi/` | 核心业务规则、不变量、领域值对象与端口定义 | 依赖 HTTP/Servlet、框架 Web DTO 或具体基础设施客户端 |
| **Infrastructure / Repository** | `infrastructure/`、`repository/` | DB 持久化、LLM/HTTP 客户端、浏览器自动化、运行时装配 | 承载业务决策或跨领域编排 |

## 三、Java 编码与 Spring 装配底线

- **构造器注入**：Spring Bean 优先构造器注入（纯赋值优先 Lombok `@RequiredArgsConstructor`），避免字段 `@Autowired`。
- **事务与外部调用隔离**：本地数据库事务由 Service 管理，LLM 调用与外部 HTTP/浏览器自动化不得包裹在长事务内；捕获异常不得导致事务意外提交。
- **空值与类型安全**：可空包装类型避免自动拆箱；值比较使用 `Objects.equals`；业务枚举用枚举类型而非魔法字符串；禁止向外部接口静默吞掉关键异常。
- **并发与资源**：复用 Spring 受管执行器（`infrastructure/config/AsyncConfig`），禁止在请求链路中随手创建无界线程池；流、连接与浏览器上下文及时关闭。
- **契约与兼容**：优化内部结构时不得擅自破坏已发布 HTTP 路径、请求/响应字段语义、数据库表结构或配置项名称；新增或调整接口的请求/响应对象归所属模块 `dto/`，逐步收敛通用 `Map` 载体。

## 四、交付与治理终止原则

- **结构同步**：新增模块、移动包或调整分层边界时，同次交付更新本文与 `AGENTS.md` / `CLAUDE.md` 的结构索引。
- **交付验证**：以 `mvn test-compile surefire:test`（及受影响定向测试）作为后端确定性闭环；未执行或跳过的检查须如实披露。
- **停止整改**：目标与契约已验证、测试通过、范围内无阻断项时停止整改，不借整理之名扩大到无关存量重写。
