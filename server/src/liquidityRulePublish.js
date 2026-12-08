/**
 * 流动性规则发布门禁（BE-7）。
 *
 * 只检查新发布快照；已发布版本读取和既有快照不受影响。
 * 阻断项：TEXT_FALLBACK、引用无效、condition_hash 不一致、condition_text 与结构不一致。
 */

import {
  conditionHash, parseJson, renderConditionText, renderResultText, validateConditionShape
} from "./liquidityRuleModel.js";

const STRING_OPS = ["eq", "neq", "in", "not_in", "in_list", "contains", "not_contains", "is_null", "is_not_null"];
const NUMBER_OPS = ["eq", "neq", "gt", "gte", "lt", "lte", "in", "not_in", "is_null", "is_not_null"];
const DATE_OPS = ["eq", "neq", "gt", "gte", "lt", "lte", "is_null", "is_not_null"];
const BOOLEAN_OPS = ["eq", "is_null", "is_not_null"];

function upper(value) { return String(value == null ? "" : value).trim().toUpperCase(); }
function opsFor(dataType, dictionary = "") {
  const type = upper(dataType);
  if (type === "CURRENCY" && dictionary) return STRING_OPS;
  if (["INTEGER", "DECIMAL", "NUMBER", "PERCENT", "CURRENCY"].includes(type)) return NUMBER_OPS;
  if (type === "DATE") return DATE_OPS;
  if (type === "BOOLEAN") return BOOLEAN_OPS;
  return STRING_OPS;
}
function issue(ruleId, code, message) {
  return { ruleId, code, message };
}

/**
 * 纯函数：传入 rawConfig(row).liquidity，返回门禁问题列表。
 * 空数组表示可发布。
 */
export function liquidityRulePublishIssues(liquidity = {}) {
  const rules = liquidity.liquidity_rule || [];
  const fields = liquidity.liquidity_product_field || [];
  const lists = new Set((liquidity.liquidity_list || []).map((row) => String(row.list_id || "")));
  const dictionaries = new Map();
  (liquidity.liquidity_dictionary || []).forEach((row) => dictionaries.set(String(row.dict_code || ""), new Set()));
  (liquidity.liquidity_dictionary_item || []).forEach((row) => {
    const dict = dictionaries.get(String(row.dict_code || ""));
    if (dict && (!row.status || row.status === "ACTIVE")) dict.add(String(row.item_code || ""));
  });
  const params = new Set((liquidity.liquidity_param || []).map((row) => String(row.param_id || "")));
  const fieldMap = new Map();
  fields.forEach((row) => {
    const key = String(row.product_code || "") + "|" + String(row.field_code || "");
    fieldMap.set(key, row);
  });
  const issues = [];

  for (const rule of rules) {
    const ruleId = String(rule.rule_id || "");
    // 停用规则不参与发布门禁；保留在库内用于修订、审计和回滚。
    if (String(rule.status || "ACTIVE").trim().toUpperCase() === "DISABLED") continue;
    const mode = String(rule.condition_mode || "TEXT_FALLBACK");
    if (mode !== "STRUCTURED") {
      issues.push(issue(ruleId, "TEXT_FALLBACK", "规则仍是 TEXT_FALLBACK，不能发布"));
      continue;
    }
    const condition = parseJson(rule.condition_json, null);
    if (!condition) {
      issues.push(issue(ruleId, "MISSING_CONDITION", "condition_json 为空"));
      continue;
    }
    const shapeErrors = validateConditionShape(condition);
    shapeErrors.forEach((text) => issues.push(issue(ruleId, "INVALID_CONDITION", text)));
    const conditionText = renderConditionText(condition);
    if (String(rule.condition_text || "") !== conditionText) {
      issues.push(issue(ruleId, "TEXT_MISMATCH", "condition_text 与 condition_json 生成文本不一致"));
    }
    const expectedHash = conditionHash(condition, "STRUCTURED", conditionText);
    if (!rule.condition_hash || String(rule.condition_hash) !== expectedHash) {
      issues.push(issue(ruleId, "HASH_MISMATCH", "condition_hash 与 condition_json 不一致"));
    }
    const result = parseJson(rule.result_json, null);
    if (!result) {
      issues.push(issue(ruleId, "MISSING_RESULT", "result_json 为空"));
    } else if (renderResultText(result) !== String(rule.result_text || "").trim()) {
      issues.push(issue(ruleId, "RESULT_MISMATCH", "result_text 与 result_json 不一致"));
    }
    const products = parseJson(rule.products_json, []) || [];
    if (!products.length) issues.push(issue(ruleId, "NO_PRODUCT", "规则没有适用产品"));

    function walk(node, path) {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node.children)) {
        node.children.forEach((child, index) => walk(child, path + "." + (index + 1)));
        return;
      }
      if (node.paramId) {
        if (!params.has(String(node.paramId))) {
          issues.push(issue(ruleId, "INVALID_PARAM", path + " 参数 " + node.paramId + " 不存在"));
        }
        return;
      }
      const fieldCode = String(node.field || "");
      if (!fieldCode) {
        issues.push(issue(ruleId, "INVALID_FIELD", path + " 缺少字段"));
        return;
      }
      let firstField = null;
      for (const product of products) {
        const field = fieldMap.get(String(product) + "|" + fieldCode);
        if (!field) {
          issues.push(issue(ruleId, "INVALID_FIELD", path + " 字段 " + fieldCode + " 在产品 " + product + " 不存在"));
          continue;
        }
        if (field.status && field.status !== "ACTIVE") {
          issues.push(issue(ruleId, "INACTIVE_FIELD", path + " 字段 " + fieldCode + " 在产品 " + product + " 已停用"));
        }
        if (!firstField) firstField = field;
      }
      if (firstField && !opsFor(firstField.data_type, firstField.dictionary).includes(node.operator)) {
        issues.push(issue(ruleId, "INVALID_OPERATOR", path + " 字段 " + fieldCode + " 不支持运算符 " + node.operator));
      }
      if (node.operator === "in_list") {
        if (!node.listId || !lists.has(String(node.listId))) {
          issues.push(issue(ruleId, "INVALID_LIST", path + " 名单 " + (node.listId || "（空）") + " 不存在"));
        }
        return;
      }
      if (node.operator === "is_null" || node.operator === "is_not_null") return;
      if (node.dictCode) {
        const dict = dictionaries.get(String(node.dictCode));
        if (!dict) {
          issues.push(issue(ruleId, "INVALID_DICT", path + " 字典 " + node.dictCode + " 不存在"));
        } else {
          const values = Array.isArray(node.value) ? node.value : [node.value];
          values.forEach((value) => {
            if (value != null && value !== "" && !dict.has(String(value))) {
              issues.push(issue(ruleId, "INVALID_DICT_VALUE", path + " 码值 " + value + " 不在字典 " + node.dictCode));
            }
          });
        }
      }
    }
    walk(condition, "condition");
  }
  return issues;
}

export function liquidityRulePublishOk(liquidity = {}) {
  const issues = liquidityRulePublishIssues(liquidity);
  return { ok: issues.length === 0, issues };
}
