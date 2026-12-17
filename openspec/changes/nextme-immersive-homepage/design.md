## Context & Coordinates

- 入口路由：`frontend/src/router/index.ts`（原 `/` 重定向至 `/workspace`）。
- 应用外壳：`frontend/src/App.vue` 与 `frontend/src/app/AppShell.vue`（原固定包含左侧 `224px` 侧边栏与顶栏）。
- 现有后端招聘接口：`frontend/src/shared/api/recruitment.ts`（`interpretRecruitmentGoal`、`confirmRecruitmentGoal`、`startWorkflow`、`loadWorkflow`、`startAutoDelivery`、`loadAutoDelivery`、`stopAutoDelivery`）。

## Architecture Decisions

1. **统一全屏沉浸式单空间架构**
   - 路由 `/` 渲染全屏沉浸式 `CareerWorkspace.vue`，其余路径（含历史 `/workspace` 书签）统一重定向至 `/`；`App.vue` 直接渲染 `<router-view />`，不再保留 `AppShell` 左侧侧边栏。
   - 彻底移除遗留的 `frontend/src/app/`、`frontend/src/features/`、`frontend/src/modules/`、`frontend/src/entities/`、`frontend/src/api/http.ts` 与 `frontend/src/views/NotFound.vue`。
   - NextMe AI 顶部右上角提供引擎模式切换（演示事件流 / 真实后端引擎）、通知抽屉与用户菜单，所有次级能力（模型服务配置 `ModelSettingsPanel.vue`、简历微调、岗位详情、投递记录）均统一在液态玻璃侧边抽屉内完成。

2. **WebGL 视觉层 + DOM 交互层混合方案**
   - `frontend/src/effects/spatialEngine.ts` + `SpatialStageCanvas.vue`：使用 Three.js 与自定义 GLSL Shader 绘制银白空间氛围光环、流动翡翠绿粒子能量束、爆发光波与投递光束；自动检测设备并发能力与 `prefers-reduced-motion` 调整像素比和粒子密度；WebGL 不可用时优雅回退至纯 CSS 氛围光效。
   - `frontend/src/components/career/ResumeChamber.vue`：在胶囊舱内嵌入独立 Three.js 3D 圆柱玻璃舱（金属银顶底盖、半透明圆柱玻璃、内环翡翠光晕、悬浮旋转 3D 简历页与激光扫描面），上方叠加语义化 DOM 交互区（拖拽/点击上传简历、无简历极速输入目标岗位+工作年限、一键体验示例简历）。
   - 所有岗位选择、简历查看/微调、授权确认、暂停/恢复和记录抽屉均使用原生语义化 HTML + CSS Glassmorphism 实现，支持完整键盘导航与 `focus-visible`。

3. **状态机与事件协议**
   - `frontend/src/api/careerStream.ts` 定义统一事件类型 `CareerStreamEvent`（`resume.parsing`、`resume.optimizing`、`resume.completed`、`career.recommended`、`platform.connected`、`job.discovered`、`job.matched`、`job.applying`、`job.applied`、`job.replied`、`task.paused`、`task.completed`、`task.failed`），提供 `MockCareerStreamClient`（用于无后端环境完整视觉闭环，显式标记 `isDemo: true`）与 `LiveCareerStreamClient`（桥接现有 `/api/recruitment/*` 接口）。
   - `frontend/src/stores/careerWorkspace.ts`（Pinia）作为唯一状态源，根据事件推进阶段（`idle` → `parsing` → `optimizing` → `ready` → `delivering` → `paused` / `completed` / `failed`），确保任何进度百分比、平台状态和统计数字只由事件更新。

## Verification & Rollback Strategy

- **验证**：`npm run build` / `vue-tsc` 编译检查 + 真实浏览器（桌面 1440×900、1920×1080、1280×600 与移动 390×844）全流程交互验证（上传/极速启动 → 解析动画 → 推荐切换 → 授权启动 → 投递运行态 → 暂停/恢复 → 记录抽屉 → 异常恢复）。
- **回滚**：恢复 `frontend/src/router/index.ts` 将 `/` 重定向回 `/workspace` 即可零风险回退至旧首页，无需改动后端数据库或接口契约。
