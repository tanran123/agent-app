# 智能体

## 分层

| 层 | 路径 | 规则 |
| --- | --- | --- |
| 纯计算 | `agent/core/` | 禁止 import `agent.llm` |
| 模型 | `agent/llm/` | 唯一能发模型请求的地方。工厂是 `llm/client.py`（不要和 `llm/session/client.py` 搞混，后者是页面对话入口 `reply`） |
| 步骤 | `agent/steps/` | 每个名字一个目录，`program.py` 提供 `run`。当前只有 `example` |

对话入口是 `llm/graph.py`（`reply` 转给 `llm/session/client.py`）。图在 `llm/agents/chat.py` 里、按模型配置首次调用时构建。

对话技能只在 `llm/skills/`，名单在 `llm/skills/__init__.py` 的 `DIALOGUE`。当前三份：`calculation-order`、`page-actions`、`local-rules`。`local-rules` 是读 `knowledge/local/` 的对照示例。模型用 `read_file` 读 `/skills/**`。领域技能照 `local-rules` 的 `SKILL.md` 另开目录，并登记进 `DIALOGUE`。

计算工具在 `agent/tools/`：`pipeline_steps`、`run_example`、`parse_document`、`recent_calculation`、`page_actions`、`local_rules`。`run_example` 和 `parse_document` 在 `chat.py` 的 `interrupt_on` 里，页面确认后才执行。`local_rules` 只读文件，不用确认。`classify_file`、`ocr_scan`、`extract_fields` 只给对应子智能体，不进总控工具名单。

资料解析不进 `ENABLED`。对接说明见 `server/PARSE.md`。完整解析先走 `classify` 鉴别文件，再按 route 交给 `ocr` 或 `extract`。`llm/parse_document.py` 只编排。Koa `POST /credit/raw-files/:id/parse` 立刻返回「解析中」，后台转发 Flask `POST /api/agent/parse`。只鉴别 `POST /api/agent/classify`；只扫描 `POST /api/agent/ocr`；只抽字段 `POST /api/agent/extract`。

`registry.ENABLED` 决定哪些步骤真的会执行。当前是 `("example", "classification")`。`steps/__init__.py` 的 `ORDER` 只用于展示，不能调换来代替 ENABLED。文件流水线里没有规则名单时 `classification` 跳过。页面分类分析走 Flask `POST /api/agent/analyze`，入参 `{ facts, rules }`。

各步提示在 `llm/prompts/agents/<名字>/AGENTS.md`。当前有 `example`（计算步）、`classification`（五级分类规则）、`classify`（鉴别文件）、`ocr`（扫描）、`extract`（从 Markdown 抽字段）。鉴别/扫描/抽字段不进 `ENABLED`。总控正文是 `llm/prompts/system_prompt.md`。

## 加一步

见根目录 `CONTENT.md` 第 4 节。
