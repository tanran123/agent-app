/**
 * 登录账号与机构数据范围。
 *
 * 浏览器请求带 x-rwa-user；这里以 app_user + app_role + org_unit 为准解析账号，
 * 批次、任务、结果和看板只按账号授权机构取数，查询参数只能在授权范围内收窄。
 * 本文件不计算权重，也不改业务数据。
 */

import { query } from "./db.js";

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function parsed(value, fallback) {
  if (value == null) return fallback;
  if (typeof value === "object") return value;
  try { return JSON.parse(value); } catch { return fallback; }
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function nowText() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** 解析当前账号；缺少账号、账号停用、角色停用分别返回 401/403。 */
export async function requireActor(ctx) {
  const username = String(ctx.get("x-rwa-user") || "").trim();
  if (!username) throw fail(401, "请先登录");
  const rows = await query(
    `SELECT u.username, u.name, u.role_id, u.status, u.orgs_json,
            r.name AS role_name, r.status AS role_status, r.is_super
       FROM app_user u
       LEFT JOIN app_role r ON r.id = u.role_id
      WHERE u.username = ?
      LIMIT 1`,
    [username]
  );
  const row = rows[0];
  if (!row) throw fail(401, "登录已失效，请重新登录");
  if (row.status !== "on") throw fail(403, "该账号已停用，请联系管理员");
  if (!row.role_status || row.role_status !== "on") throw fail(403, "该账号所属角色已停用，请联系管理员");

  const orgIds = parsed(row.orgs_json, []);
  const allOrgs = Array.isArray(orgIds) && orgIds.includes("*");
  const orgRows = allOrgs || !Array.isArray(orgIds) || !orgIds.length
    ? []
    : await query("SELECT id, name, jurisdiction FROM org_unit WHERE id IN (?)", [orgIds]);
  const actor = {
    username: row.username,
    name: row.name,
    roleId: row.role_id,
    roleName: row.role_name || "",
    isSuper: !!row.is_super,
    orgIds: Array.isArray(orgIds) ? orgIds : [],
    allOrgs,
    orgs: orgRows.map((item) => ({ id: item.id, name: item.name, jurisdiction: item.jurisdiction })),
    institutionNames: allOrgs ? null : [...new Set(orgRows.map((item) => item.name).filter(Boolean))],
    jurisdictions: allOrgs ? null : [...new Set(orgRows.map((item) => item.jurisdiction).filter(Boolean))]
  };
  ctx.state.actor = actor;
  return actor;
}

/** 写操作和单条查询：机构必须在账号授权范围内。 */
export function assertOrg(actor, institution, jurisdiction = "") {
  if (!actor) throw fail(401, "请先登录");
  if (actor.allOrgs) return;
  const name = String(institution || "").trim();
  if (!name || !actor.institutionNames.includes(name)) {
    throw fail(403, "没有该机构的访问权限");
  }
  const code = String(jurisdiction || "").trim();
  if (code && actor.jurisdictions.length && !actor.jurisdictions.includes(code)) {
    throw fail(403, "没有该司法管辖区的访问权限");
  }
}

/** 规则/产品配置只按司法管辖区分范围；R0、全机构账号不限制。 */
export function canAccessJurisdiction(actor, jurisdiction = "") {
  if (!actor) return false;
  if (actor.allOrgs) return true;
  const code = String(jurisdiction || "").trim().toUpperCase();
  if (!code) return true;
  return Array.isArray(actor.jurisdictions) && actor.jurisdictions.includes(code);
}

/** 读接口的范围校验必须与写接口一致；越权直接 403。 */
export function assertJurisdiction(actor, jurisdiction = "", message = "没有该司法管辖区的访问权限") {
  if (!actor) throw fail(401, "请先登录");
  if (!canAccessJurisdiction(actor, jurisdiction)) throw fail(403, message);
}

/**
 * 把请求里的 institution 参数与账号授权机构取交集。
 * 返回 null 表示不限制（仅全机构账号）；返回数组表示只允许这些机构，空数组表示没有可访问机构。
 */
export function scopeInstitutions(actor, requested = "") {
  if (!actor) return [];
  const want = String(requested || "").trim();
  if (actor.allOrgs) return want ? [want] : null;
  if (!want) return actor.institutionNames;
  return actor.institutionNames.filter((name) => name === want);
}

/** 生成 SQL 片段；names 为 null 时不加条件。 */
export function institutionWhere(names, column = "institution") {
  if (names === null) return { sql: "", params: [] };
  if (!names.length) return { sql: "1 = 0", params: [] };
  return { sql: `${column} IN (?)`, params: [names] };
}

/** 操作日志：谁、何时、对什么做了什么。 */
export async function recordOperation(actor, action, target, note = "") {
  const username = typeof actor === "string" ? actor : (actor && actor.username) || "";
  await query(
    "INSERT INTO operation_log (at, actor, action, target, note) VALUES (?, ?, ?, ?, ?)",
    [nowText(), String(username || "系统").slice(0, 64), String(action || "").slice(0, 64), String(target || "").slice(0, 128), String(note || "").slice(0, 255)]
  );
}
