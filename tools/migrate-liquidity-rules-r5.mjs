/**
 * 流动性规则等价结构化迁移（只处理 5 条）。
 *
 * 范围：R_A005B、R_L_SOV_MDB、R_C_COM_CREDIT、R_C_LOAN_FI、R_L_SOV_ZERO。
 * R_A011 及其余 63 条不动。
 *
 * 用法：
 *   node tools/migrate-liquidity-rules-r5.mjs --dry-run
 *   node tools/migrate-liquidity-rules-r5.mjs
 *   node tools/migrate-liquidity-rules-r5.mjs --env-file qa/.env.qa --prefix QA_MYSQL_ --dry-run
 *
 * 只允许在 draft 版本执行；发布版本会直接拒绝。脚本幂等，可重复执行。
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  canonicalJson, conditionHash, parseConditionText, parseJson,
  renderConditionText, renderResultText
} from "../server/src/liquidityRuleModel.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(ROOT, "server/package.json"));
const mysql = require("mysql2/promise");

const RULE_IDS = ["R_A005B", "R_L_SOV_MDB", "R_C_COM_CREDIT", "R_C_LOAN_FI", "R_L_SOV_ZERO"];
const LIST_BINDINGS = {
  R_A005B: [{ field: "issuer_id", listId: "LIST_EXCLUDED_ISSUER" }],
  R_L_SOV_MDB: [{ field: "issuer_id", listId: "LIST_APPROVED_MDB" }]
};
const DICT_BINDINGS = {
  R_C_COM_CREDIT: { commitment_type: "DICT_COMMITMENT_TYPE" },
  R_C_LOAN_FI: { counterparty_type: "DICT_COUNTERPARTY_TYPE" },
  R_L_SOV_MDB: { issuer_type: "DICT_ISSUER_TYPE" },
  R_L_SOV_ZERO: { issuer_type: "DICT_ISSUER_TYPE" }
};
const PROBES = {
  R_A005B: [{ issuer_id: "EXC_0001" }, { issuer_id: "EXC_0002" }, { issuer_id: "EXC_9999" }, { issuer_id: "" }, {}],
  R_L_SOV_MDB: [
    { issuer_type: "MDB", issuer_id: "MDB_IBRD", risk_weight: 0 },
    { issuer_type: "MDB", issuer_id: "MDB_IBRD", risk_weight: 20 },
    { issuer_type: "CORPORATE", issuer_id: "MDB_IBRD", risk_weight: 0 },
    { issuer_type: "MDB", issuer_id: "EXC_0001", risk_weight: 0 },
    {}
  ],
  R_C_COM_CREDIT: [
    { commitment_type: "CREDIT_FACILITY" }, { commitment_type: "LIQUIDITY_FACILITY" },
    { commitment_type: "TRADE_RELATED" }, { commitment_type: "" }, {}
  ],
  R_C_LOAN_FI: [
    { counterparty_type: "FINANCIAL_INSTITUTION" }, { counterparty_type: "CENTRAL_BANK" },
    { counterparty_type: "HKMA_EXCHANGE_FUND" }, { counterparty_type: "RETAIL" }, {}
  ],
  R_L_SOV_ZERO: [
    { risk_weight: 0, related_party_flag: false, issuer_type: "SOVEREIGN" },
    { risk_weight: 0, related_party_flag: true, issuer_type: "SOVEREIGN" },
    { risk_weight: 20, related_party_flag: false, issuer_type: "SOVEREIGN" },
    { risk_weight: 0, related_party_flag: false, issuer_type: "CORPORATE" },
    {}
  ]
};
const REQUIRED_COLUMNS = [
  "condition_json", "condition_mode", "condition_version", "condition_hash",
  "condition_text_original", "result_json", "revision", "updated_by", "updated_at"
];

function argument(name, fallback = "") {
  const index = process.argv.indexOf("--" + name);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}
function flag(name) {
  return process.argv.includes("--" + name);
}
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
function stableHash(value) {
  return createHash("sha256").update(JSON.stringify(canonicalJson(value))).digest("hex");
}
function sameSet(left, right) {
  const a = [...new Set((left || []).map(String))].sort();
  const b = [...new Set((right || []).map(String))].sort();
  return a.length === b.length && a.every((value, index) => value === b[index]);
}
function listValues(list, field) {
  return (list.items || []).map((item) => {
    if (item && Object.prototype.hasOwnProperty.call(item, field)) return item[field];
    if (item && Object.prototype.hasOwnProperty.call(item, "code")) return item.code;
    if (item && Object.prototype.hasOwnProperty.call(item, "value")) return item.value;
    if (item && Object.prototype.hasOwnProperty.call(item, "id")) return item.id;
    return "";
  }).filter((value) => value !== "" && value != null);
}
function dictCodes(dict) {
  return (dict.items || []).map((item) => item.code).filter(Boolean);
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
function migrateNode(node, rule, lists, dicts) {
  if (!node || typeof node !== "object") return node;
  if (Array.isArray(node.children)) {
    return { ...node, children: node.children.map((child) => migrateNode(child, rule, lists, dicts)) };
  }
  const listBinding = (LIST_BINDINGS[rule.rule_id] || []).find((item) => item.field === node.field);
  if (node.literalList) {
    if (listBinding) {
      const list = lists.get(listBinding.listId);
      if (!list) throw new Error(`${rule.rule_id} 引用的名单 ${listBinding.listId} 不存在`);
      const values = listValues(list, listBinding.field);
      if (!sameSet(node.value, values)) {
        throw new Error(`${rule.rule_id} 内联名单与 ${listBinding.listId} 当前版本不一致，停止迁移`);
      }
      return {
        type: "condition",
        field: node.field,
        operator: "in_list",
        listId: listBinding.listId,
        listVersion: list.listVersion || "",
        listHash: stableHash(list.items || []),
        listItemCount: (list.items || []).length,
        listItems: list.items || []
      };
    }
    const dictCode = (DICT_BINDINGS[rule.rule_id] || {})[node.field];
    if (!dictCode) throw new Error(`${rule.rule_id} 的 ${node.field} 内联集合没有可绑定的名单或字典`);
    const dict = dicts.get(dictCode);
    if (!dict) throw new Error(`${rule.rule_id} 引用的字典 ${dictCode} 不存在`);
    const allowed = new Set(dictCodes(dict));
    const bad = (node.value || []).filter((value) => !allowed.has(String(value)));
    if (bad.length) throw new Error(`${rule.rule_id} 的 ${node.field} 码值不在 ${dictCode}：${bad.join("、")}`);
    return {
      type: "condition",
      field: node.field,
      operator: "in",
      value: node.value,
      dictCode,
      dictVersion: contextVersion(),
      dictHash: stableHash(dict.items || []),
      dictItemCount: (dict.items || []).length,
      dictItems: dict.items || []
    };
  }
  const dictCode = (DICT_BINDINGS[rule.rule_id] || {})[node.field];
  if (!dictCode) return node;
  const dict = dicts.get(dictCode);
  if (!dict) throw new Error(`${rule.rule_id} 引用的字典 ${dictCode} 不存在`);
  const allowed = new Set(dictCodes(dict));
  const values = Array.isArray(node.value) ? node.value : [node.value];
  const bad = values.filter((value) => !allowed.has(String(value)));
  if (bad.length) throw new Error(`${rule.rule_id} 的 ${node.field} 码值不在 ${dictCode}：${bad.join("、")}`);
  return {
    ...node,
    dictCode,
    dictVersion: contextVersion(),
    dictHash: stableHash(dict.items || []),
    dictItemCount: (dict.items || []).length,
    dictItems: dict.items || []
  };
}

let VERSION = "HK-SA-2026.1";
function contextVersion() { return VERSION; }

function buildMigration(rule, lists, dicts) {
  const parsed = parseConditionText(rule.condition_text);
  if (!parsed.ok) throw new Error(`${rule.rule_id} 原文无法解析：${parsed.error}`);
  const condition = migrateNode(parsed.condition, rule, lists, dicts);
  const conditionText = renderConditionText(condition);
  const result = resultFromText(rule.result_text);
  const resultText = renderResultText(result);
  if (resultText !== String(rule.result_text || "").trim()) {
    throw new Error(`${rule.rule_id} result_json 与 result_text 不能等价：${resultText}`);
  }
  return {
    condition,
    conditionText,
    conditionVersion: 1,
    conditionHash: conditionHash(condition, "STRUCTURED", conditionText),
    result,
    resultText
  };
}

function fieldValue(row, field) {
  if (!row || !Object.prototype.hasOwnProperty.call(row, field)) return { present: false, value: undefined };
  return { present: true, value: row[field] };
}
function scalarEqual(actual, expected) {
  if (typeof expected === "boolean") {
    if (actual === true || actual === false) return actual === expected;
    return String(actual).trim().toLowerCase() === String(expected);
  }
  if (typeof expected === "number") {
    if (actual === "" || actual == null) return false;
    return Number(actual) === expected;
  }
  if (expected == null) return actual == null;
  return String(actual) === String(expected);
}
function evaluateNode(node, row, lists) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node.children)) {
    if (node.op === "or") return node.children.some((child) => evaluateNode(child, row, lists));
    return node.children.every((child) => evaluateNode(child, row, lists));
  }
  const { present, value } = fieldValue(row, node.field);
  if (node.operator === "is_null") return !present || value == null || String(value).trim() === "";
  if (node.operator === "is_not_null") return present && value != null && String(value).trim() !== "";
  if (!present) return false;
  if (node.operator === "eq") return scalarEqual(value, node.value);
  if (node.operator === "neq") return !scalarEqual(value, node.value);
  if (node.operator === "in") return (node.value || []).some((item) => scalarEqual(value, item));
  if (node.operator === "not_in") return !(node.value || []).some((item) => scalarEqual(value, item));
  if (node.operator === "in_list") {
    const list = lists.get(String(node.listId || ""));
    if (!list) return false;
    return listValues(list, node.field).some((item) => scalarEqual(value, item));
  }
  return false;
}

async function main() {
  const versionArg = argument("version", "HK-SA-2026.1");
  const jurisdiction = argument("jurisdiction", "HK").toUpperCase();
  const envPath = resolve(ROOT, argument("env-file", "server/.env"));
  const prefix = argument("prefix", "MYSQL_");
  const actor = argument("actor", "migrate-liquidity-rules-r5");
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
  VERSION = versionArg;
  const conn = await mysql.createConnection(config);
  try {
    const [versions] = await conn.query("SELECT id, status FROM rule_version WHERE jurisdiction = ? AND version = ? LIMIT 1", [jurisdiction, versionArg]);
    if (!versions.length) throw new Error(`没有版本 ${jurisdiction}/${versionArg}`);
    if (versions[0].status !== "draft") {
      throw new Error(`版本 ${jurisdiction}/${versionArg} 当前为 ${versions[0].status}，不是 draft；按要求停止迁移，不修改已发布版本`);
    }
    const [columns] = await conn.query(
      "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_rule'"
    );
    const columnSet = new Set(columns.map((row) => row.COLUMN_NAME));
    const missingColumns = REQUIRED_COLUMNS.filter((name) => !columnSet.has(name));
    if (missingColumns.length) {
      throw new Error("liquidity_rule 缺少列：" + missingColumns.join("、") + "；请先执行 sql/010_liquidity_rule_condition.sql");
    }
    const [tables] = await conn.query(
      "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('liquidity_rule_revision','operation_log')"
    );
    const tableSet = new Set(tables.map((row) => row.TABLE_NAME));
    if (!tableSet.has("liquidity_rule_revision") || !tableSet.has("operation_log")) {
      throw new Error("缺少 liquidity_rule_revision 或 operation_log；请先执行 sql/010_liquidity_rule_condition.sql");
    }

    const [rules] = await conn.query(
      "SELECT * FROM liquidity_rule WHERE jurisdiction = ? AND rule_version = ? AND rule_id IN (?) ORDER BY rule_id",
      [jurisdiction, versionArg, RULE_IDS]
    );
    const found = new Set(rules.map((rule) => rule.rule_id));
    const missingRules = RULE_IDS.filter((id) => !found.has(id));
    if (missingRules.length) throw new Error("缺少规则：" + missingRules.join("、"));

    const [listRows] = await conn.query("SELECT * FROM liquidity_list WHERE jurisdiction = ? AND rule_version = ?", [jurisdiction, versionArg]);
    const lists = new Map(listRows.map((row) => [row.list_id, {
      listId: row.list_id,
      listVersion: row.list_version || "",
      items: parseJson(row.items_json, []) || []
    }]));
    const [dictRows] = await conn.query("SELECT dict_code, dict_name, status FROM liquidity_dictionary WHERE jurisdiction = ? AND rule_version = ?", [jurisdiction, versionArg]);
    const [dictItemRows] = await conn.query("SELECT dict_code, item_code, item_name, status FROM liquidity_dictionary_item WHERE jurisdiction = ? AND rule_version = ? ORDER BY dict_code, sort_order, id", [jurisdiction, versionArg]);
    const dicts = new Map(dictRows.map((row) => [row.dict_code, {
      dictCode: row.dict_code,
      dictName: row.dict_name || "",
      status: row.status || "",
      items: dictItemRows.filter((item) => item.dict_code === row.dict_code && item.status === "ACTIVE")
        .map((item) => ({ code: item.item_code, name: item.item_name || "" }))
    }]));

    const [records] = await conn.query("SELECT id, dataset_id, product_code, input_version, raw_json FROM hqla_record ORDER BY id");
    const [mappings] = await conn.query("SELECT dataset_id, product_code, field_code, source_column FROM hqla_field_mapping");
    const mappingByKey = new Map();
    for (const row of mappings) {
      const key = row.dataset_id + "|" + row.product_code;
      if (!mappingByKey.has(key)) mappingByKey.set(key, {});
      mappingByKey.get(key)[row.field_code] = row.source_column;
    }
    const rows = records.map((record) => {
      const raw = parseJson(record.raw_json, {}) || {};
      const mapped = mappingByKey.get(record.dataset_id + "|" + record.product_code) || {};
      const row = {};
      for (const [field, source] of Object.entries(mapped)) row[field] = raw[source];
      for (const [field, value] of Object.entries(raw)) if (!Object.prototype.hasOwnProperty.call(row, field)) row[field] = value;
      return { ...record, values: row };
    });

    const plan = [];
    for (const rule of rules) {
      const mode = rule.condition_mode || "TEXT_FALLBACK";
      if (mode === "STRUCTURED") {
        if (!rule.condition_text_original) throw new Error(`${rule.rule_id} 已结构化但缺少 condition_text_original，疑似半迁移，停止`);
        const stored = parseJson(rule.condition_json, null);
        if (!stored) throw new Error(`${rule.rule_id} 已结构化但 condition_json 为空，停止`);
        const storedText = renderConditionText(stored);
        const storedHash = conditionHash(stored, "STRUCTURED", storedText);
        if (rule.condition_hash && rule.condition_hash !== storedHash) {
          throw new Error(`${rule.rule_id} 已结构化但 condition_hash 与 condition_json 不一致，停止`);
        }
        if (rule.condition_text && rule.condition_text !== storedText) {
          throw new Error(`${rule.rule_id} 已结构化但 condition_text 与 condition_json 不一致，停止`);
        }
        const storedResult = parseJson(rule.result_json, null);
        if (!storedResult || renderResultText(storedResult) !== String(rule.result_text || "").trim()) {
          throw new Error(`${rule.rule_id} 已结构化但 result_json 与 result_text 不一致，停止`);
        }
        plan.push({
          rule,
          migrated: { condition: stored, conditionText: storedText, conditionVersion: Number(rule.condition_version) || 1, conditionHash: storedHash, result: storedResult, resultText: rule.result_text || "" },
          action: "SKIP",
          reason: "已是目标结构化状态"
        });
        continue;
      }
      if (mode !== "TEXT_FALLBACK") throw new Error(`${rule.rule_id} 未知 condition_mode：${mode}`);
      if (rule.condition_text_original) throw new Error(`${rule.rule_id} TEXT_FALLBACK 但已有 condition_text_original，疑似半迁移，停止`);
      const migrated = buildMigration(rule, lists, dicts);
      const oldAst = parseConditionText(rule.condition_text);
      if (!oldAst.ok) throw new Error(`${rule.rule_id} 原文无法解析：${oldAst.error}`);
      const scoped = rows.filter((row) => (rule.products_json || []).includes(row.product_code));
      const evaluate = (targets, ast) => {
        let hits = 0;
        const flags = targets.map((row) => {
          const values = row && row.values && typeof row.values === "object" ? row.values : row;
          const hit = evaluateNode(ast, values, lists);
          if (hit) hits += 1;
          return hit;
        });
        return { total: targets.length, hits, flags };
      };
      const beforeAll = evaluate(rows, oldAst.condition);
      const afterAll = evaluate(rows, migrated.condition);
      const beforeScoped = evaluate(scoped, oldAst.condition);
      const afterScoped = evaluate(scoped, migrated.condition);
      const diffAll = beforeAll.flags.reduce((n, flagValue, index) => n + (flagValue === afterAll.flags[index] ? 0 : 1), 0);
      const diffScoped = beforeScoped.flags.reduce((n, flagValue, index) => n + (flagValue === afterScoped.flags[index] ? 0 : 1), 0);
      if (diffAll !== 0 || diffScoped !== 0) {
        throw new Error(`${rule.rule_id} 等价性失败：全库差异 ${diffAll}，适用记录差异 ${diffScoped}；停止迁移`);
      }
      const probes = PROBES[rule.rule_id] || [];
      const probeBefore = evaluate(probes, oldAst.condition);
      const probeAfter = evaluate(probes, migrated.condition);
      const probeDiff = probeBefore.flags.reduce((n, flagValue, index) => n + (flagValue === probeAfter.flags[index] ? 0 : 1), 0);
      if (probeDiff !== 0) {
        throw new Error(`${rule.rule_id} 合成边界样本等价性失败：差异 ${probeDiff}；停止迁移`);
      }
      plan.push({
        rule, migrated, action: "MIGRATE",
        equivalence: { beforeAll, afterAll, beforeScoped, afterScoped, diffAll, diffScoped, probeBefore, probeAfter, probeDiff }
      });
    }

    console.log(JSON.stringify({
      mode: dryRun ? "DRY_RUN" : "APPLY",
      database: config.database,
      version: versionArg,
      jurisdiction,
      rules: plan.map((item) => ({
        ruleId: item.rule.rule_id,
        action: item.action,
        revision: Number(item.rule.revision) || 1,
        nextRevision: item.action === "MIGRATE" ? (Number(item.rule.revision) || 1) + 1 : Number(item.rule.revision) || 1,
        conditionTextBefore: item.rule.condition_text,
        conditionTextAfter: item.migrated.conditionText,
        condition: item.migrated.condition,
        result: item.migrated.result,
        equivalence: item.equivalence ? {
          totalAll: item.equivalence.beforeAll.total,
          hitsBeforeAll: item.equivalence.beforeAll.hits,
          hitsAfterAll: item.equivalence.afterAll.hits,
          totalScoped: item.equivalence.beforeScoped.total,
          hitsBeforeScoped: item.equivalence.beforeScoped.hits,
          hitsAfterScoped: item.equivalence.afterScoped.hits,
          diffAll: item.equivalence.diffAll,
          diffScoped: item.equivalence.diffScoped,
          probeTotal: item.equivalence.probeBefore.total,
          probeHitsBefore: item.equivalence.probeBefore.hits,
          probeHitsAfter: item.equivalence.probeAfter.hits,
          probeDiff: item.equivalence.probeDiff
        } : null
      }))
    }, null, 2));

    if (dryRun || !plan.some((item) => item.action === "MIGRATE")) return;

    await conn.beginTransaction();
    try {
      for (const item of plan) {
        if (item.action !== "MIGRATE") continue;
        const rule = item.rule;
        const revision = Number(rule.revision) || 1;
        const nextRevision = revision + 1;
        const [locked] = await conn.query("SELECT * FROM liquidity_rule WHERE id = ? FOR UPDATE", [rule.id]);
        if (!locked.length) throw new Error(`${rule.rule_id} 在事务中不存在`);
        if (Number(locked[0].revision) !== revision) {
          throw new Error(`${rule.rule_id} 修订号已变化（期望 ${revision}，实际 ${locked[0].revision}）`);
        }
        if ((locked[0].condition_mode || "TEXT_FALLBACK") !== "TEXT_FALLBACK" || locked[0].condition_text_original) {
          throw new Error(`${rule.rule_id} 在事务中已不是初始 TEXT_FALLBACK，停止`);
        }
        const before = {
          ruleId: rule.rule_id, name: rule.name, packageId: rule.package_id, packageName: rule.package_name,
          side: rule.side, sequence: Number(rule.sequence_no) || 0, priority: Number(rule.priority) || 0,
          products: parseJson(rule.products_json, []) || [],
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
          conditionVersion: item.migrated.conditionVersion,
          condition: item.migrated.condition,
          conditionText: item.migrated.conditionText,
          conditionHash: item.migrated.conditionHash,
          conditionTextOriginal: rule.condition_text,
          result: item.migrated.result,
          resultText: item.migrated.resultText,
          revision: nextRevision
        };
        const changedFields = [
          "conditionJson", "conditionMode", "conditionHash", "conditionText",
          "conditionTextOriginal", "resultJson", "resultText", "revision"
        ];
        const [updated] = await conn.query(
          `UPDATE liquidity_rule
              SET condition_json = ?, condition_mode = 'STRUCTURED', condition_version = ?,
                  condition_hash = ?, condition_text = ?, condition_text_original = ?,
                  result_json = ?, result_text = ?, revision = revision + 1,
                  updated_by = ?, updated_at = ?
            WHERE id = ? AND revision = ?`,
          [
            JSON.stringify(item.migrated.condition), item.migrated.conditionVersion,
            item.migrated.conditionHash, item.migrated.conditionText, rule.condition_text,
            JSON.stringify(item.migrated.result), item.migrated.resultText,
            actor, nowText(), rule.id, revision
          ]
        );
        if (Number(updated.affectedRows) !== 1) throw new Error(`${rule.rule_id} 更新失败`);
        await conn.query(
          `INSERT INTO liquidity_rule_revision
             (jurisdiction, rule_version, rule_id, revision_no, action, actor, created_at,
              changed_fields_json, before_json, after_json, condition_hash_before, condition_hash_after)
           VALUES (?, ?, ?, ?, 'MIGRATE', ?, ?, ?, ?, ?, ?, ?)`,
          [
            jurisdiction, versionArg, rule.rule_id, nextRevision, actor, nowText(),
            JSON.stringify(changedFields), JSON.stringify(before), JSON.stringify(after),
            conditionHash(null, "TEXT_FALLBACK", rule.condition_text || ""), item.migrated.conditionHash
          ]
        );
        await conn.query(
          "INSERT INTO operation_log (at, actor, action, target, note) VALUES (?, ?, 'MIGRATE', ?, ?)",
          [nowText(), actor, rule.rule_id, `流动性规则结构化迁移：版本 ${versionArg}，修订 ${revision} → ${nextRevision}`]
        );
      }
      await conn.commit();
    } catch (error) {
      await conn.rollback();
      throw error;
    }
    console.log(JSON.stringify({
      applied: plan.filter((item) => item.action === "MIGRATE").map((item) => ({
        ruleId: item.rule.rule_id,
        revision: (Number(item.rule.revision) || 1) + 1
      }))
    }, null, 2));
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error("迁移失败：" + (error && error.message ? error.message : error));
  process.exitCode = 1;
});
