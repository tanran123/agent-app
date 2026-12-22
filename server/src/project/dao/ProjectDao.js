/** 审计项目、成员、业务日志、配置版本。表：audit_project、audit_project_member、business_log、project_config_version、config_change_log、credit_product。 */

import { query } from "../../db.js";

export function listProjects() {
  return query("SELECT * FROM audit_project ORDER BY id");
}

export function listProjectSummaries() {
  return query("SELECT id, client_id, name, status, updated_at FROM audit_project ORDER BY updated_at DESC, id");
}

export function findProjectById(id) {
  return query("SELECT * FROM audit_project WHERE id = ?", [id]);
}

export function listProjectsByClient(clientId) {
  return query("SELECT * FROM audit_project WHERE client_id = ? ORDER BY id", [clientId]);
}

export function listProjectIdsByClient(clientId) {
  return query("SELECT id FROM audit_project WHERE client_id = ?", [clientId]);
}

export function findProjectIdByNo(no) {
  return query("SELECT id FROM audit_project WHERE no = ?", [no]);
}

export function findProjectIdByClientName(clientId, name) {
  return query("SELECT id FROM audit_project WHERE client_id = ? AND name = ?", [clientId, name]);
}

export function insertProject(values) {
  return query(
    "INSERT INTO audit_project (id, no, client_id, name, bank_name, institution, audit_type, scope, lead_name, mic_name, start_date, end_date, status, updated_at, config_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '执行中', ?, '')",
    values
  );
}

export function updateProject(values) {
  return query(
    "UPDATE audit_project SET name = ?, institution = ?, audit_type = ?, scope = ?, lead_name = ?, mic_name = ?, start_date = ?, end_date = ?, status = ?, updated_at = ? WHERE id = ?",
    values
  );
}

export function updateProjectStatus(status, at, id) {
  return query("UPDATE audit_project SET status = ?, updated_at = ? WHERE id = ?", [status, at, id]);
}

export function updateProjectConfigVersion(version, at, id) {
  return query("UPDATE audit_project SET config_version = ?, updated_at = ? WHERE id = ?", [version, at, id]);
}

export function deleteProject(id) {
  return query("DELETE FROM audit_project WHERE id = ?", [id]);
}

export function listMembers(projectId) {
  return query("SELECT id, name, role, dept, status FROM audit_project_member WHERE project_id = ? ORDER BY id", [projectId]);
}

export function listActivity(projectId) {
  return query("SELECT id, at, actor, title, detail FROM business_log WHERE project_id = ? ORDER BY at DESC", [projectId]);
}

export function listBusinessLogs() {
  return query("SELECT id, at, actor, title, detail FROM business_log ORDER BY at DESC");
}

export function listActivityByTask(taskId) {
  return query("SELECT id, at, actor, title, detail FROM business_log WHERE task_id = ? ORDER BY at DESC", [taskId]);
}

export function insertBusinessLog(values) {
  return query(
    "INSERT INTO business_log (id, project_id, task_id, at, actor, title, detail) VALUES (?, ?, ?, ?, ?, ?, ?)",
    values
  );
}

export function countPendingChanges(projectId) {
  return query("SELECT COUNT(*) AS n FROM config_change_log WHERE project_id = ? AND status = '未发布'", [projectId]);
}

export function listConfigVersions(projectId) {
  return query("SELECT * FROM project_config_version WHERE project_id = ? ORDER BY id DESC", [projectId]);
}

export function findConfigVersion(projectId, version) {
  return query(
    "SELECT id FROM project_config_version WHERE project_id = ? AND (id = ? OR version = ?)",
    [projectId, version, version]
  );
}

export function insertConfigVersion(values) {
  return query("INSERT INTO project_config_version (id, project_id, version, status, payload_json) VALUES (?, ?, ?, '当前生效版本', ?)", values);
}

export function listConfigChanges(projectId) {
  return query("SELECT id, at, actor, module, action, target, summary, status FROM config_change_log WHERE project_id = ? ORDER BY at DESC", [projectId]);
}

export function publishPendingChanges(projectId) {
  return query("UPDATE config_change_log SET status = '已发布' WHERE project_id = ? AND status = '未发布'", [projectId]);
}

export function insertChangeLog(values) {
  return query(
    "INSERT INTO config_change_log (id, project_id, at, actor, module, action, target, summary, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '未发布')",
    values
  );
}

export function listProductStatus() {
  return query("SELECT project_id, status FROM credit_product");
}
