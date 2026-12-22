/** 财务科目、财务指标、企业绩效评价标准。表：financial_account_standard、financial_metric_definition、evaluation_standard_version、evaluation_benchmark、evaluation_import_log。 */

import { query } from "../../db.js";

export function listAccounts(projectId) {
  return query("SELECT * FROM financial_account_standard WHERE project_id = ? ORDER BY code", [projectId]);
}

export function findAccount(projectId, itemId) {
  return query("SELECT * FROM financial_account_standard WHERE id = ? AND project_id = ?", [itemId, projectId]);
}

export function findAccountById(itemId) {
  return query("SELECT * FROM financial_account_standard WHERE id = ?", [itemId]);
}

export function findAccountCode(projectId, code, exceptId) {
  if (exceptId) return query("SELECT id FROM financial_account_standard WHERE project_id = ? AND LOWER(code) = LOWER(?) AND id <> ?", [projectId, code, exceptId]);
  return query("SELECT id FROM financial_account_standard WHERE project_id = ? AND LOWER(code) = LOWER(?)", [projectId, code]);
}

export function insertAccount(values) {
  return query(
    "INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    values
  );
}

export function updateAccount(values) {
  return query(
    "UPDATE financial_account_standard SET code = ?, name = ?, statement = ?, category = ?, status = ?, payload_json = ? WHERE id = ?",
    values
  );
}

export function updateAccountStatus(status, id) {
  return query("UPDATE financial_account_standard SET status = ? WHERE id = ?", [status, id]);
}

export function listMetrics(projectId) {
  return query("SELECT * FROM financial_metric_definition WHERE project_id = ? ORDER BY code", [projectId]);
}

export function findMetric(projectId, itemId) {
  return query("SELECT * FROM financial_metric_definition WHERE id = ? AND project_id = ?", [itemId, projectId]);
}

export function findMetricById(itemId) {
  return query("SELECT * FROM financial_metric_definition WHERE id = ?", [itemId]);
}

export function findMetricCode(projectId, code, exceptId) {
  if (exceptId) return query("SELECT id FROM financial_metric_definition WHERE project_id = ? AND LOWER(code) = LOWER(?) AND id <> ?", [projectId, code, exceptId]);
  return query("SELECT id FROM financial_metric_definition WHERE project_id = ? AND LOWER(code) = LOWER(?)", [projectId, code]);
}

export function insertMetric(values) {
  return query(
    "INSERT INTO financial_metric_definition (id, project_id, code, name, category, unit, formula, status, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    values
  );
}

export function updateMetric(values) {
  return query(
    "UPDATE financial_metric_definition SET code = ?, name = ?, category = ?, unit = ?, formula = ?, status = ?, payload_json = ? WHERE id = ?",
    values
  );
}

export function updateMetricStatus(status, id) {
  return query("UPDATE financial_metric_definition SET status = ? WHERE id = ?", [status, id]);
}

export function listEvalVersions(projectId) {
  return query("SELECT * FROM evaluation_standard_version WHERE project_id = ? ORDER BY eval_year DESC, id DESC", [projectId]);
}

export function findEvalVersion(id) {
  return query("SELECT * FROM evaluation_standard_version WHERE id = ?", [id]);
}

export function insertEvalVersion(values) {
  return query(
    "INSERT INTO evaluation_standard_version (id, project_id, eval_year, version, status, payload_json) VALUES (?, ?, ?, ?, ?, ?)",
    values
  );
}

export function updateEvalVersionStatus(status, id) {
  return query("UPDATE evaluation_standard_version SET status = ? WHERE id = ?", [status, id]);
}

export function listBenchmarks(versionId) {
  return query("SELECT * FROM evaluation_benchmark WHERE version_id = ? ORDER BY industry_code, metric_code", [versionId]);
}

export function insertBenchmark(values) {
  return query(
    "INSERT INTO evaluation_benchmark (id, version_id, industry_code, industry_name, metric_code, metric_name, unit, direction, excellent, good, medium, lower, poor, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    values
  );
}

export function insertEvalImportLog(values) {
  return query(
    "INSERT INTO evaluation_import_log (id, version_id, at, actor, row_count, payload_json) VALUES (?, ?, ?, ?, ?, ?)",
    values
  );
}

export function listEvalImportLogs(versionId) {
  return query("SELECT * FROM evaluation_import_log WHERE version_id = ? ORDER BY at DESC", [versionId]);
}
