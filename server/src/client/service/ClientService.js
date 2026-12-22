import { fail, nowText, uid } from "../../common/http.js";
import { clientOut, projectOut } from "../../common/maps.js";
import * as clientDao from "../dao/ClientDao.js";
import * as projectDao from "../../project/dao/ProjectDao.js";
import * as taskDao from "../../task/dao/TaskDao.js";

export async function listClients() {
  const [rows, projects, tasks] = await Promise.all([
    clientDao.listClients(),
    projectDao.listProjectSummaries(),
    taskDao.listTaskDates()
  ]);
  return rows.map((row) => {
    const owned = projects.filter((item) => item.client_id === row.id);
    const executing = owned.filter((item) => item.status === "执行中" || item.status === "复核中");
    const latest = owned[0];
    const doneDates = tasks
      .filter((item) => owned.some((project) => project.id === item.project_id) && (item.status === "已完成" || item.status === "已归档"))
      .map((item) => item.benchmark_date)
      .filter(Boolean)
      .sort();
    return {
      ...clientOut(row),
      projectCount: owned.length,
      executingProjectCount: executing.length,
      latestProjectId: latest ? latest.id : "",
      latestProjectName: latest ? latest.name : "",
      latestBenchmarkDate: doneDates.length ? doneDates[doneDates.length - 1] : ""
    };
  });
}

export async function suggestClientCode() {
  const rows = await clientDao.latestClientCode();
  return { code: rows[0] ? rows[0].code : "BK-NEW-001" };
}

export async function createClient(body) {
  const name = String(body.name || "").trim();
  const code = String(body.code || "").trim();
  if (!name || !code) throw fail(400, "全称和编码必填");
  const shortName = String(body.shortName || "").trim() || name.slice(0, 8);
  const groupName = String(body.groupName || "").trim() || "独立法人机构";
  if ((await clientDao.findClientIdByCode(code))[0]) throw fail(400, "编码已存在");
  if ((await clientDao.findClientIdByName(name))[0]) throw fail(400, "全称已存在");
  const id = uid("AC-");
  const contact = String(body.contact || "").trim() || "待指定内审接口人";
  await clientDao.insertClient([
    id, code, name, shortName, String(body.type || "城商行"), groupName,
    String(body.profile || ""), contact, String(body.phone || ""),
    String(body.status || "正常"), nowText().slice(0, 10)
  ]);
  return clientOut((await clientDao.findClientById(id))[0]);
}

export async function updateClient(id, body) {
  const name = String(body.name || "").trim();
  const code = String(body.code || "").trim();
  if (!name || !code) throw fail(400, "全称和编码必填");
  const shortName = String(body.shortName || "").trim() || name.slice(0, 8);
  if ((await clientDao.findClientIdByCode(code, id))[0]) throw fail(400, "编码已存在");
  if ((await clientDao.findClientIdByName(name, id))[0]) throw fail(400, "全称已存在");
  const result = await clientDao.updateClient([
    code, name, shortName, String(body.type || ""), String(body.groupName || ""),
    String(body.profile || ""), String(body.contact || ""), String(body.phone || ""),
    String(body.status || "正常"), id
  ]);
  if (!result.affectedRows) throw fail(404, "客户不存在");
  return clientOut((await clientDao.findClientById(id))[0]);
}

export async function removeClient(id) {
  const projects = await projectDao.listProjectIdsByClient(id);
  if (projects.length) throw fail(400, "已关联审计项目，不能删除");
  const result = await clientDao.deleteClient(id);
  if (!result.affectedRows) throw fail(404, "客户不存在");
  return { ok: true };
}

export async function getClient(id) {
  const rows = await clientDao.findClientById(id);
  if (!rows[0]) throw fail(404, "客户不存在");
  const projects = await projectDao.listProjectsByClient(id);
  return { ...clientOut(rows[0]), projects: projects.map(projectOut) };
}
