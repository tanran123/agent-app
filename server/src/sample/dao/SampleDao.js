/** 示例壳：辖区、机构、示例记录与任务。 */

import { query } from "../../db.js";

export function listJurisdictions() {
  return query("SELECT code, label, regulator, currency, currency_label AS currencyLabel FROM jurisdiction ORDER BY code");
}

export function listVersions() {
  return query("SELECT id, jurisdiction, version, name, status FROM sample_version ORDER BY jurisdiction, version");
}

export function listOrgs() {
  return query("SELECT id, name, jurisdiction FROM org_unit ORDER BY id");
}

export function listItems() {
  return query("SELECT id, name, note, updated_at AS updatedAt FROM sample_item ORDER BY id");
}

export function findItem(id) {
  return query("SELECT id, name, note, updated_at AS updatedAt FROM sample_item WHERE id = ?", [id]);
}

export function updateItem(name, note, at, id) {
  return query("UPDATE sample_item SET name = ?, note = ?, updated_at = ? WHERE id = ?", [name, note, at, id]);
}

export function listSampleTasks() {
  return query("SELECT id, name, source_path AS sourcePath, status, result FROM sample_task ORDER BY id DESC");
}

export function insertSampleTask(id, name, sourcePath) {
  return query(
    "INSERT INTO sample_task (id, name, source_path, status) VALUES (?, ?, ?, 'open')",
    [id, name, sourcePath]
  );
}

export function ping() {
  return query("SELECT 1 AS ok");
}

export function qaProbe() {
  return query("SELECT DATABASE() AS db, @@read_only AS readOnly, @@hostname AS host");
}
