<script setup>
import { computed, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  assignTaskDebts, confirmFinancialReport, createFinancialReport, createImportBatch, exportTaskDebts, fetchImportTemplate, previewImportBatch, uploadRawFile,
  fetchAnalyses, fetchAnalysisTasks, fetchAuditTask, fetchConfigVersions, fetchDebtDetail,
  fetchDeliverables, fetchFinancialReport, fetchFinancialReports, fetchImportBatches, fetchJudgments, fetchMarkdownDocs, fetchProjectMembers,
  fetchRawFiles, fetchRunLogs, fetchTaskChanges, fetchTaskCustomers, fetchTaskDebts, fetchTaskOverview, fetchTaskScope,
  parseRawFile, recycleDebt, saveAuditTask, saveDebtReview, saveFinancialLines, saveTaskScope, startTaskRun, fetchRunPlan, fetchTaskRun, watchDebt
} from "@/api/credit";
import { TASK_INNER } from "@/utils/nav";
import DebtWorkbench from "@/view/credit/DebtWorkbench.vue";
import { currentUser } from "@/utils/auth";
import AsyncView from "@/components/AsyncView.vue";
import Drawer from "@/components/Drawer.vue";
import { askConfirm } from "@/utils/confirm";

const route = useRoute();
const router = useRouter();
const view = ref(null);
const error = ref("");
const detail = ref(null);
const query = ref("");
const reviewFilter = ref("");
const classFilter = ref("");
const kbQuery = ref("");
const debtTab = ref(0);
const docTab = ref("原始文件");
const selectedFile = ref(null);
const filePick = ref(null);
const folderPick = ref(null);
const upOpen = ref(false);
const upType = ref("自动识别");
const upQueue = ref([]);
const upBusy = ref(false);
const upLink = ref("自动匹配");
const upDup = ref("跳过同名文件");
const upGroup = ref("全部");
const upQ = ref("");
const upFocusDebt = ref("");
const planOpen = ref(false);
const planKind = ref("extract");
const planMode = ref("增量执行");
const plan = ref(null);
const planBusy = ref(false);
const planDebtIds = ref([]);
const planListOpen = ref(false);
const planFieldsOpen = ref(false);
const planFinOpen = ref(false);
const planRuleOpen = ref(false);
const pickedFields = ref([]);
const dock = ref(null);
const PLAN_TITLES = { extract: "非财务信息提取", analyze: "五级分类分析", oneclick: "一键分析" };
let runTimer = null;
const UP_KINDS = [
  ["自动识别", "交给大模型鉴别分流"],
  ["财报", "读取科目与指标"],
  ["非财报", "提取文字信息"],
  ["混合", "同时走两条路径"]
];
const scopeIds = ref([]);
const candidateVersion = ref("");
const fieldOpen = ref("");
const versionPane = ref(false);
const assignName = ref("");
const pickedDebts = ref([]);
const reportForm = ref(null);
const reportDetail = ref(null);
const reportLine = ref({ accountCode: "", currentValue: "", priorValue: "" });
const importPick = ref(null);
const importProductId = ref("");
const importPreview = ref(null);
const importMenu = ref(false);
const tplOpen = ref(false);
const wizOpen = ref(false);
const logOpen = ref(false);
const tplIds = ref([]);
const wizStep = ref(0);
const wizMode = ref("自动识别新增及更新");
const wizFileName = ref("");
const wizCsv = ref("");
const wizResult = ref(null);
const wizPick = ref(null);
const mineOnly = ref(false);
const personFilter = ref("");
const pageSize = ref(10);
const page = ref(1);
const fullBoard = ref(false);
const moreOpen = ref(false);
const viewName = ref("综合审阅视图");
let pollTimer = null;

function debtList(body) {
  return Array.isArray(body) ? body : ((body && body.debts) || []);
}

function stopPoll() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function stopRunPoll() {
  if (runTimer) {
    clearInterval(runTimer);
    runTimer = null;
  }
}

function startPoll() {
  if (pollTimer) return;
  pollTimer = setInterval(() => {
    if (view.value) view.value.reload();
  }, 3000);
}

function syncPoll(files) {
  const running = dock.value && (dock.value.status === "执行中" || dock.value.parseStatus === "解析中");
  if (running || (files || []).some((row) => row.parseStatus === "解析中")) startPoll();
  else stopPoll();
}

onUnmounted(() => {
  stopPoll();
  stopRunPoll();
});

const step = computed(() => String(route.params.step || "overview"));
const inner = computed(() => TASK_INNER[step.value] || []);
const taskId = computed(() => String(route.params.taskId || ""));

const load = async () => {
  const id = taskId.value;
  const task = await fetchAuditTask(id);
  if (step.value === "overview" || step.value === "w1" || step.value === "w9" || step.value === "w10") {
    const overview = await fetchTaskOverview(id);
    const members = task.projectId ? await fetchProjectMembers(task.projectId) : [];
    const files = await fetchRawFiles(id);
    const scope = await fetchTaskScope(id);
    const changes = await fetchTaskChanges(id);
    const logs = await fetchRunLogs(id);
    const versions = task.projectId ? await fetchConfigVersions(task.projectId) : [];
    scopeIds.value = scope.productIds.slice();
    const versionIds = versions.map((row) => row.id);
    if (!versionIds.includes(candidateVersion.value)) candidateVersion.value = matchVersionId(task.configVersion, versions);
    if (!fieldOpen.value) {
      const first = scope.catalog.find((row) => scope.productIds.includes(row.id)) || scope.catalog[0];
      if (first) fieldOpen.value = first.id;
    }
    syncPoll(files);
    return { task, overview, members, files, debts: overview.debts, scope, changes, logs, versions };
  }
  if (step.value === "w2") {
    const template = await fetchImportTemplate(id);
    if (!importProductId.value && template.products[0]) importProductId.value = template.products[0].id;
    return { task, batches: await fetchImportBatches(id), debts: debtList(await fetchTaskDebts(id)), template };
  }
  if (step.value === "w3" || step.value === "w8") {
    const files = await fetchRawFiles(id);
    syncPoll(files);
    return { task, files, docs: await fetchMarkdownDocs(id), debts: debtList(await fetchTaskDebts(id)) };
  }
  if (step.value === "w4") {
    return {
      task,
      customers: await fetchTaskCustomers(id),
      debts: debtList(await fetchTaskDebts(id)),
      reports: await fetchFinancialReports(id)
    };
  }
  if (step.value === "w5") {
    const board = await fetchTaskDebts(id, {
      productId: String(route.query.product || ""),
      bucket: String(route.query.bucket || "")
    });
    if (route.query.debt) detail.value = await fetchDebtDetail(String(route.query.debt));
    const files = await fetchRawFiles(id);
    syncPoll(files);
    return {
      task,
      files,
      debts: debtList(board),
      products: board.products || [],
      stats: board.stats || { all: 0, parse: 0, extract: 0, analyze: 0, diff: 0, done: 0 },
      total: board.total || debtList(board).length,
      totalBalanceWan: board.totalBalanceWan || 0,
      template: await fetchImportTemplate(id),
      batches: await fetchImportBatches(id),
      docs: await fetchMarkdownDocs(id)
    };
  }
  if (step.value === "w6") {
    return { task, analysisTasks: await fetchAnalysisTasks(id), analyses: await fetchAnalyses(id), judgments: await fetchJudgments(id) };
  }
  return { task, debts: debtList(await fetchTaskDebts(id)), deliverables: await fetchDeliverables(id) };
};

function go(next, extra) {
  router.push({ path: "/tasks/" + taskId.value + "/" + next, query: extra || {} });
}

function readBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const at = text.indexOf(",");
      resolve(at >= 0 ? text.slice(at + 1) : text);
    };
    reader.onerror = () => reject(new Error("无法读取文件"));
    reader.readAsDataURL(file);
  });
}

function guessDocType(name) {
  if (upType.value !== "自动识别") return upType.value;
  const hay = String(name || "");
  if (/审计报告|年度报告|年报/.test(hay)) return "混合";
  if (/财报|财务报|利润表|资产负债|现金流量|损益表/.test(hay)) return "财报";
  return "非财报";
}

function skipUpFile(file) {
  const name = String((file && file.name) || "");
  if (!name || name.startsWith(".")) return true;
  return /^(readme(\.md)?|license|changelog)$/i.test(name);
}

function fileHay(row) {
  return [row && row.path, row && row.name].filter(Boolean).join(" ");
}

function openUpload(debtId) {
  upOpen.value = true;
  upType.value = "自动识别";
  upQueue.value = [];
  upBusy.value = false;
  upLink.value = "自动匹配";
  upDup.value = "跳过同名文件";
  upGroup.value = "全部";
  upQ.value = "";
  upFocusDebt.value = debtId || "";
}

function setUpType(kind) {
  upType.value = kind;
  upQueue.value = upQueue.value.map((row) => (row.manual ? row : { ...row, docType: guessDocType(fileHay(row)) }));
}

function matchDebtsForName(row, debts) {
  const list = debts || [];
  const hay = typeof row === "string" ? row : fileHay(row);
  const exact = list.filter((item) => {
    return (item.debtNo && hay.includes(item.debtNo))
      || (item.contractNo && hay.includes(item.contractNo))
      || (item.customerName && hay.includes(item.customerName));
  });
  if (exact.length) return exact;
  const scored = list.map((item) => {
    const cn = String(item.customerName || "");
    let n = 0;
    for (let i = Math.min(cn.length, hay.length); i >= 2; i -= 1) {
      if (hay.includes(cn.slice(0, i))) { n = i; break; }
    }
    return { item, n };
  }).filter((hit) => hit.n >= 2).sort((a, b) => b.n - a.n);
  if (scored.length) {
    const best = scored[0].n;
    return scored.filter((hit) => hit.n === best).map((hit) => hit.item);
  }
  if (upLink.value === "关联全部所选" && pickedDebts.value.length) {
    return list.filter((item) => pickedDebts.value.includes(item.id));
  }
  if (upFocusDebt.value) return list.filter((item) => item.id === upFocusDebt.value);
  return [];
}

function addUpFiles(list) {
  const files = [...(list || [])].filter((file) => file && !skipUpFile(file));
  if (!files.length) return;
  const extra = files.map((file) => {
    const path = file.webkitRelativePath || file.name;
    return {
      file,
      name: file.name,
      path,
      docType: guessDocType(path),
      manual: false,
      debtId: ""
    };
  });
  upQueue.value = upQueue.value.concat(extra);
}

function onUpFiles(event) {
  addUpFiles(event.target && event.target.files);
  if (event.target) event.target.value = "";
}

function removeUpFile(index) {
  upQueue.value = upQueue.value.filter((_, i) => i !== index);
}

function setRowType(index, value) {
  upQueue.value = upQueue.value.map((row, i) => (i === index ? { ...row, docType: value, manual: true } : row));
}

function setRowDebt(index, value) {
  upQueue.value = upQueue.value.map((row, i) => (i === index ? { ...row, debtId: value } : row));
}

function shownUpQueue(debts) {
  const q = (upQ.value || "").trim();
  return upQueue.value.map((row, i) => ({ row, i })).filter(({ row }) => {
    if (q && !row.name.includes(q)) return false;
    if (!upGroup.value || upGroup.value === "全部") return true;
    if (upGroup.value === "待关联") return row.debtId === "none" || (!row.debtId && !matchDebtsForName(row, debts || []).length);
    if (upGroup.value === "同名") return upQueue.value.filter((item) => item.name === row.name).length > 1;
    return row.docType === upGroup.value;
  });
}

function closeUpload() {
  if (upBusy.value) return;
  upOpen.value = false;
  upQueue.value = [];
}

async function confirmUpload(data) {
  if (!upQueue.value.length || upBusy.value) return;
  error.value = "";
  upBusy.value = true;
  const debts = (data && data.debts) || [];
  const existing = ((data && data.files) || []).map((row) => row.name);
  const actor = (currentUser() && currentUser().name) || "审计人员";
  let skipped = 0;
  const createdIds = [];
  const failed = [];
  try {
    for (const row of upQueue.value) {
      const dup = existing.includes(row.name) || upQueue.value.filter((item) => item.name === row.name).indexOf(row) > 0;
      if (dup && upDup.value === "跳过同名文件") {
        skipped += 1;
        continue;
      }
      const matched = row.debtId === "none"
        ? []
        : row.debtId
          ? debts.filter((item) => item.id === row.debtId)
          : matchDebtsForName(row, debts);
      try {
        const created = await uploadRawFile(taskId.value, {
          name: row.name,
          contentBase64: await readBase64(row.file),
          format: (row.name.split(".").pop() || "").toUpperCase(),
          debtIds: matched.map((item) => item.id),
          docType: upType.value === "自动识别" && !row.manual ? "待鉴别" : row.docType,
          actor
        });
        existing.push(row.name);
        if (created && created.id) createdIds.push(created.id);
      } catch (err) {
        failed.push(row.name + " · " + (err.message || "上传失败"));
      }
    }
    for (const id of createdIds) {
      try {
        await parseRawFile(id);
      } catch {
        continue;
      }
    }
    upOpen.value = false;
    upQueue.value = [];
    if (view.value) await view.value.reload();
    if (route.query.debt) {
      try { detail.value = await fetchDebtDetail(String(route.query.debt)); } catch { /* keep */ }
    }
    startPoll();
    if (skipped) error.value = "已跳过 " + skipped + " 份同名文件。";
    if (failed.length) error.value = (error.value ? error.value + " " : "") + failed[0] + (failed.length > 1 ? " 等 " + failed.length + " 份失败" : "");
  } catch (err) {
    error.value = err.message;
  } finally {
    upBusy.value = false;
  }
}

async function parseFile(id) {
  const ok = await askConfirm("确认调用大模型解析该文件？将抽出审计信息项并保存 Markdown。", { title: "解析资料", confirmText: "确认解析" });
  if (!ok) return;
  await run(() => parseRawFile(id));
  startPoll();
}

async function loadPlan() {
  const params = { kind: planKind.value, mode: planMode.value };
  if (planDebtIds.value.length) params.debtIds = planDebtIds.value.join(",");
  if (pickedFields.value.length) params.fieldKeys = pickedFields.value.join(",");
  plan.value = await fetchRunPlan(taskId.value, params);
  if (!pickedFields.value.length && plan.value.allFields) {
    pickedFields.value = plan.value.allFields.map((row) => row.key);
  }
}

async function openPlan(kind, debtId) {
  planKind.value = kind || "extract";
  planMode.value = "增量执行";
  planListOpen.value = false;
  planFieldsOpen.value = false;
  planFinOpen.value = false;
  planRuleOpen.value = false;
  pickedFields.value = [];
  planDebtIds.value = debtId ? [debtId] : pickedDebts.value.slice();
  planOpen.value = true;
  planBusy.value = true;
  error.value = "";
  try {
    await loadPlan();
  } catch (err) {
    error.value = err.message;
    planOpen.value = false;
  } finally {
    planBusy.value = false;
  }
}

async function setPlanMode(mode) {
  planMode.value = mode;
  planBusy.value = true;
  try {
    await loadPlan();
  } catch (err) {
    error.value = err.message;
  } finally {
    planBusy.value = false;
  }
}

async function togglePlanField(key) {
  if (pickedFields.value.includes(key)) pickedFields.value = pickedFields.value.filter((item) => item !== key);
  else pickedFields.value = [...pickedFields.value, key];
  planBusy.value = true;
  try {
    await loadPlan();
  } catch (err) {
    error.value = err.message;
  } finally {
    planBusy.value = false;
  }
}

function startRunPoll(jobId) {
  stopRunPoll();
  runTimer = setInterval(async () => {
    try {
      const job = await fetchTaskRun(taskId.value, jobId);
      dock.value = job;
      if (job.status !== "执行中") {
        stopRunPoll();
        if (view.value) await view.value.reload();
      }
    } catch (err) {
      stopRunPoll();
      error.value = err.message;
    }
  }, 2000);
}

async function confirmPlan() {
  if (!plan.value || !plan.value.canStart) return;
  planBusy.value = true;
  error.value = "";
  try {
    const job = await startTaskRun(taskId.value, {
      kind: planKind.value,
      mode: planMode.value,
      debtIds: planDebtIds.value,
      fieldKeys: pickedFields.value
    });
    planOpen.value = false;
    dock.value = job;
    startPoll();
    startRunPoll(job.id);
  } catch (err) {
    error.value = err.message;
  } finally {
    planBusy.value = false;
  }
}

function templateProducts(data) {
  return (data && data.template && data.template.products) || [];
}

function currentImportProduct(data) {
  const products = templateProducts(data);
  return products.find((row) => row.id === importProductId.value) || products[0] || null;
}

function xmlEscape(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sheetName(name) {
  return String(name || "清单").replace(/[:\\/?*\[\]]/g, "").slice(0, 31) || "清单";
}

function headerLabel(col) {
  return col.name + (col.requiredRule === "必填" ? "*" : "");
}

function colWidth(header) {
  const units = [...String(header)].reduce((n, ch) => n + (ch.charCodeAt(0) > 127 ? 2.4 : 1.2), 2);
  return Math.max(140, Math.min(320, Math.round(units * 10)));
}

function csvForProduct(product) {
  const header = product.columns.map(headerLabel);
  return "\ufeff" + header.map((cell) => '"' + cell.replaceAll('"', '""') + '"').join(",") + "\r\n";
}

function xlsForProducts(products) {
  const sheets = products.map((product) => {
    const headers = product.columns.map(headerLabel);
    const cols = headers.map((item) => '<Column ss:AutoFitWidth="0" ss:Width="' + colWidth(item) + '"/>').join("");
    const cells = headers.map((item) => '<Cell><Data ss:Type="String">' + xmlEscape(item) + "</Data></Cell>").join("");
    return '<Worksheet ss:Name="' + xmlEscape(sheetName(product.name)) + '"><Table>' + cols + "<Row>" + cells + "</Row></Table></Worksheet>";
  }).join("");
  return '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n'
    + '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">'
    + sheets
    + "</Workbook>";
}

function saveFile(name, body, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.download = name;
  a.click();
}

function saveCsv(name, csv) {
  saveFile(name, csv, "text/csv;charset=utf-8");
}

function downloadOne(product) {
  if (!product || !product.columns.length) {
    error.value = "该产品没有启用的 Excel 清单字段。请先在公共配置库配置产品审计字段。";
    return;
  }
  saveFile(product.name + "-借据清单.xls", xlsForProducts([product]), "application/vnd.ms-excel");
}

function downloadImportTemplate(data) {
  downloadOne(currentImportProduct(data));
}

function openTpl(data) {
  importMenu.value = false;
  tplIds.value = templateProducts(data).map((row) => row.id);
  tplOpen.value = true;
}

function openWiz() {
  importMenu.value = false;
  wizStep.value = 0;
  wizFileName.value = "";
  wizCsv.value = "";
  importPreview.value = null;
  wizResult.value = null;
  wizOpen.value = true;
}

function openLog() {
  importMenu.value = false;
  logOpen.value = true;
}

function tplOn(id) {
  return tplIds.value.includes(id);
}

function setTpl(id, on) {
  if (on) {
    if (!tplIds.value.includes(id)) tplIds.value = tplIds.value.concat(id);
  } else {
    tplIds.value = tplIds.value.filter((item) => item !== id);
  }
}

function downloadSelected(data) {
  const list = templateProducts(data).filter((row) => tplIds.value.includes(row.id));
  if (!list.length) {
    error.value = "请先勾选产品";
    return;
  }
  if (list.some((row) => !row.columns.length)) {
    error.value = "所选产品中有尚未配置 Excel 清单字段的项。";
    return;
  }
  saveFile("借据清单模板.xls", xlsForProducts(list), "application/vnd.ms-excel");
}

function xmlLocal(el, name) {
  return [...el.getElementsByTagName("*")].filter((node) => node.localName === name);
}

function spreadsheetToCsv(xml) {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const sheet = xmlLocal(doc, "Worksheet")[0];
  if (!sheet) return "";
  return xmlLocal(sheet, "Row").map((row) => xmlLocal(row, "Cell").map((cell) => {
    const data = xmlLocal(cell, "Data")[0];
    const text = data ? String(data.textContent || "") : "";
    return '"' + text.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
}

async function fileToCsv(file) {
  const text = await file.text();
  if (/urn:schemas-microsoft-com:office:spreadsheet|<Workbook[\s>]/.test(text)) return spreadsheetToCsv(text);
  return text;
}

function matchImportProduct(csv, products) {
  const line = String(csv || "").replace(/^\uFEFF/, "").split(/\r?\n/)[0] || "";
  const headers = line.split(",").map((cell) => cell.trim().replace(/\*+$/, "").replace(/^"|"$/g, ""));
  let best = null;
  let score = -1;
  for (const product of products) {
    const names = product.columns.map((col) => col.name);
    const hit = names.filter((name) => headers.includes(name)).length;
    if (hit > score) {
      score = hit;
      best = product;
    }
  }
  return score > 0 ? best : products[0] || null;
}

async function onImportFile(event, data) {
  const file = event.target && event.target.files && event.target.files[0];
  if (event.target) event.target.value = "";
  if (!file) return;
  error.value = "";
  importPreview.value = null;
  const product = currentImportProduct(data);
  if (!product) {
    error.value = "请选择信贷产品";
    return;
  }
  try {
    importPreview.value = await previewImportBatch(taskId.value, {
      productId: product.id,
      csv: await fileToCsv(file),
      name: file.name,
      mode: wizMode.value
    });
  } catch (err) {
    error.value = err.message;
  }
}

const WIZ_HINT = {
  "自动识别新增及更新": "新增借据并更新已有数据，保留人工修订。",
  "补充空值": "仅补充已有借据的空值。",
  "追加新借据": "遇到重复编号时提示错误。"
};

async function onWizFile(event, data) {
  const file = event.target && event.target.files && event.target.files[0];
  if (event.target) event.target.value = "";
  if (!file) return;
  error.value = "";
  if (!/\.(csv|txt|xls)$/i.test(file.name)) {
    error.value = "请使用下载的 Excel 模板上传，或另存为 CSV。";
    return;
  }
  wizFileName.value = file.name;
  wizCsv.value = await fileToCsv(file);
  await runWizPreview(data);
}

async function runWizPreview(data) {
  error.value = "";
  if (!wizCsv.value) {
    error.value = "请先选择文件";
    return;
  }
  const product = matchImportProduct(wizCsv.value, templateProducts(data));
  if (!product) {
    error.value = "请选择信贷产品";
    return;
  }
  try {
    importPreview.value = await previewImportBatch(taskId.value, {
      productId: product.id,
      csv: wizCsv.value,
      name: wizFileName.value,
      mode: wizMode.value
    });
    wizStep.value = 1;
  } catch (err) {
    error.value = err.message;
  }
}

function downloadErrorCsv() {
  const errors = (importPreview.value && importPreview.value.errors) || [];
  const csv = "\ufeff行号,工作表,借据编号,错误\r\n" + errors.map((row) => {
    const cells = [row.line, row.sheet || "", row.debtNo || "", (row.messages || []).join("；")];
    return cells.map((cell) => '"' + String(cell).replaceAll('"', '""') + '"').join(",");
  }).join("\r\n");
  saveCsv("导入校验错误.csv", csv);
}

async function confirmWiz() {
  if (!importPreview.value || !importPreview.value.passed.length) {
    error.value = "请先上传通过校验的清单。";
    return;
  }
  await run(() => createImportBatch(taskId.value, {
    productId: importPreview.value.productId,
    csv: wizCsv.value,
    rows: importPreview.value.passed,
    name: wizFileName.value || importPreview.value.productName + "清单导入",
    mode: wizMode.value
  }).then((res) => {
    wizResult.value = res;
    wizStep.value = 3;
  }));
}

async function addBatch() {
  if (!importPreview.value || !importPreview.value.passed.length) {
    error.value = "请先上传通过校验的清单。";
    return;
  }
  const ok = await askConfirm("确认写入通过校验的记录？变动借据需重新审阅。", { title: "确认导入", confirmText: "确认导入" });
  if (!ok) return;
  await run(() => createImportBatch(taskId.value, {
    productId: importPreview.value.productId,
    rows: importPreview.value.passed,
    name: importPreview.value.productName + "清单导入",
    mode: wizMode.value
  }));
  importPreview.value = null;
}

async function runAnalysesConfirm() {
  await openPlan("analyze");
}

async function finishTask(data) {
  const left = (data.debts || []).filter((row) => row.reviewStatus !== "已完成" && !row.locked);
  if (left.length) {
    error.value = "仍有未完成审阅借据，不能完成任务。";
    return;
  }
  const ok = await askConfirm("确认完成并锁定当前任务？", { title: "完成任务", confirmText: "确认完成" });
  if (!ok) return;
  await run(() => saveAuditTask(taskId.value, { ...data.task, status: "已完成" }));
}

async function run(fn) {
  error.value = "";
  try {
    await fn();
    if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}

async function openDebt(row, tab) {
  error.value = "";
  debtTab.value = tab || 0;
  try {
    detail.value = await fetchDebtDetail(row.id);
    router.replace({ path: "/tasks/" + taskId.value + "/w5", query: { debt: row.id } });
  } catch (err) {
    error.value = err.message;
  }
}

function closeDebt() {
  detail.value = null;
  router.replace({ path: "/tasks/" + taskId.value + "/w5" });
}

async function submitReview(locked) {
  if (!detail.value) return;
  const ok = await askConfirm(locked ? "确认完成认定并锁定本笔借据？" : "确认提交待复核？", {
    title: "审计结论", confirmText: locked ? "确认锁定" : "确认提交"
  });
  if (!ok) return;
  await run(() => saveDebtReview(detail.value.debt.id, {
    reviewStatus: locked ? "已完成" : "待复核",
    locked,
    auditorClass: detail.value.debt.suggestedClass,
    auditorStage: detail.value.debt.suggestedStage,
    conclusionType: detail.value.debt.conclusionType,
    conclusionBasis: detail.value.debt.conclusionBasis
  }));
  detail.value = await fetchDebtDetail(detail.value.debt.id);
}

function doneCount(debts) {
  return (debts || []).filter((row) => row.reviewStatus === "已完成" || row.locked).length;
}

async function persistScope() {
  await run(() => saveTaskScope(taskId.value, { productIds: scopeIds.value }));
}

function parsedCount(files) {
  return (files || []).filter((row) => row.parseStatus === "解析成功").length;
}

function matchVersionId(taskVersion, versions) {
  const list = versions || [];
  const exact = list.find((row) => row.id === taskVersion || row.version === taskVersion);
  if (exact) return exact.id;
  const norm = String(taskVersion || "").replace(/\./g, "-");
  const byId = list.find((row) => row.id === norm || String(row.id || "").replace(/\./g, "-") === norm);
  if (byId) return byId.id;
  const tail = String(taskVersion || "").split(/[-.]/).filter((part) => /^V/i.test(part)).pop();
  const byVer = list.find((row) => row.version === tail);
  return byVer ? byVer.id : (taskVersion || "");
}

function pickedVersion(data) {
  return (data.versions || []).find((row) => row.id === candidateVersion.value || row.version === candidateVersion.value) || null;
}

function versionLabel(row) {
  const id = row.id || "";
  const ver = row.version || "";
  const base = id && ver && id !== ver ? id : (ver || id);
  return base + (row.status === "当前生效版本" ? " · 最新正式版" : "");
}

function allScoped(data) {
  const catalog = (data.scope && data.scope.catalog) || [];
  return catalog.length > 0 && catalog.every((row) => scopeIds.value.includes(row.id));
}

function toggleAllScope(data, on) {
  scopeIds.value = on ? ((data.scope && data.scope.catalog) || []).map((row) => row.id) : [];
}

async function confirmScope(data) {
  if ((data.debts || []).length) {
    const ok = await askConfirm("确认范围后进入清单导入。已有资料和以前的分析批次仍保留作比较。", { title: "确认范围", confirmText: "确认并进入导入" });
    if (!ok) return;
  }
  error.value = "";
  try {
    await saveTaskScope(taskId.value, { productIds: scopeIds.value });
    go("w2");
  } catch (err) {
    error.value = err.message;
  }
}

async function persistAssign() {
  if (!assignName.value || !pickedDebts.value.length) {
    error.value = "请选择借据并填写审阅人。";
    return;
  }
  await run(() => assignTaskDebts(taskId.value, { assignee: assignName.value, debtIds: pickedDebts.value }));
  pickedDebts.value = [];
}

async function toggleWatch(debt) {
  const row = await watchDebt(debt.id, !debt.watched);
  if (detail.value) detail.value = { ...detail.value, debt: { ...detail.value.debt, ...row } };
  if (view.value) await view.value.reload();
}

async function toggleRecycle(debt) {
  const row = await recycleDebt(debt.id, !debt.recycled);
  if (detail.value) detail.value = { ...detail.value, debt: { ...detail.value.debt, ...row } };
  if (view.value) await view.value.reload();
}

async function downloadDebts() {
  const rows = await exportTaskDebts(taskId.value);
  const blob = new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "借据清单.json";
  a.click();
}

async function addReport() {
  const body = reportForm.value;
  if (!body || !body.customerId || !body.reportDate) {
    error.value = "客户和报表日期必填。";
    return;
  }
  const ok = await askConfirm("确认创建客户财报？", { title: "客户财报", confirmText: "确认创建" });
  if (!ok) return;
  await run(() => createFinancialReport(taskId.value, body));
  reportForm.value = null;
}

async function openReport(id) {
  error.value = "";
  try {
    reportDetail.value = await fetchFinancialReport(id);
  } catch (err) {
    error.value = err.message;
  }
}

async function addReportLine() {
  if (!reportDetail.value) return;
  const line = reportLine.value;
  if (!line.accountCode) {
    error.value = "科目编码必填。";
    return;
  }
  const lines = (reportDetail.value.lines || []).concat([{
    accountCode: line.accountCode,
    currentValue: line.currentValue === "" ? null : Number(line.currentValue),
    priorValue: line.priorValue === "" ? null : Number(line.priorValue)
  }]);
  reportDetail.value = await saveFinancialLines(reportDetail.value.report.id, { lines });
  reportLine.value = { accountCode: "", currentValue: "", priorValue: "" };
}

async function confirmReport() {
  if (!reportDetail.value) return;
  const ok = await askConfirm("确认报表？确认后进入待计算，指标由智能体计算。", { title: "确认财报", confirmText: "确认" });
  if (!ok) return;
  await run(() => confirmFinancialReport(reportDetail.value.report.id));
  reportDetail.value = await fetchFinancialReport(reportDetail.value.report.id);
}

function relatedFiles(files, debt) {
  return (files || []).filter((file) => String(file.path || file.name || "").includes(debt.customerName.slice(0, 2)) || String(file.mdId || "") );
}

function kbHits(docs) {
  const q = kbQuery.value.trim();
  if (!q) return [];
  return (docs || []).filter((row) => String(row.fileName + " " + (row.body || "")).includes(q)).slice(0, 20);
}

function boardQuery(patch) {
  const next = { ...route.query, ...patch };
  if (!next.product) delete next.product;
  if (!next.bucket || next.bucket === "all") delete next.bucket;
  page.value = 1;
  router.replace({ path: route.path, query: next });
}

function wanText(value) {
  return Number(value || 0).toLocaleString("zh-CN");
}

function statusClass(row) {
  if (row.reviewStatus === "已完成" || row.locked) return "pill61 done61";
  if (row.reviewStatus === "审阅中" || row.reviewStatus === "待复核") return "pill61 doing61";
  return "pill61";
}

function extractClass(text) {
  const value = String(text || "待提取");
  if (value === "已提取" || value === "已确认" || value === "文件提取") return "pill61 done61";
  if (value === "提取中" || value === "解析中") return "pill61 doing61";
  if (value === "提取失败" || value === "解析失败") return "pill61 fail61";
  if (value === "待核实") return "pill61 hit61";
  return "pill61";
}

function parseClass(text) {
  const value = String(text || "待解析");
  if (value === "解析成功" || value === "已发布") return "pill61 done61";
  if (value === "解析中" || value === "提取中") return "pill61 doing61";
  if (value === "解析失败") return "pill61 fail61";
  return "pill61";
}

function listedDebts(data) {
  const name = (currentUser() && currentUser().name) || "";
  return (data.debts || []).filter((item) => {
    if (mineOnly.value && name && item.assignee !== name) return false;
    if (personFilter.value && item.assignee !== personFilter.value) return false;
    if (query.value && ![item.debtNo, item.customerName, item.assignee, item.contractNo].join(" ").includes(query.value)) return false;
    if (reviewFilter.value && item.reviewStatus !== reviewFilter.value) return false;
    if (classFilter.value && item.bankFiveTier !== classFilter.value) return false;
    return true;
  });
}

function pagedDebts(data) {
  const rows = listedDebts(data);
  const max = Math.max(1, Math.ceil(rows.length / pageSize.value));
  if (page.value > max) page.value = max;
  const start = (page.value - 1) * pageSize.value;
  return rows.slice(start, start + pageSize.value);
}

function pageCount(data) {
  return Math.max(1, Math.ceil(listedDebts(data).length / pageSize.value));
}

function resetBoard() {
  query.value = "";
  reviewFilter.value = "";
  classFilter.value = "";
  personFilter.value = "";
  mineOnly.value = false;
  page.value = 1;
  boardQuery({ bucket: "all" });
}

function pickDebt(id, on) {
  if (on) {
    if (!pickedDebts.value.includes(id)) pickedDebts.value = pickedDebts.value.concat(id);
  } else {
    pickedDebts.value = pickedDebts.value.filter((item) => item !== id);
  }
}

function pickPage(data, on) {
  const ids = pagedDebts(data).map((row) => row.id);
  if (on) pickedDebts.value = [...new Set(pickedDebts.value.concat(ids))];
  else pickedDebts.value = pickedDebts.value.filter((id) => !ids.includes(id));
}

watch(() => [route.params.taskId, route.params.step, route.query.debt, route.query.product, route.query.bucket].join("|"), () => {
  if (!route.query.debt) detail.value = null;
  selectedFile.value = null;
  if (view.value) view.value.reload();
});
</script>

<template>
  <AsyncView ref="view" :load="load">
    <template #default="{ data }">
      <p v-if="error" class="notice danger">{{ error }}</p>
      <div class="hs-stack">
        <div v-if="inner.length && !(step === 'w5' && detail)" class="hs-tabs">
          <button v-for="item in inner" :key="item.id" type="button" :class="{ on: step === item.id }" @click="go(item.id)">{{ item.label }}</button>
        </div>

        <template v-if="step === 'overview'">
          <div class="hs-page-h">
            <div>
              <h1>{{ data.task.name }}</h1>
              <p class="hs-muted">基准日 {{ data.task.benchmarkDate }} · PIC {{ data.task.lead }} · MIC {{ data.task.mic || '未记录' }} · 配置 {{ data.task.configVersion }}</p>
            </div>
            <button type="button" class="hs-btn navy" @click="go('w5')">进入借据审阅</button>
          </div>
          <div class="v75-cards">
            <button type="button" class="v75-card" @click="go('w5')"><span>审阅完成</span><b>{{ doneCount(data.debts) }} / {{ data.debts.length }}</b></button>
            <button type="button" class="v75-card" @click="go('w4')"><span>客户</span><b>{{ new Set(data.debts.map((row) => row.customerId)).size }} 户</b></button>
            <button type="button" class="v75-card" @click="go('w3')"><span>资料</span><b>{{ data.files.length }} 份</b></button>
            <button type="button" class="v75-card" @click="go('w6')"><span>已分析借据</span><b>{{ data.debts.filter((row) => row.analysisVersion).length }}</b></button>
            <button type="button" class="v75-card" @click="go('w7')"><span>认定差异</span><b>{{ data.debts.filter((row) => row.bankFiveTier !== row.suggestedClass).length }}</b></button>
          </div>
          <div class="v75-row">
            <button type="button" class="v75-btn" @click="go('w2')">追加清单</button>
            <button type="button" class="v75-btn" @click="openUpload()">上传资料</button>
            <button type="button" class="v75-btn" @click="go('w8')">知识库查询</button>
          </div>
          <div class="v75-split">
            <div class="v75-box">
              <div class="v75-head"><h3>待处理事项</h3></div>
              <p class="v75-muted">未完成审阅 {{ data.debts.filter((row) => row.reviewStatus !== '已完成').length }} · 待复核 {{ data.debts.filter((row) => row.reviewStatus === '待复核').length }}</p>
              <button type="button" class="v75-btn" @click="go('w5')">继续借据审阅</button>
            </div>
            <div class="v75-box">
              <div class="v75-head"><h3>团队与分工</h3><button type="button" class="v75-btn" @click="go('w9')">管理人员</button></div>
              <table class="v75-table">
                <thead><tr><th>成员</th><th>角色</th></tr></thead>
                <tbody>
                  <tr v-if="!data.members.length"><td colspan="2" class="v75-muted">暂无成员。</td></tr>
                  <tr v-for="row in data.members" :key="row.id"><td>{{ row.name }}</td><td>{{ row.role }}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </template>

        <template v-else-if="step === 'w1'">
          <div class="v75-meta">
            <span>基准日 {{ data.task.benchmarkDate }}　PIC {{ data.task.lead }}　MIC {{ data.task.mic || '未指定' }}　团队 {{ data.members.length }} 人</span>
            <span class="v75-badge">{{ data.task.configVersion }}</span>
          </div>
          <div class="v75-cards">
            <button type="button" class="v75-card" @click="go('w5')"><span>审阅完成</span><b>{{ doneCount(data.debts) }} / {{ data.debts.length }}</b></button>
            <button type="button" class="v75-card" @click="go('w4')"><span>客户</span><b>{{ new Set(data.debts.map((row) => row.customerId)).size }} 户</b></button>
            <button type="button" class="v75-card" @click="go('w3')"><span>资料 / 有正文</span><b>{{ parsedCount(data.files) }} / {{ data.files.length }}</b></button>
            <button type="button" class="v75-card" @click="go('w6')"><span>已分析借据</span><b>{{ data.debts.filter((row) => row.analysisVersion).length }}</b></button>
            <button type="button" class="v75-card" @click="go('w7')"><span>认定差异</span><b>{{ data.debts.filter((row) => row.bankFiveTier !== row.suggestedClass).length }}</b></button>
          </div>
          <div class="v75-box">
            <div class="v75-head">
              <h2>确认配置版本</h2>
              <button type="button" class="hs-link" @click="go('w9')">任务团队与变更记录</button>
            </div>
            <div class="v75-row">
              <select v-model="candidateVersion">
                <option v-for="row in data.versions" :key="row.id" :value="row.id">{{ versionLabel(row) }}</option>
              </select>
              <button type="button" class="hs-link" @click="versionPane = true">查看版本详情</button>
            </div>
            <p class="v75-compare">当前 {{ data.task.configVersion }} → {{ (pickedVersion(data) && (pickedVersion(data).id || pickedVersion(data).version)) || candidateVersion || data.scope.projectConfigVersion || '—' }}　规则 {{ data.task.ruleVersion }} → {{ (pickedVersion(data) && pickedVersion(data).ruleVersion) || data.task.ruleVersion }}　信息项 {{ data.scope.snapshotHasFieldDetail ? ((data.scope.catalog || []).reduce((n, row) => n + (row.refCount || 0), 0) + ' 项') : '未留存' }}</p>
            <p v-if="!data.scope.snapshotHasFieldDetail" class="notice warn">任务快照未留存当时产品字段明细，以下按当前公共配置库核对引用。不能把当前库当成历史真实明细。</p>
            <p class="v75-muted">任务沿用创建时锁定的配置。项目发布新版本后，已有任务保留原版本。只查看详情不改变任务。</p>
          </div>
          <div class="v75-box">
            <div class="v75-head">
              <h3>选择本次审计产品 · {{ scopeIds.length }}</h3>
              <button type="button" class="hs-link" @click="toggleAllScope(data, !allScoped(data))">{{ allScoped(data) ? '取消全选' : '全选' }}</button>
            </div>
            <p v-if="!data.scope.catalog.length" class="v75-muted">项目尚无产品。请先在信贷产品配置中维护。</p>
            <table v-else class="v75-table v75-prod">
              <thead>
                <tr>
                  <th>信贷产品</th>
                  <th>引用项</th>
                  <th>Excel 输入</th>
                  <th>其他来源</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in data.scope.catalog" :key="row.id">
                  <td>
                    <label class="v75-check">
                      <input type="checkbox" :value="row.id" v-model="scopeIds">
                      {{ row.name }}
                    </label>
                  </td>
                  <td>{{ row.refCount }}</td>
                  <td>{{ row.excelCount }}</td>
                  <td>
                    <details :open="fieldOpen === row.id">
                      <summary>查看字段</summary>
                      <p v-if="!(row.fields || []).length" class="v75-muted">该产品尚未引用审计信息项。</p>
                      <p v-else class="v75-field-line">{{ row.fields.map((item) => item.name + ' · ' + item.source).join('；') }}</p>
                    </details>
                  </td>
                </tr>
              </tbody>
            </table>
            <div class="v75-foot">
              <button type="button" class="v75-btn navy" @click="confirmScope(data)">确认范围并进入清单导入</button>
            </div>
          </div>
          <Drawer :open="versionPane" title="查看版本详情" center @close="versionPane = false">
            <p class="hs-muted">只查看详情不改变任务。不能用今天的配置补作历史证据。</p>
            <p v-if="!pickedVersion(data)" class="hs-empty">未找到所选版本记录。</p>
            <template v-else>
              <p><b>{{ pickedVersion(data).id || pickedVersion(data).version }}</b>　{{ pickedVersion(data).status }}</p>
              <p>发布说明　{{ pickedVersion(data).note || '—' }}</p>
              <p class="hs-muted">发布时间　{{ pickedVersion(data).publishedAt || '—' }}</p>
            </template>
          </Drawer>
        </template>

        <template v-else-if="step === 'w2'">
          <div class="hs-card">
            <div class="hs-card-h">
              <h2>审计清单导入</h2>
              <div class="hs-actions">
                <button type="button" class="hs-btn" @click="downloadImportTemplate(data)">下载导入模板</button>
                <input ref="importPick" type="file" accept=".csv,.xls,text/csv,application/vnd.ms-excel" style="display:none" @change="onImportFile($event, data)">
                <button type="button" class="hs-btn navy" @click="importPick && importPick.click()">导入借据清单</button>
              </div>
            </div>
            <div class="hs-filters pad">
              <select v-model="importProductId">
                <option v-for="row in data.template.products" :key="row.id" :value="row.id">{{ row.name }} · {{ row.columns.length }} 列</option>
              </select>
              <span class="hs-muted">列来自公共配置库中该产品已启用、获取方式为 Excel 清单映射的审计字段。AI 解析字段不进本模板。</span>
            </div>
            <p v-if="!data.template.products.length" class="hs-empty">任务尚未确认产品范围。请先到审计准备勾选产品。</p>
            <table v-else class="hs-table dense">
              <thead><tr><th>字段</th><th>编码</th><th>类型</th><th>要求</th></tr></thead>
              <tbody>
                <tr v-if="!(currentImportProduct(data) && currentImportProduct(data).columns.length)"><td colspan="4" class="hs-muted">该产品没有启用的 Excel 清单字段。</td></tr>
                <tr v-for="col in (currentImportProduct(data) && currentImportProduct(data).columns) || []" :key="col.key">
                  <td>{{ col.name }}</td><td class="mono">{{ col.key }}</td><td>{{ col.dataType }}</td><td>{{ col.requiredRule }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-if="importPreview" class="hs-card">
            <div class="hs-card-h">
              <h3>校验结果 · 通过 {{ importPreview.passed.length }} / {{ importPreview.rowCount }}</h3>
              <button type="button" class="hs-btn navy" :disabled="!importPreview.passed.length" @click="addBatch">确认导入通过行</button>
            </div>
            <p v-if="importPreview.errors.length" class="notice danger">{{ importPreview.errors.map((row) => '第' + row.line + '行 ' + (row.debtNo || '') + ' ' + row.messages.join('、')).join('；') }}</p>
            <table class="hs-table dense">
              <thead><tr><th>借据</th><th>客户</th><th>余额</th></tr></thead>
              <tbody>
                <tr v-for="row in importPreview.passed" :key="row.debtNo"><td>{{ row.debtNo }}</td><td>{{ row.customerName || row.customerNo }}</td><td>{{ row.balanceWan }}</td></tr>
              </tbody>
            </table>
          </div>
          <div class="hs-card">
            <div class="hs-card-h"><h3>导入批次</h3></div>
            <table class="hs-table dense">
              <thead><tr><th>批次</th><th>状态</th></tr></thead>
              <tbody>
                <tr v-if="!data.batches.length"><td colspan="2" class="hs-muted">暂无导入批次。</td></tr>
                <tr v-for="row in data.batches" :key="row.id"><td>{{ row.name }}</td><td>{{ row.status }}</td></tr>
              </tbody>
            </table>
          </div>
          <div class="hs-card">
            <div class="hs-card-h"><h3>任务清单 · {{ data.debts.length }}</h3></div>
            <table class="hs-table dense">
              <thead><tr><th>借据</th><th>客户</th><th>产品</th><th>余额(万元)</th></tr></thead>
              <tbody>
                <tr v-if="!data.debts.length"><td colspan="4" class="hs-muted">暂无在审借据。先导入清单。</td></tr>
                <tr v-for="row in data.debts" :key="row.id"><td>{{ row.debtNo }}</td><td>{{ row.customerName }}</td><td>{{ row.productName }}</td><td>{{ row.balanceWan }}</td></tr>
              </tbody>
            </table>
          </div>
        </template>

        <template v-else-if="step === 'w3'">
          <div class="v75-cards">
            <div class="v75-card"><span>原始资料</span><b>{{ data.files.length }}</b></div>
            <div class="v75-card"><span>可检索正文</span><b>{{ data.docs.filter((row) => row.body).length }}</b></div>
            <div class="v75-card"><span>待解析</span><b>{{ data.files.filter((row) => row.parseStatus !== '解析成功').length }}</b></div>
            <div class="v75-card"><span>待关联</span><b>{{ data.docs.filter((row) => row.matchStatus !== '已确认').length }}</b></div>
            <div class="v75-card"><span>已发布 MD</span><b>{{ data.docs.filter((row) => row.status === '已发布').length }}</b></div>
          </div>
          <div class="v75-box">
            <div class="v75-head">
              <h2>任务资料库</h2>
              <span class="v75-badge">{{ data.files.length }} 份</span>
              <button type="button" class="v75-btn navy" @click="openUpload()">上传资料</button>
              <button type="button" class="v75-btn" @click="openPlan('extract')">信息提取</button>
            </div>
            <table class="v75-table">
              <thead><tr><th>原件 / 解析文件</th><th>类型</th><th>正文状态</th><th>上传时间 / 人员</th><th></th></tr></thead>
              <tbody>
                <tr v-if="!data.files.length"><td colspan="5" class="v75-muted">暂无原始资料。请先上传 PDF、票据图片或文本。</td></tr>
                <tr v-for="row in data.files" :key="row.id" class="clickable" @click="selectedFile = row; docTab = '原始文件'">
                  <td>{{ row.name }}<div class="v75-muted">{{ row.mdId || '待导入解析正文' }}</div></td>
                  <td>{{ row.format || '—' }}</td>
                  <td><span :class="parseClass(row.parseStatus)">{{ row.parseStatus }}</span><div v-if="row.classify && row.classify.docType" class="v75-muted">{{ row.classify.docType }} · {{ (row.steps || []).map((item) => item.name + item.status).join(" ") }}</div></td>
                  <td>{{ row.uploadedAt }}<div class="v75-muted">{{ row.uploadedBy }}</div></td>
                  <td><button type="button" class="v75-btn" @click.stop="parseFile(row.id)">解析</button></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-if="selectedFile" class="v75-box">
            <div class="v75-head"><h3>{{ selectedFile.name }}</h3><button type="button" class="v75-btn" @click="selectedFile = null">关闭</button></div>
            <div class="v75-debt-tabs">
              <button v-for="item in ['原始文件','解析正文','关联借据','引用追踪']" :key="item" type="button" :class="{ on: docTab === item }" @click="docTab = item">{{ item }}</button>
            </div>
            <p v-if="docTab === '原始文件'" class="v75-muted">{{ selectedFile.path }} · {{ selectedFile.format }} · {{ selectedFile.pages }} 页</p>
            <p v-if="docTab === '原始文件' && selectedFile.classify" class="v75-muted">鉴别 {{ selectedFile.classify.docType }} · {{ selectedFile.classify.route }} · {{ selectedFile.classify.note }}</p>
            <pre v-else-if="docTab === '解析正文'" class="v75-pre">{{ (data.docs.find((row) => row.id === selectedFile.mdId) || {}).body || '暂无正文。' }}</pre>
            <p v-else-if="docTab === '关联借据'" class="v75-muted">{{ (data.docs.find((row) => row.id === selectedFile.mdId) || {}).matchedDebt || '待关联' }}</p>
            <p v-else class="v75-muted">引用追踪按已确认 MD 与借据审阅记录展示。</p>
          </div>
        </template>

        <template v-else-if="step === 'w8'">
          <div class="v75-box">
            <div class="v75-head"><h2>知识库查询</h2><span class="v75-badge">本地检索</span></div>
            <div class="v75-row">
              <input v-model="kbQuery" placeholder="输入自然语言问题，例如，哪些资料提到了贷款逾期或展期？" style="flex:1;border:1px solid #CBD5E1;padding:6px 8px" />
              <button type="button" class="v75-btn navy">查询</button>
            </div>
            <div class="v75-row">
              <button type="button" class="v75-btn" @click="kbQuery = '逾期'">哪些客户有逾期记录？</button>
              <button type="button" class="v75-btn" @click="kbQuery = '用途'">贷款用途是什么？</button>
              <button type="button" class="v75-btn" @click="kbQuery = '展期'">是否存在展期？</button>
            </div>
          </div>
          <p v-if="!kbHits(data.docs).length" class="v75-muted">暂无匹配正文。导入资料并解析后可检索。</p>
          <div v-for="row in kbHits(data.docs)" :key="row.id" class="v75-box">
            <div class="v75-head"><h3>{{ row.fileName }}</h3></div>
            <pre class="v75-pre">{{ (row.body || '').slice(0, 700) }}</pre>
          </div>
        </template>

        <template v-else-if="step === 'w4'">
          <div class="v75-box">
            <div class="v75-head"><h2>客户档案</h2><span class="v75-sub">客户级统一档案与单笔借据独立审阅双向联动</span></div>
            <table class="v75-table">
              <thead><tr><th>客户编号</th><th>名称</th><th>集团</th><th>核实</th><th>借据</th></tr></thead>
              <tbody>
                <tr v-if="!data.customers.length"><td colspan="5" class="v75-muted">暂无贷款客户档案。导入清单后按借据客户归集。</td></tr>
                <tr v-for="row in data.customers" :key="row.id">
                  <td>{{ row.customerNo }}</td><td>{{ row.name }}</td><td>{{ row.groupName }}</td><td>{{ row.verifiedStatus }}</td>
                  <td>{{ data.debts.filter((item) => item.customerId === row.id).map((item) => item.debtNo).join('、') }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="v75-box">
            <div class="v75-head">
              <h3>客户财报</h3>
              <button type="button" class="v75-btn navy" @click="reportForm = { customerId: (data.customers[0] && data.customers[0].id) || '', reportDate: '' }">＋ 新建报表</button>
            </div>
            <p class="v75-muted">报表实例与配置库科目定义分开。确认后指标由智能体计算。</p>
            <div v-if="reportForm" class="form-grid">
              <div class="field"><label>客户</label>
                <select v-model="reportForm.customerId">
                  <option v-for="row in data.customers" :key="row.id" :value="row.id">{{ row.name }}</option>
                </select>
              </div>
              <div class="field"><label>报表日期</label><input v-model="reportForm.reportDate" placeholder="2026-06-30"></div>
              <div class="hs-actions"><button type="button" class="hs-btn navy" @click="addReport">确认创建</button><button type="button" class="hs-btn" @click="reportForm = null">取消</button></div>
            </div>
            <table class="v75-table">
              <thead><tr><th>报表</th><th>客户</th><th>日期</th><th>状态</th></tr></thead>
              <tbody>
                <tr v-if="!data.reports.length"><td colspan="4" class="v75-muted">暂无客户财报。</td></tr>
                <tr v-for="row in data.reports" :key="row.id" class="clickable" @click="openReport(row.id)">
                  <td>{{ row.id }}</td><td>{{ row.customerId }}</td><td>{{ row.reportDate }}</td><td>{{ row.status }}</td>
                </tr>
              </tbody>
            </table>
            <div v-if="reportDetail" class="v75-box">
              <div class="v75-head"><h3>{{ reportDetail.report.id }} · {{ reportDetail.report.status }}</h3><button type="button" class="v75-btn" @click="reportDetail = null">关闭</button></div>
              <table class="v75-table">
                <thead><tr><th>科目</th><th>本期</th><th>上期</th></tr></thead>
                <tbody>
                  <tr v-if="!reportDetail.lines.length"><td colspan="3" class="v75-muted">暂无科目行。</td></tr>
                  <tr v-for="line in reportDetail.lines" :key="line.id"><td>{{ line.accountCode }}</td><td>{{ line.currentValue }}</td><td>{{ line.priorValue }}</td></tr>
                </tbody>
              </table>
              <div class="form-grid">
                <div class="field"><label>科目编码</label><input v-model="reportLine.accountCode"></div>
                <div class="field"><label>本期</label><input v-model="reportLine.currentValue"></div>
                <div class="field"><label>上期</label><input v-model="reportLine.priorValue"></div>
              </div>
              <div class="hs-actions">
                <button type="button" class="hs-btn" @click="addReportLine">保存科目行</button>
                <button type="button" class="hs-btn navy" @click="confirmReport">确认报表</button>
              </div>
            </div>
          </div>
        </template>

        <template v-else-if="step === 'w5'">
          <div v-if="!detail" class="page61" :class="{ full61: fullBoard }">
            <div class="row61">
              <h2>借据审阅</h2>
              <span class="hs-muted">{{ data.total }} 笔　·　余额 {{ wanText(data.totalBalanceWan) }} 万元</span>
              <span class="push"></span>
              <button type="button" class="hs-btn" @click="go('overview')">执行记录</button>
              <button type="button" class="hs-btn navy">AI 审计助手</button>
            </div>
            <div class="products61">
              <button type="button" :class="{ chosen61: !route.query.product }" @click="boardQuery({ product: '' })">全部产品 <small>{{ data.total }}</small></button>
              <button v-for="row in data.products" :key="row.id" type="button" :class="{ chosen61: route.query.product === row.id }" @click="boardQuery({ product: row.id })">{{ row.name }} <small>{{ row.count }}</small></button>
            </div>
            <div class="card61">
              <div class="controls61">
                <div class="row61">
                  <button type="button" :class="!route.query.bucket || route.query.bucket === 'all' ? 'on52' : 'ctl52'" @click="boardQuery({ bucket: 'all' })">全部 {{ data.stats.all }}</button>
                  <button type="button" :class="route.query.bucket === 'parse' ? 'on52' : 'ctl52'" @click="boardQuery({ bucket: 'parse' })">待解析 {{ data.stats.parse }}</button>
                  <button type="button" :class="route.query.bucket === 'extract' ? 'on52' : 'ctl52'" @click="boardQuery({ bucket: 'extract' })">待提取 {{ data.stats.extract }}</button>
                  <button type="button" :class="route.query.bucket === 'analyze' ? 'on52' : 'ctl52'" @click="boardQuery({ bucket: 'analyze' })">待分析 {{ data.stats.analyze }}</button>
                  <button type="button" :class="route.query.bucket === 'diff' ? 'on52' : 'ctl52'" @click="boardQuery({ bucket: 'diff' })">分类差异 {{ data.stats.diff }}</button>
                  <button type="button" :class="route.query.bucket === 'done' ? 'on52' : 'ctl52'" @click="boardQuery({ bucket: 'done' })">已完成 {{ data.stats.done }}</button>
                  <span class="push"></span>
                  <label><input type="checkbox" v-model="mineOnly"> 仅看我的</label>
                </div>
                <div class="filters53">
                  <input v-model="query" placeholder="搜索客户名称、借据编号、合同编号">
                  <select v-model="personFilter">
                    <option value="">审阅人</option>
                    <option v-for="item in [...new Set((data.debts || []).map((row) => row.assignee).filter(Boolean))]" :key="item" :value="item">{{ item }}</option>
                  </select>
                  <select v-model="reviewFilter">
                    <option value="">审阅状态</option>
                    <option v-for="item in [...new Set((data.debts || []).map((row) => row.reviewStatus).filter(Boolean))]" :key="item" :value="item">{{ item }}</option>
                  </select>
                  <button type="button" class="hs-btn" @click="resetBoard">重置</button>
                  <span class="push"></span>
                  <select v-model="viewName">
                    <option>综合审阅视图</option>
                    <option>数据采集视图</option>
                    <option>分类判断视图</option>
                    <option>财务分析视图</option>
                  </select>
                </div>
                <div class="tools61">
                  <div class="import-wrap">
                    <button type="button" class="hs-btn" @click="importMenu = !importMenu; moreOpen = false">＋ 导入清单 ▾</button>
                    <div v-if="importMenu" class="hs-more">
                      <button type="button" @click="openTpl(data)">下载导入模板</button>
                      <button type="button" @click="openWiz()">导入借据清单</button>
                      <button type="button" @click="openLog()">查看导入记录</button>
                    </div>
                  </div>
                  <button type="button" class="hs-btn" @click="openUpload()">上传资料</button>
                  <button type="button" class="hs-btn" @click="go('w4')">财报处理</button>
                  <button type="button" class="hs-btn" @click="openPlan('extract')">信息提取</button>
                  <button type="button" class="hs-btn" @click="openPlan('analyze')">分类分析</button>
                  <button type="button" class="hs-btn navy" @click="openPlan('oneclick')">一键分析</button>
                  <button type="button" class="hs-btn" @click="moreOpen = !moreOpen">更多 ▾</button>
                  <div v-if="moreOpen" class="hs-more">
                    <button type="button" @click="go('overview'); moreOpen = false">全部执行记录</button>
                    <button type="button" @click="go('w3'); moreOpen = false">资料上传记录</button>
                    <button type="button" @click="go('w4'); moreOpen = false">财报处理记录</button>
                  </div>
                  <span class="push"></span>
                  <button type="button" class="hs-btn" @click="downloadDebts">导出</button>
                  <button type="button" class="hs-btn" @click="fullBoard = !fullBoard">{{ fullBoard ? '退出全屏' : '全屏' }}</button>
                </div>
              </div>
              <div v-if="!listedDebts(data).length" class="notice52">
                当前范围没有匹配借据，可重置筛选或导入清单。
                <div class="row61">
                  <span class="push"></span>
                  <button type="button" class="hs-btn navy" @click="openWiz()">去导入清单</button>
                  <span class="push"></span>
                </div>
              </div>
              <div v-else class="scroll61">
                <table>
                  <thead>
                    <tr>
                      <th><input type="checkbox" :checked="pagedDebts(data).length && pagedDebts(data).every((row) => pickedDebts.includes(row.id))" @change="pickPage(data, $event.target.checked)"></th>
                      <th>客户 / 借据</th>
                      <th>产品 / 余额</th>
                      <th>信息提取</th>
                      <th>分类分析</th>
                      <th>五级分类</th>
                      <th>审阅状态</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in pagedDebts(data)" :key="row.id" @click="openDebt(row)">
                      <td @click.stop><input type="checkbox" :checked="pickedDebts.includes(row.id)" @change="pickDebt(row.id, $event.target.checked)"></td>
                      <td>
                        <div class="duo61">
                          <span class="name61">{{ row.customerName }}</span>
                          <span class="no61">{{ row.debtNo }} · {{ row.contractNo }}</span>
                        </div>
                      </td>
                      <td>
                        <div class="duo61">
                          <span>{{ row.productName }}</span>
                          <span class="hs-muted">{{ wanText(row.balanceWan) }} 万元</span>
                        </div>
                      </td>
                      <td><span :class="extractClass(row.profileStatus)">{{ row.profileStatus || '待提取' }}</span></td>
                      <td>{{ row.analysisVersion || '待分析' }}</td>
                      <td>
                        <div class="duo61">
                          <span>{{ row.bankFiveTier || '—' }}</span>
                          <span class="hs-muted">建议 {{ row.suggestedClass || '—' }}</span>
                        </div>
                      </td>
                      <td><span :class="statusClass(row)">{{ row.reviewStatus }}</span><div class="no61">{{ row.assignee }}</div></td>
                      <td>
                        <div class="duo61">
                          <button type="button" class="enter61" @click.stop="openDebt(row)">进入</button>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div class="foot61">
                <span>共 {{ listedDebts(data).length }} 笔</span>
                <span class="push"></span>
                <select v-model.number="pageSize">
                  <option :value="5">每页 5 条</option>
                  <option :value="10">每页 10 条</option>
                  <option :value="20">每页 20 条</option>
                  <option :value="50">每页 50 条</option>
                  <option :value="100">每页 100 条</option>
                </select>
                <button type="button" class="hs-btn" :disabled="page <= 1" @click="page = page - 1">上一页</button>
                <span>{{ page }} / {{ pageCount(data) }}</span>
                <button type="button" class="hs-btn" :disabled="page >= pageCount(data)" @click="page = page + 1">下一页</button>
              </div>
            </div>
          </div>
          <DebtWorkbench
            v-else
            :detail="detail"
            :files="data.files || []"
            :docs="data.docs || []"
            :task-id="taskId"
            @close="closeDebt"
            @switch="openDebt({ id: $event })"
            @go="go"
            @upload="openUpload(detail && detail.debt && detail.debt.id)"
            @plan="openPlan($event.kind, detail && detail.debt && detail.debt.id)"
            @updated="detail = $event"
            @error="error = $event"
          />
        </template>

        <template v-else-if="step === 'w6'">
          <div class="v75-box">
            <div class="v75-head">
              <h2>AI 分析中心</h2>
              <button type="button" class="v75-btn" @click="runAnalysesConfirm">执行待执行分析任务</button>
            </div>
            <table class="v75-table">
              <thead><tr><th>分析批次</th><th>规则版本</th><th>状态</th><th>差异</th></tr></thead>
              <tbody>
                <tr v-if="!data.analysisTasks.length"><td colspan="4" class="v75-muted">暂无分析批次。有在审借据后可执行分析。</td></tr>
                <tr v-for="row in data.analysisTasks" :key="row.id"><td>{{ row.name }}</td><td>{{ row.ruleVersion }}</td><td>{{ row.status }}</td><td>{{ row.diffCount }}</td></tr>
              </tbody>
            </table>
          </div>
          <div class="v75-box">
            <table class="v75-table">
              <thead><tr><th>借据</th><th>银行分类</th><th>建议分类</th><th>命中规则</th></tr></thead>
              <tbody>
                <tr v-if="!data.analyses.length"><td colspan="4" class="v75-muted">暂无分析结果。</td></tr>
                <tr v-for="row in data.analyses" :key="row.debtId" class="clickable" @click="openDebt({ id: row.debtId })">
                  <td>{{ row.debtNo }}</td><td>{{ row.bankFiveTier }}</td><td>{{ row.aiClass }}</td><td>{{ (row.hitRules || []).join('、') }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <template v-else-if="step === 'w7'">
          <div class="v75-box">
            <div class="v75-head">
              <h2>审计成果</h2>
              <button type="button" class="v75-btn navy" @click="finishTask(data)">完成任务</button>
            </div>
            <table class="v75-table">
              <thead><tr><th>客户 / 借据</th><th>审阅人</th><th>银行</th><th>最新建议</th><th>人工认定</th></tr></thead>
              <tbody>
                <tr v-if="!data.debts.length"><td colspan="5" class="v75-muted">暂无认定结果。请先导入并审阅借据。</td></tr>
                <tr v-for="row in data.debts" :key="row.id">
                  <td>{{ row.customerName }}<div class="v75-muted">{{ row.debtNo }}</div></td>
                  <td>{{ row.assignee }}</td><td>{{ row.bankFiveTier }}</td><td>{{ row.suggestedClass }}</td><td>{{ row.conclusionType }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <template v-else-if="step === 'w9'">
          <div class="v75-box">
            <div class="v75-head"><h2>团队与分工</h2></div>
            <div class="form-grid">
              <div class="field"><label>审阅人</label><input v-model="assignName" placeholder="姓名"></div>
            </div>
            <p class="v75-muted">勾选借据后分配审阅人。</p>
            <div class="hs-actions"><button type="button" class="hs-btn navy" @click="persistAssign">确认分配</button></div>
            <table class="v75-table">
              <thead><tr><th></th><th>借据</th><th>客户</th><th>当前审阅人</th></tr></thead>
              <tbody>
                <tr v-if="!data.debts.length"><td colspan="4" class="v75-muted">暂无借据。</td></tr>
                <tr v-for="row in data.debts" :key="row.id">
                  <td><input type="checkbox" :value="row.id" v-model="pickedDebts"></td>
                  <td>{{ row.debtNo }}</td><td>{{ row.customerName }}</td><td>{{ row.assignee || '未分配' }}</td>
                </tr>
              </tbody>
            </table>
            <table class="v75-table">
              <thead><tr><th>审阅人</th><th>负责借据</th><th>已完成</th></tr></thead>
              <tbody>
                <tr v-if="!data.debts.length"><td colspan="3" class="v75-muted">暂无分工数据。</td></tr>
                <tr v-for="name in [...new Set(data.debts.map((row) => row.assignee || '未分配'))]" :key="name">
                  <td>{{ name }}</td>
                  <td>{{ data.debts.filter((row) => (row.assignee || '未分配') === name).length }}</td>
                  <td>{{ data.debts.filter((row) => (row.assignee || '未分配') === name && (row.reviewStatus === '已完成' || row.locked)).length }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <template v-else>
          <div class="v75-box">
            <div class="v75-head"><h2>任务变更记录</h2></div>
            <p>配置版本 {{ data.task.configVersion }} · 规则 {{ data.task.ruleVersion }} · 更新 {{ data.task.updatedAt }}</p>
            <table class="v75-table">
              <thead><tr><th>时间</th><th>操作人</th><th>事项</th><th>说明</th></tr></thead>
              <tbody>
                <tr v-if="!(data.changes && data.changes.length)"><td colspan="4" class="v75-muted">暂无任务操作记录。</td></tr>
                <tr v-for="row in data.changes || []" :key="row.id">
                  <td>{{ row.at }}</td><td>{{ row.actor }}</td><td>{{ row.title }}</td><td>{{ row.detail }}</td>
                </tr>
              </tbody>
            </table>
            <p v-if="data.logs && data.logs.analyses.length" class="v75-muted">分析批次 {{ data.logs.analyses.length }} · 提取任务 {{ data.logs.extractions.length }}</p>
          </div>
        </template>
      </div>

      <Drawer :open="tplOpen" title="下载模板" wide @close="tplOpen = false">
        <p class="hs-muted">{{ data.task.configVersion }} · 每个产品一个工作表，仅包含 Excel 输入项</p>
        <div class="tpl-bar" style="margin: 12px 0">
          <b>已选 {{ tplIds.length }} / {{ templateProducts(data).length }} 个产品</b>
          <span class="push"></span>
          <button type="button" class="hs-btn" @click="tplIds = templateProducts(data).map((row) => row.id)">全选</button>
          <button type="button" class="hs-btn" @click="tplIds = []">清空</button>
        </div>
        <div class="wiz-stack">
          <div v-for="row in templateProducts(data)" :key="row.id" class="tpl-card">
            <div class="tpl-bar">
              <label class="row61">
                <input type="checkbox" :checked="tplOn(row.id)" @change="setTpl(row.id, $event.target.checked)">
                {{ row.name }}
              </label>
              <span class="push"></span>
              <button type="button" class="hs-btn" @click="downloadOne(row)">单独下载</button>
            </div>
            <details>
              <summary>{{ row.columns.length }} 个字段</summary>
              <p class="hs-muted">{{ row.columns.map((col) => col.name).join(" · ") || "该产品没有启用的 Excel 清单字段" }}</p>
            </details>
          </div>
        </div>
        <p v-if="!templateProducts(data).length" class="hs-muted">任务尚未确认产品范围。请先到审计准备勾选产品。</p>
        <template #footer>
          <button type="button" class="hs-btn" @click="tplOpen = false">取消</button>
          <button type="button" class="hs-btn navy" :disabled="!tplIds.length" @click="downloadSelected(data)">下载模板（{{ tplIds.length }} 个产品）</button>
        </template>
      </Drawer>

      <Drawer :open="wizOpen" title="导入借据清单" @close="wizOpen = false">
        <div class="wiz64">
          <div class="steps64">
            <div v-for="(name, index) in ['上传清单', '校验结果', '确认差异', '导入结果']" :key="name" :class="{ here64: wizStep === index }">
              {{ (index + 1) + "\u00a0\u00a0" + name }}
            </div>
          </div>
          <p v-if="error" class="notice danger">{{ error }}</p>
          <div v-if="wizStep === 0" class="wiz64-body">
            <p class="wiz64-hint">使用 {{ data.task.configVersion }} 的 Excel 模板，按借据编号识别新增和更新。</p>
            <div class="field">
              <label>遇到同编号借据时</label>
              <select v-model="wizMode">
                <option>自动识别新增及更新</option>
                <option>追加新借据</option>
                <option>补充空值</option>
              </select>
            </div>
            <p class="wiz64-hint">{{ WIZ_HINT[wizMode] }}</p>
            <input ref="wizPick" class="wiz64-file" type="file" accept=".csv,.xls,text/csv,application/vnd.ms-excel" @change="onWizFile($event, data)">
            <button type="button" class="wiz64-drop" @click="wizPick && wizPick.click()">
              <span class="hs-btn">选择文件</span>
              <span>{{ wizFileName || "未选择文件，请使用下载的 CSV 模板" }}</span>
            </button>
          </div>
          <div v-else-if="wizStep === 1" class="wiz64-body">
            <b>{{ wizFileName || "文件校验" }}</b>
            <p class="wiz64-hint">通过 {{ (importPreview && importPreview.passed.length) || 0 }} 行，错误 {{ (importPreview && importPreview.errors.length) || 0 }} 行 · {{ importPreview && importPreview.productName }}</p>
            <button v-if="importPreview && importPreview.errors.length" type="button" class="hs-btn" @click="downloadErrorCsv">下载错误清单</button>
            <table v-if="importPreview && importPreview.errors.length" class="hs-table dense">
              <thead><tr><th>工作表</th><th>行</th><th>借据</th><th>问题</th></tr></thead>
              <tbody>
                <tr v-for="row in importPreview.errors" :key="row.line + (row.debtNo || '')">
                  <td>{{ row.sheet }}</td>
                  <td>{{ row.line }}</td>
                  <td>{{ row.debtNo }}</td>
                  <td>{{ (row.messages || []).join("、") }}</td>
                </tr>
              </tbody>
            </table>
            <p v-else class="wiz64-hint">没有校验错误。</p>
          </div>
          <div v-else-if="wizStep === 2" class="wiz64-body">
            <b>新增 {{ ((importPreview && importPreview.diffs) || []).filter((row) => row.action === "新增").length }} 笔 · 更新 {{ ((importPreview && importPreview.diffs) || []).filter((row) => row.action === "更新").length }} 笔</b>
            <p class="wiz64-hint">人工核实值保留。确认后可继续追加清单。</p>
            <table class="hs-table dense">
              <thead><tr><th>借据</th><th>客户</th><th>操作</th><th>变更字段</th></tr></thead>
              <tbody>
                <tr v-for="row in (importPreview && importPreview.diffs) || []" :key="row.debtNo">
                  <td>{{ row.debtNo }}</td>
                  <td>{{ row.customerName }}</td>
                  <td>{{ row.action }}</td>
                  <td>{{ row.changes && row.changes.length ? row.changes.join("、") : "—" }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="wiz64-body">
            <b>导入成功</b>
            <p class="wiz64-hint">新增 {{ wizResult && wizResult.added }} 笔 · 更新 {{ wizResult && wizResult.updated }} 笔</p>
            <p>{{ wizFileName }}</p>
          </div>
        </div>
        <template #footer>
          <button v-if="wizStep === 0" type="button" class="hs-btn" @click="wizOpen = false">取消</button>
          <button v-if="wizStep > 0" type="button" class="hs-btn" @click="openWiz()">重新上传</button>
          <button v-if="wizStep === 1" type="button" class="hs-btn navy" :disabled="!importPreview || !importPreview.passed.length || !!(importPreview.errors && importPreview.errors.length)" @click="wizStep = 2">预览差异</button>
          <button v-if="wizStep === 2" type="button" class="hs-btn navy" @click="confirmWiz">确认导入</button>
          <button v-if="wizStep === 3" type="button" class="hs-btn navy" @click="wizOpen = false">完成</button>
        </template>
      </Drawer>

      <Drawer :open="upOpen" title="上传资料" wide @close="closeUpload">
        <div class="up64">
          <section class="sec64">
            <div class="heading64"><span>01</span><b>选择资料类型</b></div>
            <div class="types64">
              <button v-for="item in UP_KINDS" :key="item[0]" type="button" :class="{ here64: upType === item[0] }" @click="setUpType(item[0])">
                <b>{{ item[0] }}</b>
                <span>{{ item[1] }}</span>
              </button>
            </div>
            <p class="up64-hint">自动识别在确认上传后由鉴别智能体判定财报、非财报或混合。分模块上传则本批走所选路径，仍可逐份修改。</p>
          </section>
          <section class="sec64">
            <div class="heading64"><span>02</span><b>添加文件</b></div>
            <div class="drop62" @dragover.prevent @drop.prevent="addUpFiles($event.dataTransfer && $event.dataTransfer.files)">
              <b>拖入资料或选择文件，可多次追加</b>
              <div class="drop62-row">
                <label class="pickFile64">选择文件
                  <input ref="filePick" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.txt,.md,.csv,.xls,.xlsx,image/*" @change="onUpFiles">
                </label>
                <label class="pickFile64">选择文件夹
                  <input ref="folderPick" type="file" multiple webkitdirectory @change="onUpFiles">
                </label>
              </div>
            </div>
            <p class="up64-hint">支持多批追加。确认后原件入库并排队解析。自动识别走大模型鉴别；财报进入科目路径，非财报抽文字，混合两条都走。</p>
          </section>
          <section v-if="upQueue.length" class="sec64">
            <div class="heading64"><span>03</span><b>核对文件与借据</b></div>
            <div class="stats64">
              <div><span>文件总数</span><b>{{ upQueue.length }}</b></div>
              <div><span>已关联</span><b>{{ upQueue.filter((row) => (row.debtId && row.debtId !== 'none') || (!row.debtId && matchDebtsForName(row, data.debts).length)).length }}</b></div>
              <div><span>待关联</span><b>{{ upQueue.filter((row) => row.debtId === 'none' || (!row.debtId && !matchDebtsForName(row, data.debts).length)).length }}</b></div>
              <div><span>同名文件</span><b>{{ upQueue.filter((row) => upQueue.filter((item) => item.name === row.name).length > 1).length }}</b></div>
            </div>
            <div class="up64-tools">
              <b>匹配方式</b>
              <select v-model="upLink">
                <option>自动匹配</option>
                <option v-if="pickedDebts.length">关联全部所选</option>
              </select>
              <select v-model="upDup">
                <option>跳过同名文件</option>
                <option>保留新版本</option>
              </select>
              <span class="push"></span>
              <button v-for="item in ['全部','财报','非财报','混合','待关联','同名']" :key="item" type="button" class="wb-mini" :class="{ on: upGroup === item }" @click="upGroup = item">{{ item }}</button>
              <input v-model="upQ" placeholder="搜索文件名">
            </div>
            <p class="up64-hint">自动识别按文件名初分，确认上传后再由鉴别智能体复核。匹配看路径中的客户名、合同号或借据号。待关联可先上传。</p>
            <div class="queue64">
            <table class="hs-table dense">
              <thead><tr><th>文件</th><th>资料类型</th><th>匹配结果</th><th>手动关联</th><th>操作</th></tr></thead>
              <tbody>
                <tr v-for="item in shownUpQueue(data.debts)" :key="item.i">
                  <td>{{ item.row.name }}</td>
                  <td>
                    <select :value="item.row.docType" @change="setRowType(item.i, $event.target.value)">
                      <option>财报</option>
                      <option>非财报</option>
                      <option>混合</option>
                    </select>
                  </td>
                  <td>{{ (item.row.debtId ? (data.debts || []).filter((row) => row.id === item.row.debtId) : matchDebtsForName(item.row, data.debts)).map((row) => row.debtNo).join('、') || '待关联' }}</td>
                  <td>
                    <select :value="item.row.debtId" @change="setRowDebt(item.i, $event.target.value)">
                      <option value="">跟随匹配方式</option>
                      <option value="none">暂不关联</option>
                      <option v-for="row in (data.debts || [])" :key="row.id" :value="row.id">{{ row.debtNo }} {{ row.customerName }}</option>
                    </select>
                  </td>
                  <td><button type="button" class="wb-link" @click="removeUpFile(item.i)">移除</button></td>
                </tr>
              </tbody>
            </table>
            </div>
          </section>
        </div>
        <template #footer>
          <button type="button" class="hs-btn" :disabled="upBusy" @click="closeUpload">取消</button>
          <button type="button" class="hs-btn navy" :disabled="!upQueue.length || upBusy" @click="confirmUpload(data)">{{ upBusy ? '正在保存' : '确认上传' }}</button>
        </template>
      </Drawer>

      <Drawer :open="planOpen" :title="PLAN_TITLES[planKind] || '作业计划'" wide @close="planOpen = false">
        <div v-if="plan" class="up64">
          <div class="stats64">
            <div><span>执行借据</span><b>{{ plan.debts.length }} 笔</b></div>
            <div><span>客户</span><b>{{ plan.customers.length }} 户</b></div>
            <div v-if="planKind === 'analyze'"><span>关联资料</span><b>{{ plan.files.all }} 份</b></div>
            <div v-else><span>非财报资料</span><b>{{ plan.files.text }} 份</b></div>
            <div v-if="planKind === 'extract'"><span>已认定</span><b>{{ plan.judgedCount }} 笔</b></div>
            <div v-else><span>规则判断</span><b>{{ plan.ruleCount }} 次</b></div>
          </div>
          <section class="sec64">
            <div class="heading64">
              <span>01</span><b>处理范围</b>
              <div class="mode64">
                <button v-for="item in ['增量执行', '全部执行', '仅重试失败']" :key="item" type="button" :class="{ on: planMode === item }" @click="setPlanMode(item)">{{ item }}</button>
              </div>
            </div>
            <p class="chip64">{{ (plan.debts[0] && plan.debts[0].debtNo) || (planDebtIds[0] || '当前任务借据') }}</p>
            <p class="up64-hint">跳过已完成且未入未变化的借据。</p>
            <button type="button" class="link64" style="margin-left:0" @click="planListOpen = !planListOpen">▶ 核对借据清单 · {{ plan.debts.length }} 笔</button>
            <table v-if="planListOpen" class="hs-table dense">
              <thead><tr><th>借据</th><th>客户</th><th>资料</th><th>状态</th></tr></thead>
              <tbody>
                <tr v-if="!plan.debts.length"><td colspan="4" class="hs-muted">没有符合条件的借据</td></tr>
                <tr v-for="row in plan.debts" :key="row.id">
                  <td>{{ row.debtNo }}</td>
                  <td>{{ row.customerName }}</td>
                  <td>{{ row.fileCount }}</td>
                  <td><span :class="extractClass(row.profileStatus)">{{ row.profileStatus }}</span></td>
                </tr>
              </tbody>
            </table>
          </section>
          <section v-if="planKind === 'analyze' || planKind === 'oneclick'" class="sec64">
            <div class="heading64"><span>02</span><b>{{ planKind === 'oneclick' ? '财报识别与指标计算' : '财报数据准备情况' }}</b></div>
            <p class="up64-hint">{{ plan.files.finance }} 份财报　{{ plan.computedReports }} 户已计算　{{ plan.pendingReports }} 户待确认</p>
            <p class="up64-hint">使用当前已确认的财务数据。缺少输入时，相关规则标记为待核实。</p>
            <button type="button" class="link64" style="margin-left:0" @click="planFinOpen = !planFinOpen">{{ planFinOpen ? '▼' : '▶' }} 按客户查看财务数据</button>
            <table v-if="planFinOpen" class="hs-table dense">
              <thead><tr><th>客户</th><th>当前状态</th><th>引用版本</th></tr></thead>
              <tbody>
                <tr v-if="!(plan.customers || []).length"><td colspan="3" class="hs-muted">当前范围没有客户。</td></tr>
                <tr v-for="row in plan.customers" :key="row.id">
                  <td>{{ row.name }}</td>
                  <td>{{ row.status }}</td>
                  <td>{{ row.version }}</td>
                </tr>
              </tbody>
            </table>
          </section>
          <section v-if="planKind === 'extract' || planKind === 'oneclick'" class="sec64">
            <div class="heading64">
              <span>{{ planKind === 'oneclick' ? '03' : '02' }}</span>
              <b>非财务信息提取</b>
              <button type="button" class="link64" @click="planFieldsOpen = !planFieldsOpen">选择信息项 →</button>
            </div>
            <p class="chip64">全部适用的非财务 AI 提取项</p>
            <p class="up64-hint">预计提取 {{ plan.extractCount }} 项次。使用非财报及混合文件中的文字。保留人工核实。</p>
            <div v-if="planKind === 'extract' && !plan.files.text" class="warn64">当前没有关联非财报资料，未取得证据的值将留空。</div>
            <table v-if="planFieldsOpen" class="hs-table dense">
              <thead><tr><th></th><th>信息项</th><th>键</th></tr></thead>
              <tbody>
                <tr v-for="row in (plan.allFields || [])" :key="row.key">
                  <td><input type="checkbox" :checked="pickedFields.includes(row.key)" @change="togglePlanField(row.key)"></td>
                  <td>{{ row.name }}</td>
                  <td>{{ row.key }}</td>
                </tr>
              </tbody>
            </table>
            <button type="button" class="link64" style="margin-left:0">▶ 查看提取明细</button>
          </section>
          <section v-if="planKind === 'analyze' || planKind === 'oneclick'" class="sec64">
            <div class="heading64"><span>{{ planKind === 'oneclick' ? '04' : '03' }}</span><b>五级分类分析</b></div>
            <p class="chip64">自动运行每笔借据的全部适用规则</p>
            <p class="up64-hint">当前有 {{ plan.ruleCount }} 次判断及缺失输入。提取后按最新取值判断。已有 {{ plan.judgedCount }} 笔人工认定将保留。</p>
            <button type="button" class="link64" style="margin-left:0" @click="planRuleOpen = !planRuleOpen">{{ planRuleOpen ? '▼' : '▶' }} 查看影响规则与依赖项</button>
            <table v-if="planRuleOpen" class="hs-table dense">
              <thead><tr><th>借据</th><th>缺少输入的规则</th><th>依赖信息项及取值</th></tr></thead>
              <tbody>
                <tr v-if="!(plan.impacts || []).length"><td colspan="3" class="hs-muted">当前范围没有规则依赖。</td></tr>
                <tr v-for="row in plan.impacts" :key="row.debtNo">
                  <td>{{ row.debtNo }}</td>
                  <td>{{ row.missingRules }}</td>
                  <td>{{ row.deps }}</td>
                </tr>
              </tbody>
            </table>
          </section>
          <div v-if="plan.note" class="warn64">{{ plan.note }}</div>
          <p class="foot-note64">当前任务配置 {{ plan.configVersion || '—' }}　·　本地模拟</p>
        </div>
        <p v-else class="hs-muted">正在核对范围…</p>
        <template #footer>
          <button type="button" class="hs-btn" :disabled="planBusy" @click="planOpen = false">取消</button>
          <button type="button" class="hs-btn navy" :disabled="planBusy || !plan || !plan.canStart" @click="confirmPlan">{{ planBusy ? '正在排队' : '开始执行' }}</button>
        </template>
      </Drawer>

      <div v-if="dock" class="dock53">
        <div class="dock-h">
          <b>{{ dock.title || PLAN_TITLES[dock.kind] || '作业' }}</b>
          <span>{{ dock.status }}　{{ dock.index || 0 }}/{{ dock.total || 0 }}</span>
          <span class="push"></span>
          <button type="button" class="hs-btn" @click="dock = null; stopRunPoll()">关闭</button>
        </div>
        <div class="bar53"><i :style="{ width: ((dock.total ? (dock.index || 0) / dock.total : 0) * 100) + '%' }"></i></div>
        <div class="logs53">
          <div v-for="(row, i) in (dock.logs || []).slice(-8)" :key="i">{{ row.time }}　{{ row.type }}　{{ row.line }}</div>
          <div v-if="dock.note">{{ dock.note }}</div>
        </div>
      </div>

      <Drawer :open="logOpen" title="查看导入记录" wide @close="logOpen = false">
        <p class="hs-muted">{{ (data.batches || []).length }} 条记录 · Excel 导入</p>
        <table class="hs-table dense">
          <thead><tr><th>编号</th><th>名称</th><th>状态</th><th>说明</th></tr></thead>
          <tbody>
            <tr v-if="!(data.batches && data.batches.length)"><td colspan="4" class="hs-muted">暂无导入记录。</td></tr>
            <tr v-for="row in data.batches || []" :key="row.id">
              <td>{{ row.id }}</td>
              <td>{{ row.name }}</td>
              <td>{{ row.status }}</td>
              <td>新增 {{ row.added || 0 }} · 更新 {{ row.updated || 0 }}</td>
            </tr>
          </tbody>
        </table>
      </Drawer>
    </template>
  </AsyncView>
</template>
