# 调用链与模板

请求：浏览器 → Vite `5173` 把 `/api` 代理到 Koa `8780` → 模块 Controller → Service → Dao → `query()` → MySQL `credit_audit`。

前端 `request.js` 的 `baseURL` 已是 `/api`，所以 `client/src/api/*.js` 只写 `/credit/...`。

```
.vue  →  api/credit.js  →  POST /api/credit/projects/:id/knowledge-entries
      →  library/controller/LibraryController.js  →  LibraryService.createKnowledgeEntry
      →  LibraryDao.insertKnowledgeEntry  →  professional_knowledge_entry
```

一个大模块一个目录，层名按 Spring Boot：

```
server/src/library/
  controller/LibraryController.js
  service/LibraryService.js
  dao/LibraryDao.js
```

`fail` / `uid` / `payload` 从 `server/src/common/http.js` 抄。Dao 的 `query` 从 `server/src/db.js` 抄（相对路径 `../../db.js`）。不要新建 `entity/`、`application/`、`repository/`。

## 表

检索列单独建列（`id`、`project_id`、`code`、`name`、`status`）。表单长文本、勾选数组进 `payload_json`。列名抄 `sql/001_schema.sql`，不要自造。

```sql
CREATE TABLE example_item (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT '草稿',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

## Dao（`<模块>/dao/XxxDao.js`）

```javascript
import { query } from "../../db.js";

export function listExample(projectId) {
  return query("SELECT * FROM example_item WHERE project_id = ? ORDER BY code", [projectId]);
}

export function insertExample(values) {
  return query(
    "INSERT INTO example_item (id, project_id, code, name, status, payload_json) VALUES (?, ?, ?, ?, '草稿', ?)",
    values
  );
}
```

## Service（`<模块>/service/XxxService.js`）

```javascript
import { fail, uid, payload } from "../../common/http.js";
import * as exampleDao from "../dao/ExampleDao.js";
import { requireProject } from "../../project/service/ProjectService.js";

export async function listExample(projectId) {
  await requireProject(projectId);
  const rows = await exampleDao.listExample(projectId);
  return rows.map((row) => ({ ...payload(row), id: row.id, code: row.code, name: row.name, status: row.status }));
}

export async function createExample(projectId, body) {
  await requireProject(projectId);
  const code = String(body.code || "").trim();
  const name = String(body.name || "").trim();
  if (!code || !name) throw fail(400, "编码和名称必填");
  const id = uid("EX-");
  await exampleDao.insertExample([id, projectId, code, name, JSON.stringify({ ...body, code, name, status: "草稿" })]);
  return { id, code, name, status: "草稿" };
}
```

## Controller（`<模块>/controller/XxxController.js`）

挂到已有模块的 `registerXxx(router)`。信贷新模块还要在 `server/src/credit.js` 加一行，不要新建 Koa 入口：

```javascript
import * as exampleService from "../service/ExampleService.js";

export function registerExample(router) {
  router.get("/credit/projects/:id/examples", async (ctx) => {
    ctx.body = await exampleService.listExample(ctx.params.id);
  });
  router.post("/credit/projects/:id/examples", async (ctx) => {
    ctx.status = 201;
    ctx.body = await exampleService.createExample(ctx.params.id, ctx.request.body || {});
  });
}
```

`server/src/index.js` 已 `new Router({ prefix: "/api" })` 并 `registerCredit(router)`。

## 前端 API

```javascript
export const fetchExamples = (projectId) => request.get("/credit/projects/" + projectId + "/examples");
export const createExample = (projectId, body) => request.post("/credit/projects/" + projectId + "/examples", body);
```

## 页面

- 列表：`AsyncView`，`load` 里调 `fetch*`。
- 弹窗：`Drawer`，标题和页脚按钮跟 MD / 原型。
- 类名：只用 `v75.css` 已有（`hs-btn`、`form-grid`、`field`、`sheet`）。
- `session` 字段以 `client/src/store/index.js` 为准，页面用 `useContext().session`。

## 已有模块（优先改这些）

| 目录 | 职责 |
| --- | --- |
| `server/src/library/` | 信息项、规则、知识、依据、产品、字典 |
| `server/src/project/` | 项目、版本、发布、变更日志、总览 |
| `server/src/financial/` | 财务科目与指标 |
| `server/src/client/` | 审计客户 |
| `server/src/task/` | 审计任务 |
| `server/src/workbench/` | 借据、资料、经验 |
| `server/src/admin/` | 登录、用户、角色、模型配置 |
| `server/src/credit.js` | 信贷各模块 `register*` |
| `client/src/api/credit.js` | 前端信贷 API |
| `client/src/view/credit/ConfigLibraryView.vue` | 公共配置库四页签 |
| `client/src/view/credit/ConfigProductsView.vue` | 信贷产品 |
| `client/src/view/credit/ConfigOverviewView.vue` | 配置总览 |

## 改表之后

本地演示库：

```bash
mysql -u root -p < sql/001_schema.sql
mysql -u root -p < sql/002_seed.sql
```

已有数据时不要整库重灌，只执行新增的 `CREATE TABLE` / `ALTER TABLE`。Koa 改完 `pm2 restart` 对应进程（本仓库 API 以 `start.sh` / `server/README.md` 里的进程名为准）。
