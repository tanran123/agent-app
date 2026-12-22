/** 用户、角色、登录/操作日志、大模型配置、Token 记录。表：app_user、app_role、login_log、operation_log、llm_config、token_log。 */

import { query } from "../../db.js";

export function findUserByUsername(username) {
  return query("SELECT * FROM app_user WHERE username = ?", [username]);
}

export function findUserById(id) {
  return query("SELECT * FROM app_user WHERE id = ?", [id]);
}

export function listUsersWithRole() {
  return query(
    `SELECT u.*, r.name AS role_name FROM app_user u
     LEFT JOIN app_role r ON r.id = u.role_id
     ORDER BY u.id`
  );
}

export function findUserWithRole(id) {
  return query("SELECT u.*, r.name AS role_name FROM app_user u LEFT JOIN app_role r ON r.id = u.role_id WHERE u.id = ?", [id]);
}

export function findUserIdByUsername(username) {
  return query("SELECT id FROM app_user WHERE username = ?", [username]);
}

export function insertUser(values) {
  return query(
    `INSERT INTO app_user (id, username, name, role_id, dept, email, phone, password_hash, status, orgs_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    values
  );
}

export function updateUserRow(values) {
  return query(
    `UPDATE app_user SET name = ?, role_id = ?, dept = ?, email = ?, phone = ?, password_hash = ?, status = ?, orgs_json = ?
     WHERE id = ?`,
    values
  );
}

export function updateUserStatus(status, id) {
  return query("UPDATE app_user SET status = ? WHERE id = ?", [status, id]);
}

export function updateUserPassword(hash, id) {
  return query("UPDATE app_user SET password_hash = ? WHERE id = ?", [hash, id]);
}

export function updateLastLogin(at, id) {
  return query("UPDATE app_user SET last_login = ? WHERE id = ?", [at, id]);
}

export function findRoleById(id) {
  return query("SELECT * FROM app_role WHERE id = ?", [id]);
}

export function listRolesWithUserCount() {
  return query(
    `SELECT r.*, (SELECT COUNT(*) FROM app_user u WHERE u.role_id = r.id) AS user_count
     FROM app_role r ORDER BY r.id`
  );
}

export function findRoleWithUserCount(id) {
  return query("SELECT r.*, (SELECT COUNT(*) FROM app_user u WHERE u.role_id = r.id) AS user_count FROM app_role r WHERE r.id = ?", [id]);
}

export function listRoleIds() {
  return query("SELECT id FROM app_role");
}

export function insertRole(values) {
  return query(
    "INSERT INTO app_role (id, name, description, is_super, status, menus_json) VALUES (?, ?, ?, 0, ?, ?)",
    values
  );
}

export function updateRoleRow(name, description, status, id) {
  return query("UPDATE app_role SET name = ?, description = ?, status = ? WHERE id = ?", [name, description, status, id]);
}

export function updateRoleStatus(status, id) {
  return query("UPDATE app_role SET status = ? WHERE id = ?", [status, id]);
}

export function updateRoleMenus(menusJson, id) {
  return query("UPDATE app_role SET menus_json = ? WHERE id = ?", [menusJson, id]);
}

export function insertLoginLog(values) {
  return query(
    "INSERT INTO login_log (at, username, name, ip, device, status, reason) VALUES (?, ?, ?, ?, ?, ?, ?)",
    values
  );
}

export function insertOperationLog(values) {
  return query(
    "INSERT INTO operation_log (at, actor, action, target, note) VALUES (?, ?, ?, ?, ?)",
    values
  );
}

export function listLoginLogs(limit) {
  return query("SELECT * FROM login_log ORDER BY at DESC, id DESC LIMIT ?", [limit]);
}

export function listOperationLogs(limit) {
  return query("SELECT * FROM operation_log ORDER BY at DESC, id DESC LIMIT ?", [limit]);
}

export function listLlmByOwner(owner) {
  return query("SELECT * FROM llm_config WHERE owner = ? ORDER BY id", [owner]);
}

export function findActiveLlm(owner) {
  return query(
    "SELECT * FROM llm_config WHERE owner = ? AND status = 'on' ORDER BY is_default DESC, id LIMIT 1",
    [owner]
  );
}

export function findLlmById(id) {
  return query("SELECT * FROM llm_config WHERE id = ?", [id]);
}

export function listLlmIds() {
  return query("SELECT id FROM llm_config");
}

export function insertLlm(values) {
  return query(
    `INSERT INTO llm_config (id, owner, name, provider, base_url, model, api_key, temperature, max_tokens, timeout, status, is_default, last_test, calls)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0)`,
    values
  );
}

export function updateLlmRow(values) {
  return query(
    `UPDATE llm_config SET name = ?, provider = ?, base_url = ?, model = ?, api_key = ?, temperature = ?, max_tokens = ?, timeout = ?, status = ?, is_default = ?
     WHERE id = ?`,
    values
  );
}

export function clearLlmDefault(owner, exceptId) {
  return query("UPDATE llm_config SET is_default = 0 WHERE owner = ? AND id <> ?", [owner, exceptId || ""]);
}

export function updateLlmStatus(status, id) {
  return query("UPDATE llm_config SET status = ? WHERE id = ?", [status, id]);
}

export function setLlmDefault(id) {
  return query("UPDATE llm_config SET is_default = 1 WHERE id = ?", [id]);
}

export function updateLlmLastTest(at, id) {
  return query("UPDATE llm_config SET last_test = ? WHERE id = ?", [at, id]);
}

export function listTokenLogs(clause, params) {
  return query("SELECT * FROM token_log" + clause + " ORDER BY id DESC", params);
}

export function distinctTokenUsersModels() {
  return query("SELECT DISTINCT user_name, model FROM token_log ORDER BY user_name, model");
}

export function insertTokenLog(values) {
  return query(
    `INSERT INTO token_log (at, request_id, model, scene, user_name, org_name, prompt_tokens, completion_tokens, latency, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    values
  );
}
