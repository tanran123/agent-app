/**
 * 剩余 62 条流动性规则：TEXT_FALLBACK → STRUCTURED 机械等价迁移。
 *
 * 用法：
 *   node tools/migrate-liquidity-rules-r62.mjs --dry-run
 *   node tools/migrate-liquidity-rules-r62.mjs
 *
 * 只处理 draft 版本；默认读取 server/.env 的 dev 库，拒绝 rwa_qa。
 * QA 复测需要显式传 --allow-qa-db rwa_qa，且目标库名必须与参数完全一致；
 * 默认行为仍然是拒绝任何 QA 库。
 * 幂等：已是 STRUCTURED 的规则只校验、不重复写；半迁移状态直接中止。
 * 任一文本、字段、名单/字典、结果码或等价性检查不一致，立即停止。
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  canonicalJson, conditionHash, parseConditionText, parseJson,
  renderConditionText, renderResultText, validateConditionShape
} from "../server/src/liquidityRuleModel.js";
import { isEmptyValue } from "../server/src/liquidityRuleValues.js";
import { liquidityRulePublishIssues } from "../server/src/liquidityRulePublish.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(ROOT, "server/package.json"));
const mysql = require("mysql2/promise");

const RESULT_DICTS = {
  status: "DICT_LQ_RULE_STATUS",
  disposition: "DICT_LQ_RULE_DISPOSITION",
  reasonCode: "DICT_LQ_REASON_CODE",
  level: "DICT_LQ_HQLA_LEVEL",
  category: "DICT_LQ_FLOW_CATEGORY",
  resultKey: "DICT_LQ_RESULT_KEY"
};
const STRING_OPS = ["eq", "neq", "in", "not_in", "in_list", "contains", "not_contains", "is_null", "is_not_null"];
const NUMBER_OPS = ["eq", "neq", "gt", "gte", "lt", "lte", "in", "not_in", "is_null", "is_not_null"];
const DATE_OPS = ["eq", "neq", "gt", "gte", "lt", "lte", "is_null", "is_not_null"];
const BOOLEAN_OPS = ["eq", "is_null", "is_not_null"];
const SAMPLE_IDS = ["R_A001", "R_A007", "R_C_COM_LC", "R_L_CORP_L2A", "R_O001"];
const REQUIRED_COLUMNS = [
  "condition_json", "condition_mode", "condition_version", "condition_hash",
  "condition_text_original", "result_json", "revision", "updated_by", "updated_at"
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
function stableHash(value) {
  return createHash("sha256").update(JSON.stringify(canonicalJson(value))).digest("hex");
}
function upper(value) { return String(value == null ? "" : value).trim().toUpperCase(); }
function sameSet(left, right) {
  const a = [...new Set((left || []).map(String))].sort();
  const b = [...new Set((right || []).map(String))].sort();
  return a.length === b.length && a.every((value, index) => value === b[index]);
}
function fieldOps(dataType, dictionary = "") {
  const type = upper(dataType);
  if (type === "CURRENCY" && dictionary) return STRING_OPS;
  if (["INTEGER", "DECIMAL", "NUMBER", "PERCENT", "CURRENCY"].includes(type)) return NUMBER_OPS;
  if (type === "DATE") return DATE_OPS;
  if (type === "BOOLEAN") return BOOLEAN_OPS;
  return STRING_OPS;
}
function fieldType(dataType, dictionary = "") {
  const type = upper(dataType);
  if (type === "CURRENCY" && dictionary) return "string";
  if (["INTEGER", "DECIMAL", "NUMBER", "PERCENT", "CURRENCY"].includes(type)) return "number";
  if (type === "DATE") return "date";
  if (type === "BOOLEAN") return "boolean";
  return "string";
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
function leaves(node, out = []) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node.children)) {
    node.children.forEach((child) => leaves(child, out));
    return out;
  }
  out.push(node);
  return out;
}
function dictMeta(dict, version) {
  const items = (dict.items || []).map((item) => ({ code: item.code, name: item.name || "" }));
  return {
    dictVersion: version,
    dictHash: stableHash(items),
    dictItemCount: items.length,
    dictItems: items
  };
}
function listMeta(list) {
  return {
    listVersion: list.listVersion || "",
    listHash: stableHash(list.items || []),
    listItemCount: (list.items || []).length,
    listItems: list.items || []
  };
}

function fieldMetaFor(rule, fieldsByProduct, condition) {
  const products = Array.isArray(rule.products_json) ? rule.products_json : [];
  let source = condition;
  if (!source) {
    const parsed = parseConditionText(rule.condition_text);
    if (!parsed.ok) throw new Error(`${rule.rule_id} 条件原文无法解析，不能确定字段：${parsed.error}`);
    source = parsed.condition;
  }
  const codes = [...new Set(leaves(source || {}).map((node) => node.field).filter(Boolean))];
  const out = new Map();
  for (const code of codes) {
    const rows = products.map((product) => fieldsByProduct.get(product + "|" + code)).filter(Boolean);
    if (rows.length !== products.length) {
      const missing = products.filter((product) => !fieldsByProduct.get(product + "|" + code));
      throw new Error(`${rule.rule_id} 字段 ${code} 在适用产品中缺失：${missing.join("、")}`);
    }
    const first = rows[0];
    const inconsistent = rows.find((row) => upper(row.data_type) !== upper(first.data_type) || (row.dictionary || "") !== (first.dictionary || ""));
    if (inconsistent) throw new Error(`${rule.rule_id} 字段 ${code} 在适用产品中的类型或字典不一致`);
    if (upper(first.status) !== "ACTIVE") throw new Error(`${rule.rule_id} 字段 ${code} 已停用`);
    out.set(code, first);
  }
  return out;
}

function validateCondition(condition, rule, fieldMeta, context) {
  const errors = [];
  const shapeErrors = validateConditionShape(condition);
  errors.push(...shapeErrors);
  function walk(node, path) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node.children)) {
      (node.children || []).forEach((child, index) => walk(child, path + "." + (index + 1)));
      return;
    }
    if (node.paramId) {
      const param = context.params.get(String(node.paramId));
      if (!param) errors.push(path + " 参数 " + node.paramId + " 不存在");
      else if (!NUMBER_OPS.includes(node.operator)) errors.push(path + " 参数 " + node.paramId + " 不支持运算符 " + node.operator);
      return;
    }
    const code = String(node.field || "");
    const field = fieldMeta.get(code);
    if (!field) {
      errors.push(path + " 字段 " + (code || "（空）") + " 不存在");
      return;
    }
    if (!fieldOps(field.data_type, field.dictionary).includes(node.operator)) {
      errors.push(path + " 字段 " + code + "（" + field.data_type + "）不支持运算符 " + node.operator);
    }
    if (node.operator === "in_list") {
      if (!node.listId || !context.lists.has(String(node.listId))) errors.push(path + " 名单 " + (node.listId || "（空）") + " 不存在");
      if (node.value !== undefined) errors.push(path + " in_list 不能带 value");
      return;
    }
    if (node.operator === "is_null" || node.operator === "is_not_null") {
      if (node.value !== undefined) errors.push(path + " " + node.operator + " 不能带 value");
      return;
    }
    const values = Array.isArray(node.value) ? node.value : [node.value];
    if (["in", "not_in"].includes(node.operator)) {
      if (!Array.isArray(node.value) || !node.value.length) errors.push(path + " " + node.operator + " 需要非空数组 value");
      if (!node.dictCode) errors.push(path + " " + node.operator + " 需要 dictCode");
    }
    if (node.value === undefined || node.value === null || node.value === "") errors.push(path + " 缺少比较值");
    if (node.dictCode) {
      const dict = context.dicts.get(String(node.dictCode));
      if (!dict) errors.push(path + " 字典 " + node.dictCode + " 不存在");
      else {
        const allowed = new Set(dictCodes(dict));
        values.forEach((value) => { if (!allowed.has(String(value))) errors.push(path + " 码值 " + value + " 不在字典 " + node.dictCode); });
      }
    }
    if (field.dictionary) {
      const dict = context.dicts.get(String(field.dictionary));
      if (!dict) errors.push(path + " 字段字典 " + field.dictionary + " 不存在");
      else {
        const allowed = new Set(dictCodes(dict));
        values.forEach((value) => { if (!allowed.has(String(value))) errors.push(path + " 码值 " + value + " 不在字段字典 " + field.dictionary); });
      }
    }
    const type = fieldType(field.data_type, field.dictionary);
    if (type === "boolean") {
      values.forEach((value) => { if (typeof value !== "boolean") errors.push(path + " 字段 " + code + " 需要布尔值"); });
    } else if (type === "number") {
      values.forEach((value) => { if (Number.isNaN(Number(value))) errors.push(path + " 字段 " + code + " 需要数字"); });
    } else if (type === "date") {
      values.forEach((value) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) errors.push(path + " 字段 " + code + " 需要 YYYY-MM-DD 日期"); });
    }
  }
  walk(condition, "condition");
  return errors;
}

function validateResult(rule, result, context) {
  const errors = [];
  if (!result || typeof result !== "object" || Array.isArray(result)) return ["结果不是对象"];
  const routing = upper(rule.rule_type) === "ROUTING";
  const allowed = (key) => {
    const dict = context.dicts.get(RESULT_DICTS[key]);
    return dict ? new Set(dictCodes(dict)) : new Set();
  };
  if (routing) {
    if (!result.level && !result.category) errors.push("路由类必须填写 level 或 category");
    if (result.level && result.category) errors.push("level 和 category 只能二选一");
    if (result.level && !allowed("level").has(String(result.level))) errors.push("level " + result.level + " 不在受控字典");
    if (result.category && !allowed("category").has(String(result.category))) errors.push("category " + result.category + " 不在受控字典");
    if (!result.resultKey) errors.push("路由类必须填写 resultKey");
    else if (!allowed("resultKey").has(String(result.resultKey))) errors.push("resultKey " + result.resultKey + " 不在受控字典");
    return errors;
  }
  if (!result.status) errors.push("资格类必须填写 status");
  else if (!allowed("status").has(String(result.status))) errors.push("status " + result.status + " 不在受控字典");
  if (!result.disposition) errors.push("资格类必须填写 disposition");
  else if (!allowed("disposition").has(String(result.disposition))) errors.push("disposition " + result.disposition + " 不在受控字典");
  if (!result.reasonCode) errors.push("资格类必须填写 reasonCode");
  else if (!allowed("reasonCode").has(String(result.reasonCode))) errors.push("reasonCode " + result.reasonCode + " 不在受控字典");
  if (result.reason != null && String(result.reason).length > 200) errors.push("reason 不能超过 200 字");
  return errors;
}

function migrateNode(node, rule, fieldMeta, context) {
  if (!node || typeof node !== "object") return node;
  if (Array.isArray(node.children)) {
    return { ...node, children: node.children.map((child) => migrateNode(child, rule, fieldMeta, context)) };
  }
  const field = fieldMeta.get(String(node.field || ""));
  if (!field) throw new Error(`${rule.rule_id} 条件字段 ${node.field} 没有字段元数据`);
  if (node.literalList) {
    const listMatches = [...context.lists.values()].filter((list) => sameSet(node.value, listValues(list, node.field)));
    if (listMatches.length === 1) {
      const list = listMatches[0];
      return { type: "condition", field: node.field, operator: "in_list", listId: list.listId, ...listMeta(list) };
    }
    if (listMatches.length > 1) throw new Error(`${rule.rule_id} 字段 ${node.field} 的内联集合匹配多个名单，停止`);
    const dictCode = field.dictionary;
    const dict = dictCode ? context.dicts.get(String(dictCode)) : null;
    if (!dict) throw new Error(`${rule.rule_id} 字段 ${node.field} 的内联集合没有可绑定名单或字典`);
    const allowed = new Set(dictCodes(dict));
    const bad = (node.value || []).filter((value) => !allowed.has(String(value)));
    if (bad.length) throw new Error(`${rule.rule_id} 字段 ${node.field} 码值不在 ${dictCode}：${bad.join("、")}`);
    return { type: "condition", field: node.field, operator: "in", value: node.value, dictCode, ...dictMeta(dict, context.version) };
  }
  if (["in", "not_in"].includes(node.operator)) {
    const dictCode = field.dictionary;
    const dict = dictCode ? context.dicts.get(String(dictCode)) : null;
    if (!dict) throw new Error(`${rule.rule_id} 字段 ${node.field} 的 ${node.operator} 没有可绑定字典`);
    const allowed = new Set(dictCodes(dict));
    const values = Array.isArray(node.value) ? node.value : [node.value];
    const bad = values.filter((value) => !allowed.has(String(value)));
    if (bad.length) throw new Error(`${rule.rule_id} 字段 ${node.field} 码值不在 ${dictCode}：${bad.join("、")}`);
    return { ...node, dictCode, ...dictMeta(dict, context.version) };
  }
  if (["eq", "neq"].includes(node.operator) && field.dictionary) {
    const dict = context.dicts.get(String(field.dictionary));
    if (!dict) throw new Error(`${rule.rule_id} 字段 ${node.field} 引用的字典 ${field.dictionary} 不存在`);
    const allowed = new Set(dictCodes(dict));
    const values = Array.isArray(node.value) ? node.value : [node.value];
    const bad = values.filter((value) => !allowed.has(String(value)));
    if (bad.length) throw new Error(`${rule.rule_id} 字段 ${node.field} 码值不在 ${field.dictionary}：${bad.join("、")}`);
    return { ...node, dictCode: field.dictionary, ...dictMeta(dict, context.version) };
  }
  return node;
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
function compareValues(actual, expected, operator) {
  const a = Number(actual);
  const b = Number(expected);
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  if (operator === "gt") return a > b;
  if (operator === "gte") return a >= b;
  if (operator === "lt") return a < b;
  if (operator === "lte") return a <= b;
  return false;
}
function evaluateNode(node, row, lists) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node.children)) {
    if (node.op === "or") return node.children.some((child) => evaluateNode(child, row, lists));
    return node.children.every((child) => evaluateNode(child, row, lists));
  }
  const { present, value } = fieldValue(row, node.field);
  if (node.operator === "is_null") return isEmptyValue(value, present);
  if (node.operator === "is_not_null") return !isEmptyValue(value, present);
  if (!present) return false;
  if (node.operator === "eq") return scalarEqual(value, node.value);
  if (node.operator === "neq") return !scalarEqual(value, node.value);
  if (node.operator === "gt" || node.operator === "gte" || node.operator === "lt" || node.operator === "lte") {
    return compareValues(value, node.value, node.operator);
  }
  if (node.operator === "in") return (node.value || []).some((item) => scalarEqual(value, item));
  if (node.operator === "not_in") return !(node.value || []).some((item) => scalarEqual(value, item));
  if (node.operator === "in_list") {
    const list = lists.get(String(node.listId || ""));
    if (!list) return false;
    return listValues(list, node.field).some((item) => scalarEqual(value, item));
  }
  if (node.operator === "contains") return String(value).includes(String(node.value));
  if (node.operator === "not_contains") return !String(value).includes(String(node.value));
  return false;
}
function evaluate(targets, ast, lists) {
  let hits = 0;
  const flags = targets.map((row) => {
    const values = row && row.values && typeof row.values === "object" ? row.values : row;
    const hit = evaluateNode(ast, values, lists);
    if (hit) hits += 1;
    return hit;
  });
  return { total: targets.length, hits, flags };
}
function probeRows(condition) {
  const rows = [{}];
  for (const node of leaves(condition)) {
    if (!node || node.paramId) continue;
    const field = node.field;
    if (node.operator === "is_null" || node.operator === "is_not_null") {
      rows.push({ [field]: null }, { [field]: "" }, { [field]: 0 }, { [field]: "X" });
    } else if (typeof node.value === "boolean") {
      rows.push({ [field]: true }, { [field]: false });
    } else if (typeof node.value === "number") {
      rows.push({ [field]: node.value }, { [field]: Number(node.value) + 1 }, { [field]: 0 }, { [field]: -1 });
    } else if (Array.isArray(node.value)) {
      rows.push({ [field]: node.value[0] }, { [field]: "X" }, { [field]: "" });
    } else {
      rows.push({ [field]: node.value }, { [field]: String(node.value) + "_X" }, { [field]: "" });
    }
  }
  return rows;
}

function checkEquivalence(rule, oldAst, newAst, scoped, allRows, context) {
  const beforeAll = evaluate(allRows, oldAst, context.lists);
  const afterAll = evaluate(allRows, newAst, context.lists);
  const beforeScoped = evaluate(scoped, oldAst, context.lists);
  const afterScoped = evaluate(scoped, newAst, context.lists);
  const diffAll = beforeAll.flags.reduce((n, value, index) => n + (value === afterAll.flags[index] ? 0 : 1), 0);
  const diffScoped = beforeScoped.flags.reduce((n, value, index) => n + (value === afterScoped.flags[index] ? 0 : 1), 0);
  const probes = probeRows(oldAst);
  const probeBefore = evaluate(probes, oldAst, context.lists);
  const probeAfter = evaluate(probes, newAst, context.lists);
  const probeDiff = probeBefore.flags.reduce((n, value, index) => n + (value === probeAfter.flags[index] ? 0 : 1), 0);
  if (diffAll !== 0 || diffScoped !== 0 || probeDiff !== 0) {
    throw new Error(`${rule.rule_id} 等价性失败：全库 ${diffAll}，适用记录 ${diffScoped}，合成样本 ${probeDiff}；停止迁移`);
  }
  return { beforeAll, afterAll, beforeScoped, afterScoped, diffAll, diffScoped, probeBefore, probeAfter, probeDiff };
}

function validateStored(rule, context, fieldMeta) {
  const stored = parseJson(rule.condition_json, null);
  if (!stored) throw new Error(`${rule.rule_id} 已是 STRUCTURED 但 condition_json 为空`);
  const text = renderConditionText(stored);
  const hash = conditionHash(stored, "STRUCTURED", text);
  if (rule.condition_hash && rule.condition_hash !== hash) throw new Error(`${rule.rule_id} condition_hash 与 condition_json 不一致`);
  if (rule.condition_text && rule.condition_text !== text) throw new Error(`${rule.rule_id} condition_text 与 condition_json 不一致`);
  const result = parseJson(rule.result_json, null);
  if (!result) throw new Error(`${rule.rule_id} 已是 STRUCTURED 但 result_json 为空`);
  if (renderResultText(result) !== String(rule.result_text || "").trim()) throw new Error(`${rule.rule_id} result_text 与 result_json 不一致`);
  const errors = validateCondition(stored, rule, fieldMeta, context);
  errors.push(...validateResult(rule, result, context));
  if (errors.length) throw new Error(`${rule.rule_id} 已结构化校验失败：${errors.slice(0, 5).join("；")}`);
  return { condition: stored, text, hash, result };
}

async function loadContext(conn, jurisdiction, version) {
  const [productRows] = await conn.query("SELECT code, name, status FROM liquidity_product WHERE jurisdiction = ? AND rule_version = ? ORDER BY code", [jurisdiction, version]);
  const [fieldRows] = await conn.query(
    "SELECT product_code, field_code, field_name, data_type, dictionary, status FROM liquidity_product_field WHERE jurisdiction = ? AND rule_version = ?",
    [jurisdiction, version]
  );
  const [paramRows] = await conn.query("SELECT param_id, name, value, basis FROM liquidity_param WHERE jurisdiction = ? AND rule_version = ?", [jurisdiction, version]);
  const [listRows] = await conn.query("SELECT list_id, title, list_version, items_json FROM liquidity_list WHERE jurisdiction = ? AND rule_version = ?", [jurisdiction, version]);
  const [dictRows] = await conn.query("SELECT dict_code, dict_name, status FROM liquidity_dictionary WHERE jurisdiction = ? AND rule_version = ?", [jurisdiction, version]);
  const [dictItemRows] = await conn.query(
    "SELECT dict_code, item_code, item_name, status FROM liquidity_dictionary_item WHERE jurisdiction = ? AND rule_version = ? ORDER BY dict_code, sort_order, id",
    [jurisdiction, version]
  );
  const fieldsByProduct = new Map(fieldRows.map((row) => [row.product_code + "|" + row.field_code, row]));
  const lists = new Map(listRows.map((row) => [row.list_id, {
    listId: row.list_id, title: row.title || "", listVersion: row.list_version || "", items: parseJson(row.items_json, []) || []
  }]));
  const dicts = new Map(dictRows.map((row) => [row.dict_code, {
    dictCode: row.dict_code, dictName: row.dict_name || "", status: row.status || "",
    items: dictItemRows.filter((item) => item.dict_code === row.dict_code && item.status === "ACTIVE").map((item) => ({ code: item.item_code, name: item.item_name || "" }))
  }]));
  const params = new Map(paramRows.map((row) => [row.param_id, row]));
  return { version, jurisdiction, productRows, fieldRows, paramRows, listRows, dictRows, dictItemRows, fieldsByProduct, lists, dicts, params };
}

async function loadRecords(conn) {
  const [records] = await conn.query("SELECT id, dataset_id, product_code, input_version, raw_json FROM hqla_record ORDER BY id");
  const [mappings] = await conn.query("SELECT dataset_id, product_code, field_code, source_column FROM hqla_field_mapping");
  const mappingByKey = new Map();
  for (const row of mappings) {
    const key = row.dataset_id + "|" + row.product_code;
    if (!mappingByKey.has(key)) mappingByKey.set(key, {});
    mappingByKey.get(key)[row.field_code] = row.source_column;
  }
  return records.map((record) => {
    const raw = parseJson(record.raw_json, {}) || {};
    const mapped = mappingByKey.get(record.dataset_id + "|" + record.product_code) || {};
    const values = {};
    for (const [field, source] of Object.entries(mapped)) values[field] = raw[source];
    for (const [field, value] of Object.entries(raw)) if (!Object.prototype.hasOwnProperty.call(values, field)) values[field] = value;
    return { ...record, values };
  });
}

function refsLabel(condition) {
  const refs = [];
  for (const node of leaves(condition)) {
    if (!node || node.paramId) continue;
    if (node.listId) refs.push("LIST:" + node.listId);
    if (node.dictCode) refs.push("DICT:" + node.dictCode + "[" + (Array.isArray(node.value) ? node.value.join(",") : node.value) + "]");
  }
  return [...new Set(refs)].join("；") || "-";
}
function resultLabel(rule, result) {
  if (upper(rule.rule_type) === "ROUTING") return "level=" + (result.level || "-") + " category=" + (result.category || "-") + " key=" + (result.resultKey || "-");
  return "status=" + (result.status || "-") + " disposition=" + (result.disposition || "-") + " reason=" + (result.reasonCode || "-");
}

async function main() {
  const versionArg = argument("version", "HK-SA-2026.1");
  const jurisdiction = argument("jurisdiction", "HK").toUpperCase();
  const envPath = resolve(ROOT, argument("env-file", "server/.env"));
  const prefix = argument("prefix", "MYSQL_");
  const actor = argument("actor", "migrate-liquidity-rules-r62");
  const allowQaDatabase = argument("allow-qa-db", "");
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
  if (String(config.database).includes("qa") && allowQaDatabase !== config.database) {
    throw new Error("拒绝在 QA 库执行迁移：" + config.database + "；如确认是 QA 复测，请显式传 --allow-qa-db " + config.database);
  }
  if (allowQaDatabase && allowQaDatabase !== config.database) {
    throw new Error("--allow-qa-db 与连接库不一致：" + allowQaDatabase + " / " + config.database);
  }

  const conn = await mysql.createConnection(config);
  try {
    const [versions] = await conn.query("SELECT id, status FROM rule_version WHERE jurisdiction = ? AND version = ? LIMIT 1", [jurisdiction, versionArg]);
    if (!versions.length) throw new Error(`没有版本 ${jurisdiction}/${versionArg}`);
    if (versions[0].status !== "draft") throw new Error(`版本 ${jurisdiction}/${versionArg} 当前为 ${versions[0].status}，不是 draft；停止迁移`);

    const [columns] = await conn.query(
      "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_rule'"
    );
    const columnSet = new Set(columns.map((row) => row.COLUMN_NAME));
    const missingColumns = REQUIRED_COLUMNS.filter((name) => !columnSet.has(name));
    if (missingColumns.length) throw new Error("liquidity_rule 缺少列：" + missingColumns.join("、") + "；请先执行 sql/010_liquidity_rule_condition.sql");
    const [tables] = await conn.query(
      "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('liquidity_rule_revision','operation_log')"
    );
    const tableSet = new Set(tables.map((row) => row.TABLE_NAME));
    if (!tableSet.has("liquidity_rule_revision") || !tableSet.has("operation_log")) {
      throw new Error("缺少 liquidity_rule_revision 或 operation_log；请先执行 sql/010_liquidity_rule_condition.sql");
    }

    const context = await loadContext(conn, jurisdiction, versionArg);
    const allRows = await loadRecords(conn);
    const [rules] = await conn.query(
      "SELECT * FROM liquidity_rule WHERE jurisdiction = ? AND rule_version = ? ORDER BY rule_id",
      [jurisdiction, versionArg]
    );
    if (!rules.length) throw new Error("当前版本没有规则");
    const plan = [];
    let textCount = 0;

    for (const rule of rules) {
      const mode = rule.condition_mode || "TEXT_FALLBACK";
      const products = Array.isArray(rule.products_json) ? rule.products_json : [];
      const scoped = allRows.filter((row) => products.includes(row.product_code));
      if (mode === "STRUCTURED") {
        if (!rule.condition_text_original) throw new Error(`${rule.rule_id} 已结构化但缺少 condition_text_original，疑似半迁移，停止`);
        const storedCondition = parseJson(rule.condition_json, null);
        if (!storedCondition) throw new Error(`${rule.rule_id} 已结构化但 condition_json 为空`);
        const fieldMeta = fieldMetaFor(rule, context.fieldsByProduct, storedCondition);
        const stored = validateStored(rule, context, fieldMeta);
        plan.push({ rule, action: "SKIP", migrated: stored });
        console.log(`[SKIP] ${rule.rule_id} | stored=OK | text=OK | refs=${refsLabel(stored.condition)} | result=OK(${resultLabel(rule, stored.result)})`);
        continue;
      }
      if (mode !== "TEXT_FALLBACK") throw new Error(`${rule.rule_id} 未知 condition_mode：${mode}`);
      if (rule.condition_text_original) throw new Error(`${rule.rule_id} TEXT_FALLBACK 但已有 condition_text_original，疑似半迁移，停止`);
      textCount += 1;
      const parsed = parseConditionText(rule.condition_text);
      if (!parsed.ok) throw new Error(`${rule.rule_id} 原文无法解析：${parsed.error}；停止迁移`);
      const fieldMeta = fieldMetaFor(rule, context.fieldsByProduct, parsed.condition);
      const rendered = renderConditionText(parsed.condition);
      if (rendered !== String(rule.condition_text || "").trim()) {
        throw new Error(`${rule.rule_id} 文本不一致：原文 ${rule.condition_text} / 重生成 ${rendered}；停止迁移`);
      }
      const migratedCondition = migrateNode(parsed.condition, rule, fieldMeta, context);
      const migratedText = renderConditionText(migratedCondition);
      if (migratedText !== String(rule.condition_text || "").trim()) {
        throw new Error(`${rule.rule_id} 迁移后文本不一致：原文 ${rule.condition_text} / 迁移后 ${migratedText}；停止迁移`);
      }
      const conditionErrors = validateCondition(migratedCondition, rule, fieldMeta, context);
      if (conditionErrors.length) throw new Error(`${rule.rule_id} 字段/运算符/名单/字典检查失败：${conditionErrors.slice(0, 5).join("；")}；停止迁移`);
      const result = resultFromText(rule.result_text);
      const resultText = renderResultText(result);
      if (resultText !== String(rule.result_text || "").trim()) {
        throw new Error(`${rule.rule_id} 结果文本不一致：原文 ${rule.result_text} / 重生成 ${resultText}；停止迁移`);
      }
      const resultErrors = validateResult(rule, result, context);
      if (resultErrors.length) throw new Error(`${rule.rule_id} 结果码检查失败：${resultErrors.slice(0, 5).join("；")}；停止迁移`);
      const conditionHashValue = conditionHash(migratedCondition, "STRUCTURED", migratedText);
      const equivalence = checkEquivalence(rule, parsed.condition, migratedCondition, scoped, allRows, context);
      plan.push({
        rule,
        action: "MIGRATE",
        migrated: {
          condition: migratedCondition,
          conditionText: migratedText,
          conditionVersion: 1,
          conditionHash: conditionHashValue,
          result,
          resultText
        },
        equivalence
      });
      console.log(
        `[DRY] ${rule.rule_id} | text=OK | fields=OK(${fieldMeta.size}) | refs=${refsLabel(migratedCondition)} | result=OK(${resultLabel(rule, result)}) | eq=OK(all ${equivalence.beforeAll.hits}/${equivalence.beforeAll.total}, scoped ${equivalence.beforeScoped.hits}/${equivalence.beforeScoped.total}, probes ${equivalence.probeBefore.total}, diff 0)`
      );
    }

    const migrateCount = plan.filter((item) => item.action === "MIGRATE").length;
    const skipCount = plan.filter((item) => item.action === "SKIP").length;
    console.log(`[SUMMARY] total=${rules.length} textFallback=${textCount} migrate=${migrateCount} skip=${skipCount}`);
    if (dryRun) {
      console.log(`[DRY-RUN] 未写入数据库。文本一致性 ${textCount}/${textCount}，全部检查通过。`);
      return;
    }
    if (!migrateCount) {
      console.log("[APPLY] 没有需要迁移的 TEXT_FALLBACK 规则；幂等结束。");
      return;
    }

    const applied = [];
    await conn.beginTransaction();
    try {
      for (const item of plan) {
        if (item.action !== "MIGRATE") continue;
        const rule = item.rule;
        const revision = Number(rule.revision) || 1;
        const nextRevision = revision + 1;
        const [locked] = await conn.query("SELECT * FROM liquidity_rule WHERE id = ? FOR UPDATE", [rule.id]);
        if (!locked.length) throw new Error(`${rule.rule_id} 在事务中不存在`);
        if (Number(locked[0].revision) !== revision) throw new Error(`${rule.rule_id} 修订号已变化（期望 ${revision}，实际 ${locked[0].revision}）`);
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
          conditionMode: "STRUCTURED", conditionVersion: item.migrated.conditionVersion,
          condition: item.migrated.condition, conditionText: item.migrated.conditionText,
          conditionHash: item.migrated.conditionHash, conditionTextOriginal: rule.condition_text,
          result: item.migrated.result, resultText: item.migrated.resultText, revision: nextRevision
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
        applied.push({ ruleId: rule.rule_id, revision: nextRevision });
      }
      await conn.commit();
    } catch (error) {
      await conn.rollback();
      throw error;
    }
    console.log(`[APPLY] 已提交 ${applied.length} 条；version ${versionArg} 保持 draft，未发布。`);

    const [afterRules] = await conn.query(
      "SELECT * FROM liquidity_rule WHERE jurisdiction = ? AND rule_version = ? ORDER BY rule_id",
      [jurisdiction, versionArg]
    );
    const afterContext = await loadContext(conn, jurisdiction, versionArg);
    let textFallback = 0;
    for (const rule of afterRules) {
      if ((rule.condition_mode || "TEXT_FALLBACK") !== "STRUCTURED") textFallback += 1;
      const storedCondition = parseJson(rule.condition_json, null);
      if (!storedCondition) throw new Error(`${rule.rule_id} 迁移后 condition_json 为空`);
      const fieldMeta = fieldMetaFor(rule, afterContext.fieldsByProduct, storedCondition);
      validateStored(rule, afterContext, fieldMeta);
    }
    console.log(`[VERIFY] structured=${afterRules.length - textFallback}/${afterRules.length} textFallback=${textFallback}`);

    for (const id of SAMPLE_IDS) {
      const rule = afterRules.find((item) => item.rule_id === id);
      if (!rule) throw new Error(`抽检规则 ${id} 不存在`);
      if (!rule.condition_text_original) throw new Error(`抽检规则 ${id} 缺少 condition_text_original`);
      const oldParsed = parseConditionText(rule.condition_text_original);
      if (!oldParsed.ok) throw new Error(`抽检规则 ${id} 原文无法解析：${oldParsed.error}`);
      const newCondition = parseJson(rule.condition_json, null);
      const products = Array.isArray(rule.products_json) ? rule.products_json : [];
      const scoped = allRows.filter((row) => products.includes(row.product_code));
      const result = checkEquivalence(rule, oldParsed.condition, newCondition, scoped, allRows, afterContext);
      console.log(
        `[SAMPLE] ${rule.rule_id} | all ${result.beforeAll.hits}/${result.beforeAll.total} → ${result.afterAll.hits}/${result.afterAll.total} diff ${result.diffAll} | scoped ${result.beforeScoped.hits}/${result.beforeScoped.total} → ${result.afterScoped.hits}/${result.afterScoped.total} diff ${result.diffScoped} | probes ${result.probeBefore.total} diff ${result.probeDiff}`
      );
    }

    const gateIssues = liquidityRulePublishIssues({
      liquidity_rule: afterRules,
      liquidity_product_field: afterContext.fieldRows,
      liquidity_list: afterContext.listRows,
      liquidity_dictionary: afterContext.dictRows,
      liquidity_dictionary_item: afterContext.dictItemRows,
      liquidity_param: afterContext.paramRows
    });
    const byCode = {};
    gateIssues.forEach((issue) => { byCode[issue.code] = (byCode[issue.code] || 0) + 1; });
    console.log(`[GATE] issues=${gateIssues.length} byCode=${JSON.stringify(byCode)}`);
    for (const issue of gateIssues.slice(0, 20)) console.log(`[GATE-ISSUE] ${issue.ruleId} ${issue.code} ${issue.message}`);
    if (gateIssues.some((issue) => issue.code === "TEXT_FALLBACK")) {
      throw new Error("发布门禁仍有 TEXT_FALLBACK 阻断项");
    }
    console.log(`[DONE] applied=${applied.length} sqlRevisions=OK operationLogs=OK gateTextFallback=0`);
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error("迁移失败：" + (error && error.message ? error.message : error));
  process.exitCode = 1;
});
