/**
 * 流动性规则编辑的一期后端核心。
 *
 * 只读写 liquidity_rule / liquidity_rule_revision / operation_log，
 * 不执行 LCR、不改规则语义、不发布快照。
 */

import { pool, query } from "./db.js";
import { assertJurisdiction } from "./access.js";
import { APPLIED_IN_CALCULATION, CALCULATION_NOTE } from "./liquidityCalculation.js";
import { assertVersionWritable } from "./configAudit.js";
import { assertSchema } from "./health.js";
import {
  canonicalJson, conditionHash, parseJson, renderConditionText, renderResultText, validateConditionShape
} from "./liquidityRuleModel.js";
import {
  EMPTY_SEMANTICS, emptyReason, fieldState
} from "./liquidityRuleValues.js";

const EDIT_ROLES = new Set(["R0", "R1", "R2", "R3"]);
const ROLLBACK_ROLES = new Set(["R0", "R1", "R4"]);
// 一期：新建和启停只给 R0/R1；R2/R3 仍可编辑草稿规则，R4 只审批，R5 只读。
const CREATE_ROLES = new Set(["R0", "R1"]);
const TOGGLE_ROLES = new Set(["R0", "R1"]);
const RULE_TYPE_NAMES = {
  CONDITION: "条件判断",
  LOGIC: "条件组合",
  LIST_MATCH: "名单匹配",
  ROUTING: "分类路由"
};
const PACKAGE_DEFAULT_TYPE = {
  PKG_ASSET_ELIG: "CONDITION",
  PKG_IN_ELIG: "CONDITION",
  PKG_OUT_ELIG: "CONDITION",
  PKG_ASSET_LEVEL: "ROUTING",
  PKG_IN_CAT: "ROUTING",
  PKG_OUT_CAT: "ROUTING"
};
const PACKAGE_RULE_PREFIX = {
  PKG_ASSET_ELIG: "R_A",
  PKG_IN_ELIG: "R_I",
  PKG_OUT_ELIG: "R_O",
  PKG_ASSET_LEVEL: "R_L_NEW",
  PKG_IN_CAT: "R_C_NEW",
  PKG_OUT_CAT: "R_C_NEW"
};
const RESULT_STATUSES = "DICT_LQ_RULE_STATUS";
const RESULT_DISPOSITIONS = "DICT_LQ_RULE_DISPOSITION";
const RESULT_REASONS = "DICT_LQ_REASON_CODE";
const RESULT_LEVELS = "DICT_LQ_HQLA_LEVEL";
const RESULT_CATEGORIES = "DICT_LQ_FLOW_CATEGORY";
const RESULT_KEYS = "DICT_LQ_RESULT_KEY";

const STRING_OPS = ["eq", "neq", "in", "not_in", "in_list", "contains", "not_contains", "is_null", "is_not_null"];
const NUMBER_OPS = ["eq", "neq", "gt", "gte", "lt", "lte", "in", "not_in", "is_null", "is_not_null"];
const DATE_OPS = ["eq", "neq", "gt", "gte", "lt", "lte", "is_null", "is_not_null"];
const BOOLEAN_OPS = ["eq", "is_null", "is_not_null"];

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function nowText() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function upper(value) {
  return String(value == null ? "" : value).trim().toUpperCase();
}

function text(value, fallback = "") {
  return value == null ? fallback : String(value);
}

function integer(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function fieldOps(dataType, dictionary = "") {
  const type = upper(dataType);
  // 币种是受控字典里的代码（如 HKD），不是金额；有字典的 CURRENCY 按字符串处理。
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

function unique(list) {
  return [...new Set((list || []).filter(Boolean))];
}

async function versionContext(params = {}) {
  const version = text(params.version).trim();
  const jurisdiction = upper(params.jurisdiction);
  if (!version) throw fail(400, "需要指定监管规则版本");
  const rows = await query(
    "SELECT id, jurisdiction, version, status, framework FROM rule_version WHERE version = ? LIMIT 1",
    [version]
  );
  const row = rows[0];
  if (!row) throw fail(404, "没有找到监管规则版本");
  if (jurisdiction && row.jurisdiction !== jurisdiction) throw fail(404, "监管规则版本不属于该地区");
  return { version, jurisdiction: row.jurisdiction, versionRow: row };
}

function assertDraft(context) {
  if (context.versionRow.status !== "draft") {
    throw fail(409, "当前版本不是草稿，规则配置只读；已发布版本需要复制为新草稿后再修改");
  }
}

async function assertWritable(context) {
  assertDraft(context);
  await assertVersionWritable(context.versionRow.id);
}

function assertRuleJurisdiction(actor, context) {
  assertJurisdiction(actor, context.jurisdiction, "没有该司法管辖区的规则配置权限");
}

function assertEditor(actor, context) {
  if (!EDIT_ROLES.has(String(actor && actor.roleId))) {
    throw fail(403, "当前角色不能编辑流动性规则");
  }
  assertRuleJurisdiction(actor, context);
}

function assertRollback(actor, context) {
  if (!ROLLBACK_ROLES.has(String(actor && actor.roleId))) {
    throw fail(403, "当前角色不能回滚流动性规则");
  }
  assertRuleJurisdiction(actor, context);
}

function assertCreator(actor, context) {
  if (!CREATE_ROLES.has(String(actor && actor.roleId))) {
    throw fail(403, "当前角色不能新建流动性规则；只有 R0/R1 可以新建");
  }
  assertRuleJurisdiction(actor, context);
}

function assertToggler(actor, context) {
  if (!TOGGLE_ROLES.has(String(actor && actor.roleId))) {
    throw fail(403, "当前角色不能启用或停用流动性规则；只有 R0/R1 可以操作");
  }
  assertRuleJurisdiction(actor, context);
}

function slug(value) {
  return String(value == null ? "" : value).replace(/[^A-Za-z0-9_.-]+/g, "-");
}

function uid(...parts) {
  return ["liquidity", ...parts].map(slug).join("-");
}

function allowedTypesForPackage(packageId) {
  if (PACKAGE_DEFAULT_TYPE[packageId]) {
    return String(packageId).endsWith("_ELIG")
      ? ["CONDITION", "LOGIC", "LIST_MATCH"]
      : ["ROUTING"];
  }
  return Object.keys(RULE_TYPE_NAMES);
}

function nextRuleId(packageId, existingIds) {
  const prefix = PACKAGE_RULE_PREFIX[packageId] || "R_NEW";
  let max = 0;
  existingIds.forEach((id) => {
    if (!String(id).startsWith(prefix)) return;
    const suffix = Number(String(id).slice(prefix.length));
    if (Number.isFinite(suffix) && suffix > max) max = suffix;
  });
  for (let n = max + 1; n <= 999; n += 1) {
    const candidate = prefix + String(n).padStart(3, "0");
    if (!existingIds.has(candidate)) return candidate;
  }
  throw fail(409, "规则编号已用完，请先清理草稿规则");
}

function ruleSnapshot(row) {
  return {
    ruleId: row.rule_id,
    name: row.name || "",
    packageId: row.package_id || "",
    packageName: row.package_name || "",
    side: row.side || "",
    sequence: integer(row.sequence_no),
    priority: integer(row.priority),
    ruleType: row.rule_type || "",
    ruleTypeName: row.rule_type_name || "",
    products: parseJson(row.products_json, []),
    conditionMode: row.condition_mode || "TEXT_FALLBACK",
    conditionVersion: integer(row.condition_version, 1),
    condition: parseJson(row.condition_json, null),
    conditionText: row.condition_text || "",
    conditionHash: row.condition_hash || "",
    result: parseJson(row.result_json, null),
    resultText: row.result_text || "",
    basis: row.basis || "",
    description: row.description || "",
    status: row.status || "ACTIVE",
    revision: integer(row.revision, 1)
  };
}

function hashOfRow(row) {
  const mode = row.condition_mode || "TEXT_FALLBACK";
  if (mode === "TEXT_FALLBACK") return conditionHash(null, mode, row.condition_text || "");
  return row.condition_hash || conditionHash(parseJson(row.condition_json, null), mode, row.condition_text || "");
}

async function loadRule(context, ruleId) {
  const rows = await query(
    "SELECT * FROM liquidity_rule WHERE jurisdiction = ? AND rule_version = ? AND rule_id = ? LIMIT 1",
    [context.jurisdiction, context.version, String(ruleId || "")]
  );
  if (!rows[0]) throw fail(404, "没有这条流动性规则");
  return rows[0];
}

async function loadContext(context) {
  const [productRows, fieldRows, paramRows, listRows, dictRows, itemRows, scopeRows] = await Promise.all([
    query("SELECT code, name, side, category, status FROM liquidity_product WHERE jurisdiction = ? AND rule_version = ? ORDER BY code", [context.jurisdiction, context.version]),
    query(
      `SELECT product_code, field_code, field_name, data_type, value_type, dictionary, status, required,
              field_group, group_order, sort_order, attributes_json
         FROM liquidity_product_field
        WHERE jurisdiction = ? AND rule_version = ?
        ORDER BY product_code, sort_order, field_code`,
      [context.jurisdiction, context.version]
    ),
    query("SELECT param_id, name, value, unit, basis FROM liquidity_param WHERE jurisdiction = ? AND rule_version = ? ORDER BY param_id", [context.jurisdiction, context.version]),
    query("SELECT list_id, title, list_type, list_version, items_json, note FROM liquidity_list WHERE jurisdiction = ? AND rule_version = ? ORDER BY list_id", [context.jurisdiction, context.version]),
    query("SELECT dict_code, dict_name, description, dict_type, product_code, status FROM liquidity_dictionary WHERE jurisdiction = ? AND rule_version = ? ORDER BY dict_code", [context.jurisdiction, context.version]),
    query("SELECT dict_code, item_code, item_name, description, sort_order, status FROM liquidity_dictionary_item WHERE jurisdiction = ? AND rule_version = ? ORDER BY dict_code, sort_order, item_code", [context.jurisdiction, context.version]),
    query("SELECT package_id, product_code, group_code, status FROM liquidity_rule_scope WHERE jurisdiction = ? AND rule_version = ? ORDER BY package_id, product_code", [context.jurisdiction, context.version])
  ]);

  const products = productRows.map((row) => ({
    code: row.code,
    name: row.name || "",
    side: row.side || "",
    category: row.category || "",
    status: row.status || "ACTIVE"
  }));
  const fieldsByProduct = new Map();
  const fieldsByCode = new Map();
  fieldRows.forEach((row) => {
    const field = {
      productCode: row.product_code,
      code: row.field_code,
      name: row.field_name || "",
      dataType: row.data_type || "STRING",
      valueType: row.value_type || "FREE_TEXT",
      dictionary: row.dictionary || "",
      status: row.status || "ACTIVE",
      required: !!Number(row.required),
      group: row.field_group || "",
      sortOrder: integer(row.sort_order),
      attributes: parseJson(row.attributes_json, {})
    };
    if (!fieldsByProduct.has(row.product_code)) fieldsByProduct.set(row.product_code, new Map());
    fieldsByProduct.get(row.product_code).set(row.field_code, field);
    fieldsByCode.set(row.field_code, field);
  });
  const params = new Map(paramRows.map((row) => [row.param_id, {
    id: row.param_id, name: row.name || "", value: Number(row.value), unit: row.unit || "", basis: row.basis || ""
  }]));
  const lists = new Map(listRows.map((row) => [row.list_id, {
    id: row.list_id, title: row.title || "", type: row.list_type || "", version: row.list_version || "",
    items: parseJson(row.items_json, []), note: row.note || ""
  }]));
  const dictionaries = new Map(dictRows.map((row) => [row.dict_code, {
    code: row.dict_code, name: row.dict_name || "", description: row.description || "",
    type: row.dict_type || "PUBLIC", productCode: row.product_code || "", status: row.status || "ACTIVE", items: []
  }]));
  itemRows.forEach((row) => {
    const dict = dictionaries.get(row.dict_code);
    if (dict) {
      dict.items.push({
        code: row.item_code, name: row.item_name || "", description: row.description || "",
        sortOrder: integer(row.sort_order), status: row.status || "ACTIVE"
      });
    }
  });
  const scopes = new Map();
  scopeRows.forEach((row) => {
    if (row.status !== "ACTIVE") return;
    if (!scopes.has(row.package_id)) scopes.set(row.package_id, new Set());
    if (row.product_code) scopes.get(row.package_id).add(row.product_code);
  });
  return { ...context, products, fieldsByProduct, fieldsByCode, params, lists, dictionaries, scopes };
}

function dictCodes(context, code) {
  const dict = context.dictionaries.get(code);
  if (!dict || dict.status !== "ACTIVE") return [];
  return (dict.items || []).filter((item) => item.status === "ACTIVE").map((item) => item.code);
}

function validateResult(context, row, result) {
  const errors = [];
  if (!result || typeof result !== "object" || Array.isArray(result)) return ["结果必须是对象"];
  const routing = String(row.rule_type || "") === "ROUTING";
  if (routing) {
    if (!result.level && !result.category) errors.push("路由类规则必须填写 level 或 category");
    if (result.level && result.category) errors.push("level 和 category 只能二选一");
    if (result.level && !dictCodes(context, RESULT_LEVELS).includes(String(result.level))) {
      errors.push("level " + result.level + " 不在受控字典 " + RESULT_LEVELS);
    }
    if (result.category && !dictCodes(context, RESULT_CATEGORIES).includes(String(result.category))) {
      errors.push("category " + result.category + " 不在受控字典 " + RESULT_CATEGORIES);
    }
    if (!result.resultKey) errors.push("路由类规则必须填写 resultKey");
    else if (!dictCodes(context, RESULT_KEYS).includes(String(result.resultKey))) {
      errors.push("resultKey " + result.resultKey + " 不在受控字典 " + RESULT_KEYS);
    }
    return errors;
  }
  if (!result.status) errors.push("资格类规则必须填写 status");
  else if (!dictCodes(context, RESULT_STATUSES).includes(String(result.status))) {
    errors.push("status " + result.status + " 不在受控字典 " + RESULT_STATUSES);
  }
  if (!result.disposition) errors.push("资格类规则必须填写 disposition");
  else if (!dictCodes(context, RESULT_DISPOSITIONS).includes(String(result.disposition))) {
    errors.push("disposition " + result.disposition + " 不在受控字典 " + RESULT_DISPOSITIONS);
  }
  if (!result.reasonCode) errors.push("资格类规则必须填写 reasonCode");
  else if (!dictCodes(context, RESULT_REASONS).includes(String(result.reasonCode))) {
    errors.push("reasonCode " + result.reasonCode + " 不在受控字典 " + RESULT_REASONS);
  }
  if (result.reason != null && String(result.reason).length > 200) errors.push("reason 不能超过 200 字");
  return errors;
}

function validateConditionReferences(condition, context, products) {
  const errors = [];
  const allowedProducts = new Set(context.products.map((product) => product.code));
  function walk(node, path) {
    if (!node || typeof node !== "object") return;
    if (node.type === "group" || Array.isArray(node.children)) {
      (node.children || []).forEach((child, index) => walk(child, path + "." + (index + 1)));
      return;
    }
    if (node.paramId) {
      const param = context.params.get(String(node.paramId));
      if (!param) {
        errors.push(path + " 参数 " + node.paramId + " 不存在");
        return;
      }
      if (!NUMBER_OPS.includes(node.operator)) errors.push(path + " 参数 " + node.paramId + " 不支持运算符 " + node.operator);
      if (node.value != null && Number.isNaN(Number(node.value))) errors.push(path + " 参数比较值必须是数字");
      return;
    }
    const fieldCode = String(node.field || "");
    if (!fieldCode) {
      errors.push(path + " 缺少字段");
      return;
    }
    const fields = products.map((product) => (context.fieldsByProduct.get(product) || new Map()).get(fieldCode));
    const missing = products.filter((product, index) => !fields[index]);
    if (missing.length) {
      errors.push(path + " 字段 " + fieldCode + " 在适用产品中不存在：" + missing.join("、"));
      return;
    }
    const field = fields[0];
    const disabled = products.filter((product, index) => fields[index].status !== "ACTIVE");
    if (disabled.length) errors.push(path + " 字段 " + fieldCode + " 在适用产品中已停用：" + disabled.join("、"));
    if (!fieldOps(field.dataType, field.dictionary).includes(node.operator)) {
      errors.push(path + " 字段 " + fieldCode + "（" + field.dataType + "）不支持运算符 " + node.operator);
    }
    if (node.operator === "in_list") {
      if (!node.listId || !context.lists.has(String(node.listId))) {
        errors.push(path + " 名单 " + (node.listId || "（空）") + " 不存在");
      }
      return;
    }
    if (node.operator === "is_null" || node.operator === "is_not_null") return;
    const values = Array.isArray(node.value) ? node.value : [node.value];
    if (node.dictCode) {
      if (!context.dictionaries.has(String(node.dictCode))) errors.push(path + " 字典 " + node.dictCode + " 不存在");
      const allowed = new Set(dictCodes(context, String(node.dictCode)));
      values.forEach((value) => {
        if (!allowed.has(String(value))) errors.push(path + " 码值 " + value + " 不在字典 " + node.dictCode);
      });
    }
    if (field.dictionary) {
      const allowed = new Set(dictCodes(context, field.dictionary));
      values.forEach((value) => {
        if (!allowed.has(String(value))) errors.push(path + " 码值 " + value + " 不在字段字典 " + field.dictionary);
      });
    }
    const type = fieldType(field.dataType, field.dictionary);
    if (type === "boolean") {
      values.forEach((value) => {
        if (typeof value !== "boolean") errors.push(path + " 字段 " + fieldCode + " 需要布尔值");
      });
    } else if (type === "number") {
      values.forEach((value) => {
        if (Number.isNaN(Number(value))) errors.push(path + " 字段 " + fieldCode + " 需要数字");
      });
    } else if (type === "date") {
      values.forEach((value) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) errors.push(path + " 字段 " + fieldCode + " 需要 YYYY-MM-DD 日期");
      });
    }
  }
  walk(condition, "condition");
  return errors;
}

function validatePayload(context, row, body) {
  const errors = [];
  const warnings = [];
  const name = text(body.name, row.name).trim();
  if (name.length < 2 || name.length > 60) errors.push("规则名称需要 2–60 字");
  const priority = integer(body.priority, integer(row.priority));
  if (priority < 1 || priority > 999) errors.push("优先级需要 1–999 的整数");
  const products = unique(Array.isArray(body.products) ? body.products.map((item) => text(item).trim()) : parseJson(row.products_json, []));
  if (!products.length) errors.push("适用产品不能为空");
  const productCodes = new Set(context.products.map((product) => product.code));
  products.forEach((product) => {
    if (!productCodes.has(product)) errors.push("产品 " + product + " 不存在或未启用");
  });
  const packageScope = context.scopes.get(row.package_id);
  if (packageScope && packageScope.size) {
    const outside = products.filter((product) => !packageScope.has(product));
    if (outside.length) errors.push("规则适用产品不在规则包范围内：" + outside.join("、"));
  }
  const status = upper(body.status || row.status || "ACTIVE");
  if (!["ACTIVE", "DISABLED"].includes(status)) errors.push("status 只能是 ACTIVE / DISABLED");

  const mode = row.condition_mode || "TEXT_FALLBACK";
  if (mode === "TEXT_FALLBACK") {
    errors.push("存量文本兼容规则完全只读；需要先完成结构化迁移");
  } else {
    const condition = body.condition !== undefined ? body.condition : parseJson(row.condition_json, null);
    if (!condition) errors.push("结构化规则缺少 condition");
    else {
      errors.push(...validateConditionShape(condition));
      if (!errors.length) errors.push(...validateConditionReferences(condition, context, products));
    }
    const result = body.result !== undefined ? body.result : parseJson(row.result_json, null);
    if (!result) errors.push("结构化规则缺少 result");
    else errors.push(...validateResult(context, row, result));
    const generatedConditionText = condition ? renderConditionText(condition) : "";
    if (body.conditionText != null && String(body.conditionText).trim() && String(body.conditionText).trim() !== generatedConditionText) {
      errors.push("conditionText 与 condition 不一致；condition_text 只能由服务端生成");
    }
    if (!String(body.basis != null ? body.basis : row.basis || "").trim()) errors.push("监管依据不能为空");
    const description = text(body.description, row.description || "");
    if (description.length > 500) errors.push("补充说明不能超过 500 字");
    return {
      errors, warnings,
      next: {
        name, priority, products, status,
        condition, conditionText: generatedConditionText,
        conditionVersion: 1,
        conditionHash: conditionHash(condition, "STRUCTURED", generatedConditionText),
        result,
        resultText: renderResultText(result),
        basis: text(body.basis, row.basis || "").trim(),
        description
      }
    };
  }
  return { errors, warnings, next: null };
}

async function insertLog(conn, actor, action, target, note) {
  await conn.query(
    "INSERT INTO operation_log (at, actor, action, target, note) VALUES (?, ?, ?, ?, ?)",
    [nowText(), String((actor && actor.username) || "系统").slice(0, 64), action, String(target || "").slice(0, 128), String(note || "").slice(0, 255)]
  );
}

async function applyUpdate({ context, row, next, actor, action, baseRevision }) {
  const before = ruleSnapshot(row);
  const nextRevision = integer(baseRevision) + 1;
  const after = {
    ...before,
    name: next.name,
    priority: next.priority,
    products: next.products,
    conditionMode: "STRUCTURED",
    conditionVersion: next.conditionVersion,
    condition: next.condition,
    conditionText: next.conditionText,
    conditionHash: next.conditionHash,
    result: next.result,
    resultText: next.resultText,
    basis: next.basis,
    description: next.description,
    status: next.status,
    revision: nextRevision
  };
  const changedFields = Object.keys(after).filter((key) => (
    key !== "revision" && JSON.stringify(canonicalJson(before[key])) !== JSON.stringify(canonicalJson(after[key]))
  ));
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [locked] = await conn.query("SELECT * FROM liquidity_rule WHERE id = ? FOR UPDATE", [row.id]);
    if (!locked[0]) throw fail(404, "没有这条流动性规则");
    if (integer(locked[0].revision, 1) !== integer(baseRevision, 1)) {
      throw fail(409, "规则已被其他人修改，请刷新后再保存");
    }
    const [updated] = await conn.query(
      `UPDATE liquidity_rule
          SET name = ?, priority = ?, products_json = ?, condition_json = ?, condition_mode = 'STRUCTURED',
              condition_version = ?, condition_hash = ?, condition_text = ?, result_json = ?, result_text = ?,
              basis = ?, description = ?, status = ?, revision = revision + 1, updated_by = ?, updated_at = ?
        WHERE id = ? AND revision = ?`,
      [
        next.name, next.priority, JSON.stringify(next.products), JSON.stringify(next.condition), next.conditionVersion,
        next.conditionHash, next.conditionText, JSON.stringify(next.result), next.resultText,
        next.basis, next.description, next.status, actor.username || "", nowText(),
        row.id, integer(baseRevision)
      ]
    );
    if (!updated || Number(updated.affectedRows) !== 1) throw fail(409, "规则已被其他人修改，请刷新后再保存");
    await conn.query(
      `INSERT INTO liquidity_rule_revision
         (jurisdiction, rule_version, rule_id, revision_no, action, actor, created_at,
          changed_fields_json, before_json, after_json, condition_hash_before, condition_hash_after)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        context.jurisdiction, context.version, row.rule_id, nextRevision, action, String((actor && actor.username) || ""), nowText(),
        JSON.stringify(changedFields), JSON.stringify(before), JSON.stringify(after), hashOfRow(row), next.conditionHash
      ]
    );
    const logAction = action === "ROLLBACK"
      ? "回滚流动性规则"
      : action === "DISABLE" ? "停用流动性规则"
        : action === "ENABLE" ? "启用流动性规则" : "修改流动性规则";
    await insertLog(
      conn, actor, logAction, row.rule_id,
      "版本 " + context.version + "，修订 " + nextRevision + "，字段 " + (changedFields.join("、") || "无")
    );
    await conn.commit();
    return { revision: nextRevision, changedFields };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

export async function liquidityRuleOptions(params = {}, actor = null) {
  await assertSchema("liquidityRule");
  const context = await loadContext(await versionContext(params));
  if (actor) assertRuleJurisdiction(actor, context);
  const products = context.products.map((product) => {
    const fields = [...(context.fieldsByProduct.get(product.code) || new Map()).values()]
      .filter((field) => field.status === "ACTIVE")
      .map((field) => ({
        code: field.code, name: field.name, dataType: field.dataType, valueType: field.valueType,
        dictionary: field.dictionary, required: field.required, group: field.group, sortOrder: field.sortOrder
      }));
    return { ...product, fields };
  });
  return {
    version: context.version,
    jurisdiction: context.jurisdiction,
    versionStatus: context.versionRow.status,
    products,
    params: [...context.params.values()],
    lists: [...context.lists.values()],
    dictionaries: [...context.dictionaries.values()].map((dict) => ({
      ...dict,
      items: dict.items.filter((item) => item.status === "ACTIVE")
    })),
    result: {
      statuses: dictCodes(context, RESULT_STATUSES),
      dispositions: dictCodes(context, RESULT_DISPOSITIONS),
      reasonCodes: dictCodes(context, RESULT_REASONS),
      levels: dictCodes(context, RESULT_LEVELS),
      categories: dictCodes(context, RESULT_CATEGORIES),
      resultKeys: dictCodes(context, RESULT_KEYS)
    }
  };
}

function conditionFields(node, out = []) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node.children)) {
    node.children.forEach((child) => conditionFields(child, out));
    return out;
  }
  if (node.field && !out.includes(node.field)) out.push(node.field);
  return out;
}

function hasNullCheck(node) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node.children)) return node.children.some((child) => hasNullCheck(child));
  return node.operator === "is_null" || node.operator === "is_not_null";
}

async function fieldReadiness(rule, condition) {
  const fields = conditionFields(condition);
  if (!fields.length) return null;
  const products = Array.isArray(rule.products) ? rule.products : parseJson(rule.products_json, []);
  if (!products.length) return null;
  const [recordRows, mappingRows] = await Promise.all([
    query(
      "SELECT record_id, dataset_id, product_code, raw_json FROM hqla_record WHERE product_code IN (?) ORDER BY dataset_id, row_no, id",
      [products]
    ),
    query(
      "SELECT dataset_id, product_code, field_code, source_column FROM hqla_field_mapping WHERE product_code IN (?) AND field_code IN (?)",
      [products, fields]
    )
  ]);
  const mappingByKey = new Map();
  mappingRows.forEach((row) => {
    const key = row.dataset_id + "|" + row.product_code;
    if (!mappingByKey.has(key)) mappingByKey.set(key, {});
    mappingByKey.get(key)[row.field_code] = row.source_column;
  });
  const byField = {};
  fields.forEach((field) => {
    byField[field] = { records: 0, unmapped: 0, empty: 0, hasValue: 0, reasons: {} };
  });
  const byState = { UNMAPPED: 0, EMPTY: 0, HAS_VALUE: 0 };
  const byReason = {};
  const records = recordRows.map((row) => {
    const raw = parseJson(row.raw_json, {}) || {};
    const mapped = mappingByKey.get(row.dataset_id + "|" + row.product_code) || {};
    const fieldStates = {};
    fields.forEach((field) => {
      const source = mapped[field];
      const isMapped = !!source;
      const present = isMapped && Object.prototype.hasOwnProperty.call(raw, source);
      const value = present ? raw[source] : undefined;
      const reason = isMapped ? emptyReason(value, present) : "NO_MAPPING";
      const state = isMapped ? fieldState(true, value, present) : "UNMAPPED";
      fieldStates[field] = { state, mapped: isMapped, reason, source: source || "" };
      byField[field].records += 1;
      if (state === "UNMAPPED") byField[field].unmapped += 1;
      else if (state === "EMPTY") byField[field].empty += 1;
      else byField[field].hasValue += 1;
      byField[field].reasons[reason] = (byField[field].reasons[reason] || 0) + 1;
      byState[state] += 1;
      byReason[reason] = (byReason[reason] || 0) + 1;
    });
    return {
      recordId: row.record_id || "",
      datasetId: row.dataset_id || "",
      productCode: row.product_code || "",
      fields: fieldStates
    };
  });
  return {
    ruleId: rule.ruleId || rule.rule_id || "",
    products,
    fields,
    recordsInScope: records.length,
    fieldEvaluations: records.length * fields.length,
    byState,
    byReason,
    byField,
    records
  };
}

export async function getLiquidityRule(ruleId, params = {}, actor = null) {
  await assertSchema("liquidityRule");
  const context = await loadContext(await versionContext(params));
  if (actor) assertRuleJurisdiction(actor, context);
  const row = await loadRule(context, ruleId);
  const item = ruleSnapshot(row);
  const readiness = item.condition ? await fieldReadiness(item, item.condition) : null;
  return {
    version: context.version,
    jurisdiction: context.jurisdiction,
    versionStatus: context.versionRow.status,
    rule: { ...item, appliedInCalculation: APPLIED_IN_CALCULATION, calculationNote: CALCULATION_NOTE },
    appliedInCalculation: APPLIED_IN_CALCULATION,
    calculationNote: CALCULATION_NOTE,
    emptySemantics: EMPTY_SEMANTICS,
    fieldReadiness: readiness,
    editable: context.versionRow.status === "draft" && item.conditionMode === "STRUCTURED",
    readOnlyReason: item.conditionMode === "TEXT_FALLBACK"
      ? "存量文本兼容规则只读；需要先完成结构化迁移"
      : context.versionRow.status !== "draft" ? "已发布版本只读" : ""
  };
}

export async function validateLiquidityRule(ruleId, body = {}, params = {}, actor = null) {
  await assertSchema("liquidityRule");
  const context = await loadContext(await versionContext({ ...params, ...body }));
  if (actor) assertRuleJurisdiction(actor, context);
  const row = await loadRule(context, ruleId);
  const result = validatePayload(context, row, body);
  const condition = result.next ? result.next.condition : parseJson(row.condition_json, null);
  const readiness = condition && hasNullCheck(condition) ? await fieldReadiness(ruleSnapshot(row), condition) : null;
  return {
    ok: result.errors.length === 0,
    errors: result.errors,
    warnings: result.warnings,
    conditionText: result.next ? result.next.conditionText : "",
    resultText: result.next ? result.next.resultText : "",
    conditionHash: result.next ? result.next.conditionHash : "",
    appliedInCalculation: APPLIED_IN_CALCULATION,
    calculationNote: CALCULATION_NOTE,
    emptySemantics: EMPTY_SEMANTICS,
    fieldReadiness: readiness
  };
}

export async function saveLiquidityRule(ruleId, body = {}, actor) {
  await assertSchema("liquidityRule");
  const context = await loadContext(await versionContext({ ...body }));
  const row = await loadRule(context, ruleId);
  await assertWritable(context);
  assertEditor(actor, context);
  if ((row.condition_mode || "TEXT_FALLBACK") === "TEXT_FALLBACK") {
    throw fail(409, "存量文本兼容规则完全只读；需要先完成结构化迁移");
  }
  if (body.baseRevision == null || body.baseRevision === "") throw fail(400, "缺少 baseRevision，请刷新后再保存");
  const currentStatus = upper(row.status || "ACTIVE");
  const requestedStatus = upper(body.status || row.status || "ACTIVE");
  if (requestedStatus !== currentStatus && !TOGGLE_ROLES.has(String(actor && actor.roleId))) {
    throw fail(403, "当前角色不能启用或停用流动性规则；请由 R0/R1 操作");
  }
  const result = validatePayload(context, row, body);
  if (result.errors.length) {
    const error = fail(400, "规则校验没通过：" + result.errors.slice(0, 5).join("；"));
    error.code = "RULE_VALIDATION_FAILED";
    error.data = { errors: result.errors, warnings: result.warnings };
    throw error;
  }
  const action = requestedStatus === currentStatus
    ? "UPDATE"
    : requestedStatus === "DISABLED" ? "DISABLE" : "ENABLE";
  await applyUpdate({
    context, row, next: result.next, actor,
    action, baseRevision: body.baseRevision
  });
  return getLiquidityRule(ruleId, { version: context.version, jurisdiction: context.jurisdiction });
}

export async function createLiquidityRule(body = {}, actor) {
  await assertSchema("liquidityRule");
  const context = await loadContext(await versionContext(body));
  await assertWritable(context);
  assertCreator(actor, context);

  const packageId = text(body.packageId).trim();
  if (!packageId) throw fail(400, "缺少规则包");
  const packageRows = await query(
    `SELECT package_id, package_name, side, sequence_no
       FROM liquidity_rule
      WHERE jurisdiction = ? AND rule_version = ? AND package_id = ?
      ORDER BY priority DESC LIMIT 1`,
    [context.jurisdiction, context.version, packageId]
  );
  if (!packageRows[0]) throw fail(400, "规则包 " + packageId + " 在当前版本不存在");
  const packageScope = context.scopes.get(packageId);
  if (!packageScope || !packageScope.size) {
    throw fail(400, "规则包 " + packageId + " 还没有关联任何产品，不能新建规则");
  }
  const pack = packageRows[0];
  const allowed = allowedTypesForPackage(packageId);
  const ruleType = upper(body.ruleType) || PACKAGE_DEFAULT_TYPE[packageId] || "CONDITION";
  if (!Object.prototype.hasOwnProperty.call(RULE_TYPE_NAMES, ruleType)) {
    throw fail(400, "规则类型只能是 " + Object.keys(RULE_TYPE_NAMES).join(" / "));
  }
  if (!allowed.includes(ruleType)) {
    throw fail(400, "规则包 " + packageId + " 只支持规则类型 " + allowed.join(" / "));
  }

  // 用一条伪规则复用已有的完整校验：包范围、名称、优先级、适用产品、条件、结果、依据。
  const template = {
    rule_id: "",
    name: "",
    package_id: packageId,
    package_name: pack.package_name || packageId,
    side: pack.side || "",
    sequence_no: integer(pack.sequence_no),
    priority: 0,
    rule_type: ruleType,
    rule_type_name: RULE_TYPE_NAMES[ruleType],
    condition_mode: "STRUCTURED",
    condition_json: null,
    condition_text: "",
    condition_hash: "",
    result_json: null,
    result_text: "",
    basis: "",
    description: "",
    products_json: "[]",
    status: "DISABLED",
    revision: 1
  };
  const validation = validatePayload(context, template, { ...body, status: "DISABLED" });
  if (validation.errors.length) {
    const error = fail(400, "规则校验没通过：" + validation.errors.slice(0, 5).join("；"));
    error.code = "RULE_VALIDATION_FAILED";
    error.data = { errors: validation.errors, warnings: validation.warnings };
    throw error;
  }
  const next = validation.next;
  const requestedId = upper(body.ruleId);
  if (requestedId && !/^R_[A-Z0-9_]+$/.test(requestedId)) {
    throw fail(400, "规则编号只能使用大写字母、数字和下划线，并以 R_ 开头");
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const idRows = await query(
      "SELECT rule_id FROM liquidity_rule WHERE jurisdiction = ? AND rule_version = ?",
      [context.jurisdiction, context.version]
    );
    const existingIds = new Set(idRows.map((item) => String(item.rule_id)));
    const ruleId = requestedId || nextRuleId(packageId, existingIds);
    if (requestedId && existingIds.has(requestedId)) {
      throw fail(409, "规则编号 " + requestedId + " 已存在");
    }
    const internalId = uid(context.jurisdiction, context.version, ruleId);
    const revisionNo = 1;
    const before = null;
    const after = {
      ...ruleSnapshot(template),
      ruleId,
      name: next.name,
      priority: next.priority,
      products: next.products,
      conditionMode: "STRUCTURED",
      conditionVersion: next.conditionVersion,
      condition: next.condition,
      conditionText: next.conditionText,
      conditionHash: next.conditionHash,
      result: next.result,
      resultText: next.resultText,
      basis: next.basis,
      description: next.description,
      status: "DISABLED",
      revision: revisionNo
    };
    const changedFields = Object.keys(after).filter((key) => key !== "revision");
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [duplicate] = await conn.query(
        "SELECT 1 FROM liquidity_rule WHERE id = ? OR (jurisdiction = ? AND rule_version = ? AND rule_id = ?) LIMIT 1",
        [internalId, context.jurisdiction, context.version, ruleId]
      );
      if (duplicate.length) {
        const duplicateError = new Error("DUPLICATE_RULE_ID");
        duplicateError.code = "ER_DUP_ENTRY";
        throw duplicateError;
      }
      await conn.query(
        `INSERT INTO liquidity_rule
           (id, jurisdiction, rule_version, rule_id, name, package_id, package_name, side,
            sequence_no, priority, rule_type, rule_type_name, condition_text, condition_json,
            condition_mode, condition_version, condition_hash, result_json, result_text,
            basis, description, products_json, status, revision, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'STRUCTURED', ?, ?, ?, ?, ?, ?, ?, 'DISABLED', ?, ?, ?)`,
        [
          internalId, context.jurisdiction, context.version, ruleId, next.name,
          packageId, template.package_name, template.side, template.sequence_no,
          next.priority, ruleType, RULE_TYPE_NAMES[ruleType],
          next.conditionText, JSON.stringify(next.condition), next.conditionVersion,
          next.conditionHash, JSON.stringify(next.result), next.resultText,
          next.basis, next.description, JSON.stringify(next.products),
          revisionNo, String((actor && actor.username) || ""), nowText()
        ]
      );
      await conn.query(
        `INSERT INTO liquidity_rule_revision
           (jurisdiction, rule_version, rule_id, revision_no, action, actor, created_at,
            changed_fields_json, before_json, after_json, condition_hash_before, condition_hash_after)
         VALUES (?, ?, ?, ?, 'CREATE', ?, ?, ?, ?, ?, '', ?)`,
        [
          context.jurisdiction, context.version, ruleId, revisionNo, String((actor && actor.username) || ""), nowText(),
          JSON.stringify(changedFields), before === null ? null : JSON.stringify(before),
          JSON.stringify(after), next.conditionHash
        ]
      );
      await insertLog(
        conn, actor, "新建流动性规则", ruleId,
        "版本 " + context.version + "，规则包 " + packageId + "，编号 " + ruleId + "，修订 " + revisionNo
      );
      await conn.commit();
    } catch (error) {
      await conn.rollback();
      if (error && error.code === "ER_DUP_ENTRY" && !requestedId && attempt < 4) continue;
      if (error && error.code === "ER_DUP_ENTRY") throw fail(409, "规则编号 " + ruleId + " 已被占用，请刷新后重试");
      throw error;
    } finally {
      conn.release();
    }
    return getLiquidityRule(ruleId, { version: context.version, jurisdiction: context.jurisdiction }, actor);
  }
  throw fail(409, "规则编号生成冲突，请刷新后重试");
}

export async function setLiquidityRuleStatus(ruleId, body = {}, actor) {
  await assertSchema("liquidityRule");
  const context = await loadContext(await versionContext(body));
  const row = await loadRule(context, ruleId);
  await assertWritable(context);
  assertToggler(actor, context);
  const nextStatus = upper(body.status);
  if (!["ACTIVE", "DISABLED"].includes(nextStatus)) throw fail(400, "status 只能是 ACTIVE / DISABLED");
  if (body.baseRevision == null || body.baseRevision === "") throw fail(400, "缺少 baseRevision，请刷新后再操作");
  const baseRevision = integer(body.baseRevision);
  if (nextStatus === upper(row.status || "ACTIVE")) {
    return getLiquidityRule(ruleId, { version: context.version, jurisdiction: context.jurisdiction }, actor);
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [locked] = await conn.query("SELECT * FROM liquidity_rule WHERE id = ? FOR UPDATE", [row.id]);
    if (!locked[0]) throw fail(404, "没有这条流动性规则");
    if (integer(locked[0].revision, 1) !== baseRevision) {
      throw fail(409, "规则已被其他人修改，请刷新后再操作");
    }
    const nextRevision = baseRevision + 1;
    const changed = await conn.query(
      "UPDATE liquidity_rule SET status = ?, revision = revision + 1, updated_by = ?, updated_at = ? WHERE id = ? AND revision = ?",
      [nextStatus, String((actor && actor.username) || ""), nowText(), row.id, baseRevision]
    );
    if (!changed[0] || Number(changed[0].affectedRows) !== 1) {
      throw fail(409, "规则已被其他人修改，请刷新后再操作");
    }
    const before = ruleSnapshot(locked[0]);
    const after = { ...before, status: nextStatus, revision: nextRevision };
    const conditionHash = hashOfRow(locked[0]);
    const action = nextStatus === "DISABLED" ? "DISABLE" : "ENABLE";
    await conn.query(
      `INSERT INTO liquidity_rule_revision
         (jurisdiction, rule_version, rule_id, revision_no, action, actor, created_at,
          changed_fields_json, before_json, after_json, condition_hash_before, condition_hash_after)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        context.jurisdiction, context.version, row.rule_id, nextRevision, action, String((actor && actor.username) || ""), nowText(),
        JSON.stringify(["status"]), JSON.stringify(before), JSON.stringify(after), conditionHash, conditionHash
      ]
    );
    await insertLog(
      conn, actor, nextStatus === "DISABLED" ? "停用流动性规则" : "启用流动性规则", row.rule_id,
      "版本 " + context.version + "，修订 " + nextRevision + "，规则包 " + (row.package_id || "")
    );
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
  return getLiquidityRule(ruleId, { version: context.version, jurisdiction: context.jurisdiction }, actor);
}

export async function liquidityRuleRevisions(ruleId, params = {}, actor = null) {
  await assertSchema("liquidityRule");
  const context = await versionContext(params);
  if (actor) assertRuleJurisdiction(actor, context);
  const rows = await query(
    `SELECT revision_no, action, actor, created_at, changed_fields_json,
            condition_hash_before, condition_hash_after
       FROM liquidity_rule_revision
      WHERE jurisdiction = ? AND rule_version = ? AND rule_id = ?
      ORDER BY revision_no DESC`,
    [context.jurisdiction, context.version, String(ruleId || "")]
  );
  return {
    version: context.version,
    jurisdiction: context.jurisdiction,
    revisions: rows.map((row) => ({
      revision: integer(row.revision_no),
      action: row.action,
      actor: row.actor || "",
      createdAt: row.created_at || "",
      changedFields: parseJson(row.changed_fields_json, []),
      conditionHashBefore: row.condition_hash_before || "",
      conditionHashAfter: row.condition_hash_after || ""
    }))
  };
}

function revisionSnapshot(row, side) {
  const value = side === "before" ? row.before_json : row.after_json;
  return parseJson(value, null);
}

export async function liquidityRuleDiff(ruleId, params = {}, actor = null) {
  await assertSchema("liquidityRule");
  const context = await versionContext(params);
  if (actor) assertRuleJurisdiction(actor, context);
  const from = integer(params.from);
  const to = integer(params.to);
  if (!from || !to) throw fail(400, "需要 from 和 to 两个修订号");
  const rows = await query(
    `SELECT revision_no, before_json, after_json
       FROM liquidity_rule_revision
      WHERE jurisdiction = ? AND rule_version = ? AND rule_id = ? AND revision_no IN (?, ?)`,
    [context.jurisdiction, context.version, String(ruleId || ""), from, to]
  );
  const byNo = new Map(rows.map((row) => [integer(row.revision_no), row]));
  const leftRow = byNo.get(from);
  const rightRow = byNo.get(to);
  if (!leftRow || !rightRow) throw fail(404, "修订号不存在");
  const left = revisionSnapshot(leftRow, "after");
  const right = revisionSnapshot(rightRow, "after");
  if (!left || !right) throw fail(400, "修订内容不完整");
  // 只比较两侧都记录过的规则字段：早期迁移快照缺少后来新增的元数据键，
  // 缺失不等于“从空值变为有值”；revision 是修订号本身，也不属于规则内容差异。
  const fields = unique([...Object.keys(left), ...Object.keys(right)])
    .filter((field) => field !== "revision" && field in left && field in right);
  return {
    from, to,
    changedFields: fields
      .filter((field) => JSON.stringify(canonicalJson(left[field])) !== JSON.stringify(canonicalJson(right[field])))
      .map((field) => ({ field, before: left[field], after: right[field] }))
  };
}

export async function rollbackLiquidityRule(ruleId, body = {}, actor) {
  await assertSchema("liquidityRule");
  const context = await loadContext(await versionContext({ ...body }));
  const row = await loadRule(context, ruleId);
  await assertWritable(context);
  assertRollback(actor, context);
  if ((row.condition_mode || "TEXT_FALLBACK") === "TEXT_FALLBACK") {
    throw fail(409, "存量文本兼容规则完全只读；不能回滚");
  }
  const revisionNo = integer(body.revisionNo);
  if (!revisionNo) throw fail(400, "缺少 revisionNo");
  const rows = await query(
    `SELECT after_json FROM liquidity_rule_revision
      WHERE jurisdiction = ? AND rule_version = ? AND rule_id = ? AND revision_no = ? LIMIT 1`,
    [context.jurisdiction, context.version, String(ruleId || ""), revisionNo]
  );
  if (!rows[0]) throw fail(404, "目标修订不存在");
  const target = parseJson(rows[0].after_json, null);
  if (!target || target.conditionMode === "TEXT_FALLBACK" || !target.condition || !target.result) {
    throw fail(409, "目标修订不是可执行的结构化规则，不能回滚");
  }
  const result = validatePayload(context, row, {
    name: target.name,
    priority: target.priority,
    products: target.products,
    status: target.status,
    condition: target.condition,
    result: target.result,
    basis: target.basis,
    description: target.description
  });
  if (result.errors.length) {
    const error = fail(400, "目标修订校验没通过：" + result.errors.slice(0, 5).join("；"));
    error.code = "RULE_VALIDATION_FAILED";
    error.data = { errors: result.errors, warnings: result.warnings };
    throw error;
  }
  await applyUpdate({
    context, row, next: result.next, actor,
    action: "ROLLBACK", baseRevision: row.revision
  });
  return getLiquidityRule(ruleId, { version: context.version, jurisdiction: context.jurisdiction });
}
