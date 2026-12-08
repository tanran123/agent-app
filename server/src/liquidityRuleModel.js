/**
 * 流动性规则条件的结构化模型。
 *
 * 一期只做规则编辑：condition_json 是唯一可编辑来源，condition_text 由这里生成。
 * 本文件不读库、不判权限，也不执行 LCR；引用存在性校验在 liquidityRuleConfig.js。
 */

import { createHash } from "node:crypto";

export const RULE_OPERATORS = [
  "eq", "neq", "gt", "gte", "lt", "lte",
  "in", "not_in", "in_list", "is_null", "is_not_null"
];

const OPERATOR_SYMBOL = {
  eq: "=",
  neq: "≠",
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  in: "属于",
  not_in: "不属于"
};

const SYMBOL_OPERATOR = {
  "=": "eq",
  "≠": "neq",
  ">": "gt",
  "≥": "gte",
  "<": "lt",
  "≤": "lte",
  "属于": "in",
  "不属于": "not_in"
};

export function parseJson(value, fallback = null) {
  if (value == null) return fallback;
  if (typeof value === "object") return value;
  try { return JSON.parse(value); } catch { return fallback; }
}

export function canonicalJson(value) {
  if (Array.isArray(value)) return value.map(canonicalJson);
  if (value && typeof value === "object") {
    return Object.keys(value).sort().reduce((out, key) => {
      out[key] = canonicalJson(value[key]);
      return out;
    }, {});
  }
  return value;
}

export function conditionHash(condition, mode = "STRUCTURED", text = "") {
  const payload = String(mode || "").toUpperCase() === "TEXT_FALLBACK"
    ? { mode: "TEXT_FALLBACK", text: String(text || "").normalize("NFKC").trim() }
    : canonicalJson(condition);
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function renderScalar(value) {
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") return String(value);
  if (value == null) return "null";
  return '"' + String(value).replace(/"/g, '\\"') + '"';
}

function renderValue(value) {
  if (Array.isArray(value)) return "{" + value.map(renderScalar).join(", ") + "}";
  return renderScalar(value);
}

function renderNode(node) {
  if (!node || typeof node !== "object") return "";
  if (node.type === "group" || Array.isArray(node.children)) {
    const children = (node.children || []).map(renderNode).filter(Boolean);
    const joiner = node.op === "or" ? " 或 " : " 且 ";
    return "(" + children.join(joiner) + ")";
  }
  const name = node.paramId || node.field || "";
  if (!name) return "";
  if (node.operator === "is_null") return name + " 为空";
  if (node.operator === "is_not_null") return name + " 不为空";
  if (node.operator === "in_list") return name + " 属于名单 " + String(node.listId || "");
  const symbol = OPERATOR_SYMBOL[node.operator] || node.operator || "";
  return name + " " + symbol + " " + renderValue(node.value);
}

export function renderConditionText(condition) {
  if (!condition || typeof condition !== "object") return "";
  if (condition.type === "group" || Array.isArray(condition.children)) return renderNode(condition);
  const text = renderNode(condition);
  return text ? "(" + text + ")" : "";
}

export function renderResultText(result) {
  if (!result || typeof result !== "object") return "";
  const parts = [];
  if (result.status) parts.push("status: " + result.status);
  if (result.disposition) parts.push("disposition: " + result.disposition);
  if (result.reasonCode) parts.push("reason_code: " + result.reasonCode);
  if (result.level) parts.push("level: " + result.level);
  if (result.category) parts.push("category: " + result.category);
  if (result.resultKey) parts.push("result_key: " + result.resultKey);
  if (result.reason) parts.push("reason: " + result.reason);
  return parts.join(", ");
}

function stripOuter(text) {
  let value = String(text || "").trim();
  if (value.startsWith("(") && value.endsWith(")")) {
    const inner = value.slice(1, -1).trim();
    // 只有最外层括号包住整个表达式时才去掉；条件内部的括号保留给后续递归。
    if (inner && !/^\(.*\)$/.test(inner)) return inner;
  }
  return value;
}

function splitTopLevel(text) {
  const value = stripOuter(text);
  const hasAnd = /(^|\s)且(\s|$)/.test(value);
  const hasOr = /(^|\s)或(\s|$)/.test(value);
  if (hasAnd && hasOr) return { ok: false, error: "同一层同时出现「且」和「或」，需要拆成嵌套条件组" };
  const joiner = hasAnd ? /\s+且\s+/ : hasOr ? /\s+或\s+/ : null;
  const parts = joiner ? value.split(joiner) : [value];
  return { ok: true, op: hasAnd ? "and" : hasOr ? "or" : null, parts };
}

function parseScalar(text) {
  const raw = String(text == null ? "" : text).trim();
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    return raw.slice(1, -1);
  }
  const lower = raw.toLowerCase();
  if (lower === "true") return true;
  if (lower === "false") return false;
  if (lower === "null") return null;
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  return raw;
}

function parseAtom(atom) {
  const text = String(atom || "").trim().replace(/^\((.*)\)$/, "$1").trim();
  const list = text.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+(属于|不属于)\s*\{(.*)\}$/);
  if (list) {
    const values = list[3].split(",").map((item) => parseScalar(item)).filter((item) => item !== "");
    return {
      ok: true,
      node: {
        type: "condition",
        field: list[1],
        operator: list[2] === "属于" ? "in" : "not_in",
        value: values,
        literalList: true
      }
    };
  }
  const nullCheck = text.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+(为空|不为空)$/);
  if (nullCheck) {
    return {
      ok: true,
      node: {
        type: "condition",
        field: nullCheck[1],
        operator: nullCheck[2] === "为空" ? "is_null" : "is_not_null"
      }
    };
  }
  const compare = text.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*(=|≠|>|≥|<|≤)\s*(.+)$/);
  if (compare) {
    return {
      ok: true,
      node: {
        type: "condition",
        field: compare[1],
        operator: SYMBOL_OPERATOR[compare[2]],
        value: parseScalar(compare[3])
      }
    };
  }
  return { ok: false, error: "无法解析条件「" + text + "」" };
}

/** 盘点 / 迁移用：把现有文本解析成 AST；不修改数据库。 */
export function parseConditionText(text) {
  const top = splitTopLevel(text);
  if (!top.ok) return top;
  const children = [];
  for (const part of top.parts) {
    const atom = parseAtom(part);
    if (!atom.ok) return atom;
    children.push(atom.node);
  }
  if (!children.length) return { ok: false, error: "条件为空" };
  return {
    ok: true,
    condition: children.length === 1 && !top.op
      ? children[0]
      : { type: "group", op: top.op || "and", children }
  };
}

export function validateConditionShape(condition, { maxDepth = 3 } = {}) {
  const errors = [];
  function walk(node, depth, path) {
    if (!node || typeof node !== "object") {
      errors.push(path + " 不是有效的条件节点");
      return;
    }
    if (depth > maxDepth) {
      errors.push(path + " 条件嵌套超过 " + maxDepth + " 层");
      return;
    }
    if (node.type === "group" || Array.isArray(node.children)) {
      if (node.op !== "and" && node.op !== "or") errors.push(path + " 条件组必须声明 and / or");
      if (!Array.isArray(node.children) || !node.children.length) errors.push(path + " 条件组不能为空");
      (node.children || []).forEach((child, index) => walk(child, depth + 1, path + "." + (index + 1)));
      return;
    }
    if (node.type !== "condition") errors.push(path + " 节点类型必须是 condition / group");
    if (!node.field && !node.paramId) errors.push(path + " 缺少 field 或 paramId");
    if (node.field && node.paramId) errors.push(path + " field 和 paramId 只能二选一");
    if (!RULE_OPERATORS.includes(node.operator)) errors.push(path + " 不支持的运算符 " + (node.operator || "（空）"));
    if (node.literalList) errors.push(path + " 内联集合必须改成名单或受控字典引用");
    if (node.operator === "in_list") {
      if (!node.listId) errors.push(path + " in_list 需要 listId");
      if (node.value !== undefined) errors.push(path + " in_list 不能同时带 value");
      return;
    }
    if (node.operator === "is_null" || node.operator === "is_not_null") {
      if (node.value !== undefined) errors.push(path + " " + node.operator + " 不能带 value");
      return;
    }
    if (["in", "not_in"].includes(node.operator)) {
      if (!Array.isArray(node.value) || !node.value.length) errors.push(path + " " + node.operator + " 需要非空数组 value");
      if (!node.dictCode) errors.push(path + " " + node.operator + " 需要 dictCode，引用受控字典");
      return;
    }
    if (node.value === undefined || node.value === null || node.value === "") {
      errors.push(path + " 缺少比较值");
    }
  }
  walk(condition, 1, "condition");
  return errors;
}
