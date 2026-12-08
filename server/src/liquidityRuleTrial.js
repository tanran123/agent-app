/**
 * 流动性规则试跑：只做命中预览，不复现 LCR 金额，不保存规则、不写业务结果。
 *
 * 样本入口固定为 hqla_record.raw_json + hqla_field_mapping：
 * - 逐笔记录、有 product_code / row_no，和 computeTaskRun 的取数对象一致；
 * - hqla_task_dataset.rows_json 是同一批数据的另一份副本，input_version 口径不同，
 *   仅作展示/追溯，不作为试跑入口。试跑不按 input_version 过滤，响应里保留每笔版本。
 */

import { query } from "./db.js";
import { assertJurisdiction } from "./access.js";
import { APPLIED_IN_CALCULATION, CALCULATION_NOTE } from "./liquidityCalculation.js";
import { parseConditionText, parseJson, renderConditionText } from "./liquidityRuleModel.js";
import {
  EMPTY_REASON, EMPTY_SEMANTICS, emptyReason
} from "./liquidityRuleValues.js";
import { TRIAL_STATE_LABEL as STATE_LABEL, evaluateRuleState } from "./liquidityRuleEvaluator.js";
import { liquidityParams, liquidityRules } from "./liquidity.js";

const BUILTIN_SAMPLES = {
  R_A011: [
    { valuation_reliable_flag: true, structure_simple_flag: true, market_depth_flag: true, asset_control_flag: true },
    { valuation_reliable_flag: true, structure_simple_flag: true, market_depth_flag: true },
    { valuation_reliable_flag: false, structure_simple_flag: false, market_depth_flag: false, asset_control_flag: false },
    { valuation_reliable_flag: "", structure_simple_flag: true, market_depth_flag: true, asset_control_flag: true },
    { valuation_reliable_flag: true, structure_simple_flag: true, market_depth_flag: true, encumbered_flag: true }
  ],
  R_A005B: [
    { issuer_id: "EXC_0001" },
    { issuer_id: "NOT_IN_LIST" }
  ],
  R_L_SOV_MDB: [
    { issuer_type: "MDB", issuer_id: "MDB_IBRD", risk_weight: 0 },
    { issuer_type: "CORPORATE", issuer_id: "MDB_IBRD", risk_weight: 0 }
  ],
  R_C_COM_CREDIT: [
    { commitment_type: "CREDIT_FACILITY" },
    { commitment_type: "TRADE_RELATED" }
  ],
  R_C_LOAN_FI: [
    { counterparty_type: "FINANCIAL_INSTITUTION" },
    { counterparty_type: "RETAIL" }
  ],
  R_L_SOV_ZERO: [
    { risk_weight: 0, related_party_flag: false, issuer_type: "SOVEREIGN" },
    { risk_weight: 0, related_party_flag: true, issuer_type: "SOVEREIGN" }
  ]
};

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}
function nowText() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
function conditionFields(node, out = []) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node.children)) {
    node.children.forEach((child) => conditionFields(child, out));
    return out;
  }
  const name = node.field || node.paramId;
  if (name && !out.includes(name)) out.push(name);
  return out;
}
function mappingFor(mappingRows, datasetId, productCode) {
  const key = datasetId + "|" + productCode;
  return mappingRows.get(key) || {};
}
function fieldsFromRaw(raw, mapping) {
  const out = {};
  for (const [field, source] of Object.entries(mapping || {})) {
    const present = Object.prototype.hasOwnProperty.call(raw, source);
    const value = present ? raw[source] : undefined;
    out[field] = {
      present, value, mapped: true, source,
      reason: emptyReason(value, present)
    };
  }
  return out;
}
function fieldsFromSample(sample, fields) {
  const out = {};
  const keys = [...new Set([...fields, ...Object.keys(sample || {})])];
  for (const field of keys) {
    const present = Object.prototype.hasOwnProperty.call(sample || {}, field);
    const value = present ? sample[field] : undefined;
    out[field] = {
      present, value, mapped: true, source: "BUILTIN",
      reason: emptyReason(value, present)
    };
  }
  return out;
}

function conditionForRule(rule) {
  if (rule.conditionMode === "STRUCTURED") {
    if (rule.condition && typeof rule.condition === "object") return { ok: true, condition: rule.condition };
    if (rule.conditionJson && typeof rule.conditionJson === "object") return { ok: true, condition: rule.conditionJson };
  }
  const parsed = parseConditionText(rule.condition || "");
  return parsed.ok ? { ok: true, condition: parsed.condition } : { ok: false, error: parsed.error };
}

async function loadSamples(rule, fields, body) {
  const products = Array.isArray(rule.products) ? rule.products : [];
  const limit = Math.max(1, Math.min(1000, Number(body.sampleLimit) || 200));
  if (body.useBuiltinSample === true) return builtinSamples(rule, fields);
  const params = [];
  let sql = "SELECT record_id, dataset_id, task_id, product_code, row_no, input_version, raw_json FROM hqla_record WHERE product_code IN (?)";
  params.push(products);
  if (body.taskId) {
    sql += " AND task_id = ?";
    params.push(String(body.taskId));
  }
  sql += " ORDER BY dataset_id, row_no, id LIMIT ?";
  params.push(limit);
  const [records, mappingRows] = await Promise.all([
    products.length ? query(sql, params) : Promise.resolve([]),
    products.length && fields.length
      ? query("SELECT dataset_id, product_code, field_code, source_column FROM hqla_field_mapping WHERE product_code IN (?) AND field_code IN (?)", [products, fields])
      : Promise.resolve([])
  ]);
  const mappingByKey = new Map();
  for (const row of mappingRows) {
    const key = row.dataset_id + "|" + row.product_code;
    if (!mappingByKey.has(key)) mappingByKey.set(key, {});
    mappingByKey.get(key)[row.field_code] = row.source_column;
  }
  if (records.length) {
    return {
      source: "HQLA_RECORD",
      note: "取自 hqla_record.raw_json + hqla_field_mapping；不按 input_version 过滤，响应保留每笔 inputVersion。",
      samples: records.map((record, index) => {
        const raw = parseJson(record.raw_json, {}) || {};
        const mapping = mappingFor(mappingByKey, record.dataset_id, record.product_code);
        return {
          sampleId: record.record_id || `HQ-${index + 1}`,
          recordId: record.record_id || "",
          datasetId: record.dataset_id || "",
          taskId: record.task_id || "",
          productCode: record.product_code || "",
          rowNo: Number(record.row_no) || 0,
          inputVersion: Number(record.input_version) || 0,
          builtin: false,
          fields: fieldsFromRaw(raw, mapping)
        };
      })
    };
  }
  return builtinSamples(rule, fields);
}

function builtinSamples(rule, fields) {
  const products = Array.isArray(rule.products) ? rule.products : [];
  const builtin = BUILTIN_SAMPLES[rule.id] || [{}];
  return {
    source: "BUILTIN",
    note: "当前没有该产品可用的 hqla_record 样本，使用内置最小样本；仅用于规则命中预览，不代表业务数据。",
    samples: builtin.map((sample, index) => ({
      sampleId: `BUILTIN-${index + 1}`,
      recordId: `BUILTIN-${index + 1}`,
      datasetId: "BUILTIN",
      taskId: "",
      productCode: products[0] || "",
      rowNo: index + 1,
      inputVersion: 0,
      builtin: true,
      fields: fieldsFromSample(sample, fields)
    }))
  };
}

function packageOrder(rules, rule) {
  return rules
    .filter((item) => item.packageId === rule.packageId && item.status !== "DISABLED")
    .slice()
    .sort((left, right) => (
      (Number(left.sequence) || 0) - (Number(right.sequence) || 0) ||
      (Number(right.priority) || 0) - (Number(left.priority) || 0) ||
      String(left.id).localeCompare(String(right.id))
    ));
}

export async function trialLiquidityRule(ruleId, body = {}, actor = null) {
  const version = String(body.version || "").trim();
  const jurisdiction = String(body.jurisdiction || "").trim().toUpperCase();
  if (!version) throw fail(400, "需要指定监管规则版本");
  if (body.configSource && body.configSource !== "live") {
    throw fail(400, "试跑只支持实时配置（live）；快照配置请走正式计算");
  }
  if (actor && jurisdiction) {
    assertJurisdiction(actor, jurisdiction, "没有该司法管辖区的规则配置访问权限");
  }
  const [rulePayload, paramsPayload] = await Promise.all([
    liquidityRules({ jurisdiction, version }, actor),
    liquidityParams({ jurisdiction, version }, actor)
  ]);
  const rules = rulePayload.rules || [];
  const rule = rules.find((item) => item.id === String(ruleId || ""));
  if (!rule) throw fail(404, "没有这条流动性规则");
  if ((rule.conditionMode || "TEXT_FALLBACK") !== "STRUCTURED") {
    throw fail(409, "该规则仍是 TEXT_FALLBACK，不能试跑；请先完成结构化迁移");
  }
  const condition = rule.conditionJson || rule.condition;
  if (!condition || typeof condition !== "object") throw fail(409, "该规则没有可执行的结构化条件");
  const fields = conditionFields(condition);
  const lists = new Map((paramsPayload.lists || []).map((item) => [item.id, item]));
  const params = new Map((paramsPayload.params || []).map((item) => [item.id, item.value]));
  const loaded = await loadSamples(rule, fields, body);
  const disabled = String(rule.status || "ACTIVE").toUpperCase() === "DISABLED";
  const order = packageOrder(rules, rule);
  const index = order.findIndex((item) => item.id === rule.id);
  // 停用规则不在 packageOrder 里；试跑时把它按「假设启用」放回优先级位置，
  // 这样能预览启用后会被哪些更高优先级规则遮蔽，而不是静默当作未命中。
  const predecessors = index > 0
    ? order.slice(0, index)
    : disabled
      ? order.filter((item) => item.packageId === rule.packageId && (
          (Number(item.priority) || 0) > (Number(rule.priority) || 0) ||
          ((Number(item.priority) || 0) === (Number(rule.priority) || 0) && String(item.id).localeCompare(String(rule.id)) < 0)
        ))
      : [];

  const samples = loaded.samples.map((sample) => {
    const applicable = predecessors
      .filter((previous) => (previous.products || []).includes(sample.productCode))
      .map((previous) => {
        const parsed = conditionForRule(previous);
        return parsed.ok
          ? { id: previous.id, priority: previous.priority, condition: parsed.condition }
          : { id: previous.id, priority: previous.priority, error: parsed.error };
      });
    const result = evaluateRuleState({
      condition,
      facts: sample.fields,
      lists,
      params,
      predecessors: applicable
    });
    const { shadowedBy, shadowUnknown } = result;
    const fieldStates = Object.fromEntries(fields.map((field) => {
      const entry = sample.fields[field];
      if (!entry || !entry.mapped) return [field, { state: "UNMAPPED", reason: entry ? entry.reason : "NO_MAPPING", mapped: false }];
      return [field, { state: entry.reason === EMPTY_REASON.HAS_VALUE ? "HAS_VALUE" : "EMPTY", reason: entry.reason, mapped: true }];
    }));
    return {
      ...sample,
      state: result.state,
      stateLabel: STATE_LABEL[result.state],
      reason: result.reason,
      hitBy: result.hitBy || [],
      fieldStates,
      shadowedBy,
      shadowUnknown,
      trace: {
        conditionText: renderConditionText(condition),
        leaves: result.leaves.map((leaf) => ({
          field: leaf.field,
          operator: leaf.operator,
          ok: leaf.ok,
          missing: leaf.missing,
          emptyReason: leaf.emptyReason,
          actual: leaf.actual === undefined ? null : leaf.actual,
          referenceError: leaf.referenceError
        }))
      }
    };
  });

  const summary = { HIT: 0, CONDITION_FALSE: 0, FIELD_MISSING: 0, SHADOWED: 0 };
  samples.forEach((sample) => { summary[sample.state] += 1; });
  return {
    rule: {
      id: rule.id,
      name: rule.name,
      packageId: rule.packageId,
      packageName: rule.packageName,
      priority: rule.priority,
      products: rule.products,
      conditionMode: rule.conditionMode,
      condition: rule.conditionJson || rule.condition,
      conditionText: rule.condition,
      result: rule.resultJson,
      resultText: rule.result
    },
    disabled,
    disabledNotice: disabled
      ? "该规则已停用；以下为假设启用后的试算结果，不代表当前生效口径。"
      : "",
    appliedInCalculation: APPLIED_IN_CALCULATION,
    calculationNote: CALCULATION_NOTE,
    emptySemantics: EMPTY_SEMANTICS,
    configSource: "live",
    configSourceLabel: "实时配置（非快照）",
    snapshotId: "",
    sampleSource: loaded.source,
    sampleNote: loaded.note,
    sampleCount: samples.length,
    summary,
    summaryLabel: Object.fromEntries(Object.entries(summary).map(([key, value]) => [STATE_LABEL[key], value])),
    generatedAt: nowText(),
    persisted: false,
    samples
  };
}
