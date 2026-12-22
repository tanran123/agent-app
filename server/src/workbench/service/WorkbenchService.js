import { mkdir, writeFile, access } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fail, nowText, uid, payload, parseJson } from "../../common/http.js";
import { debtOut } from "../../common/maps.js";
import * as workbenchDao from "../dao/WorkbenchDao.js";
import * as libraryDao from "../../library/dao/LibraryDao.js";
import * as projectDao from "../../project/dao/ProjectDao.js";
import { requireTask } from "../../task/service/TaskService.js";
import { forwardParse } from "../../sample/service/AgentProxyService.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");

function uploadRoot() {
  const configured = String(process.env.APP_OUTPUT_DIR || process.env.RWA_OUTPUT_DIR || "").trim();
  return configured ? join(configured, "uploads") : join(REPO, "output", "uploads");
}

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function mergeExtractions(prev, next) {
  const kept = {};
  for (const row of prev || []) {
    const key = String(row.key || row.field || "");
    if (key) kept[key] = row;
  }
  for (const row of next || []) {
    const key = String(row.key || row.field || "");
    if (!key) continue;
    const old = kept[key];
    if (old && (old.status === "已采纳" || old.status === "已核实")) continue;
    kept[key] = row;
  }
  return Object.values(kept);
}

export async function listImportBatches(taskId) {
  await requireTask(taskId);
  const rows = await workbenchDao.listImportBatches(taskId);
  return rows.map((row) => ({ ...payload(row), id: row.id, name: row.name, status: row.status }));
}

export async function createImportBatch(taskId, body) {
  await requireTask(taskId);
  const id = uid("IMP-");
  await workbenchDao.insertImportBatch([id, taskId, String(body.name || "追加导入"), JSON.stringify(body)]);
  return { id, status: "已确认" };
}

export async function listRawFiles(taskId) {
  const rows = await workbenchDao.listRawFiles(taskId);
  return rows.map((row) => ({ ...payload(row), id: row.id, name: row.name, parseStatus: row.parse_status }));
}

export async function createRawFile(taskId, body) {
  await requireTask(taskId);
  const name = String(body.name || "").trim();
  const encoded = String(body.contentBase64 || "").trim();
  if (!name || !encoded) throw fail(400, "请选择文件");
  let buffer;
  try {
    buffer = Buffer.from(encoded, "base64");
  } catch {
    throw fail(400, "文件内容无法读取");
  }
  if (!buffer.length) throw fail(400, "文件是空的");
  const id = uid("FILE-");
  const safe = name.replace(/[/\\]/g, "_");
  const dir = join(uploadRoot(), taskId, id);
  await mkdir(dir, { recursive: true });
  const disk = join(dir, safe);
  await writeFile(disk, buffer);
  const debtIds = Array.isArray(body.debtIds) ? body.debtIds.map(String) : [];
  const data = {
    id, name, path: disk, format: String(body.format || "").trim() || safe.split(".").pop() || "",
    docType: String(body.docType || "非财报"),
    uploadedAt: nowText(), uploadedBy: String(body.actor || "审计人员"),
    parseStatus: "待解析", debtIds, mdId: ""
  };
  await workbenchDao.insertRawFile([id, taskId, name, JSON.stringify(data)]);
  return { id, name, parseStatus: "待解析", path: disk };
}

async function extractionFields(projectId) {
  const [configs, items] = await Promise.all([
    libraryDao.listAiConfigs(projectId),
    libraryDao.listStandardFields(projectId)
  ]);
  const map = new Map();
  for (const row of items) {
    if (row.source !== "AI文档抽取" || row.status !== "启用") continue;
    const extra = payload(row);
    map.set(row.field_key, { key: row.field_key, name: row.name, objective: extra.extractionRequirement || extra.objective || "" });
  }
  for (const row of configs) {
    if (row.config_status === "草稿" || row.config_status === "已停用") continue;
    const extra = payload(row);
    const prev = map.get(row.item_key) || { key: row.item_key, name: row.item_name, objective: "" };
    map.set(row.item_key, {
      key: row.item_key,
      name: row.item_name || prev.name,
      objective: extra.objective || extra.extractionRequirement || prev.objective
    });
  }
  return [...map.values()];
}

async function applyParseResult(row, data, resultBody) {
  const markdown = String(resultBody.markdown || "");
  const extracted = Array.isArray(resultBody.fields) ? resultBody.fields : [];
  const mdId = String(data.mdId || uid("MD-"));
  const mdPayload = JSON.stringify({ ...data, mdId, markdownPath: resultBody.markdownPath || "", fields: extracted });
  const docs = await workbenchDao.listMarkdownDocs(row.task_id);
  if (docs.find((item) => item.id === mdId)) await workbenchDao.updateMarkdownBody(markdown, mdPayload, mdId);
  else {
    await workbenchDao.insertMarkdown([mdId, row.task_id, row.name.replace(/\.[^.]+$/, "") + ".md", "待确认", "待确认", markdown, mdPayload]);
  }
  let debtIds = Array.isArray(data.debtIds) ? data.debtIds.map(String).filter(Boolean) : [];
  if (!debtIds.length) debtIds = (await workbenchDao.listDebtIdsByTask(row.task_id)).map((item) => item.id);
  for (const debtId of debtIds) {
    const snap = await workbenchDao.findSnapshotByDebt(debtId);
    const prev = snap[0] ? parseJson(snap[0].extractions_json, []) : [];
    const merged = mergeExtractions(prev, extracted);
    if (snap[0]) await workbenchDao.updateDebtSnapshotExtractions(JSON.stringify(merged), debtId);
    else await workbenchDao.upsertDebtSnapshotExtractions(debtId, JSON.stringify(merged));
    const filled = merged.filter((item) => item.value != null && String(item.value).trim() !== "").length;
    await workbenchDao.updateDebtProfileStatus(filled ? "已提取" : "待核实", debtId);
  }
  const nextFile = {
    ...data, mdId, debtIds, parseStatus: "解析成功",
    markdownPath: resultBody.markdownPath || "", fields: extracted
  };
  await workbenchDao.updateRawFile("解析成功", JSON.stringify(nextFile), row.id);
  return { mdId, extracted, debtIds };
}

async function runParseJob(id, owner, jobId) {
  const rows = await workbenchDao.findRawFile(id);
  if (!rows[0]) return;
  const data = payload(rows[0]);
  const disk = String(data.path || "").trim();
  const task = await requireTask(rows[0].task_id);
  const fields = await extractionFields(task.project_id);
  let result;
  try {
    result = await forwardParse({ path: disk, name: rows[0].name, fields }, owner);
  } catch (err) {
    const message = "智能体未启动";
    await workbenchDao.updateRawFile("解析失败", JSON.stringify({ ...data, error: message }), id);
    if (jobId) await workbenchDao.updateExtractionTask("失败", JSON.stringify({ error: message }), jobId);
    return;
  }
  if (result.status >= 400) {
    const message = (result.body && result.body.error) || "解析失败";
    await workbenchDao.updateRawFile("解析失败", JSON.stringify({ ...data, error: message }), id);
    if (jobId) await workbenchDao.updateExtractionTask("失败", JSON.stringify({ error: message }), jobId);
    return;
  }
  const done = await applyParseResult(rows[0], data, result.body || {});
  if (jobId) {
    await workbenchDao.updateExtractionTask("成功", JSON.stringify({
      fileId: id, mdId: done.mdId, fieldCount: done.extracted.length, debtIds: done.debtIds, status: "成功"
    }), jobId);
  }
}

export async function parseRawFile(id, ctx) {
  const rows = await workbenchDao.findRawFile(id);
  if (!rows[0]) throw fail(404, "文件不存在");
  if (rows[0].parse_status === "解析中") return { id, parseStatus: "解析中" };
  const data = payload(rows[0]);
  const disk = String(data.path || "").trim();
  if (!disk || !(await exists(disk))) throw fail(400, "请先上传原件再解析");
  const owner = String((ctx && ctx.get && ctx.get("x-rwa-user")) || "");
  const jobId = uid("EXT-");
  await workbenchDao.updateRawFile("解析中", JSON.stringify({ ...data, parseStatus: "解析中", error: "" }), id);
  await workbenchDao.insertExtractionTask([
    jobId, rows[0].task_id, "解析 " + rows[0].name, "解析中",
    JSON.stringify({ fileId: id, name: rows[0].name, status: "解析中", startedAt: nowText() })
  ]);
  setImmediate(() => {
    runParseJob(id, owner, jobId).catch(async (err) => {
      await workbenchDao.updateRawFile("解析失败", JSON.stringify({ ...data, error: String(err.message || err) }), id);
      await workbenchDao.updateExtractionTask("失败", JSON.stringify({ error: String(err.message || err) }), jobId);
    });
  });
  return { id, parseStatus: "解析中", jobId };
}

export async function listMarkdownDocs(taskId) {
  const rows = await workbenchDao.listMarkdownDocs(taskId);
  return rows.map((row) => ({ ...payload(row), id: row.id, fileName: row.file_name, status: row.status, matchStatus: row.match_status, body: row.body }));
}

export async function confirmMarkdown(id) {
  const result = await workbenchDao.confirmMarkdown(id);
  if (!result.affectedRows) throw fail(404, "文档不存在");
  return { id, matchStatus: "已确认", status: "已发布" };
}

export async function listDiscrepancies(taskId) {
  const rows = await workbenchDao.listDiscrepancies(taskId);
  return rows.map((row) => ({ ...payload(row), id: row.id, status: row.status }));
}

export async function listDebts(taskId) {
  return (await workbenchDao.listDebtsByTask(taskId)).map(debtOut);
}

export async function listRiskProfiles(taskId) {
  const rows = await workbenchDao.listRiskProfiles(taskId);
  return rows.map((row) => ({ debtId: row.debt_id, profileStatus: row.profile_status, ...payload(row) }));
}

export async function debtDetail(id) {
  const debts = await workbenchDao.findDebtById(id);
  if (!debts[0]) throw fail(404, "借据不存在");
  const [profile, snap, judgment] = await Promise.all([
    workbenchDao.findProfileByDebt(id),
    workbenchDao.findSnapshotByDebt(id),
    workbenchDao.findJudgmentByDebt(id)
  ]);
  return {
    debt: debtOut(debts[0]),
    profile: profile[0] ? payload(profile[0]) : null,
    financials: snap[0] ? parseJson(snap[0].financials_json, null) : null,
    extractions: snap[0] ? parseJson(snap[0].extractions_json, []) : [],
    rules: snap[0] ? parseJson(snap[0].rules_json, []) : [],
    evidences: snap[0] ? parseJson(snap[0].evidences_json, []) : [],
    judgment: judgment[0] ? payload(judgment[0]) : null
  };
}

export async function reviewDebt(id, body) {
  const debts = await workbenchDao.findDebtById(id);
  if (!debts[0]) throw fail(404, "借据不存在");
  if (debts[0].locked) throw fail(400, "已锁定，不能修改");
  const reviewStatus = String(body.reviewStatus || debts[0].review_status);
  const locked = body.locked ? 1 : 0;
  await workbenchDao.updateDebtReview([
    reviewStatus,
    String(body.auditorClass || body.suggestedClass || debts[0].suggested_class),
    String(body.auditorStage || body.suggestedStage || debts[0].suggested_stage),
    String(body.conclusionType || debts[0].conclusion_type),
    String(body.conclusionBasis || debts[0].conclusion_basis),
    locked, nowText(), id
  ]);
  await workbenchDao.updateJudgmentReview(reviewStatus, locked, id);
  return debtOut((await workbenchDao.findDebtById(id))[0]);
}

export async function listCustomers(taskId) {
  const debts = await workbenchDao.listCustomerIdsByTask(taskId);
  const ids = debts.map((row) => row.customer_id).filter(Boolean);
  if (!ids.length) return [];
  const rows = await workbenchDao.listCustomersByIds(ids);
  return rows.map((row) => ({ ...payload(row), id: row.id, name: row.name, customerNo: row.customer_no, groupName: row.group_name }));
}

export async function listContracts(taskId) {
  const customers = await workbenchDao.listCustomerIdsByTask(taskId);
  const ids = customers.map((row) => row.customer_id).filter(Boolean);
  if (!ids.length) return [];
  const rows = await workbenchDao.listContractsByCustomerIds(ids);
  return rows.map((row) => ({ ...payload(row), id: row.id, contractNo: row.contract_no, customerId: row.customer_id }));
}

export async function verifyCustomer(id) {
  const rows = await workbenchDao.findCustomer(id);
  if (!rows[0]) throw fail(404, "客户不存在");
  const data = payload(rows[0]);
  data.verifiedStatus = "已核实";
  await workbenchDao.updateCustomerPayload(JSON.stringify(data), id);
  return { id, verifiedStatus: "已核实" };
}

export async function listAnalysisTasks(taskId) {
  const rows = await workbenchDao.listAnalysisTasks(taskId);
  return rows.map((row) => ({ ...payload(row), id: row.id, name: row.name, status: row.status }));
}

export async function listAnalyses(taskId) {
  const rows = await workbenchDao.listAnalyses(taskId);
  return rows.map((row) => ({ debtId: row.debt_id, ...payload(row) }));
}

export async function runAnalyses(taskId) {
  await requireTask(taskId);
  const pending = await workbenchDao.listPendingAnalysis(taskId);
  if (!pending[0]) throw fail(400, "没有待执行的分析任务");
  throw fail(409, "分类分析计算尚未进入 ENABLED，已停住");
}

export async function listJudgments(taskId) {
  const rows = await workbenchDao.listJudgments(taskId);
  return rows.map((row) => ({ debtId: row.debt_id, reviewStatus: row.review_status, locked: !!row.locked, ...payload(row) }));
}

export async function listExtractionTasks(taskId) {
  const rows = await workbenchDao.listExtractionTasks(taskId);
  return rows.map((row) => ({ ...payload(row), id: row.id, name: row.name, status: row.status }));
}

export async function listDeliverables(taskId) {
  const [sections, reports, checks] = await Promise.all([
    workbenchDao.listWorkpapers(taskId),
    workbenchDao.listReports(taskId),
    workbenchDao.listArchiveChecks(taskId)
  ]);
  return {
    workpapers: sections.map((row) => ({ ...payload(row), id: row.id, name: row.name, status: row.status })),
    reports: reports.map((row) => ({ ...payload(row), id: row.id, version: row.version, status: row.status })),
    archiveChecklist: checks.map((row) => ({ id: row.id, label: row.label, done: !!row.done, hint: row.hint }))
  };
}

export async function listExperiences() {
  const rows = await workbenchDao.listExperiences();
  return rows.map((row) => ({ ...payload(row), id: row.id, title: row.title, scope: row.scope, status: row.status }));
}

export async function createExperience(body) {
  const title = String(body.title || "").trim();
  if (!title) throw fail(400, "主题必填");
  const scope = String(body.scope || "个人经验库");
  const id = uid("EXP-");
  await workbenchDao.insertExperience([id, title, scope, JSON.stringify({ ...body, title, scope, status: "草稿" })]);
  return { id, title, scope, status: "草稿" };
}

export async function listDiscoveries() {
  const rows = await workbenchDao.listDiscoveries();
  return rows.map((row) => ({ ...payload(row), id: row.id, title: row.title, status: row.status }));
}

export async function discoveryAction(id, action) {
  const status = action === "adopt" ? "已采纳" : action === "discuss" ? "已转讨论" : "已忽略";
  await workbenchDao.updateDiscoveryStatus(status, id);
  return { id, status };
}

export async function listDiscussions() {
  const rows = await workbenchDao.listDiscussions();
  return rows.map((row) => ({ ...payload(row), id: row.id, title: row.title, status: row.status }));
}

export async function createDiscussion(body) {
  const title = String(body.title || "").trim();
  if (!title) throw fail(400, "议题必填");
  const id = uid("DSC-");
  await workbenchDao.insertDiscussion([id, title, JSON.stringify({ ...body, title, status: "进行中" })]);
  return { id, title, status: "进行中" };
}

export async function listKnowledgeGaps() {
  const rows = await workbenchDao.listKnowledgeGaps();
  return rows.map((row) => ({ ...payload(row), id: row.id, name: row.name, status: row.status }));
}

export async function listBusinessLogs() {
  return projectDao.listBusinessLogs();
}

export async function listGroups() {
  const rows = await workbenchDao.listGroups();
  return rows.map((row) => ({ ...payload(row), id: row.id, name: row.name }));
}

function mergeReview(row, patch) {
  return { ...parseJson(row.review_json, {}), ...patch };
}

export async function watchDebt(id, body) {
  const rows = await workbenchDao.findDebtById(id);
  if (!rows[0]) throw fail(404, "借据不存在");
  const review = mergeReview(rows[0], { watched: body.watched !== false });
  await workbenchDao.updateDebtReviewJson(JSON.stringify(review), id);
  return debtOut({ ...rows[0], review_json: review });
}

export async function recycleDebt(id, body) {
  const rows = await workbenchDao.findDebtById(id);
  if (!rows[0]) throw fail(404, "借据不存在");
  const review = mergeReview(rows[0], { recycled: body.recycled !== false });
  await workbenchDao.updateDebtReviewJson(JSON.stringify(review), id);
  return debtOut({ ...rows[0], review_json: review });
}

export async function listRunLogs(taskId) {
  await requireTask(taskId);
  const [analyses, extractions, logs] = await Promise.all([
    workbenchDao.listAnalysisTasks(taskId),
    workbenchDao.listExtractionTasks(taskId),
    projectDao.listActivityByTask(taskId)
  ]);
  return {
    analyses: analyses.map((row) => ({ ...payload(row), id: row.id, name: row.name, status: row.status })),
    extractions: extractions.map((row) => ({ ...payload(row), id: row.id, name: row.name, status: row.status })),
    logs: logs.map((row) => ({ id: row.id, at: row.at, actor: row.actor, title: row.title, detail: row.detail }))
  };
}

export async function exportDebts(taskId) {
  await requireTask(taskId);
  return (await workbenchDao.listDebtsByTask(taskId)).map(debtOut);
}

export async function saveExperience(id, body) {
  const rows = await workbenchDao.findExperience(id);
  if (!rows[0]) throw fail(404, "经验不存在");
  const prev = payload(rows[0]);
  const next = { ...prev, ...body, id };
  const title = String(next.title || rows[0].title).trim();
  if (!title) throw fail(400, "主题必填");
  const scope = String(next.scope || rows[0].scope);
  const status = String(next.status || rows[0].status);
  await workbenchDao.updateExperience(title, scope, status, JSON.stringify(next), id);
  return { ...next, id, title, scope, status };
}

export async function submitExperienceReview(id) {
  const rows = await workbenchDao.findExperience(id);
  if (!rows[0]) throw fail(404, "经验不存在");
  const next = { ...payload(rows[0]), id, status: "待审核" };
  await workbenchDao.updateExperience(rows[0].title, rows[0].scope, "待审核", JSON.stringify(next), id);
  return { id, status: "待审核" };
}

export async function addDiscussionComment(id, body) {
  const rows = await workbenchDao.findDiscussion(id);
  if (!rows[0]) throw fail(404, "讨论不存在");
  const text = String(body.body || body.comment || "").trim();
  if (!text) throw fail(400, "评论内容必填");
  const prev = payload(rows[0]);
  const comments = Array.isArray(prev.comments) ? prev.comments : [];
  comments.push({ at: nowText(), actor: String(body.actor || "审计人员"), body: text });
  const next = { ...prev, comments };
  await workbenchDao.updateDiscussion(rows[0].status, JSON.stringify(next), id);
  return { id, comments };
}
