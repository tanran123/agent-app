# 资料解析（PDF / 票据 / Markdown → 字段值 + Markdown）

给后续对接和改代码的人。**不要在 Koa 或前端再写一套抽字段逻辑**。鉴别在 `agent/llm/classify.py`，扫描在 `agent/llm/ocr.py`，抽字段在 `agent/llm/extract.py`；`parse_document.py` 只编排。

原型里借据清单、信息项、分类规则用的数，来源不一样：

| 来源 | 典型字段 | 本链路是否处理 |
| --- | --- | --- |
| Excel 清单映射 | 客户名、借据号、余额、逾期天数、银行分类 | 否（`GET /import/template` 按产品查启用 Excel 字段，`POST /import/batches` 写入借据） |
| 系统计算 / 财务分析输出 | 部分财务指标 | 否（`agent/core` 流水线，当前 `ENABLED` 只有 `example`） |
| **AI文档抽取** | 押品评估值、用途是否一致、资本金到位率等 | **是** |

## 请求怎么走

页面不阻塞等模型。点「解析」立刻回「解析中」，后台跑完再写库，资料库每 3 秒刷 `parseStatus`。

```
浏览器  POST /api/credit/tasks/:taskId/docs/raw-files   JSON { name, contentBase64, debtIds }
         → Koa 写磁盘 output/uploads/<taskId>/<fileId>/   raw_file.parse_status = 待解析

浏览器  GET  /api/credit/tasks/:taskId/runs/plan?kind=extract|analyze|oneclick
         → 计划窗数据，不跑模型
浏览器  POST /api/credit/tasks/:taskId/runs   { kind, mode, debtIds, fieldKeys }
         → 202 立刻 { id, status: "执行中" }，写 profile_extraction_task 或 classification_analysis_task
         → setImmediate：按借据排队 parseRawFile（提取/一键）；分类分析转发 Flask `/api/agent/analyze` 写命中和建议分类
浏览器  GET  /api/credit/tasks/:taskId/runs/:jobId  轮询

浏览器  POST /api/credit/raw-files/:id/parse
    或  POST /api/credit/tasks/:taskId/extraction-tasks   （审阅任务里批量，待解析资料）
         → Koa 立刻 { parseStatus: "解析中", jobId }
         → 写 profile_extraction_task（task_id = 审阅任务）
         → setImmediate：Flask classify → ocr 或 extract
         → 返回 markdown、fields、classify
         → 步骤写进 raw_file.payload_json.steps 和 profile_extraction_task.payload_json
         → 写 markdown_doc.body、同目录 .md、debt_snapshot.extractions_json
         → raw_file.parse_status = 解析成功 | 解析失败
         → credit_debt.profile_status = 已提取 | 待核实
         → profile_extraction_task.status = 成功 | 失败

浏览器  GET /api/credit/tasks/:taskId/docs/raw-files     看 parseStatus
        GET /api/credit/debts/:id/detail                 看 extractions
        GET /api/credit/tasks/:taskId/extraction-tasks   看批次
```

进程：Koa `8780`（pm2 `app-api`）转发 Flask `8766`（pm2 `app-agent`）。`AGENT_URL` 在 `server/.env`。改 Python 后必须 `pm2 restart app-agent`。

## 抽哪些字段

`WorkbenchService.extractionFields(projectId)` 取并集，按 `key` 去重：

1. `standard_field`：`source = 'AI文档抽取'` 且 `status = '启用'`
2. `ai_item_extraction_config`：`config_status` **不是** `草稿`、`已停用`（`已确认`、`待更新` 都抽）

发给模型的每项是 `{ key, name, objective }`。`objective` 优先配置里的提取目标，否则用信息项 `extractionRequirement`。

演示项目 `PRJ-2026-HB` 当前会抽（以库里实际行为准）：

| key | 名称 | 配置 |
| --- | --- | --- |
| `collateralAppraisedValueWan` | 抵质押物最新评估值（万元） | AIC-002 已确认 |
| `externalGuaranteeNplRatio` | 对外担保不良余额占净资产比（%） | AIC-001 已确认 |
| `ext.actualPurposeMatched` | 资金用途是否与合同一致 | AIC-006 已确认 |
| `financials.debtRatio` | 最新资产负债率（%） | AIC-003 已确认 |
| `financials.operatingCashFlow` | 经营活动现金流净额（万元） | AIC-004 待更新 + 信息项启用 |
| `ext.capitalArrivalPct` | 项目资本金到位率（%） | AIC-007 已确认 |
| `ext.annualSellThroughPct` | 项目年去化率/达产率（%） | AIC-008 已确认 |

不抽：`AIC-005` 净利润（草稿）、`AIC-009` 对应项目名称（已停用）。Excel 映射的余额、逾期等也不进这份 fields。

缺证据时 `value` 为 `null`，`status` 为 `待核实`。**禁止编造。** 已采纳 / 已核实的旧值合并时不覆盖。

## 落库

| 表 | 写什么 |
| --- | --- |
| `raw_file` | `parse_status`：待解析 → 解析中 → 解析成功 / 解析失败。`payload_json` 含 `path`、`steps`（classify/ocr/extract）、`classify`。**不要为三步各建一张表** |
| `markdown_doc` | `body` = 模型整理的 Markdown；`status`/`match_status` 初值为待确认 |
| 磁盘 | 原件旁同名 `.md`（`markdownPath`） |
| `debt_snapshot.extractions_json` | `[{ key, name, field, value, quote, source, status }]`。上传带了 `debtIds` 就写这些借据；空则写本任务全部借据 |
| `credit_debt.profile_status` | 有非空 value → `已提取`，否则 `待核实` |
| `profile_extraction_task` | 一次解析一条，挂 `audit_task`。`id` 即 `jobId`。进度在 `payload_json.steps` / `current` / `classify` |

种子里的 `FILE-2026Q3-*` 只有演示路径、没有磁盘文件，点解析会 400「请先上传原件再解析」。必须从资料库重新上传。

## 页面

| 位置 | 行为 |
| --- | --- |
| 审计任务 → 资料库 | 「上传资料」弹窗：自动识别确认后走鉴别智能体（`uploadKind` 财报/非财报/混合）；分模块上传直接选类型。确认后写原件并排队解析；列表 `parseStatus`；有「解析中」则 3 秒 `reload` |
| 借据审阅 | 「信息提取」对本任务待解析资料排队，与 `profile_extraction_task` 关联 |
| 借据审阅列表 | 「信息提取」列读 `profileStatus` |
| 单笔 → 审计信息项 | 表：编码、取值、原文、状态 |

前端：`client/src/view/credit/TaskStepView.vue`，接口 `client/src/api/credit.js` 的 `uploadRawFile` / `parseRawFile`（解析超时 30s，因为只等「已受理」）。入参返回见 `API.md` 资料库一节。

## 代码入口（不要抄错层）

| 做什么 | 打开 |
| --- | --- |
| 上传、排队、写库 | `server/src/workbench/service/WorkbenchService.js`：`createRawFile`、`parseRawFile`、`startExtraction`、`runParseJob` |
| 路由 | `server/src/workbench/controller/WorkbenchController.js` |
| 转发 Flask + 当前用户模型 | `server/src/sample/service/AgentProxyService.js`：`forwardParse` |
| Flask | `app.py`：完整解析 `POST /api/agent/parse`；只鉴别 `POST /api/agent/classify`，body `{ path, name, llm? }`，返回 `{ format, content, docType, route, note }`；只扫描 `POST /api/agent/ocr`；只抽字段 `POST /api/agent/extract` |
| 鉴别 | `agent/llm/classify.py` 的 `inspect`。提示 `agent/llm/prompts/agents/classify/AGENTS.md`。对话里 `task` → 子智能体 `classify`。md/文本强制 route=extract，pdf/图片强制 ocr 或 skip |
| 扫描 | `agent/llm/ocr.py` 的 `scan`。提示 `agent/llm/prompts/agents/ocr/AGENTS.md`。对话里 `task` → 子智能体 `ocr` |
| 抽字段 | `agent/llm/extract.py` 的 `from_markdown`。提示 `agent/llm/prompts/agents/extract/AGENTS.md`。对话里 `task` → 子智能体 `extract`。用户上传的 md 走这条，不覆盖原件 |
| 编排 | `agent/llm/parse_document.py`：classify → extract 或 ocr 再 extract |
| 对话里点解析 | `agent/tools/steps.py` 的 `parse_document`（HITL，`interrupt_on`） |

先鉴别再分流。文本 / md：`.txt` `.md` `.csv` `.json` `.xml` `.html` 读 UTF-8 后交给 extract。PDF / 图片整份以 `image_url` 交给 ocr（依赖当前模型是否认），不引入本地 PDF 库。其它二进制：route=skip，字段 null。已是 `.md` 的原件不改写。Koa `jsonLimit` 32mb。

## 约束

- 解析 **不是** 计算步，不要写进 `agent/core/pipeline/registry.py` 的 `ENABLED`。
- 不要为 classify / ocr / extract 各建一张作业表。进度写 `profile_extraction_task.payload_json` 和 `raw_file.payload_json`。
- `agent/core/` 禁止 import `agent.llm`。
- 不要为解析加 npm / pip 包（不引入本地 PDF 库、不引入队列）。后台用 Node `setImmediate` + 轮询状态即可。
- 密钥只在根 `.env` / 库里的大模型配置，不要写进代码。

## 自测

1. `./start.sh` 且 `cd client && npm run dev`。账号见根目录 `使用说明.md`。
2. 进任务资料库，上传一份带押品金额或用途描述的 PDF、票据图或已扫描的 md（不要点种子里那几条没有磁盘文件的记录）。
3. 解析后列表应为「解析中」，刷新或等几秒变「解析成功」或「解析失败」。
4. Markdown 页签能看到正文；借据审阅 → 审计信息项能看到 `key` 和 `value`（文件里没有的项为 —）。财报/混合解析后，单笔「财务报表及科目」读 `financials_json.lines`（按科目编码对上本期/上期）；已解析但未写快照时，打开工作台会从 Markdown 表回填。
5. Flask 单独试鉴别：`POST http://127.0.0.1:8766/api/agent/classify`，`{"path":"<绝对路径>","name":"ticket.pdf"}`。只扫描：`POST /api/agent/ocr`。只抽字段：`POST /api/agent/extract`，`{"path":"<绝对路径>","name":"scan.md","fields":[{"key":"collateralAppraisedValueWan","name":"抵质押物最新评估值（万元)","objective":""}]}`。完整解析：`POST /api/agent/parse`，path 可以是 pdf 或 md。

智能体没起来时后台把文件标成「解析失败」，文案「智能体未启动」。
