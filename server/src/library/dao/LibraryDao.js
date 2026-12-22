/** 项目配置库：信息项、规则、知识、产品、字典。 */

import { query } from "../../db.js";

export function listStandardFields(projectId) {
  return query("SELECT * FROM standard_field WHERE project_id = ? ORDER BY category, name", [projectId]);
}

export function findStandardField(projectId, key) {
  return query("SELECT * FROM standard_field WHERE project_id = ? AND field_key = ?", [projectId, key]);
}

export function insertStandardField(values) {
  return query(
    "INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '草稿', ?, ?)",
    values
  );
}

export function updateStandardField(values) {
  return query(
    "UPDATE standard_field SET name = ?, category = ?, data_type = ?, status = ?, source = ?, payload_json = ? WHERE project_id = ? AND field_key = ?",
    values
  );
}

export function updateStandardFieldStatus(status, projectId, key) {
  return query("UPDATE standard_field SET status = ? WHERE project_id = ? AND field_key = ?", [status, projectId, key]);
}

export function deleteStandardField(projectId, key) {
  return query("DELETE FROM standard_field WHERE project_id = ? AND field_key = ?", [projectId, key]);
}

export function listRuleSets(projectId) {
  return query("SELECT * FROM classification_rule_set WHERE project_id = ? ORDER BY version DESC", [projectId]);
}

export function listRuleItems(projectId) {
  return query("SELECT * FROM classification_rule_item WHERE project_id = ? ORDER BY rule_no", [projectId]);
}

export function findRuleNo(projectId, ruleNo) {
  return query("SELECT rule_id FROM classification_rule_item WHERE project_id = ? AND LOWER(rule_no) = LOWER(?)", [projectId, ruleNo]);
}

export function insertRuleItem(values) {
  return query(
    "INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES (?, ?, 'RSET-2026Q3-V22', ?, ?, ?, ?, '停用', ?, ?)",
    values
  );
}

export function findRuleById(ruleId) {
  return query("SELECT * FROM classification_rule_item WHERE rule_id = ?", [ruleId]);
}

export function findRuleInProject(ruleId, projectId) {
  return query("SELECT * FROM classification_rule_item WHERE rule_id = ? AND project_id = ?", [ruleId, projectId]);
}

export function updateRuleItem(values) {
  return query(
    "UPDATE classification_rule_item SET name = ?, mode = ?, group_code = ?, formula = ?, status = ?, payload_json = ? WHERE rule_id = ?",
    values
  );
}

export function deleteRuleItem(ruleId) {
  return query("DELETE FROM classification_rule_item WHERE rule_id = ?", [ruleId]);
}

export function updateRuleStatus(status, ruleId) {
  return query("UPDATE classification_rule_item SET status = ? WHERE rule_id = ?", [status, ruleId]);
}

export function listRulesForValidate(setId) {
  return query("SELECT rule_no, formula, status FROM classification_rule_item WHERE rule_set_id = ? OR project_id = (SELECT project_id FROM classification_rule_set WHERE id = ?)", [setId, setId]);
}

export function listEnabledConflictRules() {
  return query("SELECT rule_no FROM classification_rule_item WHERE status = '启用' AND rule_no IN ('R006', 'R006_STRICT')");
}

export function listEnabledConflictInProject(projectId) {
  return query("SELECT rule_no FROM classification_rule_item WHERE project_id = ? AND status = '启用' AND rule_no IN ('R006','R006_STRICT')", [projectId]);
}

export function countEnabledStrict(projectId) {
  return query("SELECT COUNT(*) AS n FROM classification_rule_item WHERE project_id = ? AND rule_no = 'R006_STRICT' AND status = '启用'", [projectId]);
}

export function publishRuleSet(id) {
  return query("UPDATE classification_rule_set SET status = '已发布' WHERE id = ?", [id]);
}

export function listAuditRules(projectId) {
  return query("SELECT * FROM audit_rule WHERE project_id = ? ORDER BY rule_no", [projectId]);
}

export function findAuditRule(ruleNo) {
  return query("SELECT * FROM audit_rule WHERE rule_no = ?", [ruleNo]);
}

export function updateAuditRuleEnabled(enabled, ruleNo) {
  return query("UPDATE audit_rule SET enabled = ? WHERE rule_no = ?", [enabled, ruleNo]);
}

export function listProcedures(projectId) {
  return query("SELECT * FROM audit_procedure WHERE project_id = ? ORDER BY code", [projectId]);
}

export function listDimensions(projectId) {
  return query("SELECT * FROM risk_dimension WHERE project_id = ? ORDER BY code", [projectId]);
}

export function findDimension(projectId, code) {
  return query("SELECT * FROM risk_dimension WHERE project_id = ? AND code = ?", [projectId, code]);
}

export function updateDimensionEnabled(enabled, projectId, code) {
  return query("UPDATE risk_dimension SET enabled = ? WHERE project_id = ? AND code = ?", [enabled, projectId, code]);
}

export function listKnowledgeEntries(projectId) {
  return query("SELECT * FROM professional_knowledge_entry WHERE project_id = ? ORDER BY code", [projectId]);
}

export function findKnowledgeCode(projectId, code) {
  return query("SELECT id FROM professional_knowledge_entry WHERE project_id = ? AND LOWER(code) = LOWER(?)", [projectId, code]);
}

export function insertKnowledgeEntry(values) {
  return query(
    "INSERT INTO professional_knowledge_entry (id, project_id, code, name, category, status, payload_json) VALUES (?, ?, ?, ?, ?, '草稿', ?)",
    values
  );
}

export function listKnowledgeRefs(projectId) {
  return query("SELECT * FROM professional_reference WHERE project_id = ? ORDER BY id", [projectId]);
}

export function insertKnowledgeRef(values) {
  return query(
    "INSERT INTO professional_reference (id, project_id, title, type, status, payload_json) VALUES (?, ?, ?, ?, '草稿', ?)",
    values
  );
}

export function listConfigGaps(projectId) {
  return query("SELECT * FROM config_knowledge_gap WHERE project_id = ? ORDER BY id", [projectId]);
}

export function listProducts(projectId) {
  return query("SELECT * FROM credit_product WHERE project_id = ? ORDER BY code", [projectId]);
}

export function countProducts(projectId) {
  return query("SELECT COUNT(*) AS n FROM credit_product WHERE project_id = ?", [projectId]);
}

export function findProductClash(projectId, name, code) {
  return query(
    "SELECT id FROM credit_product WHERE project_id = ? AND (LOWER(name) = LOWER(?) OR LOWER(code) = LOWER(?))",
    [projectId, name, code]
  );
}

export function findProductClashExcept(projectId, name, code, id) {
  return query(
    "SELECT id FROM credit_product WHERE project_id = ? AND id <> ? AND (LOWER(name) = LOWER(?) OR (code <> '' AND LOWER(code) = LOWER(?)))",
    [projectId, id, name, code]
  );
}

export function updateProduct(values) {
  return query("UPDATE credit_product SET code = ?, name = ?, status = ?, payload_json = ? WHERE id = ?", values);
}

export function deleteProduct(id) {
  return query("DELETE FROM credit_product WHERE id = ?", [id]);
}

export function insertProduct(values) {
  return query(
    "INSERT INTO credit_product (id, project_id, code, name, status, publish_status, version, payload_json) VALUES (?, ?, ?, ?, '停用', '未发布', '', ?)",
    values
  );
}

export function findProductById(id) {
  return query("SELECT * FROM credit_product WHERE id = ?", [id]);
}

export function updateProductStatus(status, id) {
  return query("UPDATE credit_product SET status = ? WHERE id = ?", [status, id]);
}

export function publishProduct(id) {
  return query("UPDATE credit_product SET publish_status = '已发布' WHERE id = ?", [id]);
}

export function listAiConfigs(projectId) {
  return query("SELECT * FROM ai_item_extraction_config WHERE project_id = ? ORDER BY id", [projectId]);
}

export function listKbDocs(projectId) {
  return query("SELECT * FROM project_kb_doc WHERE project_id = ? ORDER BY id", [projectId]);
}

export function listDictTypes() {
  return query("SELECT code, name, status FROM dict_type ORDER BY code");
}

export function listDictItems() {
  return query("SELECT id, type_code AS typeCode, code, label, sort_no AS sortNo, status FROM dict_item ORDER BY type_code, sort_no");
}

export function insertDictType(code, name) {
  return query("INSERT INTO dict_type (code, name, status) VALUES (?, ?, 'on')", [code, name]);
}

export function insertDictItem(values) {
  return query("INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES (?, ?, ?, ?, ?, 'on')", values);
}
