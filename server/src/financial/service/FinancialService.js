import { fail, nowText, uid, payload } from "../../common/http.js";
import * as financialDao from "../dao/FinancialDao.js";
import { requireProject } from "../../project/service/ProjectService.js";

function accountOut(row) {
  return { ...payload(row), id: row.id, code: row.code, name: row.name, statement: row.statement, category: row.category, status: row.status };
}

function metricOut(row) {
  return { ...payload(row), id: row.id, code: row.code, name: row.name, category: row.category, unit: row.unit, formula: row.formula, status: row.status };
}

export async function listAccounts(projectId) {
  return (await financialDao.listAccounts(projectId)).map(accountOut);
}

export async function createAccount(projectId, body) {
  await requireProject(projectId);
  const code = String(body.code || "").trim();
  const name = String(body.name || "").trim();
  if (!code || !name) throw fail(400, "编码和名称必填");
  if (!body.enterpriseType) throw fail(400, "请填写编码、名称、企业类型和状态");
  if ((await financialDao.findAccountCode(projectId, code))[0]) throw fail(400, "科目编码已存在");
  const id = uid("FA-");
  const status = String(body.status || "启用");
  await financialDao.insertAccount([
    id, projectId, code, name, String(body.statement || ""), String(body.category || ""), status,
    JSON.stringify({ ...body, id, code, name, status, isPlatform: false })
  ]);
  return { id, code, name, statement: String(body.statement || ""), category: String(body.category || ""), status };
}

export async function saveAccount(projectId, itemId, body) {
  const rows = await financialDao.findAccount(projectId, itemId);
  if (!rows[0]) throw fail(404, "科目项不存在");
  const prev = payload(rows[0]);
  const next = { ...prev, ...body, id: rows[0].id, isPlatform: !!prev.isPlatform };
  const code = String(next.code || rows[0].code).trim();
  const name = String(next.name || "").trim();
  if (!code || !name || !next.enterpriseType || !next.status) throw fail(400, "请填写编码、名称、企业类型和状态");
  if (prev.isPlatform && code !== rows[0].code) throw fail(400, "平台内置编码不可改");
  if ((await financialDao.findAccountCode(projectId, code, itemId))[0]) throw fail(400, "科目编码已存在");
  await financialDao.updateAccount([
    code, name, String(next.statement || ""), String(next.category || ""), String(next.status), JSON.stringify(next), itemId
  ]);
  return { ...next, id: itemId, code, name, statement: next.statement, category: next.category, status: next.status };
}

export async function toggleAccount(itemId) {
  const rows = await financialDao.findAccountById(itemId);
  if (!rows[0]) throw fail(404, "科目项不存在");
  const next = rows[0].status === "启用" ? "停用" : "启用";
  await financialDao.updateAccountStatus(next, itemId);
  return { id: itemId, status: next };
}

export async function listMetrics(projectId) {
  return (await financialDao.listMetrics(projectId)).map(metricOut);
}

export async function createMetric(projectId, body) {
  await requireProject(projectId);
  const code = String(body.code || "").trim();
  const name = String(body.name || "").trim();
  if (!code || !name) throw fail(400, "编码和名称必填");
  if (!body.enterpriseType) throw fail(400, "请填写编码、名称、企业类型和状态");
  if ((await financialDao.findMetricCode(projectId, code))[0]) throw fail(400, "指标编码已存在");
  const id = uid("FM-");
  const status = String(body.status || "启用");
  await financialDao.insertMetric([
    id, projectId, code, name, String(body.category || ""), String(body.unit || ""), String(body.formula || ""), status,
    JSON.stringify({ ...body, id, code, name, status, isPlatform: false })
  ]);
  return { id, code, name, category: String(body.category || ""), unit: String(body.unit || ""), formula: String(body.formula || ""), status };
}

export async function saveMetric(projectId, itemId, body) {
  const rows = await financialDao.findMetric(projectId, itemId);
  if (!rows[0]) throw fail(404, "指标项不存在");
  const prev = payload(rows[0]);
  const next = { ...prev, ...body, id: rows[0].id, isPlatform: !!prev.isPlatform };
  const code = String(next.code || rows[0].code).trim();
  const name = String(next.name || "").trim();
  if (!code || !name || !next.enterpriseType || !next.status) throw fail(400, "请填写编码、名称、企业类型和状态");
  if (prev.isPlatform && code !== rows[0].code) throw fail(400, "平台内置编码不可改");
  if ((await financialDao.findMetricCode(projectId, code, itemId))[0]) throw fail(400, "指标编码已存在");
  await financialDao.updateMetric([
    code, name, String(next.category || ""), String(next.unit || ""), String(next.formula || ""), String(next.status), JSON.stringify(next), itemId
  ]);
  return { ...next, id: itemId, code, name, category: next.category, unit: next.unit, formula: next.formula, status: next.status };
}

export async function toggleMetric(itemId) {
  const rows = await financialDao.findMetricById(itemId);
  if (!rows[0]) throw fail(404, "指标项不存在");
  const next = rows[0].status === "启用" ? "停用" : "启用";
  await financialDao.updateMetricStatus(next, itemId);
  return { id: itemId, status: next };
}

function evalVersionOut(row) {
  return { ...payload(row), id: row.id, projectId: row.project_id, evalYear: row.eval_year, version: row.version, status: row.status };
}

function benchmarkOut(row) {
  return {
    ...payload(row),
    id: row.id, versionId: row.version_id, industryCode: row.industry_code, industryName: row.industry_name,
    metricCode: row.metric_code, metricName: row.metric_name, unit: row.unit, direction: row.direction,
    excellent: row.excellent, good: row.good, medium: row.medium, lower: row.lower, poor: row.poor
  };
}

function parseCsv(text) {
  const lines = String(text || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return [];
  const header = lines[0].split(",").map((cell) => cell.trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(",").map((cell) => cell.trim());
    const row = {};
    header.forEach((key, i) => { row[key] = cells[i] || ""; });
    return row;
  });
}

function normalizeBenchmarkRow(row) {
  return {
    industryCode: String(row.industryCode || row.industry_code || row["行业编码"] || "").trim(),
    industryName: String(row.industryName || row.industry_name || row["行业"] || "").trim(),
    metricCode: String(row.metricCode || row.metric_code || row["指标编码"] || "").trim(),
    metricName: String(row.metricName || row.metric_name || row["指标"] || "").trim(),
    unit: String(row.unit || row["单位"] || "").trim(),
    direction: String(row.direction || row["方向"] || "").trim(),
    excellent: String(row.excellent || row["优秀"] || "").trim(),
    good: String(row.good || row["良好"] || "").trim(),
    medium: String(row.medium || row["中等"] || "").trim(),
    lower: String(row.lower || row["较低"] || "").trim(),
    poor: String(row.poor || row["较差"] || "").trim()
  };
}

export async function listEvalVersions(projectId) {
  await requireProject(projectId);
  const rows = await financialDao.listEvalVersions(projectId);
  const out = [];
  for (const row of rows) {
    const benches = await financialDao.listBenchmarks(row.id);
    out.push({ ...evalVersionOut(row), benchmarkCount: benches.length });
  }
  return out;
}

export async function listBenchmarks(versionId) {
  const versions = await financialDao.findEvalVersion(versionId);
  if (!versions[0]) throw fail(404, "评价标准版本不存在");
  const [benches, logs] = await Promise.all([
    financialDao.listBenchmarks(versionId),
    financialDao.listEvalImportLogs(versionId)
  ]);
  return {
    version: evalVersionOut(versions[0]),
    benchmarks: benches.map(benchmarkOut),
    imports: logs.map((row) => ({ id: row.id, at: row.at, actor: row.actor, rowCount: row.row_count, ...payload(row) }))
  };
}

export function previewEvalImport(body) {
  const raw = Array.isArray(body.rows) ? body.rows : parseCsv(body.csv);
  const rows = raw.map(normalizeBenchmarkRow).filter((row) => row.industryName && row.metricName);
  return { rowCount: rows.length, rows };
}

export async function confirmEvalImport(projectId, body) {
  await requireProject(projectId);
  const preview = previewEvalImport(body);
  if (!preview.rowCount) throw fail(400, "没有可导入的评价标准行");
  const evalYear = String(body.evalYear || "").trim();
  const version = String(body.version || "").trim();
  if (!evalYear || !version) throw fail(400, "评价年度和版本必填");
  const id = uid("EV-");
  await financialDao.insertEvalVersion([
    id, projectId, evalYear, version, "当前",
    JSON.stringify({ evalYear, version, status: "当前", source: "csv" })
  ]);
  for (const row of preview.rows) {
    const bid = uid("EB-");
    await financialDao.insertBenchmark([
      bid, id, row.industryCode, row.industryName, row.metricCode, row.metricName, row.unit, row.direction,
      row.excellent, row.good, row.medium, row.lower, row.poor, JSON.stringify(row)
    ]);
  }
  await financialDao.insertEvalImportLog([
    uid("EI-"), id, nowText(), String(body.actor || "审计人员"), preview.rowCount, JSON.stringify({ evalYear, version })
  ]);
  return { id, evalYear, version, status: "当前", rowCount: preview.rowCount };
}
