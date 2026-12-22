import { fail, nowText, uid, payload } from "../../common/http.js";
import { debtOut, taskOut } from "../../common/maps.js";
import * as projectDao from "../../project/dao/ProjectDao.js";
import * as taskDao from "../dao/TaskDao.js";
import * as libraryDao from "../../library/dao/LibraryDao.js";
import * as workbenchDao from "../../workbench/dao/WorkbenchDao.js";
import { requireProject } from "../../project/service/ProjectService.js";

export async function requireTask(id) {
  const rows = await taskDao.findTaskById(id);
  if (!rows[0]) throw fail(404, "任务不存在");
  return rows[0];
}

export async function listProjectTasks(projectId) {
  const project = await requireProject(projectId);
  const rows = await taskDao.listTasksByProject(projectId);
  const out = [];
  for (const row of rows) {
    const task = taskOut(row);
    const snapshot = await taskDao.latestSnapshotPayload(row.id);
    const snap = snapshot[0] ? payload(snapshot[0]) : {};
    const products = Array.isArray(snap.products) ? snap.products : [];
    const members = Array.isArray(snap.members) ? snap.members : [];
    const debts = await workbenchDao.listDebtStats(row.id);
    const done = debts.filter((d) => d.review_status === "已确认" || d.locked).length;
    const finished = task.status === "已完成" || task.status === "已归档";
    out.push({
      ...task,
      productCount: products.length,
      memberCount: members.length || 1,
      customerCount: new Set(debts.map((d) => d.customer_id).filter(Boolean)).size,
      debtCount: debts.length,
      reviewedCount: done,
      stage: finished ? "审计结束" : "借据审阅",
      upgradeable: !finished && task.configVersion && project.config_version && task.configVersion !== project.config_version
    });
  }
  return out;
}

export async function createTask(projectId, body) {
  const project = await requireProject(projectId);
  const name = String(body.name || "").trim();
  const no = String(body.no || "").trim();
  const periodLabel = String(body.periodLabel || "").trim();
  const benchmarkDate = String(body.benchmarkDate || "").trim();
  const lead = String(body.lead || "").trim();
  const mic = String(body.mic || "").trim();
  if (!name || !periodLabel || !benchmarkDate || !lead || !mic) throw fail(400, "编号、名称、基准日、期间、PIC、MIC 必填");
  if ((await taskDao.findTaskIdByName(project.id, name))[0]) throw fail(400, "项目内任务名称已存在");
  const id = no || uid("TASK-");
  if ((await taskDao.findTaskById(id))[0]) throw fail(400, "任务编号已存在");
  const configVersion = String(body.configVersion || project.config_version || "").trim();
  if (configVersion && configVersion !== project.config_version) {
    const listed = await projectDao.findConfigVersion(project.id, configVersion);
    if (!listed[0]) throw fail(400, "配置版本不存在");
  }
  await taskDao.insertTask([
    id, project.id, name, periodLabel, benchmarkDate, String(body.objective || ""), lead, mic,
    String(body.ruleVersion || ""), configVersion, nowText(), nowText().slice(0, 10)
  ]);
  await taskDao.insertSnapshot([id + "-T-V1", id, "T-V1", configVersion, JSON.stringify({ products: body.products || [] })]);
  return taskOut(await requireTask(id));
}

export async function updateTask(id, body) {
  await requireTask(id);
  await taskDao.updateTask([
    String(body.name || ""), String(body.periodLabel || ""), String(body.benchmarkDate || ""),
    String(body.objective || ""), String(body.lead || ""), String(body.mic || ""),
    String(body.status || ""), nowText().slice(0, 10), id
  ]);
  return taskOut(await requireTask(id));
}

export async function upgradeTask(id) {
  const task = await requireTask(id);
  const project = await requireProject(task.project_id);
  if (task.status === "已完成" || task.status === "已归档") throw fail(400, "已完成或归档任务不可升级");
  if (!project.config_version) throw fail(400, "项目尚无正式配置版本");
  if (task.config_version === project.config_version) throw fail(400, "已是最新正式版本");
  await taskDao.upgradeTask(project.config_version, nowText(), nowText().slice(0, 10), task.id);
  await taskDao.insertSnapshot([
    uid("SNAP-"), task.id, "T-UP", project.config_version,
    JSON.stringify({ from: task.config_version, to: project.config_version })
  ]);
  return taskOut(await requireTask(task.id));
}

export async function removeTask(id) {
  await requireTask(id);
  const debts = await workbenchDao.listDebtIdsByTask(id);
  if (debts.length) throw fail(400, "存在在审借据，不能删除");
  await taskDao.deleteSnapshots(id);
  const result = await taskDao.deleteTask(id);
  if (!result.affectedRows) throw fail(404, "任务不存在");
  return { ok: true };
}

export async function getTask(id) {
  return taskOut(await requireTask(id));
}

export async function taskOverview(id) {
  const task = taskOut(await requireTask(id));
  const debts = await workbenchDao.listDebtsByTask(id);
  const snapshot = await taskDao.latestSnapshot(id);
  return {
    task,
    debts: debts.map(debtOut),
    snapshot: snapshot[0] ? { id: snapshot[0].id, version: snapshot[0].version, sourceVersion: snapshot[0].source_version, payload: payload(snapshot[0]) } : null
  };
}

export async function archiveTask(taskId) {
  const checks = await workbenchDao.listArchiveDone(taskId);
  if (!checks.length || checks.some((row) => !row.done)) throw fail(400, "归档检查未全部通过");
  await taskDao.archiveTask(nowText().slice(0, 10), taskId);
  return { id: taskId, status: "已归档" };
}

export async function getScope(id) {
  const task = await requireTask(id);
  const snapshot = await taskDao.latestSnapshotPayload(id);
  const snap = snapshot[0] ? payload(snapshot[0]) : {};
  const raw = Array.isArray(snap.products) ? snap.products : [];
  const productIds = raw.map((row) => (typeof row === "string" ? row : (row.id || row.productId))).filter(Boolean);
  const catalog = await libraryDao.listProducts(task.project_id);
  const products = catalog.filter((row) => productIds.includes(row.id)).map((row) => ({ id: row.id, code: row.code, name: row.name }));
  return {
    taskId: id,
    productIds,
    products,
    catalog: catalog.map((row) => ({ id: row.id, code: row.code, name: row.name, status: row.status }))
  };
}

export async function saveScope(id, body) {
  const task = await requireTask(id);
  const ids = Array.isArray(body.productIds) ? body.productIds.map(String) : [];
  const catalog = await libraryDao.listProducts(task.project_id);
  const products = catalog.filter((row) => ids.includes(row.id)).map((row) => ({ id: row.id, code: row.code, name: row.name }));
  const prev = await taskDao.latestSnapshotPayload(id);
  const snap = prev[0] ? payload(prev[0]) : {};
  await taskDao.insertSnapshot([
    uid("SNAP-"), id, "T-SCOPE", task.config_version,
    JSON.stringify({ ...snap, products, members: snap.members || [] })
  ]);
  await projectDao.insertBusinessLog([
    uid("LOG-"), task.project_id, id, nowText(), String(body.actor || "审计人员"),
    "更新任务产品范围", products.map((row) => row.name).join("、") || "空"
  ]);
  return getScope(id);
}

export async function assignDebts(id, body) {
  await requireTask(id);
  const assignee = String(body.assignee || "").trim();
  if (!assignee) throw fail(400, "审阅人必填");
  const debtIds = Array.isArray(body.debtIds) ? body.debtIds.map(String) : [];
  if (!debtIds.length) throw fail(400, "请选择借据");
  for (const debtId of debtIds) {
    const rows = await workbenchDao.findDebtById(debtId);
    if (!rows[0] || rows[0].task_id !== id) throw fail(404, "借据不存在");
    await workbenchDao.updateDebtAssignee(assignee, debtId);
  }
  return { taskId: id, assignee, count: debtIds.length };
}

export async function listTaskChanges(id) {
  await requireTask(id);
  return (await projectDao.listActivityByTask(id)).map((row) => ({
    id: row.id, at: row.at, actor: row.actor, title: row.title, detail: row.detail
  }));
}
