# 前端

Vue 3 + Vue Router + Vuex + axios。开发服务把 `/api` 代理到 `http://127.0.0.1:8780`。

本目录只放页面和调用，不放计算公式。页面请求走 `src/api/`，路径不要自己加 `/api`。

## 目录

| 路径 | 作用 |
| --- | --- |
| `src/App.vue` | 侧栏、页头、`AgentDock`、登录分流、`ConfirmDialog` |
| `src/router/index.js` | 路由和权限守卫。路径必须和 `utils/nav.js` 一致 |
| `src/utils/nav.js` | 左侧菜单 |
| `src/utils/auth.js` | 本机会话，键名 `app-auth-v1` |
| `src/utils/agentCatalog.js` | 对话能填的当前页表单 |
| `src/store/index.js` | `GET /bootstrap` 灌进的辖区、机构、版本 |
| `src/composables/useContext.js` | 页面读 `session` |
| `src/composables/useAgentForm.js` | 当前页表单登记给对话 |
| `src/composables/usePick.js` | 列表勾选 |
| `src/api/` | `request.js`、`sample.js`、`admin.js`、`agent.js`、`bootstrap.js`、`credit.js`。信贷入参返回见仓库 `server/API.md` |
| `src/view/DashboardView.vue` | 工作台 `/` |
| `src/view/credit/` | 审计客户、项目概览/任务、配置总览、公共配置库、产品配置、任务工作台（`TaskStepView.vue` 清单、`DebtWorkbench.vue` 单笔）、兼容画像 `DebtPortraitView.vue`、知识 |
| `src/view/sample/` | 示例页。新页面照 `ItemsView.vue` |
| `src/view/system/` | 登录、治理与留痕、用户、角色、权限、日志、大模型、Token、字典 |
| `src/components/AsyncView.vue` | 加载壳，属性只有 `load` |
| `src/components/ConfirmDialog.vue` | 计算确认 |
| `src/components/Drawer.vue` | 侧栏抽屉 |
| `src/components/ConfigBar.vue` | 公共配置库与信贷产品配置共用的项目版本状态条 |

菜单按 v7.5 三套上下文：全局（工作台 / 审计客户管理 / 审计项目管理 / 审计黄金知识库 / 系统管理）、项目壳（项目概览 / 审计任务 / 配置总览 / 公共配置库 / 信贷产品配置）、任务壳（任务概览 / 借据审阅 / 审计资料库 / 审计成果 / 任务管理）。全局队列「进入审阅」走 `/tasks/:taskId/debts` 兼容画像；任务「进入工作台」走 `/tasks/:taskId/w5`。公共配置库默认进入审计信息项。`/sample` 与无 taskId 的 `/tasks` 仍是示例页，不进全局侧栏。

样式只按 v7.5：`v75.css`。侧栏德勤黑底 `#111`，选中项品牌绿 `#86BC25` 白字。内容区主按钮同样绿底白字；链接和浅底选中用深绿字 `#4E7300` / 浅绿底 `#F1F8E4`。不要再用海军蓝或归档原型的 `tokens.css` / `proto-*.css`。

新页面：`AsyncView`、`hs-card`、`hs-table`。不要在 `.vue` 里写 `axios` / `fetch`。
