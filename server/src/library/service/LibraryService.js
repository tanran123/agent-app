import { fail, uid, payload, nowText } from "../../common/http.js";
import * as libraryDao from "../dao/LibraryDao.js";
import * as projectDao from "../../project/dao/ProjectDao.js";
import { requireProject } from "../../project/service/ProjectService.js";

async function logChange(projectId, module, action, target, summary) {
  await projectDao.insertChangeLog([uid("CHG-"), projectId, nowText(), "配置人员", module, action, String(target || ""), String(summary || "")]);
}

export async function listStandardFields(projectId) {
  await requireProject(projectId);
  const rows = await libraryDao.listStandardFields(projectId);
  return rows.map((row) => ({ ...payload(row), key: row.field_key, name: row.name, status: row.status, dataType: row.data_type, source: row.source, category: row.category }));
}

export async function createStandardField(projectId, body) {
  await requireProject(projectId);
  const key = String(body.key || "").trim();
  const name = String(body.name || "").trim();
  if (!key || !name) throw fail(400, "编码和名称必填");
  await libraryDao.insertStandardField([
    projectId, key, name, String(body.category || ""), String(body.entityLevel || ""),
    String(body.dataType || "文本"), String(body.unit || ""), String(body.requiredRule || "选填"),
    String(body.source || ""), JSON.stringify(body)
  ]);
  return { key, name, status: "草稿" };
}

export async function saveStandardField(projectId, key, body) {
  const result = await libraryDao.updateStandardField([
    String(body.name || ""), String(body.category || ""), String(body.dataType || ""),
    String(body.status || "草稿"), String(body.source || ""), JSON.stringify(body), projectId, key
  ]);
  if (!result.affectedRows) throw fail(404, "信息项不存在");
  return { key, ...body };
}

export async function toggleStandardField(projectId, key) {
  const rows = await libraryDao.findStandardField(projectId, key);
  if (!rows[0]) throw fail(404, "信息项不存在");
  const next = rows[0].status === "启用" ? "停用" : "启用";
  if (next === "启用" && (!rows[0].name || !rows[0].data_type || !rows[0].source)) throw fail(400, "启用前需补齐基本信息、数据标准和获取方式");
  await libraryDao.updateStandardFieldStatus(next, projectId, key);
  return { key, status: next };
}

export async function copyStandardField(projectId, key) {
  const rows = await libraryDao.findStandardField(projectId, key);
  if (!rows[0]) throw fail(404, "信息项不存在");
  const nextKey = key + "_COPY";
  await libraryDao.insertStandardField([
    projectId, nextKey, rows[0].name + "（副本）", rows[0].category, rows[0].entity_level,
    rows[0].data_type, rows[0].unit, rows[0].required_rule, rows[0].source, rows[0].payload_json
  ]);
  return { key: nextKey, status: "草稿" };
}

export async function removeStandardField(projectId, key) {
  const rows = await libraryDao.findStandardField(projectId, key);
  if (!rows[0]) throw fail(404, "信息项不存在");
  if (rows[0].status !== "草稿") throw fail(400, "只能删除草稿");
  await libraryDao.deleteStandardField(projectId, key);
  return { ok: true };
}

export async function listRuleSets(projectId) {
  const [sets, rules] = await Promise.all([libraryDao.listRuleSets(projectId), libraryDao.listRuleItems(projectId)]);
  return {
    sets: sets.map((row) => ({ ...payload(row), id: row.id, version: row.version, status: row.status })),
    rules: rules.map((row) => ({ ...payload(row), ruleId: row.rule_id, ruleNo: row.rule_no, name: row.name, mode: row.mode, group: row.group_code, status: row.status, formula: row.formula }))
  };
}

export async function createRule(projectId, body) {
  const ruleNo = String(body.ruleNo || "").trim();
  const name = String(body.name || "").trim();
  if (!ruleNo || !name) throw fail(400, "规则编号和名称必填");
  if ((await libraryDao.findRuleNo(projectId, ruleNo))[0]) throw fail(400, "规则编号已存在");
  const ruleId = uid("PRJ-CR-");
  await libraryDao.insertRuleItem([
    ruleId, projectId, ruleNo, name, String(body.mode || "确定性规则"), String(body.group || "G01"),
    String(body.formula || ""), JSON.stringify({ ...body, status: "停用" })
  ]);
  return { ruleId, ruleNo, status: "停用" };
}

export async function saveRule(ruleId, body) {
  const rows = await libraryDao.findRuleById(ruleId);
  if (!rows[0]) throw fail(404, "规则不存在");
  const next = { ...payload(rows[0]), ...body };
  await libraryDao.updateRuleItem([
    String(next.name || ""), String(next.mode || ""), String(next.group || rows[0].group_code || ""),
    String(next.formula || ""), String(next.status || rows[0].status), JSON.stringify(next), ruleId
  ]);
  return { ruleId, ...next };
}

export async function removeRule(projectId, ruleId) {
  const rows = await libraryDao.findRuleInProject(ruleId, projectId);
  if (!rows[0]) throw fail(404, "规则不存在");
  await libraryDao.deleteRuleItem(ruleId);
  return { ruleId };
}

export async function toggleRule(ruleId) {
  const rows = await libraryDao.findRuleById(ruleId);
  if (!rows[0]) throw fail(404, "规则不存在");
  const next = rows[0].status === "启用" ? "停用" : "启用";
  const extra = payload(rows[0]);
  const hasFormula = String(rows[0].formula || extra.formula || "").trim();
  const hasCond = Array.isArray(extra.conditions) && extra.conditions.some((item) => item && item.fieldKey);
  if (next === "启用" && !hasFormula && !hasCond) throw fail(400, "启用前需填写公式或条件");
  await libraryDao.updateRuleStatus(next, ruleId);
  return { ruleId, status: next };
}

export async function validateRuleSet(id) {
  const rows = await libraryDao.listRulesForValidate(id);
  const enabled = rows.filter((row) => row.status === "启用").map((row) => row.rule_no);
  const conflict = enabled.includes("R006") && enabled.includes("R006_STRICT");
  return {
    blocking: conflict ? [{ code: "CONFLICT-001", ruleNos: ["R006", "R006_STRICT"], title: "分类下限冲突" }] : [],
    warnings: []
  };
}

export async function publishRuleSet(id) {
  const check = await libraryDao.listEnabledConflictRules();
  if (check.length >= 2) throw fail(400, "发布前须处理分类下限冲突");
  await libraryDao.publishRuleSet(id);
  return { id, status: "已发布" };
}

export async function listAuditRules(projectId) {
  const rows = await libraryDao.listAuditRules(projectId);
  return rows.map((row) => ({ ...payload(row), ruleNo: row.rule_no, name: row.name, enabled: !!row.enabled }));
}

export async function toggleAuditRule(ruleNo) {
  const rows = await libraryDao.findAuditRule(ruleNo);
  if (!rows[0]) throw fail(404, "审计规则不存在");
  const next = rows[0].enabled ? 0 : 1;
  await libraryDao.updateAuditRuleEnabled(next, ruleNo);
  return { ruleNo, enabled: !!next };
}

export async function listProcedures(projectId) {
  const rows = await libraryDao.listProcedures(projectId);
  return rows.map((row) => ({ ...payload(row), id: row.id, code: row.code, name: row.name }));
}

export async function listDimensions(projectId) {
  const rows = await libraryDao.listDimensions(projectId);
  return rows.map((row) => ({ ...payload(row), code: row.code, name: row.name, enabled: !!row.enabled }));
}

export async function toggleDimension(code, projectId) {
  const id = String(projectId || "PRJ-2026-HB");
  const rows = await libraryDao.findDimension(id, code);
  if (!rows[0]) throw fail(404, "风险维度不存在");
  const next = rows[0].enabled ? 0 : 1;
  await libraryDao.updateDimensionEnabled(next, id, code);
  return { code, enabled: !!next };
}

export async function listKnowledgeEntries(projectId) {
  const rows = await libraryDao.listKnowledgeEntries(projectId);
  return rows.map((row) => ({ ...payload(row), id: row.id, code: row.code, name: row.name, category: row.category, status: row.status }));
}

export async function createKnowledgeEntry(projectId, body) {
  await requireProject(projectId);
  const code = String(body.code || "").trim();
  const name = String(body.name || "").trim();
  if (!code || !name) throw fail(400, "知识编码和名称必填");
  if ((await libraryDao.findKnowledgeCode(projectId, code))[0]) throw fail(400, "知识编码已存在");
  const id = uid("KNE-");
  await libraryDao.insertKnowledgeEntry([id, projectId, code, name, String(body.category || ""), JSON.stringify({ ...body, code, name, status: "草稿" })]);
  return { id, code, name, category: String(body.category || ""), status: "草稿" };
}

export async function listKnowledgeRefs(projectId) {
  const rows = await libraryDao.listKnowledgeRefs(projectId);
  return rows.map((row) => ({ ...payload(row), id: row.id, title: row.title, status: row.status }));
}

export async function createKnowledgeRef(projectId, body) {
  await requireProject(projectId);
  const title = String(body.title || "").trim();
  if (!title) throw fail(400, "依据标题必填");
  const id = uid("KNR-");
  await libraryDao.insertKnowledgeRef([id, projectId, title, String(body.type || ""), JSON.stringify({ ...body, title, status: "草稿" })]);
  return { id, title, type: String(body.type || ""), status: "草稿" };
}

export async function listConfigGaps(projectId) {
  const rows = await libraryDao.listConfigGaps(projectId);
  return rows.map((row) => ({ ...payload(row), id: row.id, name: row.name, status: row.status }));
}

export async function listProducts(projectId) {
  const rows = await libraryDao.listProducts(projectId);
  return rows.map((row) => ({ ...payload(row), id: row.id, code: row.code, name: row.name, status: row.status, publishStatus: row.publish_status, version: row.version }));
}

export async function createProduct(projectId, body) {
  await requireProject(projectId);
  const name = String(body.name || "").trim();
  const category = String(body.category || "").trim();
  if (!name || !category) throw fail(400, "名称与类别必填");
  let code = String(body.code || "").trim();
  if (!code) {
    const n = await libraryDao.countProducts(projectId);
    code = "P" + String(Number(n[0].n) + 1).padStart(3, "0");
  }
  if ((await libraryDao.findProductClash(projectId, name, code))[0]) throw fail(400, "产品名称或编码已存在");
  const refs = Array.isArray(body.refs) ? body.refs.map(String) : [];
  const id = uid("P-");
  const next = { ...body, id, code, name, category, desc: String(body.desc || ""), status: "停用", publishStatus: "未发布", refs };
  await libraryDao.insertProduct([id, projectId, code, name, JSON.stringify(next)]);
  await logChange(projectId, "信贷产品配置", "新增产品", code, name);
  return { id, code, name, category, status: "停用", publishStatus: "未发布", refs };
}

export async function saveProduct(projectId, productId, body) {
  await requireProject(projectId);
  const rows = await libraryDao.findProductById(productId);
  if (!rows[0] || rows[0].project_id !== projectId) throw fail(404, "产品不存在");
  const row = rows[0];
  const current = payload(row);
  const name = String(body.name != null ? body.name : row.name).trim();
  const category = String(body.category != null ? body.category : current.category || "").trim();
  const code = String(body.code != null ? body.code : row.code).trim() || row.code;
  if (!name || !category) throw fail(400, "名称与类别必填");
  if ((await libraryDao.findProductClashExcept(projectId, name, code, productId))[0]) throw fail(400, "产品名称或编码已存在");
  const refs = Array.isArray(body.refs) ? body.refs.map(String) : (current.refs || []);
  if (Array.isArray(body.refs)) {
    const fields = await libraryDao.listStandardFields(projectId);
    const enabled = new Set(fields.filter((item) => item.status === "启用").map((item) => item.field_key));
    if (!refs.filter((key) => enabled.has(key)).length) throw fail(400, "至少保留一条有效引用");
  }
  let status = row.status;
  if (body.enableAfterSave) status = "启用";
  const next = { ...current, ...body, id: row.id, code, name, category, desc: body.desc != null ? String(body.desc) : current.desc, refs, status };
  delete next.enableAfterSave;
  await libraryDao.updateProduct([code, name, status, JSON.stringify(next), productId]);
  await logChange(projectId, "信贷产品配置", "修改产品", code, name + " · 引用 " + refs.length + " 项");
  return { ...next, id: productId, publishStatus: row.publish_status, version: row.version };
}

export async function copyProduct(projectId, productId) {
  const rows = await libraryDao.findProductById(productId);
  if (!rows[0] || rows[0].project_id !== projectId) throw fail(404, "产品不存在");
  const current = payload(rows[0]);
  return createProduct(projectId, {
    name: rows[0].name + "（副本）",
    category: current.category || "",
    desc: current.desc || "",
    refs: current.refs || []
  });
}

export async function removeProduct(projectId, productId) {
  await requireProject(projectId);
  const rows = await libraryDao.findProductById(productId);
  if (!rows[0] || rows[0].project_id !== projectId) throw fail(404, "产品不存在");
  if (rows[0].status === "启用") throw fail(400, "启用产品需先停用后再删除");
  await libraryDao.deleteProduct(productId);
  await logChange(projectId, "信贷产品配置", "删除产品", rows[0].code, rows[0].name);
  return { ok: true };
}

export async function toggleProduct(productId) {
  const rows = await libraryDao.findProductById(productId);
  if (!rows[0]) throw fail(404, "产品不存在");
  const next = rows[0].status === "启用" ? "停用" : "启用";
  await libraryDao.updateProductStatus(next, productId);
  await logChange(rows[0].project_id, "信贷产品配置", next === "启用" ? "启用产品" : "停用产品", rows[0].code, rows[0].name);
  return { id: productId, status: next };
}

export async function publishProduct(productId) {
  const rows = await libraryDao.findProductById(productId);
  if (!rows[0]) throw fail(404, "产品不存在");
  await libraryDao.publishProduct(productId);
  return { id: productId, publishStatus: "已发布" };
}

export async function listAiConfigs(projectId) {
  const rows = await libraryDao.listAiConfigs(projectId);
  return rows.map((row) => ({ ...payload(row), id: row.id, itemKey: row.item_key, itemName: row.item_name, configStatus: row.config_status }));
}

export async function knowledgeRollup(projectId) {
  const docs = await libraryDao.listKbDocs(projectId);
  return { docs: docs.map((row) => ({ ...payload(row), id: row.id, name: row.name, category: row.category })) };
}

export async function listDicts() {
  const [types, items] = await Promise.all([libraryDao.listDictTypes(), libraryDao.listDictItems()]);
  return { types, items };
}

export async function createDictType(body) {
  const code = String(body.code || "").trim();
  const name = String(body.name || "").trim();
  if (!code || !name) throw fail(400, "编码和名称必填");
  await libraryDao.insertDictType(code, name);
  return { code, name, status: "on" };
}

export async function createDictItem(typeCode, body) {
  const id = uid("DI-");
  await libraryDao.insertDictItem([id, typeCode, String(body.code || ""), String(body.label || ""), Number(body.sortNo || 0)]);
  return { id };
}
