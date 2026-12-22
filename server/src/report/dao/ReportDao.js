/** 客户财报实例。表：customer_financial_report、customer_financial_line、customer_financial_metric、financial_process_log。 */

import { query } from "../../db.js";

export function listReports(taskId) {
  return query("SELECT * FROM customer_financial_report WHERE task_id = ? ORDER BY report_date DESC, id", [taskId]);
}

export function listReportsByCustomer(taskId, customerId) {
  return query(
    "SELECT * FROM customer_financial_report WHERE task_id = ? AND customer_id = ? ORDER BY report_date DESC, id",
    [taskId, customerId]
  );
}

export function findReport(id) {
  return query("SELECT * FROM customer_financial_report WHERE id = ?", [id]);
}

export function insertReport(values) {
  return query(
    "INSERT INTO customer_financial_report (id, task_id, customer_id, report_date, status, payload_json) VALUES (?, ?, ?, ?, ?, ?)",
    values
  );
}

export function updateReportStatus(status, payloadJson, id) {
  return query("UPDATE customer_financial_report SET status = ?, payload_json = ? WHERE id = ?", [status, payloadJson, id]);
}

export function listLines(reportId) {
  return query("SELECT * FROM customer_financial_line WHERE report_id = ? ORDER BY account_code", [reportId]);
}

export function insertLine(values) {
  return query(
    "INSERT INTO customer_financial_line (id, report_id, account_code, current_value, prior_value, payload_json) VALUES (?, ?, ?, ?, ?, ?)",
    values
  );
}

export function deleteLines(reportId) {
  return query("DELETE FROM customer_financial_line WHERE report_id = ?", [reportId]);
}

export function listMetrics(reportId) {
  return query("SELECT * FROM customer_financial_metric WHERE report_id = ? ORDER BY metric_code", [reportId]);
}

export function insertMetric(values) {
  return query(
    "INSERT INTO customer_financial_metric (id, report_id, metric_code, status, payload_json) VALUES (?, ?, ?, ?, ?)",
    values
  );
}

export function deleteMetrics(reportId) {
  return query("DELETE FROM customer_financial_metric WHERE report_id = ?", [reportId]);
}

export function listLogs(reportId) {
  return query("SELECT * FROM financial_process_log WHERE report_id = ? ORDER BY at DESC", [reportId]);
}

export function insertLog(values) {
  return query(
    "INSERT INTO financial_process_log (id, report_id, at, action, payload_json) VALUES (?, ?, ?, ?, ?)",
    values
  );
}
