## Why

当前默认首页（`/` 重定向至 `/workspace`）采用侧边栏 + 表单配置式工作台结构，首次进入时需要理解模型配置、意向解析卡、自动投递表单与多标签视图，C 端上手门槛较高。

参考 NextMe AI 视觉方案，需要将默认首页升级为 AI 原生、沉浸式、动画驱动的 C 端单空间求职投递体验：用户只需上传简历（或仅输入目标岗位与工作年限），即可在同一银白翡翠绿液态玻璃空间内顺畅完成「简历吸收 → AI 重塑 → 推荐岗位选择 → 一键自动投递与实时进度查看」完整闭环。

## What Changes

- 将默认路由 `/` 设为独立全屏沉浸式首页 `CareerWorkspace.vue`（无侧边栏、无厚重导航），彻底移除原有 `/workspace` 经典工作台、`AppShell` 侧边栏外壳及相关遗留前端模块，所有未匹配路径统一重定向至 `/`，模型服务配置与投递记录直接收拢至 NextMe AI 液态玻璃侧边抽屉。
- 新增基于 Three.js + GLSL Shader + GSAP 的混合渲染空间：WebGL 承载空间曲面光效、3D 透明圆柱简历解析舱、粒子能量流与投递光束；DOM 液态玻璃层承载所有可交互的上传、极速启动、简历预览、推荐岗位卡片、平台轨道与实时统计。
- 建立事件驱动的状态管理（Pinia）与统一 SSE 事件协议（`resume.parsing` ~ `task.failed`），首版内置可暂停/恢复/重试的 Mock SSE 事件流（显式标注演示来源，不虚构真实投递结果），并预留直连现有 `/api/recruitment/*` 后端工作流的真实引擎切换入口。
- 新增投递运行态场景切换：启动投递后初始化模块平滑收缩淡出，同一空间内切换为 AI 自动寻岗投递运行视图（实时岗位卡片流、四项核心指标统计、暂停/恢复与详情抽屉）。
- 适配桌面端（1920×1080、1440×900、1280×600）与移动端（390×844）纵向沉浸布局，并自动根据设备性能与 `prefers-reduced-motion` 降级粒子与渲染精度。

## Capabilities

### New Capabilities

- `immersive-job-delivery-home`: NextMe AI 沉浸式 C 端求职投递首页、极速无简历启动、3D 简历解析舱、动态场景切换与事件驱动投递视图。

### Modified Capabilities

- 彻底移除前端遗留 `/workspace` 路由及 `AppShell` / `features/*` / `modules/*` / `entities/*` 旧工作台代码；所有旧路径统一重定向至 `/`，后端 API 保持兼容。

## Impact

- 前端依赖：新增 `three`、`@types/three`、`gsap`。
- 路由与外壳：`frontend/src/router/index.ts`、`frontend/src/App.vue`。
- 新增模块：`frontend/src/views/CareerWorkspace.vue`、`frontend/src/components/career/*`、`frontend/src/effects/*`、`frontend/src/stores/careerWorkspace.ts`、`frontend/src/api/careerStream.ts`。
