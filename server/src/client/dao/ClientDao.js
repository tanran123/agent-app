/** 审计客户。表：audit_client。 */

import { query } from "../../db.js";

export function listClients() {
  return query("SELECT * FROM audit_client ORDER BY id");
}

export function findClientById(id) {
  return query("SELECT * FROM audit_client WHERE id = ?", [id]);
}

export function latestClientCode() {
  return query("SELECT code FROM audit_client ORDER BY code DESC LIMIT 1");
}

export function findClientIdByCode(code, exceptId) {
  if (exceptId) return query("SELECT id FROM audit_client WHERE LOWER(code) = LOWER(?) AND id <> ?", [code, exceptId]);
  return query("SELECT id FROM audit_client WHERE LOWER(code) = LOWER(?)", [code]);
}

export function findClientIdByName(name, exceptId) {
  if (exceptId) return query("SELECT id FROM audit_client WHERE LOWER(name) = LOWER(?) AND id <> ?", [name, exceptId]);
  return query("SELECT id FROM audit_client WHERE LOWER(name) = LOWER(?)", [name]);
}

export function insertClient(values) {
  return query(
    "INSERT INTO audit_client (id, code, name, short_name, type, group_name, profile, contact, phone, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    values
  );
}

export function updateClient(values) {
  return query(
    "UPDATE audit_client SET code = ?, name = ?, short_name = ?, type = ?, group_name = ?, profile = ?, contact = ?, phone = ?, status = ? WHERE id = ?",
    values
  );
}

export function deleteClient(id) {
  return query("DELETE FROM audit_client WHERE id = ?", [id]);
}
