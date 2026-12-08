/**
 * 数据库结构健康检查。
 *
 * 目标不是替代迁移工具，而是把“缺迁移”从 500 或静默空结果，变成可执行的 503：
 * - 启动时打印缺哪些迁移；
 * - GET /api/health 返回完整检查结果；
 * - 计算/流动性接口在缺表缺列时抛 503，并带上迁移文件和修复提示。
 */

import { query } from "./db.js";

const MIGRATIONS = {
  "001": {
    file: "sql/001_schema.sql",
    hint: "先执行 mysql -u root -p < sql/001_schema.sql 建表，再执行 002_seed.sql 灌数据"
  },
  "006": {
    file: "sql/006_liquidity_data_standard.sql",
    hint: "执行 mysql -u root -p < sql/006_liquidity_data_standard.sql"
  },
  "007": {
    file: "sql/007_measure_batch_task_deleted.sql",
    hint: "执行 mysql -u root -p < sql/007_measure_batch_task_deleted.sql"
  },
  "008": {
    file: "sql/008_measure_batch_operator.sql",
    hint: "执行 mysql -u root -p < sql/008_measure_batch_operator.sql"
  },
  "009": {
    file: "sql/009_measure_batch_idempotency.sql",
    hint: "执行 mysql -u root -p < sql/009_measure_batch_idempotency.sql；执行前确认没有重复的 request_id / import_batch_id"
  },
  "010": {
    file: "sql/010_liquidity_rule_condition.sql",
    hint: "执行 mysql -u root -p < sql/010_liquidity_rule_condition.sql；只加结构和默认值，不改规则语义"
  }
};

const TABLE_CHECKS = [
  ["measure_batch", "001"],
  ["measure_line", "001"],
  ["measure_import_batch", "001"],
  ["rwa_task", "001"],
  ["rwa_task_sub", "001"],
  ["app_user", "001"],
  ["app_role", "001"],
  ["org_unit", "001"],
  ["rule_version", "001"],
  ["rule_config_snapshot", "001"],
  ["rule_document", "001"],
  ["liquidity_product", "001"],
  ["liquidity_product_field", "001"],
  ["liquidity_data_standard", "006"],
  ["liquidity_rule", "001"],
  ["liquidity_rule_revision", "010"],
  ["liquidity_param", "001"],
  ["liquidity_list", "001"]
];

const COLUMN_CHECKS = [
  ["liquidity_product_field", "standard_code", "006"],
  ["measure_batch", "task_deleted", "007"],
  ["measure_batch", "deleted_task_id", "007"],
  ["measure_batch", "deleted_at", "007"],
  ["measure_batch", "operator", "008"],
  ["measure_batch", "request_key", "009"],
  ["measure_batch", "import_key", "009"],
  ["liquidity_rule", "condition_json", "010"],
  ["liquidity_rule", "condition_mode", "010"],
  ["liquidity_rule", "condition_version", "010"],
  ["liquidity_rule", "condition_hash", "010"],
  ["liquidity_rule", "condition_text_original", "010"],
  ["liquidity_rule", "result_json", "010"],
  ["liquidity_rule", "status", "010"],
  ["liquidity_rule", "revision", "010"],
  ["liquidity_rule", "updated_by", "010"],
  ["liquidity_rule", "updated_at", "010"]
];

const INDEX_CHECKS = [
  ["liquidity_product_field", "idx_liquidity_field_standard", "006"],
  ["measure_batch", "uk_measure_batch_request", "009"],
  ["measure_batch", "uk_measure_batch_import", "009"],
  ["liquidity_rule", "idx_liquidity_rule_mode", "010"]
];

const FEATURE_CHECKS = {
  liquidity: [
    "table:liquidity_product_field",
    "table:liquidity_data_standard",
    "column:liquidity_product_field.standard_code",
    "index:liquidity_product_field.idx_liquidity_field_standard"
  ],
  liquidityRule: [
    "table:liquidity_rule_revision",
    "column:liquidity_rule.condition_json",
    "column:liquidity_rule.condition_mode",
    "column:liquidity_rule.condition_version",
    "column:liquidity_rule.condition_hash",
    "column:liquidity_rule.result_json",
    "column:liquidity_rule.revision",
    "index:liquidity_rule.idx_liquidity_rule_mode"
  ],
  measure: [
    "table:measure_batch",
    "column:measure_batch.task_deleted",
    "column:measure_batch.deleted_task_id",
    "column:measure_batch.deleted_at",
    "column:measure_batch.operator",
    "column:measure_batch.request_key",
    "column:measure_batch.import_key",
    "index:measure_batch.uk_measure_batch_request",
    "index:measure_batch.uk_measure_batch_import"
  ]
};

function check(id, kind, table, name, migration) {
  const meta = MIGRATIONS[migration] || { file: "sql/" + migration, hint: "执行对应迁移" };
  return { id, kind, table, name, migration: meta.file, hint: meta.hint };
}

const CHECKS = [
  ...TABLE_CHECKS.map(([table, migration]) => check("table:" + table, "table", table, "", migration)),
  ...COLUMN_CHECKS.map(([table, column, migration]) => check("column:" + table + "." + column, "column", table, column, migration)),
  ...INDEX_CHECKS.map(([table, index, migration]) => check("index:" + table + "." + index, "index", table, index, migration))
];

let cache = { at: 0, report: null };
const CACHE_MS = 30 * 1000;

export async function schemaHealth({ fresh = false } = {}) {
  if (!fresh && cache.report && Date.now() - cache.at < CACHE_MS) return cache.report;
  const databaseRows = await query("SELECT DATABASE() AS db");
  const database = String((databaseRows[0] && databaseRows[0].db) || "");
  const tableRows = await query(
    "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()"
  );
  const columnRows = await query(
    "SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()"
  );
  const indexRows = await query(
    "SELECT DISTINCT TABLE_NAME AS tableName, INDEX_NAME AS indexName FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE()"
  );
  const tables = new Set(tableRows.map((row) => row.name));
  const columns = new Set(columnRows.map((row) => row.tableName + "." + row.columnName));
  const indexes = new Set(indexRows.map((row) => row.tableName + "." + row.indexName));
  const checks = CHECKS.map((item) => {
    let ok = false;
    if (item.kind === "table") ok = tables.has(item.table);
    else if (item.kind === "column") ok = columns.has(item.table + "." + item.name);
    else ok = indexes.has(item.table + "." + item.name);
    return { ...item, ok };
  });
  const missing = checks.filter((item) => !item.ok);
  const migrations = [...new Set(missing.map((item) => item.migration))];
  const report = {
    ok: missing.length === 0,
    database,
    checkedAt: new Date().toISOString(),
    checks,
    missing,
    migrations,
    hints: [...new Set(missing.map((item) => item.hint))]
  };
  cache = { at: Date.now(), report };
  return report;
}

export async function assertSchema(feature) {
  const ids = FEATURE_CHECKS[feature];
  if (!ids) return;
  const report = await schemaHealth();
  const byId = new Map(report.checks.map((item) => [item.id, item]));
  const missing = ids.map((id) => byId.get(id)).filter((item) => item && !item.ok);
  if (!missing.length) return;
  const migrations = [...new Set(missing.map((item) => item.migration))];
  const hints = [...new Set(missing.map((item) => item.hint))];
  const error = new Error(
    "数据库缺少 " + migrations.join("、") + "，请先执行迁移：" + hints.join("；")
  );
  error.status = 503;
  error.code = "SCHEMA_MIGRATION_REQUIRED";
  error.data = { feature, missing, migrations, hints };
  throw error;
}

export function schemaWarning(report) {
  if (!report || report.ok) return "";
  return "[schema-health] 缺少数据库迁移：" + report.migrations.join("、")
    + "；缺失项：" + report.missing.map((item) => item.id).join("、")
    + "；修复：" + report.hints.join("；");
}
