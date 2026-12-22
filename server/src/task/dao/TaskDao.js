/** 审计任务与配置快照。表：audit_task、task_config_snapshot。 */

import { query } from "../../db.js";

export function listTasks() {
  return query("SELECT * FROM audit_task ORDER BY id");
}

export function listTaskDates() {
  return query("SELECT project_id, benchmark_date, status FROM audit_task");
}

export function listTaskProjectIds() {
  return query("SELECT project_id FROM audit_task");
}

export function listTasksByProject(projectId) {
  return query("SELECT * FROM audit_task WHERE project_id = ? ORDER BY benchmark_date DESC, id DESC", [projectId]);
}

export function listTaskIdsByProject(projectId) {
  return query("SELECT id FROM audit_task WHERE project_id = ?", [projectId]);
}

export function findTaskById(id) {
  return query("SELECT * FROM audit_task WHERE id = ?", [id]);
}

export function findTaskIdByName(projectId, name) {
  return query("SELECT id FROM audit_task WHERE project_id = ? AND name = ?", [projectId, name]);
}

export function insertTask(values) {
  return query(
    "INSERT INTO audit_task (id, project_id, name, period_label, benchmark_date, objective, lead_name, mic_name, rule_version, config_version, config_locked_at, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '准备中', ?)",
    values
  );
}

export function updateTask(values) {
  return query(
    "UPDATE audit_task SET name = ?, period_label = ?, benchmark_date = ?, objective = ?, lead_name = ?, mic_name = ?, status = ?, updated_at = ? WHERE id = ?",
    values
  );
}

export function upgradeTask(configVersion, lockedAt, at, id) {
  return query(
    "UPDATE audit_task SET config_version = ?, config_locked_at = ?, updated_at = ? WHERE id = ?",
    [configVersion, lockedAt, at, id]
  );
}

export function archiveTask(at, id) {
  return query("UPDATE audit_task SET status = '已归档', updated_at = ? WHERE id = ?", [at, id]);
}

export function deleteTask(id) {
  return query("DELETE FROM audit_task WHERE id = ?", [id]);
}

export function latestSnapshot(taskId) {
  return query("SELECT * FROM task_config_snapshot WHERE task_id = ? ORDER BY id DESC LIMIT 1", [taskId]);
}

export function latestSnapshotPayload(taskId) {
  return query("SELECT payload_json FROM task_config_snapshot WHERE task_id = ? ORDER BY id DESC LIMIT 1", [taskId]);
}

export function insertSnapshot(values) {
  return query(
    "INSERT INTO task_config_snapshot (id, task_id, version, source_version, payload_json) VALUES (?, ?, ?, ?, ?)",
    values
  );
}

export function deleteSnapshots(taskId) {
  return query("DELETE FROM task_config_snapshot WHERE task_id = ?", [taskId]);
}
