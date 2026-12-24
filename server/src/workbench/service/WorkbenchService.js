import { mkdir, writeFile, access, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fail, nowText, uid, payload, parseJson } from "../../common/http.js";
import { debtOut } from "../../common/maps.js";
import * as workbenchDao from "../dao/WorkbenchDao.js";
import * as libraryDao from "../../library/dao/LibraryDao.js";
import * as projectDao from "../../project/dao/ProjectDao.js";
import * as financialDao from "../../financial/dao/FinancialDao.js";
import { getScope, requireTask } from "../../task/service/TaskService.js";
import { forwardAnalyze, forwardClassify, forwardExtract, forwardOcr } from "../../sample/service/AgentProxyService.js";
import * as reportDao from "../../report/dao/ReportDao.js";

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

function parseMoney(text) {
  if (text == null) return null;
  const s = String(text).replace(/,/g, "").replace(/万元|万元整|万|元/g, "").replace(/[（(].*?[）)]/g, "").trim();
  if (!s || s === "-" || s === "—" || s === "–" || /^n\/?a$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function splitPeriod(value) {
  if (value == null) return { currentValue: null, priorValue: null };
  if (typeof value === "object" && !Array.isArray(value)) {
    return {
      currentValue: parseMoney(value.currentValue ?? value.current ?? value.value),
      priorValue: parseMoney(value.priorValue ?? value.prior)
    };
  }
  const parts = String(value).trim().split(/\s*[|｜/／,;；]\s*/);
  if (parts.length >= 2) return { currentValue: parseMoney(parts[0]), priorValue: parseMoney(parts[1]) };
  return { currentValue: parseMoney(value), priorValue: null };
}

function accountNameMap(accounts) {
  const map = new Map();
  for (const acc of accounts || []) map.set(String(acc.name || "").replace(/\s+/g, ""), acc);
  return map;
}

function parseAccountLines(markdown, accounts) {
  const nameToAcc = accountNameMap(accounts);
  const found = new Map();
  const take = (name, nums) => {
    const acc = nameToAcc.get(String(name || "").replace(/\s+/g, "").replace(/\*+/g, ""));
    if (!acc) return;
    const currentValue = parseMoney(nums[0]);
    const priorValue = parseMoney(nums[1]);
    if (currentValue == null && priorValue == null) return;
    found.set(acc.code, { accountCode: acc.code, currentValue, priorValue });
  };
  for (const raw of String(markdown || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^[-|:]+$/.test(line.replace(/\s/g, ""))) continue;
    if (line.includes("|")) {
      const cells = line.split("|").map((cell) => cell.trim()).filter((cell, i, arr) => !((i === 0 || i === arr.length - 1) && cell === ""));
      if (cells.length >= 2 && !/^[-:]+$/.test(cells[0])) take(cells[0], cells.slice(1));
      continue;
    }
    const m = line.match(/^[\s>*#-]*([\u4e00-\u9fffA-Za-z0-9（）()]{2,24})\s*[：:]\s*(.+)$/);
    if (m) take(m[1], m[2].split(/\s+/));
  }
  return [...found.values()];
}

function linesFromExtracted(fields, accounts) {
  const codes = new Set((accounts || []).map((row) => row.code));
  const names = accountNameMap(accounts);
  const found = new Map();
  for (const row of fields || []) {
    const key = String(row.key || "");
    const acc = codes.has(key) ? { code: key } : names.get(String(row.name || row.field || "").replace(/\s+/g, ""));
    if (!acc) continue;
    const parts = splitPeriod(row.value);
    if (parts.currentValue == null && parts.priorValue == null) continue;
    found.set(acc.code, { accountCode: acc.code, ...parts });
  }
  return [...found.values()];
}

function mergeFinLines(...lists) {
  const found = new Map();
  for (const list of lists) {
    for (const line of list || []) {
      const code = line.accountCode || line.code;
      if (!code) continue;
      const prev = found.get(code) || { accountCode: code, currentValue: null, priorValue: null };
      found.set(code, {
        accountCode: code,
        currentValue: line.currentValue != null ? line.currentValue : prev.currentValue,
        priorValue: line.priorValue != null ? line.priorValue : prev.priorValue
      });
    }
  }
  return [...found.values()];
}

function rowsToLines(rows, accounts) {
  const names = accountNameMap(accounts);
  const found = new Map();
  for (const row of rows || []) {
    const acc = names.get(String(row.label || row.name || "").replace(/\s+/g, ""));
    if (!acc) continue;
    const currentValue = parseMoney(row.value ?? row.current);
    const priorValue = parseMoney(row.prior);
    if (currentValue == null && priorValue == null) continue;
    found.set(acc.code, { accountCode: acc.code, currentValue, priorValue });
  }
  return [...found.values()];
}

function isFinKind(kind) {
  return kind === "财报" || kind === "混合";
}

function reportDateFromName(name) {
  const text = String(name || "");
  const year = text.match(/(20\d{2})/);
  if (year && /中报|半年|H1|6月/.test(text)) return year[1] + "-06-30";
  if (year && /三季|Q3|9月/.test(text)) return year[1] + "-09-30";
  if (year && /一季|Q1|3月/.test(text)) return year[1] + "-03-31";
  if (year) return year[1] + "-12-31";
  return nowText().slice(0, 10);
}

function accountExtractFields(accounts) {
  return (accounts || []).filter((row) => row.status === "启用").map((row) => {
    const extra = payload(row);
    return {
      key: row.code,
      name: row.name,
      objective: (extra.extractionRequirement || extra.objective || ("提取" + row.name)) + " 两期时写成「本期|上期」，单位万元。"
    };
  });
}

async function readMaybe(path) {
  const disk = String(path || "").trim();
  if (!disk) return "";
  try {
    return await readFile(disk, "utf8");
  } catch {
    return "";
  }
}

async function persistFinance(task, debtIds, lines, fileName) {
  if (!lines.length) return;
  const reportDate = reportDateFromName(fileName);
  const customers = new Set();
  for (const debtId of debtIds) {
    const debts = await workbenchDao.findDebtById(debtId);
    if (debts[0] && debts[0].customer_id) customers.add(debts[0].customer_id);
    const snap = await workbenchDao.findSnapshotByDebt(debtId);
    const prev = snap[0] ? parseJson(snap[0].financials_json, {}) : {};
    const next = { ...prev, lines, fileName, reportDate };
    if (snap[0]) await workbenchDao.updateDebtSnapshotFinancials(JSON.stringify(next), debtId);
    else await workbenchDao.upsertDebtSnapshotFinancials(debtId, JSON.stringify(next));
  }
  for (const customerId of customers) {
    const id = uid("FR-");
    await reportDao.insertReport([
      id, task.id, customerId, reportDate, "已识别",
      JSON.stringify({ id, taskId: task.id, customerId, reportDate, status: "已识别", fileName, source: "parse" })
    ]);
    for (const line of lines) {
      await reportDao.insertLine([
        uid("FLN-"), id, line.accountCode, line.currentValue, line.priorValue, JSON.stringify(line)
      ]);
    }
    await reportDao.insertLog([uid("FL-"), id, nowText(), "解析写入科目", JSON.stringify({ count: lines.length, fileName })]);
  }
}

async function resolveFinLines(task, debt, snap0, accounts, files) {
  const finSnap = snap0 ? parseJson(snap0.financials_json, {}) : {};
  let finLines = Array.isArray(finSnap.lines) ? finSnap.lines : [];
  if (!finLines.length && Array.isArray(finSnap.rows)) finLines = rowsToLines(finSnap.rows, accounts);
  if (!finLines.length && debt.customerId) {
    const reports = await reportDao.listReportsByCustomer(task.id, debt.customerId);
    if (reports[0]) {
      const rows = await reportDao.listLines(reports[0].id);
      finLines = rows.map((row) => ({
        accountCode: row.account_code, currentValue: row.current_value, priorValue: row.prior_value
      }));
    }
  }
  if (!finLines.length) {
    const docs = await workbenchDao.listMarkdownDocs(task.id);
    const parsed = [];
    for (const file of files || []) {
      if (!extraLinked(payload(file), file.name, debt)) continue;
      const extra = payload(file);
      const kind = fileKind(filePayload(file));
      const looksFin = isFinKind(kind) || isFinKind(extra.docType) || /财报|财务报|利润表|资产负债|现金流量/.test(String(file.name || ""));
      if (!looksFin) continue;
      const doc = docs.find((row) => row.id === extra.mdId);
      const fromDoc = parseAccountLines((doc && doc.body) || extra.markdown || "", accounts);
      const fromDisk = parseAccountLines(await readMaybe(extra.markdownPath || extra.path), accounts);
      parsed.push(...fromDoc, ...fromDisk);
    }
    finLines = mergeFinLines(parsed);
  }
  return finLines;
}

function parseCsv(text) {
  const lines = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return [];
  const header = lines[0].split(",").map((cell) => cell.trim().replace(/\*+$/, "").replace(/^"|"$/g, ""));
  return lines.slice(1).map((line) => {
    const cells = line.split(",").map((cell) => cell.trim().replace(/^"|"$/g, ""));
    const row = {};
    header.forEach((key, i) => { row[key] = cells[i] || ""; });
    return row;
  });
}

function isExcelField(row, extra) {
  if (row.source === "Excel清单映射") return true;
  const method = String(extra.acquisitionMethod || "").toLowerCase();
  if (method === "excel") return true;
  return Array.isArray(extra.methods) && extra.methods.includes("Excel清单映射");
}

function productRefKeys(product) {
  const extra = payload(product);
  const refs = Array.isArray(extra.refs) ? extra.refs.map(String) : [];
  const fromFields = Array.isArray(extra.fields) ? extra.fields.map((item) => item && item.key).filter(Boolean) : [];
  return new Set([...refs, ...fromFields]);
}

function excelColumnsForProduct(fields, product) {
  const refKeys = productRefKeys(product);
  return fields.filter((row) => {
    if (row.status !== "启用") return false;
    const extra = payload(row);
    if (!isExcelField(row, extra)) return false;
    if (refKeys.has(row.field_key)) return true;
    return Array.isArray(extra.refsProducts) && extra.refsProducts.includes(product.id);
  }).map((row) => {
    const extra = payload(row);
    return {
      key: row.field_key,
      name: row.name,
      dataType: row.data_type,
      requiredRule: row.required_rule,
      source: row.source || extra.source || "Excel清单映射"
    };
  });
}

function cell(row, col) {
  const star = String(col.name || "") + "*";
  return String(row[col.key] || row[col.name] || row[star] || "").trim();
}

function num(value) {
  const n = Number(String(value).replace(/[%,\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

async function importColumns(taskId, productId) {
  const task = await requireTask(taskId);
  const scope = await getScope(taskId);
  const catalog = await libraryDao.listProducts(task.project_id);
  const fields = await libraryDao.listStandardFields(task.project_id);
  const scoped = catalog.filter((row) => scope.productIds.includes(row.id));
  const products = scoped.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    columns: excelColumnsForProduct(fields, row)
  }));
  const product = productId ? products.find((row) => row.id === productId) : null;
  return { task, products, product };
}

function normalizeImportRows(body, columns) {
  const raw = Array.isArray(body.rows) ? body.rows : parseCsv(body.csv);
  return raw.map((row, index) => {
    const values = {};
    for (const col of columns) values[col.key] = cell(row, col);
    values.debtNo = values.debtNo || String(row.debtNo || row["借据编号"] || "").trim();
    values.customerName = values.customerName || String(row.customerName || row["客户名称"] || "").trim();
    values.customerNo = values.customerNo || String(row.customerNo || row["客户编号"] || "").trim();
    return { line: index + 2, values };
  }).filter((row) => Object.values(row.values).some(Boolean));
}

function validateImportRow(row, columns) {
  const errors = [];
  for (const col of columns) {
    if (col.requiredRule === "必填" && !row.values[col.key]) errors.push(col.name + "必填");
  }
  if (!row.values.debtNo) errors.push("借据编号必填");
  if (!row.values.customerName && !row.values.customerNo) errors.push("客户名称或客户编号必填");
  return errors;
}

async function ensureCustomer(values) {
  const customerNo = String(values.customerNo || "").trim();
  const name = String(values.customerName || customerNo).trim();
  const groupName = String(values.groupName || "").trim();
  if (customerNo) {
    const found = await workbenchDao.findCustomerByNo(customerNo);
    if (found[0]) return found[0];
  }
  if (name) {
    const found = await workbenchDao.findCustomerByName(name);
    if (found[0]) return found[0];
  }
  const id = customerNo || uid("CUS-");
  await workbenchDao.insertCustomer([id, customerNo, name, groupName, JSON.stringify({ customerNo, name, groupName })]);
  return { id, customer_no: customerNo, name, group_name: groupName };
}

export async function listImportBatches(taskId) {
  await requireTask(taskId);
  const rows = await workbenchDao.listImportBatches(taskId);
  return rows.map((row) => ({ ...payload(row), id: row.id, name: row.name, status: row.status }));
}

export async function importTemplate(taskId) {
  const { products } = await importColumns(taskId);
  return { products };
}

export async function previewImport(taskId, body) {
  const productId = String(body.productId || "").trim();
  if (!productId) throw fail(400, "请选择信贷产品");
  const { product } = await importColumns(taskId, productId);
  if (!product) throw fail(400, "产品不在本任务范围内");
  if (!product.columns.length) throw fail(400, "该产品没有启用的 Excel 清单字段");
  const mode = String(body.mode || "自动识别新增及更新");
  const rows = normalizeImportRows(body, product.columns);
  const errors = [];
  const passed = [];
  const diffs = [];
  for (const row of rows) {
    const issues = validateImportRow(row, product.columns);
    const found = row.values.debtNo ? await workbenchDao.findDebtByTaskAndNo(taskId, row.values.debtNo) : [];
    if (mode === "追加新借据" && found[0]) issues.push("重复借据");
    if (mode === "补充空值" && !found[0]) issues.push("找不到已有借据");
    if (issues.length) {
      errors.push({ line: row.line, debtNo: row.values.debtNo, sheet: product.name, messages: issues });
      continue;
    }
    passed.push(row.values);
    const old = found[0];
    const changes = [];
    if (old) {
      const prev = debtOut(old);
      for (const col of product.columns) {
        const next = row.values[col.key];
        if (next == null || next === "") continue;
        const cur = prev[col.key];
        if (String(cur ?? "") !== String(next)) changes.push(col.name + " " + (cur == null || cur === "" ? "—" : cur) + " → " + next);
      }
    }
    diffs.push({
      debtNo: row.values.debtNo,
      customerName: row.values.customerName || row.values.customerNo,
      action: old ? "更新" : "新增",
      changes
    });
  }
  return { productId, productName: product.name, columns: product.columns, rowCount: rows.length, passed, errors, diffs, mode };
}

export async function createImportBatch(taskId, body) {
  const preview = await previewImport(taskId, body);
  if (!preview.passed.length) throw fail(400, preview.errors.length ? "没有通过校验的行" : "没有可导入的清单行");
  const { product } = await importColumns(taskId, preview.productId);
  const at = nowText();
  let added = 0;
  let updated = 0;
  for (const values of preview.passed) {
    const customer = await ensureCustomer(values);
    const existing = await workbenchDao.findDebtByTaskAndNo(taskId, values.debtNo);
    const cols = {
      customerId: customer.id,
      customerName: values.customerName || customer.name,
      productId: product.id,
      productName: product.name,
      contractNo: values.contractNo || "",
      balanceWan: num(values.balanceWan),
      overdueDays: Math.trunc(num(values.overdueDays)),
      bankFiveTier: values.bankFiveTier || "",
      bankEclStage: values.bankEclStage || "",
      groupName: values.groupName || customer.group_name || "",
      bigLoanType: values.bigLoanType || "",
      startDate: values.startDate || "",
      maturityDate: values.maturityDate || "",
      rate: num(values.interestRatePct),
      guaranteeMode: values.guaranteeMode || "",
      guarantor: values.guarantorNames || values.guarantor || ""
    };
    if (existing[0]) {
      const prev = debtOut(existing[0]);
      const fill = (next, cur) => (preview.mode === "补充空值" && cur != null && cur !== "" ? cur : next);
      await workbenchDao.updateDebtFromImport([
        fill(cols.customerId, prev.customerId), fill(cols.customerName, prev.customerName),
        fill(cols.productId, prev.productId), fill(cols.productName, prev.productName), fill(cols.contractNo, prev.contractNo),
        fill(cols.balanceWan, prev.balanceWan), fill(cols.overdueDays, prev.overdueDays),
        fill(cols.bankFiveTier, prev.bankFiveTier), fill(cols.bankEclStage, prev.bankEclStage),
        fill(cols.groupName, prev.groupName), fill(cols.bigLoanType, prev.bigLoanType),
        fill(cols.startDate, prev.startDate), fill(cols.maturityDate, prev.maturityDate),
        fill(cols.rate, prev.rate), fill(cols.guaranteeMode, prev.guaranteeMode), fill(cols.guarantor, prev.guarantor),
        at, existing[0].id
      ]);
      updated += 1;
    } else {
      await workbenchDao.insertDebt([
        uid("D-"), values.debtNo, taskId, cols.customerId, cols.customerName, cols.productId, cols.productName,
        cols.contractNo, cols.balanceWan, cols.overdueDays, cols.bankFiveTier, cols.bankEclStage,
        "待审阅", cols.groupName, cols.bigLoanType, cols.startDate, cols.maturityDate, cols.rate,
        cols.guaranteeMode, cols.guarantor, at
      ]);
      added += 1;
    }
  }
  const id = uid("IMP-");
  await workbenchDao.insertImportBatch([id, taskId, String(body.name || product.name + "清单导入"), JSON.stringify({
    productId: product.id, added, updated, errors: preview.errors
  })]);
  return { id, status: "已确认", added, updated, errors: preview.errors };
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

function defaultSteps() {
  return [
    { name: "classify", status: "等待" },
    { name: "ocr", status: "等待" },
    { name: "extract", status: "等待" }
  ];
}

function setStep(steps, name, status, extra) {
  const list = Array.isArray(steps) && steps.length ? steps : defaultSteps();
  return list.map((row) => (row.name === name ? { ...row, ...extra, name, status } : row));
}

async function patchExtractionJob(jobId, status, extra) {
  if (!jobId) return;
  const rows = await workbenchDao.findExtractionTask(jobId);
  const prev = rows[0] ? payload(rows[0]) : {};
  await workbenchDao.updateExtractionTask(status, JSON.stringify({ ...prev, ...extra, status }), jobId);
}

async function applyParseResult(row, data, resultBody) {
  const markdown = String(resultBody.markdown || "");
  const extracted = Array.isArray(resultBody.fields) ? resultBody.fields : [];
  const classify = resultBody.classify && typeof resultBody.classify === "object" ? resultBody.classify : data.classify || {};
  const task = await requireTask(row.task_id);
  const accounts = (await financialDao.listAccounts(task.project_id)).filter((item) => item.status === "启用");
  const accountCodes = new Set(accounts.map((item) => item.code));
  const auditExtracted = extracted.filter((item) => !accountCodes.has(item.key));
  const mdId = String(data.mdId || uid("MD-"));
  const mdPayload = JSON.stringify({ ...data, mdId, markdownPath: resultBody.markdownPath || "", fields: extracted, classify });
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
    const merged = mergeExtractions(prev, auditExtracted);
    if (snap[0]) await workbenchDao.updateDebtSnapshotExtractions(JSON.stringify(merged), debtId);
    else await workbenchDao.upsertDebtSnapshotExtractions(debtId, JSON.stringify(merged));
    const filled = merged.filter((item) => item.value != null && String(item.value).trim() !== "").length;
    await workbenchDao.updateDebtProfileStatus(filled ? "已提取" : "待核实", debtId);
  }
  const kind = String(data.docType || classify.uploadKind || "");
  const finLines = mergeFinLines(parseAccountLines(markdown, accounts), linesFromExtracted(extracted, accounts));
  if (isFinKind(kind) || isFinKind(classify.uploadKind) || finLines.length >= 3) {
    await persistFinance(task, debtIds, finLines, row.name);
  }
  const nextFile = {
    ...data, mdId, debtIds, parseStatus: "解析成功",
    markdownPath: resultBody.markdownPath || "", fields: extracted, classify
  };
  await workbenchDao.updateRawFile("解析成功", JSON.stringify(nextFile), row.id);
  return { mdId, extracted: auditExtracted, debtIds };
}

async function failParse(id, data, jobId, steps, message) {
  await workbenchDao.updateRawFile("解析失败", JSON.stringify({ ...data, parseStatus: "解析失败", error: message, steps }), id);
  await patchExtractionJob(jobId, "失败", { error: message, steps });
}

async function callAgent(fn, extra, owner) {
  try {
    return await fn(extra, owner);
  } catch {
    return { status: 502, body: { error: "智能体未启动" } };
  }
}

async function runParseJob(id, owner, jobId) {
  const rows = await workbenchDao.findRawFile(id);
  if (!rows[0]) return;
  const data = payload(rows[0]);
  const disk = String(data.path || "").trim();
  const task = await requireTask(rows[0].task_id);
  const fields = await extractionFields(task.project_id);
  const accounts = (await financialDao.listAccounts(task.project_id)).filter((item) => item.status === "启用");
  let steps = data.steps || defaultSteps();
  steps = setStep(steps, "classify", "进行中");
  await workbenchDao.updateRawFile("解析中", JSON.stringify({ ...data, parseStatus: "解析中", steps }), id);
  await patchExtractionJob(jobId, "解析中", { steps, current: "classify" });
  const classified = await callAgent(forwardClassify, { path: disk, name: rows[0].name }, owner);
  if (classified.status >= 400) {
    steps = setStep(steps, "classify", "失败");
    await failParse(id, data, jobId, steps, (classified.body && classified.body.error) || "鉴别失败");
    return;
  }
  const info = classified.body || {};
  const route = String(info.route || "");
  const chosen = String(data.docType || "");
  if (!chosen || chosen === "自动识别" || chosen === "待鉴别") {
    data.docType = info.uploadKind || (info.docType === "财报" ? "财报" : "非财报");
  }
  steps = setStep(steps, "classify", "成功", { route, docType: info.docType || "", uploadKind: data.docType });
  await workbenchDao.updateRawFile("解析中", JSON.stringify({ ...data, parseStatus: "解析中", classify: info, steps }), id);
  await patchExtractionJob(jobId, "解析中", { steps, classify: info, current: route === "ocr" ? "ocr" : "extract" });
  if (route === "skip") {
    steps = setStep(setStep(steps, "ocr", "跳过"), "extract", "跳过");
    await failParse(id, { ...data, classify: info }, jobId, steps, info.note || "无法鉴别该文件");
    return;
  }
  let markdown = "";
  let markdownPath = "";
  const extractFields = isFinKind(data.docType) || isFinKind(info.uploadKind)
    ? fields.concat(accountExtractFields(accounts))
    : fields;
  if (route === "extract") {
    steps = setStep(setStep(steps, "ocr", "跳过"), "extract", "进行中");
    await patchExtractionJob(jobId, "解析中", { steps, current: "extract" });
    const extracted = await callAgent(forwardExtract, { path: disk, name: rows[0].name, fields: extractFields }, owner);
    if (extracted.status >= 400) {
      steps = setStep(steps, "extract", "失败");
      await failParse(id, { ...data, classify: info }, jobId, steps, (extracted.body && extracted.body.error) || "抽字段失败");
      return;
    }
    markdown = String((extracted.body || {}).markdown || "");
    markdownPath = String((extracted.body || {}).markdownPath || disk);
    const done = await applyParseResult(rows[0], { ...data, classify: info, steps: setStep(steps, "extract", "成功") }, {
      markdown, fields: (extracted.body || {}).fields, markdownPath, classify: info
    });
    steps = setStep(steps, "extract", "成功");
    await patchExtractionJob(jobId, "成功", {
      fileId: id, mdId: done.mdId, fieldCount: done.extracted.length, debtIds: done.debtIds, steps, classify: info
    });
    return;
  }
  steps = setStep(steps, "ocr", "进行中");
  await patchExtractionJob(jobId, "解析中", { steps, current: "ocr" });
  const scanned = await callAgent(forwardOcr, { path: disk, name: rows[0].name }, owner);
  if (scanned.status >= 400) {
    steps = setStep(steps, "ocr", "失败");
    await failParse(id, { ...data, classify: info }, jobId, steps, (scanned.body && scanned.body.error) || "扫描失败");
    return;
  }
  markdown = String((scanned.body || {}).markdown || "");
  markdownPath = String((scanned.body || {}).markdownPath || "");
  steps = setStep(setStep(steps, "ocr", "成功"), "extract", "进行中");
  await patchExtractionJob(jobId, "解析中", { steps, current: "extract" });
  const extracted = await callAgent(forwardExtract, { markdown, name: rows[0].name, fields: extractFields }, owner);
  if (extracted.status >= 400) {
    steps = setStep(steps, "extract", "失败");
    await failParse(id, { ...data, classify: info }, jobId, steps, (extracted.body && extracted.body.error) || "抽字段失败");
    return;
  }
  steps = setStep(steps, "extract", "成功");
  const done = await applyParseResult(rows[0], { ...data, classify: info, steps }, {
    markdown: String((extracted.body || {}).markdown || markdown),
    fields: (extracted.body || {}).fields,
    markdownPath,
    classify: info
  });
  await patchExtractionJob(jobId, "成功", {
    fileId: id, mdId: done.mdId, fieldCount: done.extracted.length, debtIds: done.debtIds, steps, classify: info
  });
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
  const steps = defaultSteps();
  await workbenchDao.updateRawFile("解析中", JSON.stringify({ ...data, parseStatus: "解析中", error: "", steps }), id);
  await workbenchDao.insertExtractionTask([
    jobId, rows[0].task_id, "解析 " + rows[0].name, "解析中",
    JSON.stringify({ fileId: id, name: rows[0].name, status: "解析中", startedAt: nowText(), steps, current: "classify" })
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

function matchesBucket(row, bucket) {
  if (!bucket || bucket === "all") return true;
  if (bucket === "parse") return row.profileStatus === "待解析";
  if (bucket === "extract") return !row.profileStatus || row.profileStatus === "待提取" || row.profileStatus === "待核实" || row.profileStatus === "提取中";
  if (bucket === "analyze") return !row.analysisVersion;
  if (bucket === "diff") return !!(row.bankFiveTier && row.suggestedClass && row.bankFiveTier !== row.suggestedClass);
  if (bucket === "done") return row.reviewStatus === "已完成" || row.locked;
  return true;
}

function productBuckets(rows) {
  const stats = { all: rows.length, parse: 0, extract: 0, analyze: 0, diff: 0, done: 0 };
  for (const row of rows) {
    if (matchesBucket(row, "parse")) stats.parse += 1;
    if (matchesBucket(row, "extract")) stats.extract += 1;
    if (matchesBucket(row, "analyze")) stats.analyze += 1;
    if (matchesBucket(row, "diff")) stats.diff += 1;
    if (matchesBucket(row, "done")) stats.done += 1;
  }
  return stats;
}

export async function listDebts(taskId, query = {}) {
  await requireTask(taskId);
  const all = (await workbenchDao.listDebtsByTask(taskId)).map(debtOut);
  const scope = await getScope(taskId);
  const byId = new Map();
  const nameToId = new Map();
  for (const row of scope.products) {
    byId.set(row.id, { id: row.id, name: row.name, count: 0, balanceWan: 0 });
    if (row.name && !nameToId.has(row.name)) nameToId.set(row.name, row.id);
  }
  const tabId = (row) => {
    const id = row.productId || "";
    if (id && byId.has(id)) return id;
    const named = nameToId.get(row.productName || "");
    if (named) return named;
    return id;
  };
  let totalBalanceWan = 0;
  for (const row of all) {
    totalBalanceWan += Number(row.balanceWan) || 0;
    const id = tabId(row);
    if (!id) continue;
    if (!byId.has(id)) byId.set(id, { id, name: row.productName || id, count: 0, balanceWan: 0 });
    const item = byId.get(id);
    item.count += 1;
    item.balanceWan += Number(row.balanceWan) || 0;
  }
  const productId = String(query.productId || query.product || "").trim();
  const bucket = String(query.bucket || "").trim();
  const scoped = productId ? all.filter((row) => tabId(row) === productId) : all;
  const debts = scoped.filter((row) => matchesBucket(row, bucket));
  return {
    debts,
    products: [...byId.values()],
    stats: productBuckets(scoped),
    total: all.length,
    totalBalanceWan,
    productId,
    bucket: bucket || "all"
  };
}

export async function listRiskProfiles(taskId) {
  const rows = await workbenchDao.listRiskProfiles(taskId);
  return rows.map((row) => ({ debtId: row.debt_id, profileStatus: row.profile_status, ...payload(row) }));
}

function dimLabel(category) {
  return String(category || "").replace(/^\d+\s*/, "") || "其他";
}

function fieldHasValue(value) {
  return value != null && value !== "" && value !== "—";
}

function fieldSource(row, extraRow) {
  if (row.source === "AI文档抽取" || extraRow.acquisitionMethod === "ai") return "AI";
  if (row.source === "Excel清单映射" || extraRow.acquisitionMethod === "excel") return "Excel";
  if (extraRow.acquisitionMethod === "manual") return "人工录入";
  return row.source || "Excel";
}

function displayFieldValue(key, debt, extra) {
  if (Object.prototype.hasOwnProperty.call(extra, key) && extra[key] != null && extra[key] !== "") return extra[key];
  const map = {
    customerName: debt.customerName,
    customerId: debt.customerId,
    customerNo: extra.customerNo || debt.customerId,
    groupName: debt.groupName,
    contractNo: debt.contractNo,
    debtNo: debt.debtNo,
    bankFiveTier: debt.bankFiveTier,
    bankEclStage: debt.bankEclStage,
    balanceWan: debt.balanceWan == null ? "" : Number(debt.balanceWan).toLocaleString("zh-CN") + "万元",
    overdueDays: debt.overdueDays == null || debt.overdueDays === "" ? "" : debt.overdueDays + "天",
    startDate: debt.startDate,
    maturityDate: debt.maturityDate,
    guaranteeMode: debt.guaranteeMode,
    guarantor: debt.guarantor,
    guarantorNames: debt.guarantor,
    bigLoanType: debt.bigLoanType,
    interestRatePct: debt.rate,
    branch: debt.branch
  };
  return map[key] == null ? "" : map[key];
}

async function buildWorkbook(task, debt, snap, files) {
  const productId = debt.productId;
  const catalog = await libraryDao.listProducts(task.project_id);
  const product = catalog.find((row) => row.id === productId);
  const fields = (await libraryDao.listStandardFields(task.project_id)).filter((row) => row.status === "启用");
  const refKeys = product ? productRefKeys(product) : new Set();
  const scoped = fields.filter((row) => {
    if (!product) return true;
    const extra = payload(row);
    if (refKeys.has(row.field_key)) return true;
    return Array.isArray(extra.refsProducts) && extra.refsProducts.includes(productId);
  });
  const review = parseJson(debt.review_json, {});
  const fieldEdits = (review && review.fieldEdits) || {};
  const customers = debt.customerId ? await workbenchDao.findCustomer(debt.customerId) : [];
  const cust = customers[0];
  const custPay = payload(cust);
  const latestFin = Array.isArray(custPay.financials) && custPay.financials[0] ? custPay.financials[0] : {};
  const extractions = snap[0] ? parseJson(snap[0].extractions_json, []) : [];
  const extracted = {};
  for (const item of extractions) {
    const key = item.key || item.field;
    if (key && item.value != null && item.value !== "") extracted[key] = item.value;
  }
  const extra = {
    customerNo: cust && cust.customer_no,
    industrySub: custPay.industry,
    latestInternalRating: custPay.rating,
    "financials.debtRatio": latestFin.debtRatio != null ? latestFin.debtRatio + "%" : "",
    "financials.operatingCashFlow": latestFin.ocf != null ? latestFin.ocf : "",
    "financials.netProfit": latestFin.netProfit != null ? latestFin.netProfit : "",
    ...extracted,
    ...fieldEdits
  };
  const ruleItems = (await libraryDao.listRuleItems(task.project_id)).filter((row) => row.status === "启用");
  const rulesHit = parseJson(debt.rules_hit_json, []);
  const snapRules = snap[0] ? parseJson(snap[0].rules_json, []) : [];
  const groups = [];
  const byCat = new Map();
  for (const row of scoped) {
    const extraRow = payload(row);
    const label = dimLabel(row.category);
    if (!byCat.has(label)) byCat.set(label, []);
    const refsRules = Array.isArray(extraRow.refsRules) ? extraRow.refsRules : [];
    const value = displayFieldValue(row.field_key, debt, extra);
    const got = fieldHasValue(value);
    byCat.get(label).push({
      key: row.field_key,
      name: row.name,
      category: label,
      source: fieldSource(row, extraRow),
      value: got ? String(value) : "—",
      status: got ? "已取得" : "未取得",
      ruleCount: refsRules.length,
      refsRules,
      editable: extraRow.acquisitionMethod !== "system"
    });
  }
  let i = 1;
  for (const [label, items] of byCat.entries()) {
    groups.push({
      id: "g" + i,
      name: label,
      label,
      title: String(i).padStart(2, "0") + " " + label,
      items
    });
    i += 1;
  }
  const gotCount = groups.reduce((n, group) => n + group.items.filter((item) => item.status === "已取得").length, 0);
  const totalCount = groups.reduce((n, group) => n + group.items.length, 0);
  const accounts = await financialDao.listAccounts(task.project_id);
  const metrics = await financialDao.listMetrics(task.project_id);
  const enabledAccounts = accounts.filter((item) => item.status === "启用");
  const finLines = await resolveFinLines(task, debt, snap[0], enabledAccounts, files);
  const finMap = {};
  for (const line of finLines) finMap[line.accountCode || line.code] = line;
  const statements = [];
  const byStmt = new Map();
  for (const row of enabledAccounts) {
    const stmt = row.statement || "其他";
    if (!byStmt.has(stmt)) byStmt.set(stmt, []);
    const hit = finMap[row.code];
    byStmt.get(stmt).push({
      code: row.code, name: row.name, unit: payload(row).unit || "万元",
      current: hit && hit.currentValue != null ? hit.currentValue : "—",
      prior: hit && hit.priorValue != null ? hit.priorValue : "—"
    });
  }
  for (const [name, items] of byStmt.entries()) statements.push({ name, items });
  const metricGroups = [];
  const byMetric = new Map();
  for (const row of metrics.filter((item) => item.status === "启用")) {
    const extraRow = payload(row);
    const cat = row.category || extraRow.category || extraRow.group || "财务指标";
    if (!byMetric.has(cat)) byMetric.set(cat, []);
    const formula = String(row.formula || extraRow.formula || "").trim();
    const fromAcc = /^FA-\d+$/i.test(formula) ? finMap[formula] : null;
    const metricValue = extraRow.value
      || (fromAcc && fromAcc.currentValue != null ? fromAcc.currentValue : null)
      || "—";
    byMetric.get(cat).push({ code: row.code, name: row.name, unit: extraRow.unit || "", value: metricValue });
  }
  for (const [name, items] of byMetric.entries()) metricGroups.push({ name, items });
  const ruleGroups = [];
  const byRule = new Map();
  for (const row of ruleItems) {
    const extraRow = payload(row);
    const cat = extraRow.type || extraRow.groupName || extraRow.group || row.group_code || "分类规则";
    if (!byRule.has(cat)) byRule.set(cat, []);
    const snapRow = snapRules.find((item) => (item.ruleNo || item) === row.rule_no);
    const hit = rulesHit.includes(row.rule_no) || (snapRow && (snapRow.result === "命中" || snapRow.hit === true));
    const outcome = extraRow.outcome || {};
    byRule.get(cat).push({
      ruleNo: row.rule_no, name: row.name, mode: row.mode, formula: row.formula,
      result: hit ? "命中" : ((snapRules.length || (rulesHit && rulesHit.length)) ? "未命中" : "未分析"),
      impact: outcome.conclusion || extraRow.conclusion || extraRow.impact || "—"
    });
  }
  for (const [name, items] of byRule.entries()) ruleGroups.push({ name, items });
  const taskDebts = await workbenchDao.listDebtsByTask(debt.taskId || debt.task_id);
  const sameProduct = taskDebts.filter((row) => row.product_id === debt.productId);
  const siblingRows = sameProduct.length ? sameProduct : taskDebts;
  const siblings = siblingRows.map((row) => ({
    id: row.id, debtNo: row.debt_no, customerName: row.customer_name, reviewStatus: row.review_status
  }));
  const fileCount = (files || []).filter((row) => extraLinked(payload(row), row.name, debt)).length;
  let hint = "已完成分析或认定。填写右栏意见或查历史判定。";
  if (debt.reviewStatus !== "已完成" && !debt.locked) {
    if (!fileCount || !gotCount) hint = "已关联 " + fileCount + " 份资料，可提取并分析。";
    else if (ruleItems.length && !snapRules.length && !rulesHit.length) hint = "已关联 " + fileCount + " 份资料，可提取并分析。";
    else hint = "已完成分析或认定。填写右栏意见或查历史判定。";
  }
  const reviewForm = parseJson(debt.review_json, {});
  return {
    groups, gotCount, totalCount, statements, metricGroups, ruleGroups, siblings,
    fileCount,
    hitCount: rulesHit.length,
    pendingCount: snapRules.filter((item) => item.result === "待核实" || item.status === "待核实").length,
    hint,
    form: {
      auditorClass: reviewForm.auditorClass || "",
      auditorStage: reviewForm.auditorStage || "",
      opinion: debt.conclusionBasis || "",
      diffReason: reviewForm.diffReason || "",
      notes: reviewForm.notes || "",
      noteItems: Array.isArray(reviewForm.noteItems) ? reviewForm.noteItems : [],
      adoptedRun: reviewForm.adoptedRun || ""
    }
  };
}

export async function debtDetail(id) {
  const debts = await workbenchDao.findDebtById(id);
  if (!debts[0]) throw fail(404, "借据不存在");
  const task = await requireTask(debts[0].task_id);
  const [profile, snap, judgment, files] = await Promise.all([
    workbenchDao.findProfileByDebt(id),
    workbenchDao.findSnapshotByDebt(id),
    workbenchDao.findJudgmentByDebt(id),
    workbenchDao.listRawFiles(debts[0].task_id)
  ]);
  const debt = debtOut(debts[0]);
  const workbook = await buildWorkbook(task, { ...debt, review_json: debts[0].review_json, rules_hit_json: debts[0].rules_hit_json, task_id: debts[0].task_id }, snap, files);
  return {
    debt,
    profile: profile[0] ? payload(profile[0]) : null,
    financials: snap[0] ? parseJson(snap[0].financials_json, null) : null,
    extractions: snap[0] ? parseJson(snap[0].extractions_json, []) : [],
    rules: snap[0] ? parseJson(snap[0].rules_json, []) : [],
    evidences: snap[0] ? parseJson(snap[0].evidences_json, []) : [],
    judgment: judgment[0] ? payload(judgment[0]) : null,
    workbook
  };
}

export async function reviewDebt(id, body) {
  const debts = await workbenchDao.findDebtById(id);
  if (!debts[0]) throw fail(404, "借据不存在");
  if (debts[0].locked) throw fail(400, "已锁定，不能修改");
  const locked = body.locked ? 1 : 0;
  const review = parseJson(debts[0].review_json, {});
  if (body.fieldEdits && typeof body.fieldEdits === "object") review.fieldEdits = { ...(review.fieldEdits || {}), ...body.fieldEdits };
  if (body.auditorClass != null) review.auditorClass = String(body.auditorClass);
  if (body.auditorStage != null) review.auditorStage = String(body.auditorStage);
  if (body.diffReason != null) review.diffReason = String(body.diffReason);
  if (body.notes != null) review.notes = String(body.notes);
  if (Array.isArray(body.noteItems)) review.noteItems = body.noteItems;
  if (body.adoptedRun != null) review.adoptedRun = String(body.adoptedRun);
  if (Array.isArray(body.evidences)) {
    await workbenchDao.upsertSnapshotEvidences(id, JSON.stringify(body.evidences));
    await workbenchDao.updateEvidenceCount(body.evidences.length, id);
  }
  const opinion = body.conclusionBasis != null ? String(body.conclusionBasis) : debts[0].conclusion_basis;
  const auditorClass = String(body.auditorClass != null ? body.auditorClass : (review.auditorClass || ""));
  if (locked) {
    if (!auditorClass) throw fail(400, "请选择五级分类");
    if (!String(opinion || "").trim()) throw fail(400, "请填写审计意见");
    const suggested = debts[0].suggested_class;
    if (suggested && auditorClass && auditorClass !== suggested && !String(review.diffReason || "").trim()) {
      throw fail(400, "与分析建议不同时请填写原因");
    }
  }
  const reviewStatus = locked ? "已完成" : String(body.reviewStatus || "审阅中");
  if (locked) {
    const decisions = Array.isArray(review.decisions) ? review.decisions : [];
    review.decisions = [{
      at: nowText(),
      actor: String(body.actor || "审计人员"),
      tier: auditorClass,
      reason: opinion,
      stage: review.auditorStage || "",
      run: review.adoptedRun || debts[0].analysis_version || "",
      version: debts[0].analysis_version || ""
    }, ...decisions];
  }
  await workbenchDao.updateDebtReview([
    reviewStatus,
    debts[0].suggested_class,
    debts[0].suggested_stage,
    auditorClass || debts[0].conclusion_type,
    opinion,
    locked, nowText(), id
  ]);
  await workbenchDao.updateDebtReviewJson(JSON.stringify(review), id);
  await workbenchDao.updateJudgmentReview(reviewStatus, locked, id);
  return debtDetail(id);
}

export async function debtHistory(id) {
  const debts = await workbenchDao.findDebtById(id);
  if (!debts[0]) throw fail(404, "借据不存在");
  const task = await requireTask(debts[0].task_id);
  const debt = debtOut(debts[0]);
  const review = parseJson(debts[0].review_json, {});
  const [anaTasks, analyses, extTasks, files, logs, snap] = await Promise.all([
    workbenchDao.listAnalysisTasks(task.id),
    workbenchDao.listAnalyses(task.id),
    workbenchDao.listExtractionTasks(task.id),
    workbenchDao.listRawFiles(task.id),
    projectDao.listActivityByTask(task.id),
    workbenchDao.findSnapshotByDebt(id)
  ]);
  const analysis = analyses.map((row) => ({ debtId: row.debt_id, ...payload(row) })).find((row) => row.debtId === id) || {};
  const relatedFiles = files.filter((row) => extraLinked(payload(row), row.name, debt));
  const covers = (row, extra) => {
    const ids = extra.debtIds || extra.ids || [];
    if (ids.length) return ids.map(String).includes(String(id));
    if (analysis.analysisVersion && analysis.analysisVersion === row.id) return true;
    const scope = String(extra.scope || row.name || "");
    if (/全部/.test(scope)) return true;
    if (debt.productId && scope.includes(debt.productId)) return true;
    return false;
  };
  const hitRules = parseJson(debts[0].rules_hit_json, []);
  const snapRules = snap[0] ? parseJson(snap[0].rules_json, []) : [];
  const batches = anaTasks.filter((row) => covers(row, payload(row))).map((row) => {
    const extra = payload(row);
    const current = analysis.analysisVersion === row.id;
    const rules = current
      ? (Array.isArray(analysis.hitRules) ? analysis.hitRules : hitRules).map((item) => {
        const no = item.ruleNo || item;
        return { no, hit: "命中", terms: [no] };
      })
      : [];
    return {
      id: row.id,
      no: extra.no || row.id,
      name: extra.title || row.name,
      version: extra.version || extra.ruleVersion || task.config_version || "",
      at: extra.finishedAt || extra.startedAt || extra.at || "",
      actor: extra.operator || extra.actor || "",
      suggest: current ? (debt.suggestedClass || analysis.aiClass || "") : (extra.suggest || ""),
      docs: relatedFiles.length,
      hitCount: current ? (rules.length || snapRules.filter((item) => item.result === "命中").length) : 0,
      rules,
      status: row.status
    };
  });
  const jobRow = (row, kind) => {
    const extra = payload(row);
    return {
      id: row.id,
      kind: extra.kind || kind || row.name,
      title: extra.title || row.name,
      state: row.status,
      at: extra.startedAt || extra.finishedAt || extra.at || "",
      actor: extra.actor || extra.operator || "",
      via: extra.mode || extra.via || "",
      version: extra.version || extra.ruleVersion || "",
      index: extra.index || 0,
      total: extra.total || extra.debtCount || (extra.debtIds || []).length || 0,
      logs: extra.logs || []
    };
  };
  const jobs = [
    ...extTasks.filter((row) => covers(row, payload(row))).map((row) => jobRow(row, "非财务信息提取")),
    ...anaTasks.filter((row) => covers(row, payload(row))).map((row) => jobRow(row, "五级分类分析"))
  ];
  const timeline = [];
  for (const row of logs) {
    const blob = String(row.title || "") + " " + String(row.detail || "");
    if (blob.includes(debt.debtNo) || blob.includes(debt.id) || blob.includes("分类分析")) {
      timeline.push({ at: row.at, by: row.actor, what: row.title, detail: row.detail, op: "" });
    }
  }
  for (const job of jobs) {
    timeline.push({ at: job.at, by: job.actor, what: job.kind + " · " + job.state, detail: job.id, op: "执行过程", jobId: job.id });
  }
  for (const row of relatedFiles) {
    const extraFile = payload(row);
    timeline.push({
      at: extraFile.uploadedAt || "",
      by: extraFile.uploadedBy || "",
      what: "上传 " + row.name,
      detail: extraFile.path || "",
      op: "查阅"
    });
  }
  const fieldEdits = review.fieldEdits && typeof review.fieldEdits === "object" ? review.fieldEdits : {};
  for (const [key, value] of Object.entries(fieldEdits)) {
    if (value && typeof value === "object" && value.at) {
      timeline.push({ at: value.at, by: value.by || "", what: key + " · " + (value.old || "") + " → " + (value.value || value), detail: value.reason || "", op: "" });
    }
  }
  for (const row of Array.isArray(review.decisions) ? review.decisions : []) {
    timeline.push({ at: row.at, by: row.actor, what: "认定 " + (row.tier || ""), detail: row.reason || "", op: "" });
  }
  timeline.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const extractions = snap[0] ? parseJson(snap[0].extractions_json, []) : [];
  return {
    adoptedRun: review.adoptedRun || "",
    batches,
    jobs,
    timeline,
    extractHint: Array.isArray(extractions) ? extractions.filter((item) => item && item.value != null && item.value !== "").length : 0
  };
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

export async function runAnalyses(taskId, ctx) {
  await requireTask(taskId);
  return startRun(taskId, { kind: "analyze", mode: "全部执行" }, ctx);
}

export async function listJudgments(taskId) {
  const rows = await workbenchDao.listJudgments(taskId);
  return rows.map((row) => ({ debtId: row.debt_id, reviewStatus: row.review_status, locked: !!row.locked, ...payload(row) }));
}

export async function listExtractionTasks(taskId) {
  const rows = await workbenchDao.listExtractionTasks(taskId);
  return rows.map((row) => ({ ...payload(row), id: row.id, name: row.name, status: row.status }));
}

export async function startExtraction(taskId, ctx) {
  await requireTask(taskId);
  const files = await workbenchDao.listRawFiles(taskId);
  const pending = files.filter((row) => row.parse_status !== "解析成功" && row.parse_status !== "解析中");
  if (!pending.length) throw fail(400, "没有待解析资料");
  const jobs = [];
  for (const row of pending) {
    try {
      jobs.push(await parseRawFile(row.id, ctx));
    } catch {
      continue;
    }
  }
  if (!jobs.length) throw fail(400, "待解析资料没有磁盘原件，请先重新上传");
  return { parseStatus: "解析中", count: jobs.length, jobs };
}

const RUN_KINDS = {
  extract: "非财务信息提取",
  analyze: "五级分类分析",
  oneclick: "一键分析"
};

function filePayload(row) {
  return { ...payload(row), id: row.id, name: row.name, parseStatus: row.parse_status };
}

function extraLinked(extra, name, debt) {
  const ids = Array.isArray(extra.debtIds) ? extra.debtIds.map(String) : [];
  if (ids.includes(String(debt.id))) return true;
  const blob = [name, extra.path, extra.matchedDebt, extra.matchedCustomer, extra.mdId].join(" ");
  if (debt.debtNo && blob.includes(debt.debtNo)) return true;
  if (debt.id && blob.includes(debt.id)) return true;
  if (debt.customerId && blob.includes(debt.customerId)) return true;
  if (debt.customerName && blob.includes(debt.customerName)) return true;
  const cn = String(debt.customerName || "");
  for (let i = Math.min(cn.length, 4); i >= 2; i -= 1) {
    if (blob.includes(cn.slice(0, i))) return true;
  }
  return false;
}

function fileLinked(file, debt) {
  return extraLinked(file, file.name, debt);
}

function fileKind(file) {
  return String(file.docType || (file.classify && file.classify.uploadKind) || "");
}

function isTextFile(file) {
  const kind = fileKind(file);
  return kind !== "财报";
}

function isFinFile(file) {
  const kind = fileKind(file);
  return kind === "财报" || kind === "混合";
}

function jobOut(row) {
  const extra = payload(row);
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    kind: extra.kind || "",
    title: extra.title || row.name,
    index: extra.index || 0,
    total: extra.total || 0,
    failed: extra.failed || [],
    logs: extra.logs || [],
    debtIds: extra.debtIds || [],
    note: extra.note || extra.error || "",
    startedAt: extra.startedAt || "",
    version: extra.version || ""
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFileParse(id) {
  for (let i = 0; i < 90; i += 1) {
    const rows = await workbenchDao.findRawFile(id);
    const status = rows[0] && rows[0].parse_status;
    if (status !== "解析中") return status || "";
    await sleep(2000);
  }
  return "解析中";
}

async function patchRun(kind, jobId, status, extra) {
  const json = JSON.stringify(extra);
  if (kind === "extract") await workbenchDao.updateExtractionTask(status, json, jobId);
  else await workbenchDao.updateAnalysisTask(status, json, jobId);
}

function asIdList(value) {
  if (Array.isArray(value)) return value.map(String).map((id) => id.trim()).filter(Boolean);
  return String(value || "").split(",").map((id) => id.trim()).filter(Boolean);
}

export async function runPlan(taskId, query = {}) {
  const task = await requireTask(taskId);
  const kind = String(query.kind || "extract");
  if (!RUN_KINDS[kind]) throw fail(400, "未知作业类型");
  const mode = String(query.mode || "增量执行");
  const wanted = asIdList(query.debtIds);
  const only = asIdList(query.fieldKeys);
  const [debtRows, fileRows, reports, fields, rules] = await Promise.all([
    workbenchDao.listDebtsByTask(taskId),
    workbenchDao.listRawFiles(taskId),
    reportDao.listReports(taskId),
    extractionFields(task.project_id),
    libraryDao.listRuleItems(task.project_id)
  ]);
  const files = fileRows.map(filePayload);
  let debts = debtRows.map(debtOut);
  if (wanted.length) debts = debts.filter((row) => wanted.includes(row.id));
  if (mode === "增量执行") {
    if (kind === "extract") debts = debts.filter((row) => row.profileStatus !== "已提取");
    if (kind === "analyze") debts = debts.filter((row) => !row.analysisVersion || row.profileStatus === "待核实");
    if (kind === "oneclick") debts = debts.filter((row) => row.profileStatus !== "已提取" || !row.analysisVersion);
  }
  if (mode === "仅重试失败") {
    debts = debts.filter((row) => {
      const related = files.filter((file) => fileLinked(file, row));
      return related.some((file) => file.parseStatus === "解析失败") || row.profileStatus === "提取失败";
    });
  }
  const linked = (debt) => files.filter((file) => fileLinked(file, debt));
  const usedFiles = debts.length ? files.filter((file) => debts.some((debt) => fileLinked(file, debt))) : files;
  const textFiles = usedFiles.filter(isTextFile);
  const financeFiles = usedFiles.filter(isFinFile);
  const extractFields = fields.filter((row) => !String(row.key).startsWith("financials."));
  const picked = only.length ? extractFields.filter((row) => only.includes(row.key)) : extractFields;
  const enabledRules = rules.filter((row) => row.status === "启用");
  const customers = [];
  const seen = new Set();
  for (const debt of debts) {
    if (seen.has(debt.customerId)) continue;
    seen.add(debt.customerId);
    const report = reports.find((row) => row.customer_id === debt.customerId);
    customers.push({
      id: debt.customerId,
      name: debt.customerName,
      status: report ? report.status : "暂无财报",
      version: report ? report.id : "—"
    });
  }
  const extractCount = debts.length * picked.length;
  const ruleCount = debts.length * enabledRules.length;
  const judged = debts.filter((row) => row.reviewStatus === "已完成" || row.locked).length;
  const pendingReports = customers.filter((row) => row.status === "待确认").length;
  const computed = customers.filter((row) => row.status === "已计算").length;
  const snapRows = await Promise.all(debts.map((row) => workbenchDao.findSnapshotByDebt(row.id)));
  const impacts = debts.map((debt, i) => {
    const snap = snapRows[i] && snapRows[i][0];
    const extractions = snap ? parseJson(snap.extractions_json, []) : [];
    const extracted = {};
    for (const item of extractions) {
      const key = item.key || item.field;
      if (key && item.value != null && item.value !== "") extracted[key] = item.value;
    }
    const missing = [];
    const deps = [];
    const seenKey = new Set();
    for (const rule of enabledRules) {
      const extra = payload(rule);
      const conds = Array.isArray(extra.conditions) ? extra.conditions : [];
      let miss = false;
      for (const cond of conds) {
        const key = cond.fieldKey || cond.infoItemCode;
        if (!key) continue;
        const val = displayFieldValue(key, debt, extracted);
        if (!seenKey.has(key)) {
          seenKey.add(key);
          deps.push((cond.fieldLabel || key) + " " + (fieldHasValue(val) ? String(val) : "待核实"));
        }
        if (!fieldHasValue(val)) miss = true;
      }
      if (miss) missing.push(rule.rule_no);
    }
    return {
      debtNo: debt.debtNo,
      missingRules: missing.join("、") || "—",
      deps: deps.join(" · ") || "—"
    };
  });
  let note = "";
  if (!debts.length) note = mode === "仅重试失败" ? "当前范围没有失败记录" : "没有符合条件的借据，请调整范围或执行方式";
  else if (kind === "extract" && !picked.length) note = "没有适用的非财务提取项";
  else if (kind === "extract" && !textFiles.length) note = "当前没有关联非财报资料，未取得证据的值将留空。";
  else if ((kind === "analyze" || kind === "oneclick") && !enabledRules.length) note = "未匹配到适用规则";
  const canStart = debts.length > 0 && (kind !== "extract" || picked.length > 0);
  return {
    kind,
    title: RUN_KINDS[kind],
    mode,
    configVersion: task.config_version || "",
    debts: debts.map((row) => ({
      id: row.id,
      debtNo: row.debtNo,
      customerName: row.customerName,
      assignee: row.assignee || "未分配",
      fileCount: linked(row).length,
      profileStatus: row.profileStatus,
      analysisVersion: row.analysisVersion || ""
    })),
    customers,
    files: { all: usedFiles.length, text: textFiles.length, finance: financeFiles.length },
    extractCount,
    ruleCount,
    judgedCount: judged,
    pendingReports,
    computedReports: computed,
    impacts,
    fields: picked,
    allFields: extractFields,
    note,
    canStart: !!canStart && !(kind === "extract" && !picked.length)
  };
}

export async function startRun(taskId, body, ctx) {
  const plan = await runPlan(taskId, body);
  if (!plan.canStart) throw fail(400, plan.note || "没有可执行对象");
  const kind = plan.kind;
  const jobId = uid("EX-");
  const extra = {
    kind,
    title: plan.title,
    status: "执行中",
    index: 0,
    total: plan.debts.length,
    failed: [],
    logs: [],
    debtIds: plan.debts.map((row) => row.id),
    fieldKeys: (plan.fields || []).map((row) => row.key),
    mode: plan.mode,
    version: plan.configVersion,
    startedAt: nowText(),
    actor: String((ctx && ctx.get && ctx.get("x-rwa-user")) || "审计人员")
  };
  if (kind === "extract" || kind === "oneclick") {
    for (const row of plan.debts) {
      await workbenchDao.updateDebtProfileStatus("提取中", row.id);
    }
  }
  if (kind === "extract") {
    await workbenchDao.insertExtractionTask([jobId, taskId, plan.title, "执行中", JSON.stringify(extra)]);
  } else {
    await workbenchDao.insertAnalysisTask([jobId, taskId, plan.title, "执行中", JSON.stringify(extra)]);
  }
  setImmediate(() => {
    runJob(taskId, jobId, kind, extra, ctx).catch(async (err) => {
      extra.status = "失败";
      extra.note = String(err.message || err);
      extra.logs.push({ type: "最终结果", time: nowText(), line: extra.note, key: "" });
      await patchRun(kind, jobId, "失败", extra);
    });
  });
  return { id: jobId, status: "执行中", kind, title: plan.title, parseStatus: "解析中" };
}

export async function getRun(taskId, jobId) {
  await requireTask(taskId);
  const ext = await workbenchDao.findExtractionTask(jobId);
  if (ext[0] && ext[0].task_id === taskId) return jobOut(ext[0]);
  const ana = await workbenchDao.findAnalysisTask(jobId);
  if (ana[0] && ana[0].task_id === taskId) return jobOut(ana[0]);
  throw fail(404, "作业不存在");
}

function rulePayload(row) {
  const extra = payload(row);
  return {
    ruleNo: row.rule_no,
    name: row.name,
    mode: row.mode,
    formula: row.formula,
    type: extra.type || "",
    conditions: Array.isArray(extra.conditions) ? extra.conditions : [],
    outcome: extra.outcome && typeof extra.outcome === "object" ? extra.outcome : {}
  };
}

async function analysisFacts(task, debt, files) {
  const snapRows = await workbenchDao.findSnapshotByDebt(debt.id);
  const snap0 = snapRows[0];
  const customers = debt.customerId ? await workbenchDao.findCustomer(debt.customerId) : [];
  const custPay = payload(customers[0]);
  const bureau = custPay.creditBureau && typeof custPay.creditBureau === "object" ? custPay.creditBureau : {};
  const latestFin = Array.isArray(custPay.financials) && custPay.financials[0] ? custPay.financials[0] : {};
  const accounts = (await financialDao.listAccounts(task.project_id)).filter((item) => item.status === "启用");
  const lines = await resolveFinLines(task, debt, snap0, accounts, files);
  const byCode = {};
  for (const line of lines) byCode[line.accountCode || line.code] = line;
  const current = (code) => {
    const line = byCode[code];
    return line && line.currentValue != null ? Number(line.currentValue) : null;
  };
  const extractions = snap0 ? parseJson(snap0.extractions_json, []) : [];
  const extracted = {};
  for (const item of extractions) {
    const key = item.key || item.field;
    if (key && item.value != null && item.value !== "") extracted[key] = item.value;
  }
  const assets = current("FA-007");
  const liab = current("FA-012");
  return {
    overdueDays: debt.overdueDays,
    groupName: debt.groupName,
    balanceWan: debt.balanceWan,
    guaranteeMode: debt.guaranteeMode,
    "financials.operatingCashFlow": current("FA-016") != null ? current("FA-016") : latestFin.ocf,
    "financials.netProfit": current("FA-015") != null ? current("FA-015") : latestFin.netProfit,
    "financials.totalAssets": assets != null ? assets : latestFin.totalAssets,
    "financials.totalLiab": liab != null ? liab : latestFin.totalLiab,
    "financials.debtRatio": latestFin.debtRatio,
    "creditBureau.otherBankOverdueCount": bureau.otherBankOverdueCount,
    otherBankOverdueCount: bureau.otherBankOverdueCount,
    otherBankNonPerforming: bureau.otherBankNonPerforming,
    "creditBureau.otherBankNonPerforming": bureau.otherBankNonPerforming,
    litigation: custPay.litigation || "",
    externalOpinion: custPay.litigation ? "存在" : "",
    ...extracted
  };
}

async function applyAnalysis(taskId, debt, files, owner, jobId) {
  const task = await requireTask(taskId);
  const rules = (await libraryDao.listRuleItems(task.project_id)).filter((row) => row.status === "启用");
  const facts = await analysisFacts(task, debt, files);
  const analyzed = await callAgent(forwardAnalyze, { facts, rules: rules.map(rulePayload) }, owner);
  if (analyzed.status >= 400) throw new Error((analyzed.body && analyzed.body.error) || "分类分析失败");
  const body = analyzed.body || {};
  const hits = Array.isArray(body.hits) ? body.hits : [];
  const ruleRows = Array.isArray(body.rules) ? body.rules : [];
  const snap = await workbenchDao.findSnapshotByDebt(debt.id);
  if (snap[0]) await workbenchDao.updateDebtSnapshotRules(JSON.stringify(ruleRows), debt.id);
  else await workbenchDao.upsertDebtSnapshotRules(debt.id, JSON.stringify(ruleRows));
  await workbenchDao.updateDebtAnalysis(
    String(body.suggestedClass || ""),
    String(body.suggestedStage || ""),
    JSON.stringify(hits),
    jobId || "",
    nowText(),
    debt.id
  );
  await workbenchDao.upsertClassificationAnalysis(debt.id, taskId, JSON.stringify({
    debtId: debt.id,
    debtNo: debt.debtNo,
    customerName: debt.customerName,
    bankFiveTier: debt.bankFiveTier,
    bankEclStage: debt.bankEclStage,
    aiClass: body.suggestedClass,
    aiStage: body.suggestedStage,
    suggestion: body.suggestion,
    hitRules: hits,
    analysisVersion: jobId || "",
    updatedAt: nowText()
  }));
  return body;
}

async function runJob(taskId, jobId, kind, extra, ctx) {
  const log = (type, line, key) => {
    extra.logs.push({ type, time: nowText(), line, key: key || "", no: extra.index });
  };
  const debts = extra.debtIds || [];
  extra.status = "执行中";
  for (let i = 0; i < debts.length; i += 1) {
    extra.index = i;
    await patchRun(kind, jobId, "执行中", extra);
    const debtRows = await workbenchDao.listDebtsByTask(taskId);
    const files = (await workbenchDao.listRawFiles(taskId)).map(filePayload);
    const debt = debtRows.map(debtOut).find((row) => row.id === debts[i]);
    if (!debt) {
      extra.failed.push(debts[i]);
      log("执行进度", "借据不存在", debts[i]);
      continue;
    }
    log("执行进度", "读取 " + (debt.productName || "") + " · " + debt.debtNo, debt.id);
    const related = files.filter((file) => fileLinked(file, debt));
    const text = related.filter(isTextFile);
    if (kind === "extract" || kind === "oneclick") {
      const pending = extra.mode === "全部执行"
        ? text.filter((file) => file.parseStatus !== "解析中")
        : text.filter((file) => file.parseStatus !== "解析成功" && file.parseStatus !== "解析中");
      if (!pending.length && !text.length) log("信息项输出", "当前没有关联非财报资料，未取得证据的值将留空。", debt.id);
      for (const file of pending) {
        try {
          await parseRawFile(file.id, ctx);
          const status = await waitFileParse(file.id);
          log("信息项输出", file.name + " · " + status, debt.id);
          if (status === "解析失败") extra.failed.push(debt.id);
        } catch (err) {
          extra.failed.push(debt.id);
          log("信息项输出", file.name + " · " + String(err.message || err), debt.id);
        }
      }
    }
    if (kind === "analyze" || kind === "oneclick") {
      try {
        const body = await applyAnalysis(taskId, debt, files, String((ctx && ctx.get && ctx.get("x-rwa-user")) || ""), jobId);
        log("规则输出", "命中 " + ((body.hits || []).length) + " 条，建议 " + (body.suggestedClass || "") + " / " + (body.suggestedStage || ""), debt.id);
      } catch (err) {
        extra.failed.push(debt.id);
        log("规则输出", String(err.message || err), debt.id);
      }
    }
    extra.index = i + 1;
    await patchRun(kind, jobId, "执行中", extra);
  }
  extra.status = extra.failed.length ? "部分失败" : "已完成";
  extra.note = extra.status === "已完成" ? "作业结束。分析建议不会自动替代人工判定。" : "部分借据失败，可仅重试失败。";
  log("最终结果", extra.note, "");
  await patchRun(kind, jobId, extra.status, extra);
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
