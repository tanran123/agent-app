---
name: md-page-codegen
description: >-
  Turns a page-spec Markdown (审计项目配置页面及子页面详细说明, 页面详细说明, v7.5 分章) into MySQL tables, Koa dao/service/controller, frontend API, Vue pages, and menus. Use when the user pastes or @-mentions such an md and asks to 生成、对齐、落地、对应生成后端三层、库表、前端; or says 后面会有很多这种类似的 md.
---

# 页面说明 MD → 库表 + 后端三层 + 前端

本仓库的「三层」是 **Controller → Service → Dao**，按业务模块放在同一个文件夹里，不是 `md/架构(1).md` 的 Application / Domain / Repository。不要新建 `application/`、领域层、第二套 HTTP，也不要再写回已删除的 `server/src/dao/`、`service/`、`controller/` 三套平铺目录。

冲突时以仓库根 `AGENTS.md` 为准。计算只在 `agent/`，不要写进 Vue 或 Koa。

正文在 `skills/md-page-codegen/`。Cursor、Claude Code、Codex 各自 `skills/` 下是指向这里的链接，改文件只改这一份。

## 何时用

用户给出（或 `@`）类似这些文件，并要求按说明改代码：

- `md/V7.5-审计项目配置页面及子页面详细说明*.md`
- `md/信审智核_v7.5_Grok_Build_分章版/*.md`
- 以后同类的「某页面及子页面详细说明」

只改 MD、不改代码时不要走本技能。

## 开工前必读

按顺序打开，不要凭记忆补名字：

1. `AGENTS.md`、根 `README.md`、`CONTENT.md` 第 3 节
2. 用户点名的那份页面 MD（字段、按钮、空态以它为准）
3. 落点层的 `server/README.md` 或 `client/README.md`
4. `sql/001_schema.sql`（列名以下划线为准）
5. 已有路由：`server/src/<模块>/controller/<模块Pascal>Controller.js` 里的 `router.get` / `post` / `put` / `delete`
6. 页面样例：`client/src/view/sample/ItemsView.vue`；配置页样例看同目录已有 `Config*View.vue`
7. 样式：`client/src/assets/css/v75.css` 里已经出现的类

本轮没打开的文件当作不存在。缺名字就停下来列出打开过的文件和缺的名字。

## 落点（放哪里）

| 产物 | 路径 | 规则 |
| --- | --- | --- |
| 建表 | `sql/001_schema.sql` | 追加 `CREATE TABLE`，不要另开 schema 文件 |
| 演示数据 | `sql/002_seed.sql` | 需要演示行时才加 |
| 模块三层 | `server/src/<模块>/controller/`、`service/`、`dao/` | 一个大模块一个目录，层名按 Spring Boot：`XxxController.js`、`XxxService.js`、`XxxDao.js`。Dao 只 SQL，`query` 来自 `../../db.js`，`?` 占位。Service 校验、`fail`、`uid`、`payload`、驼峰。Controller 解析 `ctx`，调本模块 service，写 `ctx.body` |
| 信贷入口 | `server/src/credit.js` 已把各模块 `register*` 挂上 | 新信贷模块在 `credit.js` 加一行 `registerXxx(router)` |
| 系统管理入口 | `server/src/index.js` 已 `registerAdmin` | 一般改 `admin/` |
| 前端 API | `client/src/api/credit.js` 或 `admin.js` | 路径与后端相同，**不要**自己加 `/api` |
| 页面 | `client/src/view/credit/`（审计/配置）或 `view/system/` | `AsyncView`，属性只有 `load`；不要在 `.vue` 里 `fetch` / `axios` |
| 弹窗 | `client/src/components/Drawer.vue` | 配置弹窗默认居中；侧栏抽屉才 `side` |
| 菜单/路由 | `client/src/utils/nav.js`、`client/src/router/index.js` | 两条路径必须一致 |
| 权限菜单 | `server/src/admin.js` 的 `MENUS` | 新菜单 id 才加 |
| 样式 | `client/src/assets/css/v75.css` | 不用归档 `proto-*.css` / `tokens.css` |

**按模块复用目录，不要按页面新建三层。** 公共配置库继续用 `library/`；项目壳用 `project/`；财务用 `financial/`。只有 MD 引入全新业务对象、现有模块对不上名字时，才新建 `server/src/<模块>/`（同时改 `server/README.md` 模块名单，信贷模块还要在 `credit.js` 注册）。

模板和调用链见 [reference.md](reference.md)。

## 生成顺序（一层只改一层）

1. **库表** — 对照 MD 的清单/表单，打开 `sql/001_schema.sql`。已有表就扩列或把长尾放进已有 `payload_json`，不要为每个表单控件加列。新表列名下划线，主键 `VARCHAR`，InnoDB / utf8mb4。
2. **Dao** — 该模块 `dao/XxxDao.js` 的 `list` / `find` / `insert` / `update` / `delete`，只返回行。禁止拼 SQL 字符串。
3. **Service** — 必填、重复、`requireProject`、把 `payload_json` 展开成页面用的驼峰字段。页面只能用 service 放进 `ctx.body` 的键。
4. **Controller** — 一行转发。创建用 `ctx.status = 201`。前缀已是 `/api`（`index.js` 的 Router）。
5. **前端 API** — `request.get/post/put/delete`，与 controller 路径一致。
6. **页面和菜单** — 对照 MD 区块画 Vue；弹窗字段名与 body 一致。新路由才改 `nav.js` + `router/index.js`。
7. **改了目录或清单** — 同步改对应 README。

已有接口能覆盖 MD 时，不要再加路由；只改页面。

## 模块对照（配置类 MD）

| MD 区块 | 前端 | 后端 |
| --- | --- | --- |
| 配置总览 / 发布版本 | `ConfigOverviewView.vue`、`ConfigBar.vue` | `project/`（`ProjectController` / `ProjectService` / `ProjectDao`）；表 `project_config_version`、`config_change_log` |
| 审计信息项 / 五级分类规则 / 专业知识 | `ConfigLibraryView.vue` | `library/` |
| 财务信息项 | 同上 `section=financial` | `financial/` |
| 信贷产品 | `ConfigProductsView.vue` | `library/` 产品函数；表 `credit_product` |
| 系统管理 | `client/src/view/system/` | `admin/` |

## 禁止

- 不要把 `md/架构(1).md` 落成 Application 层
- 不要新增 npm/pip 依赖（除非用户明确要求且 package 里已有）
- 不要第二套 axios / Vuex / 路由
- 不要在前端或 Koa 里写计算结果
- 不要编造字段、路径、金额、示例编码；MD 有、库表没有的名字先停下来问，或只进 `payload_json`（须打开过该表定义）

## 做完后

列出新建/修改文件。说明：模块目录、表名、路由、前端 API 函数、页面路径。若改了 `001_schema.sql`，提醒执行 `mysql -u root -p < sql/001_schema.sql`（已有库则只跑新增 DDL，不要盲目整库重灌）。
