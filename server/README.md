# 后端

Koa 2，前缀 `/api`，默认 `http://127.0.0.1:8780`。计算不在这里，在 `agent/`。

分层是 **Controller → Service → Dao**，按业务模块放在同一个文件夹里，不要再按层拆成三套目录。简单查询不另加 Application。`db.js` 管连接池和 `query`，不塞进 Dao。

## 目录

| 路径 | 作用 |
| --- | --- |
| `src/index.js` | HTTP 入口，注册各模块 controller |
| `src/<模块>/` | 一个大模块一个目录。层名按 Spring Boot：`controller/XxxController.js`、`service/XxxService.js`、`dao/XxxDao.js` |
| `src/common/` | `fail` / `uid` / 时间 / JSON / 驼峰映射 |
| `src/db.js` | `query(sql, params)`。先读仓库根 `.env` 的 `MYSQL_*`，再读本目录 `.env` 补 `PORT` / `AGENT_URL` |
| `src/requestContext.js` | 请求级 ALS |
| `src/admin.js` | 系统管理导出（含 `MENUS`） |
| `src/credit.js` | 把信贷各模块的 `register*` 挂到同一 router |
| `../sql/001_schema.sql` | 建库建表 |

现有模块：`admin`、`sample`、`client`、`project`、`task`、`library`、`financial`、`report`、`workbench`。对话转发在 `sample/service/AgentProxyService.js`（Koa 不实现智能体）。

对接入参和返回见 `API.md`。PDF / 票据异步解析（字段从哪来、写哪张表、页面怎么轮询）见 `PARSE.md`。

新接口顺序：该模块 `dao/XxxDao.js` 有 SQL → `service/XxxService.js` 有规则 → `controller/XxxController.js` 有 `router.get` / `post` / `put`。查询用 `?` 占位，不要拼接 SQL，不要新建第二个连接池。新业务对象才新建 `src/<模块>/`，不要把三层再平铺回 `src/` 根目录。
