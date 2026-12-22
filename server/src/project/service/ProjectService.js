import { fail, nowText, uid, payload } from "../../common/http.js";
import { debtOut, projectOut, taskOut } from "../../common/maps.js";
import * as clientDao from "../../client/dao/ClientDao.js";
import * as projectDao from "../dao/ProjectDao.js";
import * as taskDao from "../../task/dao/TaskDao.js";
import * as libraryDao from "../../library/dao/LibraryDao.js";
import * as workbenchDao from "../../workbench/dao/WorkbenchDao.js";

export async function requireProject(id) {
  const rows = await projectDao.findProjectById(id);
  if (!rows[0]) throw fail(404, "项目不存在");
  return rows[0];
}

export async function listProjects() {
  const [rows, tasks, products, debts] = await Promise.all([
    projectDao.listProjects(),
    taskDao.listTasks(),
    projectDao.listProductStatus(),
    workbenchDao.listDebts()
  ]);
  return rows.map((row) => {
    const owned = tasks.filter((item) => item.project_id === row.id);
    const taskIds = new Set(owned.map((item) => item.id));
    return {
      ...projectOut(row),
      taskCount: owned.length,
      debtCount: debts.filter((item) => taskIds.has(item.task_id)).length,
      productCount: products.filter((item) => item.project_id === row.id && item.status === "启用").length
    };
  });
}

export async function createProject(body) {
  const name = String(body.name || "").trim();
  const clientId = String(body.clientId || "").trim();
  const no = String(body.no || "").trim();
  const lead = String(body.lead || "").trim();
  const mic = String(body.mic || "").trim();
  const start = String(body.start || "").trim();
  const end = String(body.end || "").trim();
  const auditType = String(body.auditType || "").trim();
  if (!name || !clientId || !no || !auditType || !lead || !mic || !start || !end) throw fail(400, "归属客户、项目编号、项目名称、审计类型、项目 PIC、MIC、开始和预计结束日必填");
  if (end < start) throw fail(400, "结束日不得早于开始日");
  const client = await clientDao.findClientById(clientId);
  if (!client[0]) throw fail(400, "客户不存在");
  if ((await projectDao.findProjectIdByNo(no))[0]) throw fail(400, "项目编号已存在");
  if ((await projectDao.findProjectIdByClientName(clientId, name))[0]) throw fail(400, "同机构项目名称已存在");
  const id = uid("PRJ-");
  await projectDao.insertProject([
    id, no, clientId, name, client[0].name, String(body.institution || ""), auditType,
    String(body.scope || ""), lead, mic, start, end, nowText().slice(0, 10)
  ]);
  return projectOut((await projectDao.findProjectById(id))[0]);
}

export async function updateProject(id, body) {
  await requireProject(id);
  const start = String(body.start || "").trim();
  const end = String(body.end || "").trim();
  if (start && end && end < start) throw fail(400, "结束日不得早于开始日");
  await projectDao.updateProject([
    String(body.name || ""), String(body.institution || ""), String(body.auditType || ""),
    String(body.scope || ""), String(body.lead || ""), String(body.mic || ""),
    String(body.start || ""), String(body.end || ""), String(body.status || "执行中"),
    nowText().slice(0, 10), id
  ]);
  return projectOut(await requireProject(id));
}

export async function setProjectStatus(id, status) {
  await requireProject(id);
  const next = String(status || "").trim();
  if (!next) throw fail(400, "状态必填");
  await projectDao.updateProjectStatus(next, nowText().slice(0, 10), id);
  return projectOut(await requireProject(id));
}

export async function removeProject(id) {
  await requireProject(id);
  const tasks = await taskDao.listTaskIdsByProject(id);
  if (tasks.length) throw fail(400, "该项目已有审计任务，无法删除。");
  const result = await projectDao.deleteProject(id);
  if (!result.affectedRows) throw fail(404, "项目不存在");
  return { ok: true };
}

export async function getProject(id) {
  return projectOut(await requireProject(id));
}

export async function listMembers(id) {
  await requireProject(id);
  return projectDao.listMembers(id);
}

export async function listActivity(id) {
  await requireProject(id);
  return projectDao.listActivity(id);
}

export async function configCheck(id) {
  await requireProject(id);
  const pending = await projectDao.countPendingChanges(id);
  const draftRules = await libraryDao.countEnabledStrict(id);
  return {
    pendingChanges: Number(pending[0].n),
    blockingCount: Number(draftRules[0].n) ? 1 : 0,
    checks: [
      { level: Number(draftRules[0].n) ? "阻断" : "通过", code: "CHK-001", module: "五级分类规则", title: "R006 与 R006_STRICT 分类下限冲突" }
    ]
  };
}

export async function listConfigVersions(id) {
  const rows = await projectDao.listConfigVersions(id);
  return rows.map((row) => ({ ...payload(row), id: row.id, version: row.version, status: row.status }));
}

export async function listConfigChanges(id) {
  return projectDao.listConfigChanges(id);
}

export async function configPending(id) {
  const pending = await projectDao.countPendingChanges(id);
  return { pendingChanges: Number(pending[0].n) };
}

export async function publishConfig(id, body) {
  const project = await requireProject(id);
  const version = String((body || {}).version || "").trim();
  const note = String((body || {}).note || "").trim();
  if (!version) throw fail(400, "版本号必填");
  if (!note) throw fail(400, "本次修改说明必填");
  if ((await projectDao.findConfigVersion(id, version))[0]) throw fail(400, "版本号不能重复");
  const conflict = await libraryDao.listEnabledConflictInProject(id);
  if (conflict.length >= 2) throw fail(400, "一致性检查未通过，不能发布");
  const versionId = uid("CFG-");
  await projectDao.insertConfigVersion([versionId, project.id, version, JSON.stringify({ publishedAt: nowText(), note })]);
  await projectDao.updateProjectConfigVersion(versionId, nowText().slice(0, 10), project.id);
  await projectDao.publishPendingChanges(project.id);
  return { id: versionId, version, status: "当前生效版本" };
}

export async function overview() {
  const [projects, tasks, debts] = await Promise.all([
    projectDao.listProjects(),
    taskDao.listTasks(),
    workbenchDao.listDebts()
  ]);
  return { projects: projects.map(projectOut), tasks: tasks.map(taskOut), debts: debts.map(debtOut) };
}
