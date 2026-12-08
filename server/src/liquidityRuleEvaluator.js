/**
 * 流动性规则求值：纯函数，不读库、不写库。
 *
 * 试跑和后续正式计算共用这一份实现；调用方负责把规则条件、事实、名单、
 * 字典和前置规则准备好传入。不要在其他文件里再写一套条件判断。
 */

import { EMPTY_REASON, emptyReason, isEmptyValue } from "./liquidityRuleValues.js";

export const TRIAL_STATE_LABEL = {
  HIT: "命中",
  CONDITION_FALSE: "条件不成立",
  FIELD_MISSING: "字段缺失",
  SHADOWED: "被更高优先级遮蔽"
};

function display(value) {
  if (value === undefined) return "缺键";
  if (value === null) return "NULL";
  if (typeof value === "string") return value === "" ? "空串" : JSON.stringify(value);
  if (Array.isArray(value)) return value.length ? JSON.stringify(value) : "空数组";
  if (value && typeof value === "object") return Object.keys(value).length ? JSON.stringify(value) : "空对象";
  return String(value);
}

function listValues(list, field) {
  return ((list && list.items) || []).map((item) => {
    if (item && Object.prototype.hasOwnProperty.call(item, field)) return item[field];
    if (item && Object.prototype.hasOwnProperty.call(item, "code")) return item.code;
    if (item && Object.prototype.hasOwnProperty.call(item, "value")) return item.value;
    if (item && Object.prototype.hasOwnProperty.call(item, "id")) return item.id;
    return "";
  }).filter((value) => value !== "" && value != null);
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

function compare(actual, expected, operator) {
  const a = Number(actual);
  const b = Number(expected);
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  if (operator === "gt") return a > b;
  if (operator === "gte") return a >= b;
  if (operator === "lt") return a < b;
  if (operator === "lte") return a <= b;
  return false;
}

function fieldEntry(fields, key) {
  return fields[key] || { present: false, value: undefined, mapped: false, source: "", reason: "NO_MAPPING" };
}

function dictionaryOf(dictionaries, code) {
  if (!code || !dictionaries) return null;
  if (typeof dictionaries.get === "function") return dictionaries.get(String(code)) || null;
  return dictionaries[String(code)] || null;
}

function fieldNameOf(entry, key, options) {
  if (entry && entry.name) return String(entry.name);
  const names = options.fieldNames || {};
  return names[key] ? String(names[key]) : "";
}

export function missingReason(leaf) {
  if (!leaf.mapped) return `字段 ${leaf.field} 未映射（配置问题）`;
  if (leaf.emptyReason === EMPTY_REASON.EMPTY_STRING) return `字段 ${leaf.field} 为空字符串`;
  if (leaf.emptyReason === EMPTY_REASON.NULL) return `字段 ${leaf.field} 为 NULL`;
  if (leaf.emptyReason === EMPTY_REASON.MISSING) return `字段 ${leaf.field} 缺键`;
  if (leaf.emptyReason === EMPTY_REASON.EMPTY_ARRAY) return `字段 ${leaf.field} 为空数组`;
  if (leaf.emptyReason === EMPTY_REASON.EMPTY_OBJECT) return `字段 ${leaf.field} 为空对象`;
  return `字段 ${leaf.field} 为空`;
}

/**
 * 求值一条规则条件。
 *
 * @param {object} node condition_json（group 或 condition）
 * @param {object|Map} facts field_code -> { present, value, mapped, reason, name? }
 * @param {object} [options]
 * @param {Map|object} [options.lists] listId -> { items: [...] }
 * @param {Map|object} [options.params] paramId -> value
 * @param {Map|object} [options.dictionaries] dictCode -> { title, items }
 * @param {object} [options.fieldNames] field_code -> 中文名
 * @returns {{ ok: boolean, leaves: Array }}
 */
export function evaluateCondition(node, facts = {}, options = {}) {
  const lists = options.lists || new Map();
  const params = options.params || new Map();
  if (!node || typeof node !== "object") return { ok: false, leaves: [] };
  if (Array.isArray(node.children)) {
    const children = node.children.map((child) => evaluateCondition(child, facts, options));
    let ok;
    if (node.op === "or") ok = children.some((child) => child.ok);
    else if (node.op === "not") ok = !children.some((child) => child.ok);
    else ok = children.every((child) => child.ok);
    return { ok, leaves: children.flatMap((child) => child.leaves) };
  }
  const key = node.field || node.paramId;
  let entry;
  if (node.paramId) {
    const value = typeof params.get === "function" ? params.get(String(node.paramId)) : params[String(node.paramId)];
    entry = {
      present: value !== undefined, value, mapped: true, source: "PARAM",
      reason: value === undefined ? EMPTY_REASON.MISSING : EMPTY_REASON.HAS_VALUE
    };
  } else {
    entry = fieldEntry(facts, key);
  }
  const empty = isEmptyValue(entry.value, entry.present);
  const dictionary = dictionaryOf(options.dictionaries, node.dictCode);
  const leaf = {
    field: node.field || node.paramId || "",
    fieldName: fieldNameOf(entry, key, options),
    dictCode: node.dictCode || "",
    dictionaryTitle: dictionary ? String(dictionary.title || dictionary.name || "") : "",
    operator: node.operator || "",
    expected: node.operator === "in_list" ? `名单 ${node.listId || ""}` : (Array.isArray(node.value) ? node.value : node.value),
    actual: entry.present ? entry.value : undefined,
    present: entry.present,
    mapped: !!entry.mapped,
    emptyReason: entry.reason || emptyReason(entry.value, entry.present),
    ok: false,
    missing: false,
    referenceError: ""
  };
  if (node.operator === "is_null") {
    leaf.ok = empty;
    return { ok: leaf.ok, leaves: [leaf] };
  }
  if (node.operator === "is_not_null") {
    leaf.ok = !empty;
    leaf.missing = empty;
    return { ok: leaf.ok, leaves: [leaf] };
  }
  if (empty) {
    leaf.missing = true;
    return { ok: false, leaves: [leaf] };
  }
  if (node.operator === "eq") leaf.ok = scalarEqual(entry.value, node.value);
  else if (node.operator === "neq") leaf.ok = !scalarEqual(entry.value, node.value);
  else if (node.operator === "gt" || node.operator === "gte" || node.operator === "lt" || node.operator === "lte") {
    leaf.ok = compare(entry.value, node.value, node.operator);
  } else if (node.operator === "in") {
    leaf.ok = (node.value || []).some((value) => scalarEqual(entry.value, value));
  } else if (node.operator === "not_in") {
    leaf.ok = !(node.value || []).some((value) => scalarEqual(entry.value, value));
  } else if (node.operator === "in_list") {
    const list = typeof lists.get === "function" ? lists.get(String(node.listId || "")) : lists[String(node.listId || "")];
    if (!list) {
      leaf.referenceError = "名单 " + (node.listId || "") + " 不存在";
      leaf.ok = false;
    } else {
      leaf.ok = listValues(list, node.field).some((value) => scalarEqual(entry.value, value));
    }
  } else if (node.operator === "contains") {
    leaf.ok = String(entry.value).includes(String(node.value));
  } else if (node.operator === "not_contains") {
    leaf.ok = !String(entry.value).includes(String(node.value));
  } else {
    leaf.referenceError = "不支持的运算符 " + (node.operator || "");
    leaf.ok = false;
  }
  return { ok: leaf.ok, leaves: [leaf] };
}

export function trialStateFor(evaluation, shadowedBy = null) {
  if (evaluation.ok) {
    const emptyHits = evaluation.leaves.filter((leaf) => leaf.ok && leaf.emptyReason !== EMPTY_REASON.HAS_VALUE);
    const why = emptyHits.length
      ? "条件成立：" + emptyHits.map((leaf) => missingReason({ ...leaf, missing: true })).join("；")
      : "条件成立";
    if (shadowedBy) return { state: "SHADOWED", reason: `被 ${shadowedBy.ruleId}（优先级 ${shadowedBy.priority}）先命中`, hitBy: emptyHits.map((leaf) => leaf.field) };
    return { state: "HIT", reason: why, hitBy: emptyHits.map((leaf) => leaf.field) };
  }
  const missing = evaluation.leaves.filter((leaf) => leaf.missing);
  if (missing.length) return { state: "FIELD_MISSING", reason: missingReason(missing[0]), hitBy: [] };
  const failed = evaluation.leaves.find((leaf) => !leaf.ok);
  if (failed) {
    if (failed.operator === "is_null") {
      return { state: "CONDITION_FALSE", reason: `条件不成立：字段 ${failed.field} 有值（${display(failed.actual)}），不为空`, hitBy: [] };
    }
    if (failed.operator === "is_not_null") {
      return { state: "CONDITION_FALSE", reason: `条件不成立：字段 ${failed.field} 为空`, hitBy: [] };
    }
    return {
      state: "CONDITION_FALSE",
      reason: `条件不成立：${failed.field} ${failed.operator} ${display(failed.expected)}，实际 ${display(failed.actual)}`,
      hitBy: []
    };
  }
  return { state: "CONDITION_FALSE", reason: "条件不成立", hitBy: [] };
}

function issueOf(leaf) {
  if (!leaf) return "";
  return leaf.mapped ? "EMPTY" : "UNMAPPED";
}

/**
 * 求值一条规则并给出四态。
 *
 * @param {object} input
 * @param {object} input.condition condition_json
 * @param {object|Map} input.facts field_code -> { present, value, mapped, reason, name? }
 * @param {Map|object} [input.lists]
 * @param {Map|object} [input.params]
 * @param {Map|object} [input.dictionaries]
 * @param {object} [input.fieldNames]
 * @param {Array} [input.predecessors] 已按顺序排好、已按产品过滤的前置规则：
 *   { id, priority, condition } 或 { id, priority, error }
 * @returns {{ state, reason, hitBy, shadowedBy, shadowUnknown, leaves, field, fieldName, issue }}
 */
export function evaluateRuleState(input = {}) {
  const {
    condition, facts = {}, lists = new Map(), params = new Map(),
    dictionaries = new Map(), fieldNames = {}, predecessors = []
  } = input;
  const options = { lists, params, dictionaries, fieldNames };
  const evaluation = evaluateCondition(condition, facts, options);
  let shadowedBy = null;
  const shadowUnknown = [];
  if (evaluation.ok) {
    for (const previous of predecessors) {
      if (previous.error) {
        shadowUnknown.push({ ruleId: previous.id, error: previous.error });
        continue;
      }
      const previousEval = evaluateCondition(previous.condition, facts, options);
      if (previousEval.ok) {
        shadowedBy = { ruleId: previous.id, priority: previous.priority };
        break;
      }
    }
  }
  const result = trialStateFor(evaluation, shadowedBy);
  let diagnostic = null;
  if (result.state === "FIELD_MISSING") {
    diagnostic = evaluation.leaves.find((leaf) => leaf.missing) || null;
  } else if (result.state === "HIT") {
    diagnostic = evaluation.leaves.find((leaf) => leaf.ok && leaf.emptyReason !== EMPTY_REASON.HAS_VALUE) || null;
  }
  return {
    ...result,
    leaves: evaluation.leaves,
    shadowedBy,
    shadowUnknown,
    field: diagnostic ? diagnostic.field : "",
    fieldName: diagnostic ? diagnostic.fieldName : "",
    issue: diagnostic ? issueOf(diagnostic) : ""
  };
}
