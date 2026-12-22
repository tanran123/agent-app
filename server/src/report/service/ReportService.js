import { fail, nowText, uid, payload } from "../../common/http.js";
import * as reportDao from "../dao/ReportDao.js";
import * as workbenchDao from "../../workbench/dao/WorkbenchDao.js";
import { requireTask } from "../../task/service/TaskService.js";

function reportOut(row) {
  return { ...payload(row), id: row.id, taskId: row.task_id, customerId: row.customer_id, reportDate: row.report_date, status: row.status };
}

function lineOut(row) {
  return { ...payload(row), id: row.id, reportId: row.report_id, accountCode: row.account_code, currentValue: row.current_value, priorValue: row.prior_value };
}

function metricOut(row) {
  return { ...payload(row), id: row.id, reportId: row.report_id, metricCode: row.metric_code, status: row.status };
}

export async function listReports(taskId) {
  await requireTask(taskId);
  return (await reportDao.listReports(taskId)).map(reportOut);
}

export async function listCustomerReports(taskId, customerId) {
  await requireTask(taskId);
  return (await reportDao.listReportsByCustomer(taskId, customerId)).map(reportOut);
}

export async function createReport(taskId, body) {
  await requireTask(taskId);
  const customerId = String(body.customerId || "").trim();
  if (!customerId) throw fail(400, "客户必填");
  const customers = await workbenchDao.findCustomer(customerId);
  if (!customers[0]) throw fail(404, "客户不存在");
  const reportDate = String(body.reportDate || "").trim();
  if (!reportDate) throw fail(400, "报表日期必填");
  const id = uid("FR-");
  const status = "待识别";
  await reportDao.insertReport([
    id, taskId, customerId, reportDate, status,
    JSON.stringify({ ...body, id, taskId, customerId, reportDate, status })
  ]);
  await reportDao.insertLog([uid("FL-"), id, nowText(), "创建报表", JSON.stringify({ customerId, reportDate })]);
  return { id, taskId, customerId, reportDate, status };
}

export async function getReport(id) {
  const rows = await reportDao.findReport(id);
  if (!rows[0]) throw fail(404, "财报不存在");
  const [lines, metrics, logs] = await Promise.all([
    reportDao.listLines(id),
    reportDao.listMetrics(id),
    reportDao.listLogs(id)
  ]);
  return {
    report: reportOut(rows[0]),
    lines: lines.map(lineOut),
    metrics: metrics.map(metricOut),
    logs: logs.map((row) => ({ id: row.id, at: row.at, action: row.action, ...payload(row) }))
  };
}

export async function saveLines(id, body) {
  const rows = await reportDao.findReport(id);
  if (!rows[0]) throw fail(404, "财报不存在");
  const lines = Array.isArray(body.lines) ? body.lines : [];
  await reportDao.deleteLines(id);
  for (const line of lines) {
    const code = String(line.accountCode || line.code || "").trim();
    if (!code) continue;
    await reportDao.insertLine([
      uid("FLN-"), id, code,
      line.currentValue == null ? null : Number(line.currentValue),
      line.priorValue == null ? null : Number(line.priorValue),
      JSON.stringify(line)
    ]);
  }
  const next = { ...payload(rows[0]), id, status: "已识别" };
  await reportDao.updateReportStatus("已识别", JSON.stringify(next), id);
  await reportDao.insertLog([uid("FL-"), id, nowText(), "保存科目行", JSON.stringify({ count: lines.length })]);
  return getReport(id);
}

export async function confirmReport(id) {
  const rows = await reportDao.findReport(id);
  if (!rows[0]) throw fail(404, "财报不存在");
  const next = { ...payload(rows[0]), id, status: "待计算" };
  await reportDao.updateReportStatus("待计算", JSON.stringify(next), id);
  await reportDao.insertLog([uid("FL-"), id, nowText(), "确认报表", JSON.stringify({})]);
  return { id, status: "待计算" };
}

export async function calculateReport(id) {
  const rows = await reportDao.findReport(id);
  if (!rows[0]) throw fail(404, "财报不存在");
  throw fail(409, "财务指标计算尚未进入 ENABLED，已停住");
}
