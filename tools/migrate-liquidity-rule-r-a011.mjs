/**
 * R_A011 结构化迁移（只处理这一条）。
 *
 * 范围：R_A011：TEXT_FALLBACK → STRUCTURED，revision 1→2。
 * 不处理其它规则，不发布，不写 QA。
 *
 * 用法：
 *   node tools/migrate-liquidity-rule-r-a011.mjs --dry-run
 *   node tools/migrate-liquidity-rule-r-a011.mjs
 *   node tools/migrate-liquidity-rule-r-a011.mjs --env-file qa/.env.qa --prefix QA_MYSQL_ --dry-run
 */

import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  conditionHash, parseConditionText, parseJson, renderConditionText, renderResultText
} from "../server/src/liquidityRuleModel.js";
import { EMPTY_REASON, emptyReason, isEmptyValue } from "../server/src/liquidityRuleValues.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(ROOT, "server/package.json"));
const mysql = require("mysql2/promise");

const RULE_ID = "R_A011";
const FIELDS = [
  "valuation_reliable_flag",
  "structure_simple_flag",
  "market_depth_flag",
  "asset_control_flag"
];
const REQUIRED_COLUMNS = [
  "condition_json", "condition_mode", "condition_version", "condition_hash",
  "condition_text_original", "result_json", "revision", "updated_by", "updated_at"
];
const CASES = [
  { name: "四个 true（有值不命中）", row: { valuation_reliable_flag: true, structure_simple_flag: true, market_depth_flag: true, asset_control_flag: true }, expect: false },
  { name: "四个 false（有值不命中）", row: { valuation_reliable_flag: false, structure_simple_flag: false, market_depth_flag: false, asset_control_flag: false }, expect: false },
  { name: "四个 0（有值不命中）", row: { valuation_reliable_flag: 0, structure_simple_flag: 0, market_depth_flag: 0, asset_control_flag: 0 }, expect: false },
  { name: "四个 \"0\"（有值不命中）", row: { valuation_reliable_flag: "0", structure_simple_flag: "0", market_depth_flag: "0", asset_control_flag: "0" }, expect: false },
  { name: "四个 \"false\"（有值不命中）", row: { valuation_reliable_flag: "false", structure_simple_flag: "false", market_depth_flag: "false", asset_control_flag: "false" }, expect: false },
  { name: "四个非空字符串（有值不命中）", row: { valuation_reliable_flag: "Y", structure_simple_flag: "Y", market_depth_flag: "Y", asset_control_flag: "Y" }, expect: false },
  { name: "一个 NULL（有值命中）", row: { valuation_reliable_flag: null, structure_simple_flag: true, market_depth_flag: true, asset_control_flag: true }, expect: true },
  { name: "一个空串（有值命中）", row: { valuation_reliable_flag: "", structure_simple_flag: true, market_depth_flag: true, asset_control_flag: true }, expect: true },
  { name: "一个纯空格（有值命中）", row: { valuation_reliable_flag: "   ", structure_simple_flag: true, market_depth_flag: true, asset_control_flag: true }, expect: true },
  { name: "一个键缺失（有值命中）", row: { structure_simple_flag: true, market_depth_flag: true, asset_control_flag: true }, expect: true },
  { name: "一个空数组（有值命中）", row: { valuation_reliable_flag: [], structure_simple_flag: true, market_depth_flag: true, asset_control_flag: true }, expect: true },
  { name: "一个空对象（有值命中）", row: { valuation_reliable_flag: {}, structure_simple_flag: true, market_depth_flag: true, asset_control_flag: true }, expect: true },
  { name: "四个 NULL（命中）", row: { valuation_reliable_flag: null, structure_simple_flag: null, market_depth_flag: null, asset_control_flag: null }, expect: true }
];

function argument(name, fallback = "") {
  const index = process.argv.indexOf("--" + name);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}
function flag(name) { return process.argv.includes("--" + name); }
function envFile(path) {
  const out = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const text = line.trim();
    if (!text || text.startsWith("#")) continue;
    const eq = text.indexOf("=");
    if (eq < 0) continue;
    out[text.slice(0, eq).trim()] = text.slice(eq + 1).trim();
  }
  return out;
}
function nowText() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
function resultFromText(text) {
  const out = {};
  for (const part of String(text || "").split(/,\s*/)) {
    const index = part.indexOf(":");
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key === "status") out.status = value;
    else if (key === "disposition") out.disposition = value;
    else if (key === "reason_code") out.reasonCode = value;
    else if (key === "reason") out.reason = value;
    else if (key === "category") out.category = value;
    else if (key === "result_key") out.resultKey = value;
    else if (key === "level") out.level = value;
  }
  return out;
}
function fieldValue(row, field) {
  if (!row || !Object.prototype.hasOwnProperty.call(row, field)) return { present: false, value: undefined };
  return { present: true, value: row[field] };
}
function evalIsNull(node, row) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node.children)) {
    if (node.op === "or") return node.children.some((child) => evalIsNull(child, row));
    return node.children.every((child) => evalIsNull(child, row));
  }
  if (node.operator === "is_null") {
    const { present, value } = fieldValue(row, node.field);
    return isEmptyValue(value, present);
  }
  if (node.operator === "is_not_null") {
    const { present, value } = fieldValue(row, node.field);
    return !isEmptyValue(value, present);
  }
  return false;
}
function assertRA011Shape(condition) {
  if (!condition || condition.type !== "group" || condition.op !== "or" || !Array.isArray(condition.children) || condition.children.length !== 4) {
    throw new Error("R_A011 原文不是 4 个条件的 OR 组合");
  }
  const seen = new Set();
  for (const child of condition.children) {
    if (child.operator !== "is_null") throw new Error("R_A011 原文包含非 is_null 条件");
    if (!FIELDS.includes(child.field)) throw new Error("R_A011 原文包含未知字段 " + child.field);
    seen.add(child.field);
  }
  const missing = FIELDS.filter((field) => !seen.has(field));
  if (missing.length) throw new Error("R_A011 原文缺少字段 " + missing.join("、"));
}
function valueFromRecord(row, mapped) {
  const raw = parseJson(row.raw_json, {}) || {};
  const out = {};
  for (const field of FIELDS) {
    const source = mapped[field];
    if (!source) {
      out[field] = { present: false, value: undefined, mapped: false, reason: "NO_MAPPING", source: "" };
      continue;
    }
    const present = Object.prototype.hasOwnProperty.call(raw, source);
    const value = present ? raw[source] : undefined;
    out[field] = {
      present,
      value,
      mapped: true,
      reason: emptyReason(value, present),
      source
    };
  }
  return out;
}
function evalIsNullFields(node, fields) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node.children)) {
    if (node.op === "or") return node.children.some((child) => evalIsNullFields(child, fields));
    return node.children.every((child) => evalIsNullFields(child, fields));
  }
  const state = fields[node.field];
  if (!state) return node.operator === "is_null";
  if (node.operator === "is_null") return isEmptyValue(state.value, state.present);
  if (node.operator === "is_not_null") return !isEmptyValue(state.value, state.present);
  return false;
}
function hitFromFields(fields) {
  return FIELDS.some((field) => isEmptyValue(fields[field].value, fields[field].present));
}

async function main() {
  const versionArg = argument("version", "HK-SA-2026.1");
  const jurisdiction = argument("jurisdiction", "HK").toUpperCase();
  const envPath = resolve(ROOT, argument("env-file", "server/.env"));
  const prefix = argument("prefix", "MYSQL_");
  const actor = argument("actor", "migrate-liquidity-rule-r-a011");
  const dryRun = flag("dry-run");
  if (!existsSync(envPath)) throw new Error(`环境文件不存在：${envPath}`);
  const env = envFile(envPath);
  const config = {
    host: env[prefix + "HOST"] || "127.0.0.1",
    port: Number(env[prefix + "PORT"] || 3306),
    user: env[prefix + "USER"] || "root",
    password: env[prefix + "PASSWORD"] || "",
    database: env[prefix + "DATABASE"] || "rwa",
    dateStrings: true
  };
  const conn = await mysql.createConnection(config);
  try {
    const [versions] = await conn.query("SELECT id, status FROM rule_version WHERE jurisdiction = ? AND version = ? LIMIT 1", [jurisdiction, versionArg]);
    if (!versions.length) throw new Error(`没有版本 ${jurisdiction}/${versionArg}`);
    if (versions[0].status !== "draft") {
      throw new Error(`版本 ${jurisdiction}/${versionArg} 当前为 ${versions[0].status}，不是 draft；按要求停止迁移`);
    }
    const [columns] = await conn.query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_rule'");
    const columnSet = new Set(columns.map((row) => row.COLUMN_NAME));
    const missingColumns = REQUIRED_COLUMNS.filter((name) => !columnSet.has(name));
    if (missingColumns.length) throw new Error("liquidity_rule 缺少列：" + missingColumns.join("、") + "；请先执行 sql/010_liquidity_rule_condition.sql");
    const [tables] = await conn.query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('liquidity_rule_revision','operation_log')");
    const tableSet = new Set(tables.map((row) => row.TABLE_NAME));
    if (!tableSet.has("liquidity_rule_revision") || !tableSet.has("operation_log")) {
      throw new Error("缺少 liquidity_rule_revision 或 operation_log；请先执行 sql/010_liquidity_rule_condition.sql");
    }

    const [rows] = await conn.query("SELECT * FROM liquidity_rule WHERE jurisdiction = ? AND rule_version = ? AND rule_id = ? LIMIT 1", [jurisdiction, versionArg, RULE_ID]);
    if (!rows.length) throw new Error("没有规则 " + RULE_ID);
    const rule = rows[0];

    let condition = null;
    let conditionText = "";
    let result = null;
    let resultText = "";
    let action = "MIGRATE";

    if ((rule.condition_mode || "TEXT_FALLBACK") === "STRUCTURED") {
      if (!rule.condition_text_original) throw new Error("R_A011 已结构化但缺少 condition_text_original，疑似半迁移");
      condition = parseJson(rule.condition_json, null);
      if (!condition) throw new Error("R_A011 已结构化但 condition_json 为空");
      assertRA011Shape(condition);
      conditionText = renderConditionText(condition);
      const storedHash = conditionHash(condition, "STRUCTURED", conditionText);
      if (rule.condition_hash && rule.condition_hash !== storedHash) throw new Error("R_A011 已结构化但 condition_hash 不一致");
      if (rule.condition_text && rule.condition_text !== conditionText) throw new Error("R_A011 已结构化但 condition_text 不一致");
      result = parseJson(rule.result_json, null);
      resultText = result ? renderResultText(result) : "";
      if (!result || resultText !== String(rule.result_text || "").trim()) throw new Error("R_A011 已结构化但 result_json/result_text 不一致");
      action = "SKIP";
    } else {
      if (rule.condition_text_original) throw new Error("R_A011 TEXT_FALLBACK 但已有 condition_text_original，疑似半迁移");
      const parsed = parseConditionText(rule.condition_text);
      if (!parsed.ok) throw new Error("R_A011 原文无法解析：" + parsed.error);
      condition = parsed.condition;
      assertRA011Shape(condition);
      conditionText = renderConditionText(condition);
      result = resultFromText(rule.result_text);
      resultText = renderResultText(result);
      if (resultText !== String(rule.result_text || "").trim()) throw new Error("R_A011 result_json 与 result_text 不能等价");
      if (conditionText !== String(rule.condition_text || "").trim()) {
        throw new Error("R_A011 生成的条件文本与原文不逐字一致，停止迁移");
      }
    }

    const products = parseJson(rule.products_json, []) || [];
    const [records] = await conn.query(
      "SELECT record_id, dataset_id, product_code, raw_json FROM hqla_record WHERE product_code IN (?) ORDER BY dataset_id, row_no, id",
      [products]
    );
    const [mappings] = await conn.query(
      "SELECT dataset_id, product_code, field_code, source_column FROM hqla_field_mapping WHERE product_code IN (?) AND field_code IN (?)",
      [products, FIELDS]
    );
    const mappingByKey = new Map();
    for (const row of mappings) {
      const key = row.dataset_id + "|" + row.product_code;
      if (!mappingByKey.has(key)) mappingByKey.set(key, {});
      mappingByKey.get(key)[row.field_code] = row.source_column;
    }
    const evaluated = records.map((row) => {
      const fields = valueFromRecord(row, mappingByKey.get(row.dataset_id + "|" + row.product_code) || {});
      return {
        recordId: row.record_id || "",
        datasetId: row.dataset_id || "",
        productCode: row.product_code || "",
        fields,
        hit: hitFromFields(fields)
      };
    });
    const allRecords = await conn.query("SELECT record_id, dataset_id, product_code, raw_json FROM hqla_record ORDER BY dataset_id, row_no, id");
    const allEvaluated = allRecords[0].map((row) => {
      const fields = valueFromRecord(row, mappingByKey.get(row.dataset_id + "|" + row.product_code) || {});
      return { recordId: row.record_id || "", datasetId: row.dataset_id || "", productCode: row.product_code || "", fields, hit: hitFromFields(fields) };
    });

    const oldAst = action === "SKIP" ? parseConditionText(rule.condition_text_original) : parseConditionText(rule.condition_text);
    if (!oldAst.ok) throw new Error("R_A011 原文 AST 无法重放：" + oldAst.error);
    const oldScopedHits = evaluated.filter((row) => evalIsNullFields(oldAst.condition, row.fields)).length;
    const newScopedHits = evaluated.filter((row) => evalIsNullFields(condition, row.fields)).length;
    const oldAllHits = allEvaluated.filter((row) => evalIsNullFields(oldAst.condition, row.fields)).length;
    const newAllHits = allEvaluated.filter((row) => evalIsNullFields(condition, row.fields)).length;
    if (oldScopedHits !== newScopedHits || oldAllHits !== newAllHits) {
      throw new Error(`R_A011 等价性失败：适用 ${oldScopedHits}/${newScopedHits}，全库 ${oldAllHits}/${newAllHits}`);
    }

    const caseResults = CASES.map((item) => {
      const oldHit = evalIsNull(oldAst.condition, item.row);
      const newHit = evalIsNull(condition, item.row);
      return { name: item.name, expect: item.expect, oldHit, newHit, pass: oldHit === item.expect && newHit === item.expect };
    });
    if (caseResults.some((item) => !item.pass)) throw new Error("R_A011 合成样本未全部符合预期");

    const fieldSummary = {};
    for (const field of FIELDS) {
      fieldSummary[field] = { records: evaluated.length, unmapped: 0, emptyMapped: 0, hasValue: 0, reasons: {} };
      for (const row of evaluated) {
        const state = row.fields[field];
        if (!state.mapped) fieldSummary[field].unmapped += 1;
        else if (state.reason === EMPTY_REASON.HAS_VALUE) fieldSummary[field].hasValue += 1;
        else fieldSummary[field].emptyMapped += 1;
        fieldSummary[field].reasons[state.reason] = (fieldSummary[field].reasons[state.reason] || 0) + 1;
      }
    }

    const payload = {
      mode: dryRun ? "DRY_RUN" : "APPLY",
      database: config.database,
      version: versionArg,
      jurisdiction,
      ruleId: RULE_ID,
      action,
      revision: Number(rule.revision) || 1,
      nextRevision: action === "MIGRATE" ? (Number(rule.revision) || 1) + 1 : Number(rule.revision) || 1,
      conditionModeBefore: rule.condition_mode || "TEXT_FALLBACK",
      conditionModeAfter: "STRUCTURED",
      conditionTextBefore: rule.condition_text,
      conditionTextAfter: conditionText,
      condition,
      result,
      equivalence: {
        scopedRecords: evaluated.length,
        scopedHitsBefore: oldScopedHits,
        scopedHitsAfter: newScopedHits,
        allRecords: allEvaluated.length,
        allHitsBefore: oldAllHits,
        allHitsAfter: newAllHits,
        diffScoped: newScopedHits - oldScopedHits,
        diffAll: newAllHits - oldAllHits
      },
      fieldSummary,
      records: evaluated.map((row) => ({
        recordId: row.recordId,
        datasetId: row.datasetId,
        productCode: row.productCode,
        hit: row.hit,
        fields: Object.fromEntries(FIELDS.map((field) => [field, row.fields[field].reason]))
      })),
      cases: caseResults
    };
    console.log(JSON.stringify(payload, null, 2));

    if (dryRun || action === "SKIP") return;

    await conn.beginTransaction();
    try {
      const revision = Number(rule.revision) || 1;
      const nextRevision = revision + 1;
      const [locked] = await conn.query("SELECT * FROM liquidity_rule WHERE id = ? FOR UPDATE", [rule.id]);
      if (!locked.length || Number(locked[0].revision) !== revision) throw new Error("R_A011 修订号已变化，停止");
      if ((locked[0].condition_mode || "TEXT_FALLBACK") !== "TEXT_FALLBACK" || locked[0].condition_text_original) {
        throw new Error("R_A011 在事务中已不是初始 TEXT_FALLBACK，停止");
      }
      const before = {
        ruleId: rule.rule_id, name: rule.name, packageId: rule.package_id, packageName: rule.package_name,
        side: rule.side, sequence: Number(rule.sequence_no) || 0, priority: Number(rule.priority) || 0,
        products,
        conditionMode: rule.condition_mode || "TEXT_FALLBACK", conditionVersion: Number(rule.condition_version) || 1,
        condition: parseJson(rule.condition_json, null), conditionText: rule.condition_text || "",
        conditionHash: rule.condition_hash || conditionHash(null, "TEXT_FALLBACK", rule.condition_text || ""),
        conditionTextOriginal: rule.condition_text_original || null,
        result: parseJson(rule.result_json, null), resultText: rule.result_text || "",
        basis: rule.basis || "", description: rule.description || "", status: rule.status || "ACTIVE",
        revision
      };
      const after = {
        ...before,
        conditionMode: "STRUCTURED",
        conditionVersion: 1,
        condition,
        conditionText,
        conditionHash: conditionHash(condition, "STRUCTURED", conditionText),
        conditionTextOriginal: rule.condition_text,
        result,
        resultText,
        revision: nextRevision
      };
      const changedFields = [
        "conditionJson", "conditionMode", "conditionHash", "conditionText",
        "conditionTextOriginal", "resultJson", "resultText", "revision"
      ];
      const [updated] = await conn.query(
        `UPDATE liquidity_rule
            SET condition_json = ?, condition_mode = 'STRUCTURED', condition_version = 1,
                condition_hash = ?, condition_text = ?, condition_text_original = ?,
                result_json = ?, result_text = ?, revision = revision + 1,
                updated_by = ?, updated_at = ?
          WHERE id = ? AND revision = ?`,
        [
          JSON.stringify(condition), after.conditionHash, conditionText, rule.condition_text,
          JSON.stringify(result), resultText, actor, nowText(), rule.id, revision
        ]
      );
      if (Number(updated.affectedRows) !== 1) throw new Error("R_A011 更新失败");
      await conn.query(
        `INSERT INTO liquidity_rule_revision
           (jurisdiction, rule_version, rule_id, revision_no, action, actor, created_at,
            changed_fields_json, before_json, after_json, condition_hash_before, condition_hash_after)
         VALUES (?, ?, ?, ?, 'MIGRATE', ?, ?, ?, ?, ?, ?, ?)`,
        [
          jurisdiction, versionArg, RULE_ID, nextRevision, actor, nowText(),
          JSON.stringify(changedFields), JSON.stringify(before), JSON.stringify(after),
          conditionHash(null, "TEXT_FALLBACK", rule.condition_text || ""), after.conditionHash
        ]
      );
      await conn.query(
        "INSERT INTO operation_log (at, actor, action, target, note) VALUES (?, ?, 'MIGRATE', ?, ?)",
        [nowText(), actor, RULE_ID, `流动性规则结构化迁移：版本 ${versionArg}，修订 ${revision} → ${nextRevision}`]
      );
      await conn.commit();
    } catch (error) {
      await conn.rollback();
      throw error;
    }
    console.log(JSON.stringify({ applied: { ruleId: RULE_ID, revision: (Number(rule.revision) || 1) + 1 } }, null, 2));
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error("迁移失败：" + (error && error.message ? error.message : error));
  process.exitCode = 1;
});
