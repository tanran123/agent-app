# 信贷接口说明（对接用）

前缀 **`/api`**。前端 `client/src/api/*.js` 里不要再写 `/api`。JSON 请求/响应；错误体 `{ "error": "中文原因" }`，HTTP 状态 400/404/409/500。

计算（分类分析、财务指标）只在 `agent/`。Koa 只存配置、主数据和审阅状态。分类分析 `POST .../analyses/run` 与作业 `kind=analyze` 转发 Flask `POST /api/agent/analyze`，写入 `debt_snapshot.rules_json`、`credit_debt.rules_hit_json` / `suggested_class`。财报 `POST .../calculate` 在计算步未进 `ENABLED` 时返回 **409**。

模块目录：`server/src/<模块>/{controller,service,dao}/`。现有模块：`admin`、`sample`、`client`、`project`、`task`、`library`、`financial`、`report`、`workbench`。

列名以 `sql/001_schema.sql` 为准。接口字段用驼峰。长尾写在 `payload_json`，展开进返回对象。

---

## 约定

| 项 | 值 |
| --- | --- |
| 登录 | `POST /api/auth/login` `{ username, password }` → `{ token, user }`。演示 `admin` / `kit2026` |
| 项目主键 | 路径里的 `:id` 多为 `projectId`（如 `PRJ-2026-HB`） |
| 任务主键 | `:id` / `:taskId`（如 `TASK-2026-Q3`） |
| 借据主键 | `:id`（如 `JJ-2026-WC01`） |
| 空列表 | `[]`，不要 404 |
| 创建 | HTTP 201 |

下面路径都不含 `/api`。

---

## 评价标准（C6.5，`financial`）

与项目配置版本分开。表：`evaluation_standard_version`、`evaluation_benchmark`、`evaluation_import_log`。不灌演示分档数字。

### `GET /credit/projects/:id/evaluation-standards`

返回数组。

```json
[{ "id": "EV-…", "projectId": "PRJ-…", "evalYear": "2026", "version": "V1", "status": "当前", "benchmarkCount": 18 }]
```

### `POST /credit/projects/:id/evaluation-standards/preview`

入参二选一：`{ "csv": "行业,指标,优秀,良好,中等,较低,较差\\n…" }` 或 `{ "rows": [{ "industryName", "metricName", "excellent", "good", "medium", "lower", "poor", "industryCode", "metricCode", "unit", "direction" }] }`。

表头可用中文：`行业` / `行业编码` / `指标` / `指标编码` / `单位` / `方向` / `优秀` / `良好` / `中等` / `较低` / `较差`。

返回 `{ "rowCount": 18, "rows": [ { "industryName", "metricName", … } ] }`。不落库。

### `POST /credit/projects/:id/evaluation-standards/import`

入参：preview 的 `csv` 或 `rows`，另加 `evalYear`、`version`，可选 `actor`。落库并记导入日志。返回 `{ "id", "evalYear", "version", "status": "当前", "rowCount" }`。

### `GET /credit/evaluation-standards/:id`

`:id` 为评价标准版本 id。返回 `{ "version", "benchmarks": [{ "industryCode", "industryName", "metricCode", "metricName", "unit", "direction", "excellent", "good", "medium", "lower", "poor" }], "imports": [{ "at", "actor", "rowCount" }] }`。

---

## 客户财报实例（F，`report`）

与配置库里的科目/指标**定义**不是同一对象。表：`customer_financial_report`、`customer_financial_line`、`customer_financial_metric`、`financial_process_log`。

### `GET /credit/tasks/:taskId/financial-reports`

`[{ "id", "taskId", "customerId", "reportDate", "status" }]`。`status`：`待识别` / `已识别` / `待计算`。

### `GET /credit/tasks/:taskId/customers/:customerId/financial-reports`

同上，按客户过滤。

### `POST /credit/tasks/:taskId/financial-reports`

入参 `{ "customerId", "reportDate" }`。返回 `{ "id", "taskId", "customerId", "reportDate", "status": "待识别" }`。

### `GET /credit/financial-reports/:id`

```json
{
  "report": { "id", "taskId", "customerId", "reportDate", "status" },
  "lines": [{ "accountCode", "currentValue", "priorValue" }],
  "metrics": [{ "metricCode", "status" }],
  "logs": [{ "at", "action" }]
}
```

### `PUT /credit/financial-reports/:id/lines`

入参 `{ "lines": [{ "accountCode", "currentValue", "priorValue" }] }`。覆盖科目行，状态改为 `已识别`。返回同 GET 详情。

### `POST /credit/financial-reports/:id/confirm`

返回 `{ "id", "status": "待计算" }`。不在 Koa 里算指标。

### `POST /credit/financial-reports/:id/calculate`

计算步未启用时 **409** `{ "error": "财务指标计算尚未进入 ENABLED，已停住" }`。

---

## 任务范围 / 分工 / 变更（`task`）

范围写在 `task_config_snapshot.payload_json.products`。关注/回收在 `credit_debt.review_json`。

### `GET /credit/tasks/:id/scope`

```json
{
  "taskId": "TASK-…",
  "productIds": ["P-…"],
  "products": [{ "id", "code", "name" }],
  "catalog": [{ "id", "code", "name", "status", "refCount", "excelCount", "otherSources", "fields": [{ "key", "name", "source" }] }],
  "projectConfigVersion": "CFG-…",
  "snapshotHasFieldDetail": false
}
```

`catalog` 的引用项、Excel 输入项按当前公共配置库核对。任务快照若未留存当时字段明细，`snapshotHasFieldDetail` 为 false。

### `PUT /credit/tasks/:id/scope`

入参 `{ "productIds": ["P-…"], "actor"? }`。返回同 GET。

### `POST /credit/tasks/:id/assign`

入参 `{ "assignee": "张三", "debtIds": ["JJ-…"] }`。返回 `{ "taskId", "assignee", "count" }`。

### `GET /credit/tasks/:id/changes`

`[{ "id", "at", "actor", "title", "detail" }]`，来自 `business_log.task_id`。

已有：

| 方法 | 路径 | 入参 | 返回 |
| --- | --- | --- | --- |
| GET | `/credit/projects/:id/tasks` | — | 任务数组，含 `debtCount` `reviewedCount` `productCount` `upgradeable` |
| POST | `/credit/projects/:id/tasks` | `{ name, periodLabel, benchmarkDate, objective, lead, mic, configVersion }` | 任务 |
| GET/PUT | `/credit/tasks/:id` | PUT 同创建字段 + `status` | `taskOut` |
| POST | `/credit/tasks/:id/upgrade` | — | 升到项目当前配置版本 |
| DELETE | `/credit/tasks/:id` | — | `{ ok }`；有在审借据 400 |
| GET | `/credit/tasks/:id/overview` | — | `{ task, debts, snapshot }` |
| POST | `/credit/tasks/:taskId/archive` | — | `{ id, status }`；检查项未全过 400 |

`taskOut`：`id, projectId, name, periodLabel, benchmarkDate, objective, lead, mic, ruleVersion, configVersion, configLockedAt, status, updatedAt`。

---

## 工作台补丁（`workbench`）

### `POST /credit/debts/:id/watch`

入参 `{ "watched": true }`。返回借据（含 `watched` `recycled`）。

### `POST /credit/debts/:id/recycle`

入参 `{ "recycled": true }`。返回借据。

### `GET /credit/tasks/:taskId/run-logs`

`{ "analyses": […], "extractions": […], "logs": […] }`。

### `GET /credit/tasks/:taskId/debts/export`

借据数组（同列表字段）。前端自行落文件。

### `PUT /credit/experiences/:id`

入参可含 `title, scope, status, summary, theme, …`。返回合并后的经验。

### `POST /credit/experiences/:id/submit-review`

返回 `{ "id", "status": "待审核" }`。

### `POST /credit/discussions/:id/comments`

入参 `{ "body": "评论", "actor"? }`。返回 `{ "id", "comments": [{ "at", "actor", "body" }] }`。

已有工作台：

| 方法 | 路径 | 入参 | 返回要点 |
| --- | --- | --- | --- |
| GET | `/credit/tasks/:taskId/import/template` | — | `{ products: [{ id, code, name, columns: [{ key, name, dataType, requiredRule, source }] }] }`。列 = 任务范围内产品 `refs` ∩ 启用且来源为 `Excel清单映射` 的 `standard_field` |
| POST | `/credit/tasks/:taskId/import/preview` | `{ productId, csv \| rows }` | `{ passed, errors, columns, rowCount }`。不写库 |
| GET/POST | `/credit/tasks/:taskId/import/batches` | POST `{ productId, csv \| rows, name? }` | 校验通过行写入 `credit_debt` / `customer_master`，返回 `{ id, status, added, updated, errors }` |
| GET | `/credit/tasks/:taskId/docs/raw-files` | — | `{ id, name, parseStatus }` |
| POST | `/credit/tasks/:taskId/docs/raw-files` | `{ name, contentBase64, format?, debtIds?, docType? }` | `{ id, name, parseStatus: "待解析", path }`。原件写到 `output/uploads/<taskId>/<id>/`。`docType` 为 `待鉴别` / `自动识别` 时，解析鉴别成功后回写 `财报` / `非财报` / `混合` |
| POST | `/credit/raw-files/:id/parse` | — | **异步**。立刻 `{ parseStatus: "解析中", jobId }`。后台调 Flask `POST /api/agent/parse`。字段 = 启用且来源为 `AI文档抽取` 的 `standard_field` ∪ 非草稿/停用的 `ai_item_extraction_config`。`docType` 为财报/混合时另加启用财务科目。完成后 `parse_status=解析成功`，正文入 `markdown_doc`，审计项合并进 `debt_snapshot.extractions_json`（不覆盖已采纳/已核实），科目写入 `debt_snapshot.financials_json.lines` 和 `customer_financial_report` / `customer_financial_line`，`credit_debt.profile_status` 为已提取或待核实。失败为 `解析失败`。页面按文件列表轮询。 |
| GET | `/credit/tasks/:taskId/docs/markdown-docs` | — | `{ fileName, status, matchStatus, body }` |
| POST | `/credit/markdown-docs/:id/confirm` | — | `{ matchStatus: "已确认" }` |
| GET | `/credit/tasks/:taskId/discrepancies` | — | 差异 |
| GET | `/credit/tasks/:taskId/debts` | `productId?` `bucket?`（all / parse / extract / analyze / diff / done） | `{ debts, products: [{ id, name, count, balanceWan }], stats: { all, parse, extract, analyze, diff, done }, total, totalBalanceWan, productId, bucket }`。`products` 含任务范围。笔数按 `credit_debt.product_id`；不在范围内但 `product_name` 与范围内产品相同的借据并入该 tab，避免同名产品拆成两个页签 |
| GET | `/credit/debts/:id/detail` | — | `{ debt, profile, financials, extractions, rules, evidences, judgment, workbook }` |
| GET | `/credit/debts/:id/history` | — | `{ adoptedRun, batches, jobs, timeline, extractHint }`。时间轴 / 批次对比 / 执行记录。采用批次写入 `review_json.adoptedRun`，不改最近分析建议 |
| PUT | `/credit/debts/:id/review` | `{ reviewStatus, locked, auditorClass, auditorStage, conclusionBasis, diffReason, notes, noteItems, evidences, fieldEdits, adoptedRun }` | 同 detail。`evidences` 写入 `debt_snapshot.evidences_json`；`noteItems` / `adoptedRun` / 完成时 `decisions` 写入 `review_json` |
| GET | `/credit/tasks/:taskId/customers` | — | `{ id, name, customerNo, groupName, verifiedStatus }` |
| GET | `/credit/tasks/:taskId/contracts` | — | 合同 |
| POST | `/credit/customers/:id/verify` | — | `{ verifiedStatus: "已核实" }` |
| GET | `/credit/tasks/:taskId/analysis-tasks` | — | 分析批次 |
| GET | `/credit/tasks/:taskId/analyses` | — | `{ debtId, … }` |
| POST | `/credit/tasks/:taskId/analyses/run` | — | **202**。等同 `POST .../runs` 且 `kind=analyze`、`mode=全部执行` |
| GET | `/credit/tasks/:taskId/runs/plan` | `kind` extract/analyze/oneclick，`mode` 增量执行/全部执行/仅重试失败，`debtIds`，`fieldKeys` | 计划窗：借据、客户（`status`/`version`）、`impacts`（缺少输入的规则、依赖取值）、资料、提取项次、规则次数、`canStart`、`note`。不跑模型 |
| POST | `/credit/tasks/:taskId/runs` | `{ kind, mode, debtIds, fieldKeys }` | **202** 立刻 `{ id, status: "执行中", kind, title }`。提取排队 `parseRawFile`；分类分析转发 Flask `POST /api/agent/analyze`，命中写入快照与建议分类，不改人工认定 |
| GET | `/credit/tasks/:taskId/runs/:jobId` | — | `{ id, status, index, total, logs, failed, note }`。轮询至已完成/失败/部分失败 |
| GET | `/credit/tasks/:taskId/judgments` | — | 认定 |
| GET | `/credit/tasks/:taskId/extraction-tasks` | — | `{ id, name, status, steps, classify }`。`steps` 为 classify / ocr / extract 进度，写在 `profile_extraction_task.payload_json` |
| POST | `/credit/tasks/:taskId/extraction-tasks` | — | 对本任务全部待解析资料排队。立刻 `{ parseStatus: "解析中", count, jobs }`。每份走鉴别 → 扫描或抽字段。不新建表 |
| GET | `/credit/tasks/:taskId/deliverables` | — | `{ workpapers, reports, archiveChecklist }` |
| GET/POST | `/credit/experiences` | POST `{ title, scope }` | 经验；新建 `status=草稿` |
| GET | `/credit/ai-discoveries` | — | AI 发现 |
| POST | `/credit/ai-discoveries/:id/action` | `{ action: "adopt"\|"discuss"\|"ignore" }` | `{ id, status }` |
| GET/POST | `/credit/discussions` | POST `{ title }` | 讨论 |
| GET | `/credit/knowledge-gaps` | — | 知识缺口 |
| GET | `/credit/business-logs` | — | 全局业务日志 |
| GET | `/credit/groups` | — | 集团 |

`debtOut`：`id, debtNo, taskId, customerId, customerName, productId, productName, contractNo, balanceWan, overdueDays, bankFiveTier, bankEclStage, reviewStatus, suggestedClass, suggestedStage, locked, groupName, assignee, reviewer, profileStatus, riskLevel, conclusionType, conclusionBasis, rulesHit, evidenceCount, analysisVersion, updatedAt, watched, recycled`。

---

## 财务定义（C，`financial`）

科目/指标定义，不是客户报表。

| 方法 | 路径 | 入参 | 返回 |
| --- | --- | --- | --- |
| GET/POST | `/credit/projects/:id/financial-basic/accounts` | POST `{ code, name, enterpriseType, statement, category, status }` | `{ id, code, name, statement, category, status, …payload }` |
| PUT | `…/accounts/:itemId` | 同创建 | 科目 |
| POST | `…/accounts/:itemId/toggle` | — | `{ id, status }` |
| GET/POST | `…/financial-basic/metrics` | POST `{ code, name, enterpriseType, category, unit, formula, status }` | 指标 |
| PUT | `…/metrics/:itemId` | 同创建 | 指标 |
| POST | `…/metrics/:itemId/toggle` | — | `{ id, status }` |

---

## 公共配置库（C，`library`）

审计信息项、规则、知识、产品、字典。

| 方法 | 路径 | 入参要点 | 返回要点 |
| --- | --- | --- | --- |
| GET/POST | `/credit/projects/:id/standard-fields` | `{ key, name, category, … }` | 信息项 |
| PUT | `…/standard-fields/:key` | 全量字段 | 信息项 |
| POST | `…/standard-fields/:key/toggle\|copy` | — | 切换/复制 |
| DELETE | `…/standard-fields/:key` | — | `{ ok }` |
| GET | `…/rule-sets` | — | `{ rules, … }` |
| POST | `…/rules` | `{ ruleNo, name, group, conditions?, formula?, outcome }` | 规则 |
| PUT | `/credit/rule-sets/:id/rules/:ruleId` | 同上 | 规则 |
| POST | `/credit/rule-sets/:id/rules/:ruleId/toggle` | — | `{ status }` |
| DELETE | `…/rules/:ruleId` | — | `{ ok }` |
| GET | `/credit/rule-sets/:id/validate` | — | 校验结果 |
| POST | `/credit/rule-sets/:id/publish` | — | 发布 |
| GET | `…/audit-rules` | — | 审计规则清单 |
| POST | `/credit/audit-rules/:ruleNo/toggle` | — | `{ status }` |
| GET | `…/procedures` `…/dimensions` | — | 程序/维度 |
| POST | `/credit/dimensions/:code/toggle?projectId=` | — | `{ status }` |
| GET/POST | `…/knowledge-entries` | `{ title, category, … }` | 专业知识 |
| GET/POST | `…/knowledge-refs` | `{ title, url, … }` | 外部依据 |
| GET | `…/knowledge-gaps` | — | 配置侧缺口 |
| GET | `…/knowledge-rollup` | — | 汇总 |
| GET/POST | `…/products` | `{ code, name, … }` | 产品 |
| PUT | `…/products/:productId` | 产品字段 | 产品 |
| POST | `…/products/:productId/copy\|toggle\|publish` | — | 产品 |
| DELETE | `…/products/:productId` | — | `{ ok }` |
| GET | `…/ai-extraction-configs` | — | AI 提取配置 |
| GET | `/credit/dicts` | — | `{ types, items }` |
| POST | `/dict-types` | `{ code, name }` | 字典类型 |
| POST | `/dict-types/:code/items` | `{ label, value }` | 字典项 |

分类规则 `payload_json` 可含 `conditions`（条件填写）或 `formula`（高级公式）以及 `outcome`。

---

## 客户 / 项目（`client` `project`）

| 方法 | 路径 | 入参 / 返回 |
| --- | --- | --- |
| GET | `/credit/clients` | 客户数组 `clientOut` |
| GET | `/credit/clients/code-suggestion` | `{ code }` |
| POST | `/credit/clients` | `{ code, name, shortName, type, … }` |
| GET/PUT/DELETE | `/credit/clients/:id` | PUT 同创建 |
| GET | `/credit/overview` | 工作台汇总 |
| GET/POST | `/credit/projects` | POST `{ no, clientId, name, bankName, institution, auditType, scope, lead, mic, start, end }` |
| GET/PUT/DELETE | `/credit/projects/:id` | `projectOut` |
| POST | `/credit/projects/:id/status` | `{ status }` |
| GET | `…/members` `…/activity` `…/config-check` | 成员 / 日志 / 检查 |
| GET | `…/config/versions` `…/config/changes` `…/config/checks` | 配置版本与未发布变更 |
| POST | `…/config/versions` | 发布新版本 |

`clientOut`：`id, code, name, shortName, type, groupName, profile, contact, phone, status, createdAt`。

`projectOut`：`id, no, clientId, name, bankName, institution, auditType, scope, lead, mic, start, end, status, updatedAt, configVersion`。

---

## 系统 / 壳（`admin` `sample`）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/auth/login` `/auth/logout` | 登录登出 |
| GET | `/auth/session` `/menus` | 会话、菜单 |
| GET/POST | `/users` | 用户 |
| PUT | `/users/:id` | 用户 |
| POST | `/users/:id/toggle` `/users/:id/reset-password` | 启停、重置密码 |
| GET/POST | `/roles` | 角色 |
| PUT | `/roles/:id` `/roles/:id/menus` | 角色、菜单权限 |
| GET | `/login-logs` `/operation-logs` `/token-logs` | 日志 |
| GET/POST | `/llm-configs` | 大模型 |
| PUT | `/llm-configs/:id` | 编辑 |
| POST | `/llm-configs/:id/toggle\|default\|test` | 启停、默认、测试 |
| GET | `/health` `/bootstrap` | 健康检查、辖区机构版本 |
| POST | `/agent/chat` | Koa **原样转发** Flask `8766`，body 原样。返回 `{ reply, pages, threadId, confirm, actions }` |

---

## 新表（相对旧库要执行）

已写入 `sql/001_schema.sql`。已有库可单独执行这 7 张表的 `CREATE TABLE`：

- `evaluation_standard_version`
- `evaluation_benchmark`
- `evaluation_import_log`
- `customer_financial_report`
- `customer_financial_line`
- `customer_financial_metric`
- `financial_process_log`

不种子评价标准档位数字。
