## Tasks

- [x] 1. 安装前端依赖（`three`、`@types/three`、`gsap` 及现有基础依赖）并验证 Vite 启动环境。
- [x] 2. 实现统一 SSE 事件协议层 `frontend/src/api/careerStream.ts`（支持 Mock SSE 事件流与真实后端桥接）及 Pinia 状态库 `frontend/src/stores/careerWorkspace.ts`。
- [x] 3. 实现 WebGL 空间视觉引擎 `frontend/src/effects/spatialEngine.ts`、`frontend/src/effects/SpatialStageCanvas.vue` 及 3D 圆柱简历解析舱 `frontend/src/components/career/ResumeChamber.vue`。
- [x] 4. 实现业务交互组件：`ResumePreview.vue`、`CareerRecommendations.vue`、`PlatformOrbit.vue`、`ApplicationScene.vue`、`ApplicationStats.vue`、`WorkflowTrack.vue`、`CareerWorkspace.vue`。
- [x] 5. 更新 `frontend/src/router/index.ts`、`frontend/src/App.vue`、`frontend/index.html`，将 `/` 接入全屏沉浸首页，保留 `/workspace` 经典工作台入口。
- [x] 6. 执行前端类型检查与生产构建，在真实浏览器中验证桌面端（1440×900、1280×600）和移动端（390×844）的视觉与全流程交互，并核对参考图一致性。
