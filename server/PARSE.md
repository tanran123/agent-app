# 资料解析（PDF / 票据 → 字段值 + Markdown）

给后续对接和改代码的人。**不要在 Koa 或前端再写一套抽字段逻辑**；模型只在 `agent/llm/parse_document.py`。

原型里借据清单、信息项、分类规则用的数，来源不一样：

| 来源 | 典型字段 | 本链路是否处理 |
| --- | --- | --- |
| Excel 清单映射 | 客户名、借据号、余额、逾期天数、银行分类 | 否（导入清单） |
| 系统计算 / 财务分析输出 | 部分财务指标 | 否（`agent/core` 流水线，当前 `ENABLED` 只有 `example`） |
| **AI文档抽取** | 押品评估值、用途是否一致、资本金到位率等 | **是** |

## 请求怎么走

页面不阻塞等模型。点「解析」立刻回「解析中」，后台跑完再写库，资料库每 3 秒刷 `parseStatus`。

```
浏览器  POST /api/credit/tasks/:taskId/docs/raw-files   JSON { name, contentBase64, debtIds }
         → Koa 写磁盘 output/uploads/<taskId>/<fileId>/   raw_file.parse_status = 待解析

浏览器  POST /api/credit/raw-files/:id/parse
         → Koa 立刻 { parseStatus: "解析中", jobId }
         → setImmediate：forwardParse → Flask POST /api/agent/parse
         → parse_document：调当前用户大模型，返回 { markdown, fields, markdownPath }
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
| `raw_file` | `parse_status`：待解析 → 解析中 → 解析成功 / 解析失败。`payload_json.path` 必须是真实磁盘路径 |
| `markdown_doc` | `body` = 模型整理的 Markdown；`status`/`match_status` 初值为待确认 |
| 磁盘 | 原件旁同名 `.md`（`markdownPath`） |
| `debt_snapshot.extractions_json` | `[{ key, name, field, value, quote, source, status }]`。上传带了 `debtIds` 就写这些借据；空则写本任务全部借据 |
| `credit_debt.profile_status` | 有非空 value → `已提取`，否则 `待核实` |
| `profile_extraction_task` | 一次解析一条，`id` 即接口返回的 `jobId` |

种子里的 `FILE-2026Q3-*` 只有演示路径、没有磁盘文件，点解析会 400「请先上传原件再解析」。必须从资料库重新上传。

## 页面

| 位置 | 行为 |
| --- | --- |
| 审计任务 → 资料库 | 「上传资料」JSON base64；「解析」确认后异步；列表 `parseStatus`；有「解析中」则 3 秒 `reload` |
| 借据审阅列表 | 「信息提取」列读 `profileStatus` |
| 单笔 → 审计信息项 | 表：编码、取值、原文、状态 |

前端：`client/src/view/credit/TaskStepView.vue`，接口 `client/src/api/credit.js` 的 `uploadRawFile` / `parseRawFile`（解析超时 30s，因为只等「已受理」）。入参返回见 `API.md` 资料库一节。

## 代码入口（不要抄错层）

| 做什么 | 打开 |
| --- | --- |
| 上传、排队、写库 | `server/src/workbench/service/WorkbenchService.js`：`createRawFile`、`parseRawFile`、`runParseJob` |
| 路由 | `server/src/workbench/controller/WorkbenchController.js` |
| 转发 Flask + 当前用户模型 | `server/src/sample/service/AgentProxyService.js`：`forwardParse` |
| Flask | `app.py`：`POST /api/agent/parse`，body `{ path, name, fields, llm? }` |
| 调模型 | `agent/llm/parse_document.py` |
| 提示词 | `agent/llm/prompts/parse_document.md` |
| 对话里点解析 | `agent/tools/steps.py` 的 `parse_document`（HITL，`interrupt_on`） |

文本：`.txt` `.md` `.csv` `.json` `.xml` `.html` 读 UTF-8 进提示词。PDF / 图片走 `image_url` data URL（依赖当前模型是否认）。其它二进制：提示模型读不了就空 markdown、字段 null。Koa `jsonLimit` 32mb。

## 约束

- 解析 **不是** 计算步，不要写进 `agent/core/pipeline/registry.py` 的 `ENABLED`。
- `agent/core/` 禁止 import `agent.llm`。
- 不要为解析加 npm / pip 包（不引入本地 PDF 库、不引入队列）。后台用 Node `setImmediate` + 轮询状态即可。
- 密钥只在根 `.env` / 库里的大模型配置，不要写进代码。

## 自测

1. `./start.sh` 且 `cd client && npm run dev`。账号见根目录 `使用说明.md`。
2. 进任务资料库，上传一份带押品金额或用途描述的 PDF/文本（不要点种子里那几条没有磁盘文件的记录）。
3. 解析后列表应为「解析中」，刷新或等几秒变「解析成功」或「解析失败」。
4. Markdown 页签能看到正文；借据审阅 → 审计信息项能看到 `key` 和 `value`（文件里没有的项为 —）。
5. Flask 单独试：`POST http://127.0.0.1:8766/api/agent/parse`，`{"path":"<绝对路径>","name":"demo.txt","fields":[{"key":"collateralAppraisedValueWan","name":"抵质押物最新评估值（万元)","objective":""}]}`。

智能体没起来时后台把文件标成「解析失败」，文案「智能体未启动」。
