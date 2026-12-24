/** 任务工作台：借据、资料、分析、经验。 */

import { query } from "../../db.js";

export function listDebts() {
  return query("SELECT * FROM credit_debt ORDER BY id");
}

export function listDebtsByTask(taskId) {
  return query("SELECT * FROM credit_debt WHERE task_id = ? ORDER BY id", [taskId]);
}

export function listDebtStats(taskId) {
  return query("SELECT review_status, locked, customer_id FROM credit_debt WHERE task_id = ?", [taskId]);
}

export function listDebtIdsByTask(taskId) {
  return query("SELECT id FROM credit_debt WHERE task_id = ?", [taskId]);
}

export function findDebtById(id) {
  return query("SELECT * FROM credit_debt WHERE id = ?", [id]);
}

export function updateDebtReview(values) {
  return query(
    "UPDATE credit_debt SET review_status = ?, suggested_class = ?, suggested_stage = ?, conclusion_type = ?, conclusion_basis = ?, locked = ?, updated_at = ? WHERE id = ?",
    values
  );
}

export function updateDebtAssignee(assignee, id) {
  return query("UPDATE credit_debt SET assignee = ? WHERE id = ?", [assignee, id]);
}

export function updateDebtReviewJson(reviewJson, id) {
  return query("UPDATE credit_debt SET review_json = ? WHERE id = ?", [reviewJson, id]);
}

export function updateJudgmentReview(reviewStatus, locked, debtId) {
  return query("UPDATE audit_judgment SET review_status = ?, locked = ? WHERE debt_id = ?", [reviewStatus, locked, debtId]);
}

export function listCustomerIdsByTask(taskId) {
  return query("SELECT DISTINCT customer_id FROM credit_debt WHERE task_id = ?", [taskId]);
}

export function listCustomersByIds(ids) {
  return query("SELECT * FROM customer_master WHERE id IN (" + ids.map(() => "?").join(",") + ") ORDER BY id", ids);
}

export function listContractsByCustomerIds(ids) {
  return query("SELECT * FROM credit_contract WHERE customer_id IN (" + ids.map(() => "?").join(",") + ") ORDER BY id", ids);
}

export function findCustomer(id) {
  return query("SELECT * FROM customer_master WHERE id = ?", [id]);
}

export function updateCustomerPayload(payloadJson, id) {
  return query("UPDATE customer_master SET payload_json = ? WHERE id = ?", [payloadJson, id]);
}

export function listImportBatches(taskId) {
  return query("SELECT * FROM import_batch WHERE task_id = ? ORDER BY id", [taskId]);
}

export function insertImportBatch(values) {
  return query("INSERT INTO import_batch (id, task_id, name, status, payload_json) VALUES (?, ?, ?, '已确认', ?)", values);
}

export function findDebtByTaskAndNo(taskId, debtNo) {
  return query("SELECT * FROM credit_debt WHERE task_id = ? AND debt_no = ?", [taskId, debtNo]);
}

export function insertDebt(values) {
  return query(
    "INSERT INTO credit_debt (id, debt_no, task_id, customer_id, customer_name, product_id, product_name, contract_no, balance_wan, overdue_days, bank_five_tier, bank_ecl_stage, review_status, suggested_class, suggested_stage, locked, group_name, big_loan_type, branch, start_date, maturity_date, rate, guarantee_mode, guarantor, assignee, reviewer, profile_status, risk_level, conclusion_type, conclusion_basis, rules_hit_json, evidence_count, analysis_version, updated_at, review_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', 0, ?, ?, '', ?, ?, ?, ?, ?, '', '', '待提取', '', '', '', NULL, 0, '', ?, NULL)",
    values
  );
}

export function updateDebtFromImport(values) {
  return query(
    "UPDATE credit_debt SET customer_id = ?, customer_name = ?, product_id = ?, product_name = ?, contract_no = ?, balance_wan = ?, overdue_days = ?, bank_five_tier = ?, bank_ecl_stage = ?, group_name = ?, big_loan_type = ?, start_date = ?, maturity_date = ?, rate = ?, guarantee_mode = ?, guarantor = ?, updated_at = ? WHERE id = ?",
    values
  );
}

export function findCustomerByNo(customerNo) {
  return query("SELECT * FROM customer_master WHERE customer_no = ? LIMIT 1", [customerNo]);
}

export function findCustomerByName(name) {
  return query("SELECT * FROM customer_master WHERE name = ? LIMIT 1", [name]);
}

export function insertCustomer(values) {
  return query("INSERT INTO customer_master (id, customer_no, name, group_name, payload_json) VALUES (?, ?, ?, ?, ?)", values);
}

export function listRawFiles(taskId) {
  return query("SELECT * FROM raw_file WHERE task_id = ? ORDER BY id", [taskId]);
}

export function insertRawFile(values) {
  return query("INSERT INTO raw_file (id, task_id, name, parse_status, payload_json) VALUES (?, ?, ?, '待解析', ?)", values);
}

export function updateRawFile(parseStatus, payloadJson, id) {
  return query("UPDATE raw_file SET parse_status = ?, payload_json = ? WHERE id = ?", [parseStatus, payloadJson, id]);
}

export function insertMarkdown(values) {
  return query(
    "INSERT INTO markdown_doc (id, task_id, file_name, status, match_status, body, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?)",
    values
  );
}

export function updateMarkdownBody(body, payloadJson, id) {
  return query("UPDATE markdown_doc SET body = ?, payload_json = ?, status = '待确认', match_status = '待确认' WHERE id = ?", [body, payloadJson, id]);
}

export function upsertDebtSnapshotExtractions(debtId, extractionsJson) {
  return query(
    "INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json) VALUES (?, NULL, ?, NULL, NULL) ON DUPLICATE KEY UPDATE extractions_json = VALUES(extractions_json)",
    [debtId, extractionsJson]
  );
}

export function updateDebtSnapshotExtractions(extractionsJson, debtId) {
  return query("UPDATE debt_snapshot SET extractions_json = ? WHERE debt_id = ?", [extractionsJson, debtId]);
}

export function upsertDebtSnapshotFinancials(debtId, financialsJson) {
  return query(
    "INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json) VALUES (?, ?, NULL, NULL, NULL) ON DUPLICATE KEY UPDATE financials_json = VALUES(financials_json)",
    [debtId, financialsJson]
  );
}

export function updateDebtSnapshotFinancials(financialsJson, debtId) {
  return query("UPDATE debt_snapshot SET financials_json = ? WHERE debt_id = ?", [financialsJson, debtId]);
}

export function upsertSnapshotEvidences(debtId, evidencesJson) {
  return query(
    "INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json) VALUES (?, NULL, NULL, NULL, ?) ON DUPLICATE KEY UPDATE evidences_json = VALUES(evidences_json)",
    [debtId, evidencesJson]
  );
}

export function upsertDebtSnapshotRules(debtId, rulesJson) {
  return query(
    "INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json) VALUES (?, NULL, NULL, ?, NULL) ON DUPLICATE KEY UPDATE rules_json = VALUES(rules_json)",
    [debtId, rulesJson]
  );
}

export function updateDebtSnapshotRules(rulesJson, debtId) {
  return query("UPDATE debt_snapshot SET rules_json = ? WHERE debt_id = ?", [rulesJson, debtId]);
}

export function updateDebtAnalysis(suggestedClass, suggestedStage, rulesHitJson, analysisVersion, updatedAt, id) {
  return query(
    "UPDATE credit_debt SET suggested_class = ?, suggested_stage = ?, rules_hit_json = ?, analysis_version = ?, updated_at = ? WHERE id = ?",
    [suggestedClass, suggestedStage, rulesHitJson, analysisVersion, updatedAt, id]
  );
}

export function upsertClassificationAnalysis(debtId, taskId, payloadJson) {
  return query(
    "INSERT INTO classification_analysis (debt_id, task_id, payload_json) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE task_id = VALUES(task_id), payload_json = VALUES(payload_json)",
    [debtId, taskId, payloadJson]
  );
}

export function updateEvidenceCount(count, id) {
  return query("UPDATE credit_debt SET evidence_count = ? WHERE id = ?", [count, id]);
}

export function updateDebtProfileStatus(status, id) {
  return query("UPDATE credit_debt SET profile_status = ? WHERE id = ?", [status, id]);
}

export function insertExtractionTask(values) {
  return query("INSERT INTO profile_extraction_task (id, task_id, name, status, payload_json) VALUES (?, ?, ?, ?, ?)", values);
}

export function updateExtractionTask(status, payloadJson, id) {
  return query("UPDATE profile_extraction_task SET status = ?, payload_json = ? WHERE id = ?", [status, payloadJson, id]);
}

export function findExtractionTask(id) {
  return query("SELECT * FROM profile_extraction_task WHERE id = ?", [id]);
}

export function findRawFile(id) {
  return query("SELECT * FROM raw_file WHERE id = ?", [id]);
}

export function markRawParsed(id) {
  return query("UPDATE raw_file SET parse_status = '解析成功' WHERE id = ?", [id]);
}

export function listMarkdownDocs(taskId) {
  return query("SELECT * FROM markdown_doc WHERE task_id = ? ORDER BY id", [taskId]);
}

export function confirmMarkdown(id) {
  return query("UPDATE markdown_doc SET match_status = '已确认', status = '已发布' WHERE id = ?", [id]);
}

export function listDiscrepancies(taskId) {
  return query("SELECT * FROM data_discrepancy WHERE task_id = ? ORDER BY id", [taskId]);
}

export function listRiskProfiles(taskId) {
  return query("SELECT * FROM risk_profile WHERE task_id = ?", [taskId]);
}

export function findProfileByDebt(debtId) {
  return query("SELECT * FROM risk_profile WHERE debt_id = ?", [debtId]);
}

export function findSnapshotByDebt(debtId) {
  return query("SELECT * FROM debt_snapshot WHERE debt_id = ?", [debtId]);
}

export function findJudgmentByDebt(debtId) {
  return query("SELECT * FROM audit_judgment WHERE debt_id = ?", [debtId]);
}

export function listAnalysisTasks(taskId) {
  return query("SELECT * FROM classification_analysis_task WHERE task_id = ? ORDER BY id", [taskId]);
}

export function listAnalyses(taskId) {
  return query("SELECT * FROM classification_analysis WHERE task_id = ?", [taskId]);
}

export function listPendingAnalysis(taskId) {
  return query("SELECT * FROM classification_analysis_task WHERE task_id = ? AND status = '待执行'", [taskId]);
}

export function insertAnalysisTask(values) {
  return query("INSERT INTO classification_analysis_task (id, task_id, name, status, payload_json) VALUES (?, ?, ?, ?, ?)", values);
}

export function updateAnalysisTask(status, payloadJson, id) {
  return query("UPDATE classification_analysis_task SET status = ?, payload_json = ? WHERE id = ?", [status, payloadJson, id]);
}

export function findAnalysisTask(id) {
  return query("SELECT * FROM classification_analysis_task WHERE id = ?", [id]);
}

export function listJudgments(taskId) {
  return query("SELECT * FROM audit_judgment WHERE task_id = ?", [taskId]);
}

export function listExtractionTasks(taskId) {
  return query("SELECT * FROM profile_extraction_task WHERE task_id = ? ORDER BY id", [taskId]);
}

export function listWorkpapers(taskId) {
  return query("SELECT * FROM workpaper_section WHERE task_id = ? ORDER BY id", [taskId]);
}

export function listReports(taskId) {
  return query("SELECT * FROM report_version WHERE task_id = ? ORDER BY version DESC", [taskId]);
}

export function listArchiveChecks(taskId) {
  return query("SELECT id, label, done, hint FROM archive_check_item WHERE task_id = ? ORDER BY id", [taskId]);
}

export function listArchiveDone(taskId) {
  return query("SELECT done FROM archive_check_item WHERE task_id = ?", [taskId]);
}

export function listExperiences() {
  return query("SELECT * FROM audit_experience ORDER BY id");
}

export function insertExperience(values) {
  return query("INSERT INTO audit_experience (id, title, scope, status, payload_json) VALUES (?, ?, ?, '草稿', ?)", values);
}

export function findExperience(id) {
  return query("SELECT * FROM audit_experience WHERE id = ?", [id]);
}

export function updateExperience(title, scope, status, payloadJson, id) {
  return query("UPDATE audit_experience SET title = ?, scope = ?, status = ?, payload_json = ? WHERE id = ?", [title, scope, status, payloadJson, id]);
}

export function listDiscoveries() {
  return query("SELECT * FROM ai_experience_discovery ORDER BY id");
}

export function updateDiscoveryStatus(status, id) {
  return query("UPDATE ai_experience_discovery SET status = ? WHERE id = ?", [status, id]);
}

export function listDiscussions() {
  return query("SELECT * FROM professional_discussion ORDER BY id");
}

export function insertDiscussion(values) {
  return query("INSERT INTO professional_discussion (id, title, status, payload_json) VALUES (?, ?, '进行中', ?)", values);
}

export function findDiscussion(id) {
  return query("SELECT * FROM professional_discussion WHERE id = ?", [id]);
}

export function updateDiscussion(status, payloadJson, id) {
  return query("UPDATE professional_discussion SET status = ?, payload_json = ? WHERE id = ?", [status, payloadJson, id]);
}

export function listKnowledgeGaps() {
  return query("SELECT * FROM knowledge_gap ORDER BY id");
}

export function listGroups() {
  return query("SELECT * FROM credit_group ORDER BY id");
}
