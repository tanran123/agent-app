import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool, query } from "./db.js";
import { configProducts } from "./productStandard.js";
import { readEadConfig, ruleView as eadRuleView } from "./eadConfig.js";
import { declaredRefs } from "./refData.js";
import { resolveVersionRef } from "./ruleVersion.js";
import { assertRevision, latestConfigRevision, recordRevision } from "./configAudit.js";
import { clearExposureCache } from "./exposureCache.js";
import { mappingTargetErrors } from "./mappingTargets.js";
import { liquidityRulePublishIssues } from "./liquidityRulePublish.js";
import { APPLIED_IN_CALCULATION, CALCULATION_NOTE } from "./liquidityCalculation.js";
import { ruleConfigSnapshotId } from "./ruleSnapshotId.js";
export { assertRevision, latestConfigRevision, recordRevision };

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const {
  validateDataMapping, validateDataStandard, validateProductRegistry, validateRuleDocument, validateRulePair
} = require(path.join(root, "server/lib/ruleset-validator.cjs"));

const KIND_LABELS = {
  exposure_classification: "暴露分类规则",
  risk_weight: "风险权重规则",
  product_registry: "产品规则注册",
  data_mapping: "数据字段映射"
};

const LIQUIDITY_TABLES = [
  "liquidity_config_meta", "liquidity_product", "liquidity_product_field", "liquidity_product_group",
  "liquidity_field_group", "liquidity_dictionary", "liquidity_dictionary_item",
  "liquidity_data_standard", "liquidity_rule_scope",
  "liquidity_rule", "liquidity_param_table", "liquidity_param", "liquidity_list"
];

const MODULE_LABELS = {
  documents: "规则文档",
  products: "产品与字段映射",
  ead: "EAD 计算规则",
  crm: "信用风险缓释",
  clauses: "监管条款",
  liquidity: "流动性配置"
};

function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function nowText() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " +
    pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
}

function documentOf(value) {
  if (value == null) return null;
  if (typeof value === "string") {
    try { return JSON.parse(value); } catch { return value; }
  }
  return value;
}

function jsonText(value) {
  if (value == null) return null;
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** 当前版本里已停用、不会进入本次发布快照的流动性规则。只做展示与留痕，不参与判定。 */
function disabledLiquidityRules(raw) {
  const rows = (raw && raw.liquidity && raw.liquidity.liquidity_rule) || [];
  return rows
    .filter((item) => String(item.status || "ACTIVE").trim().toUpperCase() === "DISABLED")
    .map((item) => ({
      ruleId: String(item.rule_id || ""),
      name: String(item.name || ""),
      packageId: String(item.package_id || ""),
      packageName: String(item.package_name || "")
    }))
    .sort((left, right) => left.ruleId.localeCompare(right.ruleId));
}

function publishExclusionNote(excludedRules) {
  if (!excludedRules.length) return "本次发布未排除已停用流动性规则";
  const ids = excludedRules.map((item) => item.ruleId).join("、");
  return ("本次发布排除 " + excludedRules.length + " 条已停用流动性规则：" + ids).slice(0, 255);
}

function sqlRow(row) {
  const out = {};
  Object.entries(row || {}).forEach(([key, value]) => {
    out[key] = value !== null && typeof value === "object" ? JSON.stringify(value) : value;
  });
  return out;
}

function hashOf(value) {
  return createHash("sha256").update(JSON.stringify(value == null ? null : value)).digest("hex");
}

function slug(value) {
  return String(value || "").replace(/[^A-Za-z0-9_.-]+/g, "-");
}

function newer(left, right) {
  const a = String(left || "").split(".").map((item) => Number(item) || 0);
  const b = String(right || "").split(".").map((item) => Number(item) || 0);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    if ((a[index] || 0) !== (b[index] || 0)) return (a[index] || 0) > (b[index] || 0);
  }
  return false;
}

async function versionRow(id) {
  const rows = await query("SELECT * FROM rule_version WHERE id = ?", [id]);
  if (!rows[0]) throw fail(404, "版本不存在");
  return rows[0];
}

function presentVersion(row) {
  return {
    id: row.id,
    jurisdiction: row.jurisdiction,
    version: row.version,
    name: row.name,
    ruleType: row.rule_type,
    effectiveFrom: row.effective_from ? String(row.effective_from).slice(0, 10) : null,
    effectiveTo: row.effective_to ? String(row.effective_to).slice(0, 10) : null,
    status: row.status,
    institution: row.institution || "",
    rulesetFile: row.ruleset_file || "",
    publishedAt: row.published_at || "",
    author: row.author || "",
    changelog: row.changelog || "",
    framework: row.framework || "CAR",
    sourceVersionId: row.source_version_id || "",
    revision: Number(row.revision) || 1,
    configStatus: row.config_status || "",
    createdAt: row.created_at || "",
    updatedAt: row.updated_at || "",
    updatedBy: row.updated_by || "",
    validatedAt: row.validated_at || "",
    publishedSnapshotId: row.published_snapshot_id || ""
  };
}

async function rawConfig(row) {
  const [documents, tables, lists, eadConfigs, eadRules, crmConfigs, crmSlots, crmTypes, clauses, relations, products] = await Promise.all([
    query("SELECT * FROM rule_document WHERE rule_version_id = ?", [row.id])
      .then((rows) => rows.sort((left, right) => (left.kind + "|" + left.name).localeCompare(right.kind + "|" + right.name))),
    query("SELECT * FROM rule_parameter_table WHERE rule_version_id = ? ORDER BY table_id, table_version", [row.id]),
    query("SELECT * FROM rule_list WHERE rule_version_id = ? ORDER BY list_id, list_version", [row.id]),
    query("SELECT * FROM ead_product_config WHERE rule_version_id = ? ORDER BY product_code", [row.id]),
    query("SELECT * FROM ead_product_rule WHERE rule_version_id = ? ORDER BY product_code, seq", [row.id]),
    query("SELECT * FROM crm_product_config WHERE rule_version_id = ? ORDER BY product_code", [row.id]),
    query("SELECT * FROM crm_slot_column WHERE rule_version_id = ? ORDER BY product_code, attr, slot", [row.id]),
    query("SELECT * FROM crm_eligible_type WHERE rule_version_id = ? ORDER BY product_code, seq, code", [row.id]),
    query(
      "SELECT * FROM clause_doc WHERE rule_version_id = ? OR (jurisdiction = ? AND rule_version_id = '') ORDER BY clause_no",
      [row.id, row.jurisdiction]
    ),
    query("SELECT * FROM rule_clause_relation WHERE rule_version_id = ? ORDER BY clause_id, rule_node_id", [row.id]),
    configProducts(row.version)
  ]);
  const liquidityRows = await Promise.all(
    LIQUIDITY_TABLES.map((table) =>
      query(
        `SELECT * FROM ${table} WHERE jurisdiction = ? AND rule_version = ?`,
        [row.jurisdiction, row.version]
      )
    )
  );
  const liquidity = {};
  LIQUIDITY_TABLES.forEach((table, index) => {
    liquidity[table] = liquidityRows[index];
  });
  return { row, documents, tables, lists, eadConfigs, eadRules, crmConfigs, crmSlots, crmTypes, clauses, relations, products, liquidity };
}

function docsFromDocuments(rows) {
  const registryRow = rows.find((item) => item.kind === "product_registry") || null;
  const registryBody = registryRow ? documentOf(registryRow.body) || {} : {};
  const sets = registryBody.default_rule_sets || {};
  const classificationRows = rows.filter((item) => item.kind === "exposure_classification");
  const weightRows = rows.filter((item) => item.kind === "risk_weight");
  const standardRows = rows.filter((item) => item.kind === "data_standard");
  const pickDoc = (list, ref) => {
    const named = ref ? list.find((item) => item.name === ref) : null;
    if (named) return named;
    return list.slice().sort((left, right) => newer(right.doc_version, left.doc_version) ? -1 : 1)[0] || null;
  };
  const wrap = (item) => item ? {
    id: item.id,
    name: item.name,
    docVersion: item.doc_version,
    doc: documentOf(item.body) || {}
  } : null;
  return {
    registry: registryRow ? { id: registryRow.id, name: registryRow.name, docVersion: registryRow.doc_version, doc: registryBody } : null,
    classification: wrap(pickDoc(classificationRows, sets.classification_rule_ref)),
    weight: wrap(pickDoc(weightRows, sets.risk_weight_rule_ref)),
    dataStandard: wrap(standardRows.slice().sort((left, right) => newer(right.doc_version, left.doc_version) ? -1 : 1)[0] || null),
    mappings: rows.filter((item) => item.kind === "data_mapping").map((item) => ({
      id: item.id, name: item.name, docVersion: item.doc_version, doc: documentOf(item.body) || {}
    }))
  };
}

function paramsFromRows(tables, lists) {
  const outTables = {};
  tables.forEach((row) => {
    outTables[row.table_id] = {
      tableId: row.table_id,
      version: row.table_version,
      columns: documentOf(row.columns_json) || [],
      rows: documentOf(row.rows_json) || []
    };
  });
  const outLists = {};
  lists.forEach((row) => {
    outLists[row.list_id] = {
      listId: row.list_id,
      version: row.list_version,
      columns: documentOf(row.columns_json) || [],
      rows: documentOf(row.rows_json) || []
    };
  });
  return { tables: outTables, lists: outLists };
}

function eadMap(rows, rules) {
  const map = {};
  rows.forEach((row) => {
    map[row.product_code] = {
      needed: !!Number(row.needed),
      reason: row.reason || "",
      side: row.side,
      rules: rules.filter((rule) => rule.product_code === row.product_code).map(eadRuleView)
    };
  });
  return map;
}

function crmMap(configs, columns, types) {
  const map = {};
  configs.forEach((row) => {
    map[row.product_code] = {
      code: row.product_code,
      needed: !!Number(row.needed),
      reason: row.reason || "",
      maxSlots: Number(row.max_slots) || 1,
      columns: { crm_type: [], crm_value: [], crm_weight: [] },
      facts: { crm_type: [], crm_value: [], crm_weight: [] },
      types: []
    };
  });
  columns.forEach((row) => {
    const item = map[row.product_code];
    if (!item || !item.columns[row.attr]) return;
    item.columns[row.attr][Number(row.slot) - 1] = row.column_name;
    item.facts[row.attr][Number(row.slot) - 1] = row.target_fact_code || row.attr;
  });
  types.forEach((row) => {
    const item = map[row.product_code];
    if (item) item.types.push({ code: row.code, name: row.name });
  });
  return map;
}

function modulesOf(raw, framework) {
  const docs = docsFromDocuments(raw.documents);
  const modules = [];
  const errors = [];
  const warnings = [];


  const docErrors = [];
  const targetDocs = raw.documents
    .filter((row) => row.kind === "exposure_classification" || row.kind === "risk_weight")
    .map((row) => documentOf(row.body) || {});
  raw.documents.forEach((row) => {
    const body = documentOf(row.body) || {};
    let list = [];
    if (row.kind === "product_registry") list = validateProductRegistry(body);
    else if (row.kind === "data_mapping") {
      list = validateDataMapping(body).concat(mappingTargetErrors(body, targetDocs));
    }
    else if (row.kind === "data_standard") list = validateDataStandard(body);
    else list = validateRuleDocument(body, { tables: raw.tables.map((item) => item.table_id), lists: raw.lists.map((item) => item.list_id) });
    if (list.length) {
      docErrors.push(...list.map((text) => row.kind + "/" + row.name + "：" + text));
    }
  });
  if (!docs.registry) docErrors.push("缺少产品规则注册文档");
  if (!docs.classification) docErrors.push("缺少 V3.5 暴露分类规则文档");
  if (!docs.weight) docErrors.push("缺少 V3.5 风险权重规则文档");
  if (!docs.mappings.length) docErrors.push("缺少数据字段映射文档");
  if (docs.classification && docs.weight) {
    docErrors.push(...validateRulePair(docs.classification.doc, docs.weight.doc));
  }
  docErrors.forEach((text) => errors.push(text));
  modules.push({
    key: "documents",
    label: MODULE_LABELS.documents,
    status: docErrors.length ? "error" : "ok",
    count: raw.documents.length,
    errors: docErrors,
    warnings: [],
    updatedAt: raw.documents.reduce((latest, item) => (item.updated_at > latest ? item.updated_at : latest), "")
  });

  const productErrors = [];
  if (!raw.products.length) productErrors.push("当前版本没有产品注册，产品清单为空");
  raw.products.forEach((product) => {
    if (!(product.fields || []).length) productErrors.push(product.label + "：没有标准字段");
    if (!(product.mappings || []).length && !product.dataMappingRef) productErrors.push(product.label + "：没有映射配置引用");
  });
  // 产品目录是发布快照的派生数据，必须与产品注册文档保持一致，
  // 否则旧快照会出现「注册已绑定数据标准、产品目录没有 standardCode」。
  const registryDoc = raw.docs && raw.docs.registry && raw.docs.registry.doc;
  const registryByFamily = new Map();
  if (registryDoc && Array.isArray(registryDoc.product_mappings)) {
    registryDoc.product_mappings.forEach((entry) => {
      const family = String((entry && entry.product_family) || "");
      if (!family) return;
      const fields = new Map();
      ((entry && entry.standard_fields) || []).forEach((field) => {
        if (field && field.name) fields.set(String(field.name), String(field.standard_code || ""));
      });
      registryByFamily.set(family, fields);
    });
  }
  const standardCodes = new Set(
    ((raw.docs && raw.docs.dataStandard && raw.docs.dataStandard.doc && raw.docs.dataStandard.doc.standards) || [])
      .map((standard) => String((standard && standard.standard_code) || ""))
      .filter(Boolean)
  );
  raw.products.forEach((product) => {
    const registryFields = registryByFamily.get(String(product.code || ""));
    if (!registryFields) return;
    (product.fields || []).forEach((field) => {
      const code = String((field && field.code) || "");
      const catalogStandard = String((field && field.standardCode) || "");
      const registeredStandard = String(registryFields.get(code) || "");
      if (registeredStandard && !catalogStandard) {
        productErrors.push(product.label + "：字段 " + code + " 在注册文档中绑定了数据标准 " + registeredStandard + "，但产品目录没有 standardCode");
      } else if (registeredStandard && catalogStandard && registeredStandard !== catalogStandard) {
        productErrors.push(product.label + "：字段 " + code + " 的数据标准不一致（注册 " + registeredStandard + " / 目录 " + catalogStandard + "）");
      }
      if (catalogStandard && standardCodes.size && !standardCodes.has(catalogStandard)) {
        productErrors.push(product.label + "：字段 " + code + " 引用的数据标准 " + catalogStandard + " 不存在");
      }
    });
  });
  productErrors.forEach((text) => errors.push(text));
  modules.push({
    key: "products",
    label: MODULE_LABELS.products,
    status: productErrors.length ? "error" : "ok",
    count: raw.products.length,
    errors: productErrors,
    warnings: [],
    updatedAt: ""
  });

  const eadErrors = [];
  const eadWarnings = [];
  raw.products.forEach((product) => {
    const config = raw.eadConfigs.find((item) => item.product_code === product.code);
    if (!config) {
      eadErrors.push(product.label + "：尚未决定是否配置 EAD");
      return;
    }
    if (!Number(config.needed)) return;
    if (!config.side) eadErrors.push(product.label + "：标了需要配置，但还没选表内或表外");
    const rules = raw.eadRules.filter((rule) => rule.product_code === product.code);
    if (!rules.length) eadErrors.push(product.label + "：标了需要配置，但没有 EAD 规则");
    rules.forEach((rule) => {
      if (!rule.formula) eadErrors.push(rule.id + "：公式为空");
      if (!documentOf(rule.structured_json)) eadErrors.push(rule.id + "：缺少结构化公式");
    });
  });
  eadErrors.forEach((text) => errors.push(text));
  eadWarnings.forEach((text) => warnings.push(text));
  modules.push({
    key: "ead",
    label: MODULE_LABELS.ead,
    status: eadErrors.length ? "error" : (eadWarnings.length ? "warning" : "ok"),
    count: raw.eadConfigs.length,
    errors: eadErrors,
    warnings: eadWarnings,
    updatedAt: raw.eadConfigs.reduce((latest, item) => (item.updated_at > latest ? item.updated_at : latest), "")
  });

  const crmErrors = [];
  const crmWarnings = [];
  raw.products.forEach((product) => {
    const config = raw.crmConfigs.find((item) => item.product_code === product.code);
    if (!config) return;
    if (!Number(config.needed)) return;
    const slots = raw.crmSlots.filter((item) => item.product_code === product.code);
    if (!slots.length) crmErrors.push(product.label + "：标了需要配置，但没有缓释字段绑定");
    const types = raw.crmTypes.filter((item) => item.product_code === product.code);
    if (!types.length) crmErrors.push(product.label + "：标了需要配置，但没有合格缓释物字典");
  });
  crmErrors.forEach((text) => errors.push(text));
  crmWarnings.forEach((text) => warnings.push(text));
  modules.push({
    key: "crm",
    label: MODULE_LABELS.crm,
    status: crmErrors.length ? "error" : (crmWarnings.length ? "warning" : "ok"),
    count: raw.crmConfigs.length,
    errors: crmErrors,
    warnings: crmWarnings,
    updatedAt: raw.crmConfigs.reduce((latest, item) => (item.updated_at > latest ? item.updated_at : latest), "")
  });

  if (!raw.clauses.length) warnings.push("当前版本还没有监管条款");
  modules.push({
    key: "clauses",
    label: MODULE_LABELS.clauses,
    status: raw.clauses.length ? "ok" : "warning",
    count: raw.clauses.length,
    errors: [],
    warnings: raw.clauses.length ? [] : ["当前版本还没有监管条款"],
    updatedAt: raw.clauses.reduce((latest, item) => (item.updated_at > latest ? item.updated_at : latest), "")
  });

  const liquidityCount = ((raw.liquidity && raw.liquidity.liquidity_product) || []).length;
  const liquidityWarnings = liquidityCount ? [] : ["当前版本还没有流动性产品配置"];
  liquidityWarnings.forEach((text) => warnings.push(text));
  modules.push({
    key: "liquidity",
    label: MODULE_LABELS.liquidity,
    status: liquidityCount ? "ok" : "warning",
    count: liquidityCount,
    errors: [],
    warnings: liquidityWarnings,
    updatedAt: ""
  });

  const done = modules.filter((item) => item.status === "ok").length;
  return {
    modules,
    errors,
    warnings,
    completeness: Math.round((done / Math.max(modules.length, 1)) * 100)
  };
}

function eadConfigOf(row) {
  return readEadConfig({ version: row.version, jurisdiction: row.jurisdiction });
}

function applyEadIssues(state, ead) {
  if (!ead || !ead.issues.length) return;
  const texts = ead.issues.map((text) => "EAD 配置待补充：" + text);
  state.errors.push(...texts);
  const module = state.modules.find((item) => item.key === "ead");
  if (module) {
    module.status = "error";
    module.errors.push(...texts);
  }
}

/** 校验状态只依赖 raw 与 EAD 配置，发布链路里算一次即可复用。 */
function validationState(row, raw, ead) {
  const state = modulesOf(raw, row.framework || "CAR");
  applyEadIssues(state, ead);
  // 发布门禁只约束新发布（draft）；已发布版本读取/既有快照不受影响。
  if (row.status === "draft" && raw.liquidity) {
    const liquidityIssues = liquidityRulePublishIssues(raw.liquidity);
    if (liquidityIssues.length) {
      const texts = liquidityIssues.map((item) => `${item.ruleId} ${item.code}：${item.message}`);
      state.errors.push(...texts);
      const module = state.modules.find((item) => item.key === "liquidity");
      if (module) {
        module.status = "error";
        module.errors.push(...texts);
      }
    }
  }
  return state;
}

function validationPayload(row, state) {
  return {
    version: row.version,
    ruleVersionId: row.id,
    framework: row.framework || "CAR",
    ok: state.errors.length === 0,
    errors: state.errors,
    warnings: state.warnings,
    modules: state.modules,
    completeness: state.completeness
  };
}

export async function validateRuleVersion(id) {
  const row = await versionRow(id);
  const [raw, ead] = await Promise.all([rawConfig(row), eadConfigOf(row)]);
  return validationPayload(row, validationState(row, raw, ead));
}

async function overviewOf(row, raw, ead) {
  const state = modulesOf(raw, row.framework || "CAR");
  applyEadIssues(state, ead);
  const [snapshots, latestRevision] = await Promise.all([
    query(
      "SELECT id, snapshot_no, status, config_hash, excluded_rules_json, created_by, created_at FROM rule_config_snapshot WHERE rule_version_id = ? ORDER BY snapshot_no DESC",
      [row.id]
    ),
    query("SELECT MAX(revision) AS revision FROM config_revision WHERE rule_version_id = ?", [row.id])
  ]);
  const snapshotRows = snapshots.map((item) => ({
    ...item,
    excludedRules: documentOf(item.excluded_rules_json)
  }));
  const publishedSnapshot = row.published_snapshot_id
    ? snapshotRows.find((item) => String(item.id) === String(row.published_snapshot_id))
    : null;
  const draftExclusions = disabledLiquidityRules(raw);
  const publishExclusions = row.status === "published"
    ? {
        source: "snapshot",
        snapshotId: row.published_snapshot_id || "",
        recorded: !!(publishedSnapshot && publishedSnapshot.excluded_rules_json != null),
        count: publishedSnapshot && publishedSnapshot.excluded_rules_json != null
          ? (publishedSnapshot.excludedRules || []).length
          : null,
        rules: (publishedSnapshot && publishedSnapshot.excludedRules) || []
      }
    : {
        source: "draft",
        snapshotId: "",
        recorded: false,
        count: draftExclusions.length,
        rules: draftExclusions
      };
  return {
    version: {
      ...presentVersion(row),
      ruleVersionId: row.id,
      snapshotId: row.published_snapshot_id || ""
    },
    modules: state.modules,
    validation: {
      ok: state.errors.length === 0,
      errors: state.errors,
      warnings: state.warnings,
      completeness: state.completeness
    },
    counts: {
      documents: raw.documents.length,
      parameterTables: raw.tables.length,
      referenceLists: raw.lists.length,
      products: raw.products.length,
      eadConfigs: raw.eadConfigs.length,
      eadRules: raw.eadRules.length,
      crmConfigs: raw.crmConfigs.length,
      crmSlots: raw.crmSlots.length,
      crmTypes: raw.crmTypes.length,
      clauses: raw.clauses.length,
      liquidityProducts: ((raw.liquidity && raw.liquidity.liquidity_product) || []).length
    },
    snapshots: snapshotRows,
    publishExclusions,
    revision: Number(latestRevision[0] && latestRevision[0].revision) || 0,
    appliedInCalculation: APPLIED_IN_CALCULATION,
    calculationNote: CALCULATION_NOTE
  };
}

export async function ruleVersionOverview(id) {
  const row = await versionRow(id);
  const [raw, ead] = await Promise.all([rawConfig(row), eadConfigOf(row)]);
  return overviewOf(row, raw, ead);
}

/** 事务执行器：发布/撤回的写入必须同进同退，避免“快照已生成、版本状态没更新”的半成品。 */
async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const q = async (sql, params) => {
      const [rows] = await conn.query(sql, params);
      return rows;
    };
    const result = await fn(q);
    await conn.commit();
    return result;
  } catch (err) {
    try { await conn.rollback(); } catch { /* 连接已断开时回滚也会失败，保留原始错误 */ }
    throw err;
  } finally {
    conn.release();
  }
}

/** 把整版配置拆成快照条目。只读，放在事务外执行，缩短事务持有时间。 */
function snapshotItemsOf(raw) {
  const items = [];
  const push = (objectType, key, content) => {
    items.push({ objectType, objectKey: key, content, hash: hashOf(content) });
  };
  raw.documents.forEach((item) => push("rule_document", item.kind + "|" + item.name, item));
  raw.tables.forEach((item) => push("rule_parameter_table", item.table_id + "|" + item.table_version, item));
  raw.lists.forEach((item) => push("rule_list", item.list_id + "|" + item.list_version, item));
  raw.eadConfigs.forEach((item) => push("ead_product_config", item.product_code, item));
  raw.eadRules.forEach((item) => push("ead_product_rule", item.id, item));
  raw.crmConfigs.forEach((item) => push("crm_product_config", item.product_code, item));
  raw.crmSlots.forEach((item) => push("crm_slot_column", [item.product_code, item.attr, item.slot].join("|"), item));
  raw.crmTypes.forEach((item) => push("crm_eligible_type", item.product_code + "|" + item.code, item));
  raw.clauses.forEach((item) => push("clause_doc", item.id, item));
  (raw.relations || []).forEach((item) => push("rule_clause_relation", [item.clause_id, item.rule_node_id].join("|"), item));
  push("product_catalog", "catalog", raw.products);
  if (raw.liquidity) {
    Object.entries(raw.liquidity).forEach(([table, rows]) => {
      rows
        // 停用规则不进入新快照；库内记录、修订和审计仍保留（回滚时单独保护）。
        .filter((item) => table !== "liquidity_rule" || String(item.status || "ACTIVE").toUpperCase() !== "DISABLED")
        .forEach((item) => push(table, String(item.id == null ? item.code || item.dict_code || "" : item.id), item));
    });
  }
  const configHash = hashOf(items.map((item) => ({ type: item.objectType, key: item.objectKey, hash: item.hash })));
  const excludedRules = disabledLiquidityRules(raw);
  return { items, configHash, excludedRules };
}

/** 单次发布只读一遍配置：校验、快照、概览共用同一份 raw，避免三次重复查询。 */
async function buildSnapshotItems(row) {
  return snapshotItemsOf(await rawConfig(row));
}

// 单条语句塞更多行：远段数据库每次往返约 35ms，786 条从 8 条语句降到 2 条。
const SNAPSHOT_ITEM_BATCH_ROWS = 400;
const SNAPSHOT_ITEM_BATCH_BYTES = 4 * 1024 * 1024;
const VERSION_STATUS_TEXT = { draft: "草稿", published: "已发布", superseded: "已被取代", disabled: "已停用" };

/** 快照条目分批多行插入：近千条逐行写要二十多秒，这段时间进程一重启就留下半成品发布。 */
async function insertSnapshotItems(q, snapshotId, items) {
  let batch = [];
  let bytes = 0;
  const flush = async () => {
    if (!batch.length) return;
    const placeholders = batch.map(() => "(?, ?, ?, ?, ?)").join(", ");
    await q(
      `INSERT INTO rule_config_snapshot_item
         (snapshot_id, object_type, object_key, content_json, content_hash)
       VALUES ${placeholders}`,
      batch.flat()
    );
    batch = [];
    bytes = 0;
  };
  for (const item of items) {
    const content = JSON.stringify(item.content);
    batch.push([snapshotId, item.objectType, item.objectKey, content, item.hash]);
    bytes += content.length + String(item.objectKey).length + 64;
    if (batch.length >= SNAPSHOT_ITEM_BATCH_ROWS || bytes >= SNAPSHOT_ITEM_BATCH_BYTES) await flush();
  }
  await flush();
}

async function nextSnapshotNo(q, ruleVersionId) {
  const previous = await q(
    "SELECT MAX(snapshot_no) AS no FROM rule_config_snapshot WHERE rule_version_id = ?",
    [ruleVersionId]
  );
  return (Number(previous[0] && previous[0].no) || 0) + 1;
}

/** 快照行同时写入被排除的停用流动性规则清单，发布时与事后都可追溯。 */
async function insertSnapshotRow(q, row, { id, snapshotNo, configHash, excludedRules = [], status, actor }) {
  await q(
    `INSERT INTO rule_config_snapshot
       (id, rule_version_id, jurisdiction, framework, version, snapshot_no, config_hash, excluded_rules_json, status, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, row.id, row.jurisdiction, row.framework || "CAR", row.version, snapshotNo, configHash,
      JSON.stringify(excludedRules), status, actor, nowText()]
  );
}

function statusTextOf(status) {
  return VERSION_STATUS_TEXT[status] || status || "";
}

/**
 * 基础设施错误转成业务可读文案：发布要么明确成功，要么明确“没有生效、仍是草稿”。
 * 500 会被全局错误处理替换成“服务异常”，所以这里统一用 503 保留原因。
 */
function publishFailure(err, action = "发布") {
  if (err && err.status) return err;
  const code = String((err && err.code) || "");
  if (code === "ER_DUP_ENTRY") {
    return fail(409, "已经有一次" + action + "在处理这个版本，请刷新后查看状态，不要重复点击");
  }
  if (code === "ER_LOCK_WAIT_TIMEOUT" || code === "ER_LOCK_DEADLOCK") {
    return fail(409, "另一个" + action + "正在处理这个版本，请稍后刷新重试");
  }
  const detail = err && err.message ? String(err.message) : "未知原因";
  return fail(503, action + "没有完成：" + detail + "；版本状态未改变，可以重试");
}

export async function createRuleConfigSnapshot(ruleVersionId, actor = "", status = "PUBLISHED") {
  const row = await versionRow(ruleVersionId);
  const { items, configHash, excludedRules } = await buildSnapshotItems(row);
  try {
    return await withTransaction(async (q) => {
      // 同一版本的快照串行生成，避免并发点击写出两个同号快照。
      const locked = await q("SELECT id FROM rule_version WHERE id = ? FOR UPDATE", [ruleVersionId]);
      if (!locked[0]) throw fail(404, "版本不存在");
      const snapshotNo = await nextSnapshotNo(q, ruleVersionId);
      const id = ruleConfigSnapshotId(ruleVersionId, snapshotNo);
      await insertSnapshotRow(q, row, { id, snapshotNo, configHash, excludedRules, status, actor });
      await insertSnapshotItems(q, id, items);
      await recordRevision({
        ruleVersionId, objectType: "rule_config_snapshot", objectKey: id, action: "SNAPSHOT",
        after: { snapshotNo, configHash, status, excludedRules }, actor
      }, q);
      return {
        id, snapshotNo, configHash, status, excludedRules,
        appliedInCalculation: APPLIED_IN_CALCULATION, calculationNote: CALCULATION_NOTE
      };
    });
  } catch (err) {
    throw publishFailure(err, "快照生成");
  }
}

export async function publishRuleVersion(id, actor = "") {
  const row = await versionRow(id);
  if (row.status === "published") throw fail(409, "这个版本已经发布，不需要重复发布");
  if (row.status !== "draft") {
    throw fail(409, "只有草稿版本可以发布，当前状态是" + statusTextOf(row.status));
  }
  // 一次读齐配置与 EAD：校验、快照构建、发布后的概览共用，避免同一请求里重复整表查询。
  const [raw, ead] = await Promise.all([rawConfig(row), eadConfigOf(row)]);
  const validation = validationPayload(row, validationState(row, raw, ead));
  if (!validation.ok) throw fail(400, "版本配置还有阻断问题，不能发布：" + validation.errors.slice(0, 5).join("；"));

  const { items, configHash, excludedRules } = snapshotItemsOf(raw);
  let snapshot;
  try {
    snapshot = await withTransaction(async (q) => {
      // 行锁把同一版本的并发发布串行化：后到的请求看到 published，返回可读的 409 而不是主键冲突 500。
      const locked = await q("SELECT * FROM rule_version WHERE id = ? FOR UPDATE", [id]);
      const current = locked[0];
      if (!current) throw fail(404, "版本不存在");
      if (current.status === "published") throw fail(409, "这个版本已经发布，不需要重复发布");
      if (current.status !== "draft") {
        throw fail(409, "只有草稿版本可以发布，当前状态是" + statusTextOf(current.status));
      }
      const now = nowText();
      const snapshotNo = await nextSnapshotNo(q, id);
      const snapshotId = ruleConfigSnapshotId(id, snapshotNo);
      await insertSnapshotRow(q, row, { id: snapshotId, snapshotNo, configHash, excludedRules, status: "PUBLISHED", actor });
      await insertSnapshotItems(q, snapshotId, items);
      const affected = await q(
        `UPDATE rule_version SET status = 'published', config_status = 'PUBLISHED', validated_at = ?,
           published_at = ?, published_snapshot_id = ?, revision = revision + 1, updated_by = ?, updated_at = ?
         WHERE id = ? AND status = 'draft'`,
        [now, now, snapshotId, actor, now, id]
      );
      if (Number(affected && affected.affectedRows) !== 1) {
        throw fail(409, "这个版本刚刚被其他操作改动，请刷新后再试");
      }
      // 停用规则不进快照，但排除清单要随快照和发布留痕一起落库。
      await recordRevision({
        ruleVersionId: id, objectType: "rule_config_snapshot", objectKey: snapshotId, action: "SNAPSHOT",
        after: { snapshotNo, configHash, status: "PUBLISHED", excludedRules }, actor
      }, q);
      await recordRevision({
        ruleVersionId: id, objectType: "rule_version", objectKey: id, action: "PUBLISH",
        before: { status: current.status },
        after: { status: "published", snapshotId, snapshotNo, excludedRules },
        actor
      }, q);
      await q(
        "INSERT INTO operation_log (at, actor, action, target, note) VALUES (?, ?, ?, ?, ?)",
        [now, actor, "发布监管规则版本", id, publishExclusionNote(excludedRules)]
      );
      return {
        id: snapshotId, snapshotNo, configHash, status: "PUBLISHED", excludedRules,
        appliedInCalculation: APPLIED_IN_CALCULATION, calculationNote: CALCULATION_NOTE
      };
    });
  } catch (err) {
    throw publishFailure(err, "发布");
  }
  clearExposureCache(id);
  try {
    // 概览用发布后的版本行 + 已读到的配置拼装，提交后只剩两条查询。
    return { ...(await overviewOf(await versionRow(id), raw, ead)), snapshot };
  } catch (err) {
    // 事务已经提交，概览拼装失败不能再让用户以为发布失败。
    return {
      ok: true,
      version: presentVersion(await versionRow(id)),
      snapshot,
      warning: "发布已生效，概览刷新失败，请刷新页面查看"
    };
  }
}

export async function withdrawRuleVersion(id, actor = "") {
  const row = await versionRow(id);
  if (row.status !== "published") throw fail(409, "只有已发布版本可以撤回发布");
  const now = nowText();
  try {
    await withTransaction(async (q) => {
      const locked = await q("SELECT * FROM rule_version WHERE id = ? FOR UPDATE", [id]);
      const current = locked[0];
      if (!current) throw fail(404, "版本不存在");
      if (current.status !== "published") throw fail(409, "只有已发布版本可以撤回发布");
      // 撤回时把被撤回快照记录的排除清单抄进留痕，停用规则的处置事后再看得到。
      const publishedSnapshots = await q(
        "SELECT id, excluded_rules_json FROM rule_config_snapshot WHERE rule_version_id = ? AND status = 'PUBLISHED'",
        [id]
      );
      const excludedRules = publishedSnapshots
        .map((item) => documentOf(item.excluded_rules_json))
        .find((item) => Array.isArray(item)) || [];
      await q(
        "UPDATE rule_config_snapshot SET status = 'SUPERSEDED' WHERE rule_version_id = ? AND status = 'PUBLISHED'",
        [id]
      );
      const affected = await q(
        `UPDATE rule_version SET status = 'draft', config_status = 'CONFIGURING', validated_at = '',
           published_snapshot_id = '', revision = revision + 1, updated_by = ?, updated_at = ?
         WHERE id = ? AND status = 'published'`,
        [actor, now, id]
      );
      if (Number(affected && affected.affectedRows) !== 1) {
        throw fail(409, "这个版本刚刚被其他操作改动，请刷新后再试");
      }
      await recordRevision({
        ruleVersionId: id, objectType: "rule_version", objectKey: id, action: "WITHDRAW_PUBLISH",
        before: { status: "published", snapshotId: row.published_snapshot_id || "" },
        after: { status: "draft", configStatus: "CONFIGURING", excludedRules }, actor
      }, q);
    });
  } catch (err) {
    throw publishFailure(err, "撤回发布");
  }
  clearExposureCache(id);
  try {
    return await ruleVersionOverview(id);
  } catch (err) {
    return { ok: true, version: presentVersion(await versionRow(id)), warning: "撤回已生效，概览刷新失败，请刷新页面查看" };
  }
}

export async function latestPublishedSnapshot(ruleVersionId) {
  const rows = await query(
    `SELECT * FROM rule_config_snapshot WHERE rule_version_id = ? AND status = 'PUBLISHED'
      ORDER BY snapshot_no DESC LIMIT 1`,
    [ruleVersionId]
  );
  return rows[0] || null;
}

async function snapshotById(snapshotId) {
  const rows = await query("SELECT * FROM rule_config_snapshot WHERE id = ?", [snapshotId]);
  if (!rows[0]) throw fail(404, "配置快照不存在");
  return rows[0];
}

export async function snapshotItems(snapshotId) {
  const rows = await query(
    "SELECT object_type, object_key, content_json, content_hash FROM rule_config_snapshot_item WHERE snapshot_id = ? ORDER BY object_type, object_key",
    [snapshotId]
  );
  return rows.map((row) => ({
    objectType: row.object_type,
    objectKey: row.object_key,
    content: documentOf(row.content_json),
    hash: row.content_hash
  }));
}

function configFromItems(snapshot, items) {
  const pick = (type) => items.filter((item) => item.objectType === type).map((item) => item.content);
  const documents = pick("rule_document");
  const tables = pick("rule_parameter_table");
  const lists = pick("rule_list");
  const eadConfigs = pick("ead_product_config");
  const eadRules = pick("ead_product_rule");
  const crmConfigs = pick("crm_product_config");
  const crmSlots = pick("crm_slot_column");
  const crmTypes = pick("crm_eligible_type");
  const catalog = pick("product_catalog");
  const liquidity = {};
  LIQUIDITY_TABLES.forEach((table) => { liquidity[table] = pick(table); });
  return {
    snapshotId: snapshot.id,
    source: "snapshot",
    ruleVersionId: snapshot.rule_version_id,
    version: snapshot.version,
    jurisdiction: snapshot.jurisdiction,
    framework: snapshot.framework,
    documents,
    parameterTables: tables,
    referenceLists: lists,
    eadConfigs,
    eadRules,
    crmConfigs,
    crmSlots,
    crmTypes,
    products: catalog[0] || [],
    liquidity,
    clauses: pick("clause_doc"),
    relations: pick("rule_clause_relation"),
    docs: docsFromDocuments(documents),
    params: paramsFromRows(tables, lists),
    eadConfig: eadMap(eadConfigs, eadRules),
    crm: crmMap(crmConfigs, crmSlots, crmTypes)
  };
}

/** 统一配置加载器：正式计量只读已发布快照，试算读当前草稿。 */
export async function loadRwaConfig({ version = "", ruleVersionId = "", jurisdiction = "", snapshotId = "", mode = "draft" } = {}) {
  let versionId = ruleVersionId || "";
  if (!versionId && version) versionId = await resolveVersionRef(version, jurisdiction);
  let snapshot = null;
  if (snapshotId) {
    snapshot = await snapshotById(snapshotId);
    if (versionId && snapshot.rule_version_id !== versionId) throw fail(409, "快照不属于当前监管版本");
  } else if (mode === "formal") {
    if (!versionId) throw fail(400, "缺少监管版本，不能执行正式计量");
    snapshot = await latestPublishedSnapshot(versionId);
    if (!snapshot) throw fail(409, "当前监管版本尚未发布正式快照，不能执行正式计量");
  }
  if (snapshot && mode === "formal" && snapshot.status !== "PUBLISHED") {
    throw fail(409, "正式计量只能使用已发布的配置快照");
  }
  if (snapshot) return configFromItems(snapshot, await snapshotItems(snapshot.id));
  if (!versionId) throw fail(400, "缺少监管版本");
  const row = await versionRow(versionId);
  const raw = await rawConfig(row);
  return {
    snapshotId: "",
    source: "draft",
    ruleVersionId: row.id,
    version: row.version,
    jurisdiction: row.jurisdiction,
    framework: row.framework || "CAR",
    ...raw,
    docs: docsFromDocuments(raw.documents),
    params: paramsFromRows(raw.tables, raw.lists),
    eadConfig: eadMap(raw.eadConfigs, raw.eadRules),
    crm: crmMap(raw.crmConfigs, raw.crmSlots, raw.crmTypes)
  };
}

export async function compareSnapshots(leftId, rightId) {
  const [left, right] = await Promise.all([snapshotById(leftId), snapshotById(rightId)]);
  const [leftItems, rightItems] = await Promise.all([snapshotItems(leftId), snapshotItems(rightId)]);
  const toMap = (items) => {
    const map = new Map();
    items.forEach((item) => map.set(item.objectType + "|" + item.objectKey, item));
    return map;
  };
  const a = toMap(leftItems);
  const b = toMap(rightItems);
  const keys = Array.from(new Set(Array.from(a.keys()).concat(Array.from(b.keys())))).sort();
  const changes = [];
  keys.forEach((key) => {
    const x = a.get(key);
    const y = b.get(key);
    if (!x) changes.push({ key, change: "added" });
    else if (!y) changes.push({ key, change: "removed" });
    else if (x.hash !== y.hash) changes.push({ key, change: "changed" });
  });
  return {
    left: { id: left.id, version: left.version, snapshotNo: left.snapshot_no, hash: left.config_hash, createdAt: left.created_at },
    right: { id: right.id, version: right.version, snapshotNo: right.snapshot_no, hash: right.config_hash, createdAt: right.created_at },
    sameHash: left.config_hash === right.config_hash,
    changes,
    appliedInCalculation: APPLIED_IN_CALCULATION,
    calculationNote: CALCULATION_NOTE
  };
}

export async function rollbackSnapshot(snapshotId, actor = "") {
  const snapshot = await snapshotById(snapshotId);
  const version = await versionRow(snapshot.rule_version_id);
  if (version.status === "published") throw fail(409, "已发布版本不能直接回滚，请新建版本后再恢复");
  const items = await snapshotItems(snapshotId);
  const pick = (type) => items.filter((item) => item.objectType === type).map((item) => item.content);
  const documents = pick("rule_document");
  const tables = pick("rule_parameter_table");
  const lists = pick("rule_list");
  const eadConfigs = pick("ead_product_config");
  const eadRules = pick("ead_product_rule");
  const crmConfigs = pick("crm_product_config");
  const crmSlots = pick("crm_slot_column");
  const crmTypes = pick("crm_eligible_type");
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query("DELETE FROM rule_document WHERE rule_version_id = ?", [snapshot.rule_version_id]);
    await conn.query("DELETE FROM rule_parameter_table WHERE rule_version_id = ?", [snapshot.rule_version_id]);
    await conn.query("DELETE FROM rule_list WHERE rule_version_id = ?", [snapshot.rule_version_id]);
    await conn.query("DELETE FROM ead_product_rule WHERE rule_version_id = ?", [snapshot.rule_version_id]);
    await conn.query("DELETE FROM ead_product_config WHERE rule_version_id = ?", [snapshot.rule_version_id]);
    await conn.query("DELETE FROM crm_slot_column WHERE rule_version_id = ?", [snapshot.rule_version_id]);
    await conn.query("DELETE FROM crm_eligible_type WHERE rule_version_id = ?", [snapshot.rule_version_id]);
    await conn.query("DELETE FROM crm_product_config WHERE rule_version_id = ?", [snapshot.rule_version_id]);
    for (const [table, rows] of [
      ["rule_document", documents],
      ["rule_parameter_table", tables],
      ["rule_list", lists],
      ["ead_product_config", eadConfigs],
      ["ead_product_rule", eadRules],
      ["crm_product_config", crmConfigs],
      ["crm_slot_column", crmSlots],
      ["crm_eligible_type", crmTypes]
    ]) {
      for (const row of rows) {
        await conn.query(`INSERT INTO ${table} SET ?`, [sqlRow(row)]);
      }
    }
    if (items.some((item) => String(item.objectType).startsWith("liquidity_"))) {
      const autoIncRows = await conn.query(
        `SELECT TABLE_NAME FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND EXTRA LIKE '%auto_increment%'
            AND TABLE_NAME IN (${LIQUIDITY_TABLES.map(() => "?").join(",")})`,
        LIQUIDITY_TABLES
      );
      const autoInc = new Set(autoIncRows[0].map((item) => item.TABLE_NAME));
      for (const table of LIQUIDITY_TABLES) {
        // 快照不包含停用规则；回滚时保留这些行，避免把停用规则物理删掉。
        let preserved = [];
        if (table === "liquidity_rule") {
          const snapshotIds = new Set(pick(table).map((item) => String(item.id)));
          const [disabledRows] = await conn.query(
            "SELECT * FROM liquidity_rule WHERE jurisdiction = ? AND rule_version = ? AND status = 'DISABLED'",
            [snapshot.jurisdiction, snapshot.version]
          );
          preserved = disabledRows.filter((row) => !snapshotIds.has(String(row.id)));
        }
        await conn.query(`DELETE FROM ${table} WHERE jurisdiction = ? AND rule_version = ?`, [snapshot.jurisdiction, snapshot.version]);
        for (const item of pick(table)) {
          const next = { ...item };
          if (autoInc.has(table)) delete next.id;
          await conn.query(`INSERT INTO ${table} SET ?`, [sqlRow(next)]);
        }
        for (const row of preserved) {
          await conn.query(`INSERT INTO ${table} SET ?`, [sqlRow(row)]);
        }
      }
    }
    await conn.query(
      "UPDATE rule_version SET revision = revision + 1, updated_by = ?, updated_at = ? WHERE id = ?",
      [actor, nowText(), snapshot.rule_version_id]
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
  await recordRevision({
    ruleVersionId: snapshot.rule_version_id, objectType: "rule_config_snapshot", objectKey: snapshotId,
    action: "ROLLBACK", after: { snapshotId }, actor
  });
  return ruleVersionOverview(snapshot.rule_version_id);
}

export async function clauseImpact(clauseId) {
  const [relations, refs, ead, productRules] = await Promise.all([
    query("SELECT rule_version_id, rule_document_id, rule_node_id, relation_type FROM rule_clause_relation WHERE clause_id = ?", [clauseId]),
    query("SELECT rule_name FROM clause_ref WHERE clause_id = ?", [clauseId]),
    query("SELECT rule_version_id, id, product_code FROM ead_product_rule WHERE clause_id = ?", [clauseId]),
    query("SELECT id, product_code, rule_name FROM product_exposure_rule WHERE clause_id = ?", [clauseId])
  ]);
  return { clauseId, relations, referencedBy: refs.map((item) => item.rule_name), eadRules: ead, productRules };
}

export async function configRevisions(ruleVersionId, limit = 100) {
  return query(
    "SELECT id, rule_version_id, object_type, object_key, revision, action, actor, created_at FROM config_revision WHERE rule_version_id = ? ORDER BY id DESC LIMIT ?",
    [ruleVersionId, Number(limit) || 100]
  );
}

export async function getRuleSnapshot(snapshotId, includeItems = true) {
  const snapshot = await snapshotById(snapshotId);
  return {
    ...snapshot,
    excludedRules: documentOf(snapshot.excluded_rules_json),
    items: includeItems ? await snapshotItems(snapshotId) : undefined,
    appliedInCalculation: APPLIED_IN_CALCULATION,
    calculationNote: CALCULATION_NOTE
  };
}

export async function clauseRelations(clauseId) {
  return query("SELECT rule_version_id, rule_document_id, rule_node_id, clause_id, relation_type FROM rule_clause_relation WHERE clause_id = ? ORDER BY rule_node_id", [clauseId]);
}

export async function saveClauseRelations(clauseId, relations, actor = "") {
  const list = Array.isArray(relations) ? relations : [];
  const clauseRows = await query("SELECT rule_version_id FROM clause_doc WHERE id = ?", [clauseId]);
  const defaultVersionId = clauseRows[0] ? (clauseRows[0].rule_version_id || "") : "";
  const before = await clauseRelations(clauseId);
  await query("DELETE FROM rule_clause_relation WHERE clause_id = ?", [clauseId]);
  for (const item of list) {
    const node = String((item && item.ruleNodeId) || (item && item.rule_node_id) || "").trim();
    if (!node) continue;
    await query(
      `INSERT INTO rule_clause_relation
         (rule_version_id, rule_document_id, rule_node_id, clause_id, relation_type, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        String((item && (item.ruleVersionId || item.rule_version_id)) || defaultVersionId),
        String((item && (item.ruleDocumentId || item.rule_document_id)) || ""),
        node.slice(0, 120),
        clauseId,
        String((item && (item.relationType || item.relation_type)) || "REFERENCE").slice(0, 24),
        nowText()
      ]
    );
  }
  const after = await clauseRelations(clauseId);
  await recordRevision({
    ruleVersionId: after[0] ? after[0].rule_version_id : "", objectType: "rule_clause_relation",
    objectKey: clauseId, action: "UPDATE", before: { count: before.length }, after: { count: after.length }, actor
  });
  return after;
}
