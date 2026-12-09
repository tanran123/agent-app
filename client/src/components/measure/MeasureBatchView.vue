<script setup>
import { computed, ref } from "vue";
import Drawer from "@/components/Drawer.vue";

// 已归档批次只读回看：所有内容都来自批次写入时固化的 measure_batch 与 measure_line.detail，
// 这里不读取上传文件、不调用模型，也不重新计算任何权重、EAD 或 RWA。
const props = defineProps({
  batch: { type: Object, default: null },
  lines: { type: Array, default: () => [] },
  importBatch: { type: Object, default: null },
  step: { type: Number, default: 1 }
});

const PRODUCT_SCOPE_STATUS = {
  recorded: { label: "已记录", tone: "ok" },
  derived: { label: "按明细推导", tone: "muted" },
  missing: { label: "未保存", tone: "warn" }
};

function numberOrNull(value) {
  if (value == null || value === "" || value === "null") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function weightFromText(text) {
  if (text == null || text === "") return null;
  const n = Number(String(text).replace("%", "").trim());
  return Number.isFinite(n) ? n / 100 : null;
}

function money(value) {
  if (value == null || value === "" || Number.isNaN(Number(value))) return "—";
  return Number(value).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function shortMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e8) return (n / 1e8).toFixed(2) + " 亿";
  if (abs >= 1e4) return (n / 1e4).toFixed(2) + " 万";
  return n.toFixed(2);
}
function pct(value) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  return +(Number(value) * 100).toFixed(2) + "%";
}
function statusLabel(status) {
  if (status === "ok") return "正常";
  if (status === "warning") return "待复核";
  if (status === "exception") return "异常";
  return status || "—";
}
function statusTone(status) {
  if (status === "ok") return "ok";
  if (status === "warning") return "warn";
  return "danger";
}
function exceptionText(row) {
  return (row.exceptions || []).map((item) => item.text).filter(Boolean).join("；") || "—";
}
function crmLabel(row) {
  const crm = row.crm || {};
  if (crm.applied) return "已拆分";
  if (crm.status === "ineligible") return "不合格";
  if (crm.status === "off") return "未启用";
  return "不拆分";
}
function crmTone(row) {
  const crm = row.crm || {};
  if (crm.applied) return "ok";
  if (crm.status === "ineligible") return "danger";
  return "muted";
}

const rows = computed(() => (props.lines || []).map((line) => {
  const detail = line.detail && typeof line.detail === "object" && !Array.isArray(line.detail) ? line.detail : {};
  const hasDetail = Object.keys(detail).length > 0;
  const classification = detail.classification && typeof detail.classification === "object" ? detail.classification : null;
  const weight = detail.weight && typeof detail.weight === "object" ? detail.weight : null;
  const riskWeight = detail.riskWeight != null ? numberOrNull(detail.riskWeight) : weightFromText(line.weight);
  const ead = numberOrNull(line.ead) == null ? numberOrNull(detail.ead) : numberOrNull(line.ead);
  const rwa = numberOrNull(line.rwa) == null ? numberOrNull(detail.rwa) : numberOrNull(line.rwa);
  return {
    raw: line,
    detail,
    hasDetail,
    loanId: line.loanId || detail.loanId || "",
    customer: detail.customer || "",
    name: detail.name || line.customerName || "",
    product: line.product || detail.productCode || "",
    exposureClass: line.exposureClass || (classification && classification.exposureClass) || "",
    exposureSubClass: detail.exposureSubClass || (classification && classification.exposureSubClass) || "",
    riskWeight: riskWeight == null ? null : riskWeight,
    onEad: numberOrNull(detail.onEad),
    offEad: numberOrNull(detail.offEad),
    ead,
    rwa,
    status: line.status || "",
    classification,
    weight,
    facts: detail.facts && typeof detail.facts === "object" ? detail.facts : null,
    eadFormula: detail.eadFormula || "",
    eadSteps: Array.isArray(detail.eadSteps) ? detail.eadSteps : [],
    rwaSteps: Array.isArray(detail.rwaSteps) ? detail.rwaSteps : [],
    crm: detail.crm && typeof detail.crm === "object" ? detail.crm : null,
    exceptions: Array.isArray(detail.exceptions) ? detail.exceptions : [],
    fieldIssues: Array.isArray(detail.fieldIssues) ? detail.fieldIssues : [],
    source: detail.source && typeof detail.source === "object" ? detail.source : null,
    matchedRule: detail.matchedRule || ""
  };
}));

const summary = computed(() => {
  const saved = (props.batch && props.batch.summary) || {};
  const ead = numberOrNull(saved.ead) == null ? rows.value.reduce((sum, row) => sum + (row.ead || 0), 0) : Number(saved.ead);
  const rwa = numberOrNull(saved.rwa) == null ? rows.value.reduce((sum, row) => sum + (row.rwa || 0), 0) : Number(saved.rwa);
  return {
    total: numberOrNull(saved.total) == null ? rows.value.length : Number(saved.total),
    ok: numberOrNull(saved.ok) == null ? rows.value.filter((row) => row.status === "ok").length : Number(saved.ok),
    warning: numberOrNull(saved.warning) == null ? rows.value.filter((row) => row.status === "warning").length : Number(saved.warning),
    exception: numberOrNull(saved.exception) == null ? rows.value.filter((row) => row.status === "exception").length : Number(saved.exception),
    onEad: numberOrNull(saved.onEad) == null ? rows.value.reduce((sum, row) => sum + (row.onEad || 0), 0) : Number(saved.onEad),
    offEad: numberOrNull(saved.offEad) == null ? rows.value.reduce((sum, row) => sum + (row.offEad || 0), 0) : Number(saved.offEad),
    ead,
    rwa,
    rwaRate: numberOrNull(saved.rwaRate) == null ? (ead ? rwa / ead : 0) : Number(saved.rwaRate)
  };
});

const lineTotals = computed(() => ({
  ead: rows.value.reduce((sum, row) => sum + (row.ead || 0), 0),
  rwa: rows.value.reduce((sum, row) => sum + (row.rwa || 0), 0)
}));
const totalsMatch = computed(() => (
  Math.abs(lineTotals.value.ead - summary.value.ead) < 0.01
  && Math.abs(lineTotals.value.rwa - summary.value.rwa) < 0.01
));

const productMap = computed(() => (props.batch && props.batch.products) || {});
function productLabel(code) {
  return productMap.value[code] || code || "未识别";
}
const productCounts = computed(() => {
  const bag = {};
  rows.value.forEach((row) => {
    const key = row.product || "";
    bag[key] = (bag[key] || 0) + 1;
  });
  return bag;
});
const selectedProducts = computed(() => {
  const imported = props.importBatch;
  if (imported && Array.isArray(imported.selectedProducts) && imported.selectedProducts.length) {
    return imported.selectedProducts.slice();
  }
  return [...new Set(rows.value.map((row) => row.product).filter(Boolean))];
});
const productBySheet = computed(() => (props.importBatch && props.importBatch.productBySheet) || {});
const productRows = computed(() => selectedProducts.value.map((code) => {
  const sheet = Object.keys(productBySheet.value).find((name) => productBySheet.value[name] === code) || "";
  return {
    code,
    label: productLabel(code),
    count: productCounts.value[code] || 0,
    sheet: sheet || (props.batch && props.batch.templateId ? "（模板按产品生成）" : ""),
    source: props.importBatch && Array.isArray(props.importBatch.selectedProducts) ? "recorded" : "derived"
  };
}));
const hasProductInfo = computed(() => productRows.value.length > 0 || Object.keys(productMap.value).length > 0);

function ruleDoc(kind) {
  return (props.batch && props.batch.ruleDocs && props.batch.ruleDocs[kind]) || null;
}
function ruleDocText(kind) {
  const doc = ruleDoc(kind);
  if (!doc) return "";
  return [doc.name, doc.title, doc.version ? "v" + doc.version : ""].filter(Boolean).join(" · ");
}

const importInfo = computed(() => props.importBatch || null);
const importSummary = computed(() => {
  const imported = importInfo.value;
  if (!imported) return null;
  const summaryData = imported.summary || {};
  return {
    fileName: imported.fileName || "",
    status: imported.status || "",
    rowCount: Number(imported.rowCount) || Number(summaryData.total) || 0,
    errorCount: Number(imported.errorCount) || Number(summaryData.error) || 0,
    warningCount: Number(imported.warningCount) || Number(summaryData.warning) || 0,
    successCount: Number(imported.successCount) || 0,
    fileAvailable: imported.fileAvailable === true,
    createdAt: imported.createdAt || ""
  };
});
const sourceRows = computed(() => {
  const bag = new Map();
  rows.value.forEach((row) => {
    const sheet = (row.source && row.source.sheet) || "—";
    const key = sheet;
    if (!bag.has(key)) bag.set(key, { sheet, count: 0, firstRow: null, lastRow: null });
    const item = bag.get(key);
    item.count += 1;
    const excelRow = Number((row.source && row.source.excelRow) || 0);
    if (excelRow) {
      if (!item.firstRow || excelRow < item.firstRow) item.firstRow = excelRow;
      if (!item.lastRow || excelRow > item.lastRow) item.lastRow = excelRow;
    }
  });
  return [...bag.values()];
});

const factRows = computed(() => rows.value.filter((row) => row.facts && Object.keys(row.facts).length));
const hasFacts = computed(() => factRows.value.length > 0);
const classificationRows = computed(() => rows.value.filter((row) => row.classification || row.exposureClass));
const hasClassification = computed(() => classificationRows.value.length > 0);
const hasClassificationDetail = computed(() => rows.value.some((row) => row.classification));
const weightRows = computed(() => rows.value.filter((row) => row.weight || row.riskWeight != null));
const hasWeight = computed(() => weightRows.value.length > 0);
const hasWeightDetail = computed(() => rows.value.some((row) => row.weight));
const eadRows = computed(() => rows.value.filter((row) => (
  row.eadSteps.length || row.eadFormula || row.onEad != null || row.offEad != null || row.ead != null || row.hasDetail
)));
const hasEad = computed(() => eadRows.value.length > 0);
const hasEadDetail = computed(() => rows.value.some((row) => row.eadSteps.length || row.eadFormula || row.onEad != null || row.offEad != null));
const crmRows = computed(() => rows.value.filter((row) => row.crm));
const hasCrm = computed(() => crmRows.value.length > 0);
const hasRwa = computed(() => rows.value.some((row) => row.hasDetail || row.rwa != null || row.rwaSteps.length));

const traceRow = ref(null);
function openTrace(row) { traceRow.value = row; }
function closeTrace() { traceRow.value = null; }

const batchMeta = computed(() => {
  const batch = props.batch || {};
  return {
    name: batch.name || "",
    id: batch.batchId || "",
    institution: batch.institution || "",
    jurisdiction: batch.jurisdiction || "",
    version: batch.version || "",
    baseDate: batch.baseDate || "",
    createdAt: batch.createdAt || "",
    operator: batch.operator || "",
    status: batch.status || "",
    ruleVersionId: batch.ruleVersionId || "",
    snapshotId: batch.snapshotId || "",
    snapshotNo: batch.snapshotNo || "",
    engineVersion: batch.engineVersion || "",
    ruleset: batch.ruleset || "",
    rulesetTitle: batch.rulesetTitle || "",
    importBatchId: batch.importBatchId || "",
    templateId: batch.templateId || "",
    demo: batch.demo === true,
    dataLabel: batch.dataLabel || (batch.demo === true ? "演示数据" : "")
  };
});
</script>

<template>
  <div v-if="step === 1">
    <div class="panel">
      <div class="panel-head">
        <h3>第一步：计量范围（当时固化）</h3>
        <span class="sub">范围、规则版本和配置快照都取自已保存批次，不再允许修改</span>
      </div>
      <div class="panel-body">
        <div class="grid c4" style="margin-bottom: 14px">
          <div class="kpi accent"><div class="k-label">司法管辖区</div><div class="k-value sm">{{ batchMeta.jurisdiction || "—" }}</div><div class="k-foot">写入批次时固化</div></div>
          <div class="kpi"><div class="k-label">监管规则版本</div><div class="k-value sm">{{ batchMeta.version || "—" }}</div><div class="k-foot">{{ batchMeta.ruleVersionId || "未记录版本 ID" }}</div></div>
          <div class="kpi"><div class="k-label">计量基准日</div><div class="k-value sm">{{ batchMeta.baseDate || "—" }}</div><div class="k-foot">当时写入的基准日</div></div>
          <div class="kpi"><div class="k-label">银行或机构</div><div class="k-value sm">{{ batchMeta.institution || "—" }}</div><div class="k-foot">主任务继承</div></div>
        </div>
        <div class="table-wrap">
          <table class="tbl compact">
            <tbody>
              <tr><th style="width: 160px">计量批次名称</th><td>{{ batchMeta.name || "—" }}</td></tr>
              <tr><th>批次编号</th><td class="mono">{{ batchMeta.id || "—" }}</td></tr>
              <tr><th>监管规则版本 ID</th><td class="mono">{{ batchMeta.ruleVersionId || "—" }}</td></tr>
              <tr><th>配置快照</th><td class="mono">{{ batchMeta.snapshotId || "—" }}<span v-if="batchMeta.snapshotNo" class="dim"> · 快照 #{{ batchMeta.snapshotNo }}</span></td></tr>
              <tr><th>计算引擎版本</th><td>{{ batchMeta.engineVersion || "—" }}</td></tr>
              <tr><th>写入时间</th><td>{{ batchMeta.createdAt || "—" }}</td></tr>
              <tr><th>操作人</th><td>{{ batchMeta.operator || "—" }}</td></tr>
              <tr><th>数据来源</th><td>{{ batchMeta.demo ? (batchMeta.dataLabel || "演示数据") : (batchMeta.importBatchId ? "上传模板数据" : "历史批次") }}</td></tr>
            </tbody>
          </table>
        </div>
        <div class="grid c4" style="margin: 14px 0">
          <div class="kpi accent"><div class="k-label">债项笔数</div><div class="k-value">{{ summary.total }}</div></div>
          <div class="kpi"><div class="k-label">正常 / 待复核 / 异常</div><div class="k-value sm">{{ summary.ok }} / {{ summary.warning }} / {{ summary.exception }}</div></div>
          <div class="kpi"><div class="k-label">EAD 合计</div><div class="k-value sm">{{ shortMoney(summary.ead) }}</div><div class="k-foot">{{ money(summary.ead) }}</div></div>
          <div class="kpi"><div class="k-label">信用风险 RWA</div><div class="k-value sm">{{ shortMoney(summary.rwa) }}</div><div class="k-foot">{{ money(summary.rwa) }}</div></div>
        </div>
        <div class="notice info">
          <span class="ni">i</span>
          <div>这是历史批次的只读回看。页面只还原当时写入的批次与逐笔结果，不重新读取原始文件、不调用模型，也不会套用当前规则重新计算。</div>
        </div>
      </div>
    </div>
  </div>

  <div v-else-if="step === 2">
    <div class="panel">
      <div class="panel-head">
        <h3>第二步：产品与规则（当时使用）</h3>
        <span class="sub">产品范围、模板信息和规则集取自已保存批次</span>
      </div>
      <div class="panel-body">
        <div v-if="ruleDocText('classification') || ruleDocText('weight') || batchMeta.rulesetTitle" class="notice info">
          <span class="ni">i</span>
          <div>
            <div v-if="batchMeta.rulesetTitle">规则集：{{ batchMeta.rulesetTitle }}<span v-if="batchMeta.ruleset" class="mono dim"> · {{ batchMeta.ruleset }}</span></div>
            <div v-if="ruleDocText('classification')">分类规则：{{ ruleDocText("classification") }}</div>
            <div v-if="ruleDocText('weight')">风险权重规则：{{ ruleDocText("weight") }}</div>
          </div>
        </div>
        <div v-if="!hasProductInfo" class="notice warn">
          <span class="ni">!</span>
          <div><b>该批次未保存此步结果。</b> 没有保存产品范围、模板和规则集信息。</div>
        </div>
        <template v-else>
          <div class="table-wrap">
            <table class="tbl compact">
              <thead><tr><th>产品族</th><th>产品代码</th><th class="num">债项笔数</th><th>数据 Sheet</th><th>来源</th></tr></thead>
              <tbody>
                <tr v-for="row in productRows" :key="row.code">
                  <td><b>{{ row.label }}</b></td>
                  <td class="mono">{{ row.code || "—" }}</td>
                  <td class="num">{{ row.count }}</td>
                  <td class="mono dim">{{ row.sheet || "—" }}</td>
                  <td><span class="tag" :class="(PRODUCT_SCOPE_STATUS[row.source] || {}).tone || 'muted'">{{ (PRODUCT_SCOPE_STATUS[row.source] || {}).label || row.source }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="notice info" style="margin-top: 12px">
            <span class="ni">i</span>
            <div>
              模板编号 <span class="mono">{{ batchMeta.templateId || "—" }}</span>；导入批次 <span class="mono">{{ batchMeta.importBatchId || "—" }}</span>。
              <template v-if="!importInfo">该批次未保存产品选择记录，上表按当时每笔结果的产品代码推导。</template>
            </div>
          </div>
        </template>
        <div v-if="batchMeta.demo" class="notice warn"><span class="ni">!</span><div>该批次使用内置演示数据写入，标注为「{{ batchMeta.dataLabel || '演示数据' }}」，不能作为正式计量结果。</div></div>
      </div>
    </div>
  </div>

  <div v-else-if="step === 3">
    <div class="panel">
      <div class="panel-head">
        <h3>第三步：导入数据（当时结果）</h3>
        <span class="sub">只展示写入批次时保存的数据摘要，不重新读取原文件</span>
      </div>
      <div class="panel-body">
        <div v-if="importSummary && !importSummary.fileAvailable" class="notice warn">
          <span class="ni">!</span>
          <div><b>原始文件已过期，以下为当时计算结果。</b> 临时上传文件只在执行当时保留，历史批次不再重新读取文件。</div>
        </div>
        <div v-else-if="importSummary" class="notice info">
          <span class="ni">i</span>
          <div>原始导入文件仍在服务器留存（{{ importSummary.fileName || "已记录文件" }}）。查看模式只展示当时保存的结果，不会重新读取该文件。</div>
        </div>
        <div v-else-if="!rows.length" class="notice warn">
          <span class="ni">!</span>
          <div><b>该批次未保存此步结果。</b> 没有保存导入文件信息，也没有逐笔导入结果。</div>
        </div>
        <div v-else class="notice warn">
          <span class="ni">!</span>
          <div><b>该批次没有保存导入文件信息，以下为当时保存的计算结果。</b></div>
        </div>
        <div class="grid c4" style="margin: 14px 0">
          <div class="kpi accent"><div class="k-label">导入总记录数</div><div class="k-value">{{ importSummary ? importSummary.rowCount : summary.total }}</div><div class="k-foot">{{ importSummary ? (importSummary.fileName || "当时文件") : "按批次明细统计" }}</div></div>
          <div class="kpi"><div class="k-label">阻断错误</div><div class="k-value sm">{{ importSummary ? importSummary.errorCount : "—" }}</div><div class="k-foot">写入时必须为 0</div></div>
          <div class="kpi"><div class="k-label">警告</div><div class="k-value sm">{{ importSummary ? importSummary.warningCount : "—" }}</div><div class="k-foot">当时已确认</div></div>
          <div class="kpi"><div class="k-label">批次正常 / 异常</div><div class="k-value sm">{{ summary.ok }} / {{ summary.exception }}</div><div class="k-foot">来自批次汇总</div></div>
        </div>
        <div v-if="!rows.length" class="notice warn"><span class="ni">!</span><div>该批次未保存逐笔导入结果。</div></div>
        <template v-else>
          <div class="table-wrap">
            <table class="tbl compact">
              <thead><tr><th>数据 Sheet</th><th class="num">债项笔数</th><th>起始 Excel 行</th><th>结束 Excel 行</th></tr></thead>
              <tbody>
                <tr v-for="row in sourceRows" :key="row.sheet">
                  <td class="mono">{{ row.sheet }}</td>
                  <td class="num">{{ row.count }}</td>
                  <td class="num">{{ row.firstRow || "—" }}</td>
                  <td class="num">{{ row.lastRow || "—" }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="hint" style="margin-top: 10px">逐笔原始值没有随批次保存；需要看当时结果时，可在第五至第九步查看每笔的分类、权重、EAD、缓释和 RWA。</p>
        </template>
      </div>
    </div>
  </div>

  <div v-else-if="step === 4">
    <div class="panel">
      <div class="panel-head">
        <h3>第四步：字段映射（当时输入）</h3>
        <span class="sub">字段映射关系没有随批次保存，这里还原每笔进入计算时的规则输入字段</span>
      </div>
      <div class="panel-body">
        <div v-if="!hasFacts" class="notice warn">
          <span class="ni">!</span>
          <div><b>该批次未保存此步结果。</b> 当时没有把字段映射和规则输入字段写入 measure_line.detail。</div>
        </div>
        <template v-else>
          <div class="notice info">
            <span class="ni">i</span>
            <div>历史批次保存了每笔的规则输入字段（facts），但没有保存 Excel 列到标准字段的对应关系。下表字段值就是当时进入分类和权重计算的输入。</div>
          </div>
          <div class="table-wrap">
            <table class="tbl compact">
              <thead><tr><th>债项编号</th><th>客户名称</th><th>产品族</th><th>数据 Sheet</th><th class="num">规则输入字段数</th><th>操作</th></tr></thead>
              <tbody>
                <tr v-for="row in factRows" :key="row.loanId">
                  <td class="mono">{{ row.loanId }}</td>
                  <td>{{ row.name || "—" }}</td>
                  <td>{{ productLabel(row.product) }}</td>
                  <td class="mono dim">{{ row.source && row.source.sheet ? row.source.sheet : "—" }}</td>
                  <td class="num">{{ Object.keys(row.facts || {}).length }}</td>
                  <td><button type="button" class="btn sm" @click="openTrace(row)">查看字段值</button></td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>
    </div>
  </div>

  <div v-else-if="step === 5">
    <div class="panel">
      <div class="panel-head">
        <h3>第五步：暴露分类（当时结果）</h3>
        <span class="sub">暴露类别、命中节点和判定过程都来自批次保存的明细</span>
      </div>
      <div class="panel-body">
        <div v-if="!hasClassification" class="notice warn">
          <span class="ni">!</span>
          <div><b>该批次未保存此步结果。</b> 没有分类结论，也没有保存分类过程。</div>
        </div>
        <template v-else>
          <div v-if="!hasClassificationDetail" class="notice warn">
            <span class="ni">!</span>
            <div>该批次没有保存分类过程明细，以下仅显示当时保存的暴露类别。</div>
          </div>
          <div class="grid c4" style="margin-bottom: 14px">
            <div class="kpi accent"><div class="k-label">处理总数</div><div class="k-value">{{ summary.total }}</div></div>
            <div class="kpi"><div class="k-label">正常</div><div class="k-value sm">{{ summary.ok }}</div></div>
            <div class="kpi"><div class="k-label">待复核</div><div class="k-value sm">{{ summary.warning }}</div></div>
            <div class="kpi"><div class="k-label">异常</div><div class="k-value sm">{{ summary.exception }}</div></div>
          </div>
          <div class="table-wrap">
            <table class="tbl compact">
              <thead><tr><th>债项编号</th><th>客户名称</th><th>暴露类别</th><th>类别名称</th><th>命中节点</th><th>状态</th><th>异常</th><th>过程</th></tr></thead>
              <tbody>
                <tr v-for="row in classificationRows" :key="row.loanId">
                  <td class="mono">{{ row.loanId }}</td>
                  <td>{{ row.name || "—" }}</td>
                  <td><span class="tag" :class="row.exposureClass ? 'brand' : 'danger'">{{ row.exposureClass || "未分类" }}</span></td>
                  <td>{{ row.exposureSubClass || "—" }}</td>
                  <td class="mono">{{ (row.classification && (row.classification.ruleId || row.classification.ruleLabel)) || "—" }}</td>
                  <td><span class="tag" :class="statusTone(row.status)">{{ statusLabel(row.status) }}</span></td>
                  <td class="dim" style="max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap" :title="exceptionText(row)">{{ exceptionText(row) }}</td>
                  <td><button type="button" class="btn sm" :disabled="!row.hasDetail" @click="openTrace(row)">查看</button></td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="hint" style="margin-top: 10px">命中路径、异常说明和完整的分类判定过程，点每笔右侧「查看」在抽屉里展开。</p>
        </template>
      </div>
    </div>
  </div>

  <div v-else-if="step === 6">
    <div class="panel">
      <div class="panel-head">
        <h3>第六步：风险权重（当时结果）</h3>
        <span class="sub">风险权重、命中规则和判定过程都来自批次保存的明细</span>
      </div>
      <div class="panel-body">
        <div v-if="!hasWeight" class="notice warn">
          <span class="ni">!</span>
          <div><b>该批次未保存此步结果。</b> 没有风险权重，也没有保存权重过程。</div>
        </div>
        <template v-else>
          <div v-if="!hasWeightDetail" class="notice warn">
            <span class="ni">!</span>
            <div>该批次没有保存风险权重过程明细，以下仅显示当时保存的权重结果。</div>
          </div>
          <div class="table-wrap">
            <table class="tbl compact">
              <thead><tr><th>债项编号</th><th>产品族</th><th>暴露类别</th><th>风险权重</th><th>命中节点</th><th>状态</th><th>异常</th><th>过程</th></tr></thead>
              <tbody>
                <tr v-for="row in weightRows" :key="row.loanId">
                  <td class="mono">{{ row.loanId }}</td>
                  <td>{{ productLabel(row.product) }}</td>
                  <td>{{ row.exposureClass || "未分类" }}</td>
                  <td class="num">{{ row.riskWeight == null ? "人工复核" : pct(row.riskWeight) }}</td>
                  <td class="mono">{{ (row.weight && (row.weight.ruleId || row.weight.ruleLabel)) || "—" }}</td>
                  <td><span class="tag" :class="statusTone(row.status)">{{ statusLabel(row.status) }}</span></td>
                  <td class="dim" style="max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap" :title="exceptionText(row)">{{ exceptionText(row) }}</td>
                  <td><button type="button" class="btn sm" :disabled="!row.hasDetail" @click="openTrace(row)">查看</button></td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="hint" style="margin-top: 10px">命中路径、异常说明和完整的权重判定过程，点每笔右侧「查看」在抽屉里展开。</p>
        </template>
      </div>
    </div>
  </div>

  <div v-else-if="step === 7">
    <div class="panel">
      <div class="panel-head">
        <h3>第七步：EAD 计算（当时结果）</h3>
        <span class="sub">表内、表外和 EAD 都取自已保存批次；计算步骤展开在逐笔过程里</span>
      </div>
      <div class="panel-body">
        <div v-if="!hasEad" class="notice warn">
          <span class="ni">!</span>
          <div><b>该批次未保存此步结果。</b> 没有 EAD 数值，也没有保存 EAD 计算步骤。</div>
        </div>
        <template v-else>
          <div v-if="!hasEadDetail" class="notice warn">
            <span class="ni">!</span>
            <div>该批次没有保存 EAD 计算过程，以下仅显示当时保存的 EAD 结果。</div>
          </div>
          <div class="grid c4" style="margin-bottom: 14px">
            <div class="kpi accent"><div class="k-label">表内 EAD 合计</div><div class="k-value sm">{{ shortMoney(summary.onEad) }}</div><div class="k-foot">{{ money(summary.onEad) }}</div></div>
            <div class="kpi"><div class="k-label">表外 EAD 合计</div><div class="k-value sm">{{ shortMoney(summary.offEad) }}</div><div class="k-foot">{{ money(summary.offEad) }}</div></div>
            <div class="kpi"><div class="k-label">EAD 合计</div><div class="k-value sm">{{ shortMoney(summary.ead) }}</div><div class="k-foot">{{ money(summary.ead) }}</div></div>
            <div class="kpi"><div class="k-label">笔数</div><div class="k-value sm">{{ summary.total }}</div></div>
          </div>
          <div class="table-wrap">
            <table class="tbl compact cols-center">
              <thead><tr><th>债项编号</th><th>表内 EAD</th><th>表外 EAD</th><th>EAD</th><th>公式</th><th>步骤数</th><th>过程</th></tr></thead>
              <tbody>
                <tr v-for="row in eadRows" :key="row.loanId">
                  <td class="mono">{{ row.loanId }}</td>
                  <td class="num">{{ money(row.onEad) }}</td>
                  <td class="num">{{ money(row.offEad) }}</td>
                  <td class="num">{{ money(row.ead) }}</td>
                  <td>{{ row.eadFormula || "—" }}</td>
                  <td class="num">{{ row.eadSteps.length || "—" }}</td>
                  <td><button type="button" class="btn sm" :disabled="!row.hasDetail" @click="openTrace(row)">查看</button></td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>
    </div>
  </div>

  <div v-else-if="step === 8">
    <div class="panel">
      <div class="panel-head">
        <h3>第八步：信用风险缓释（当时结果）</h3>
        <span class="sub">缓释结论和说明来自批次保存的逐笔明细</span>
      </div>
      <div class="panel-body">
        <div v-if="!hasCrm" class="notice warn">
          <span class="ni">!</span>
          <div><b>该批次未保存此步结果。</b> 没有保存每笔的信用风险缓释结论。</div>
        </div>
        <template v-else>
          <div class="table-wrap">
            <table class="tbl compact">
              <thead><tr><th>债项编号</th><th>产品</th><th>结论</th><th>说明</th><th>过程</th></tr></thead>
              <tbody>
                <tr v-for="row in crmRows" :key="row.loanId">
                  <td class="mono">{{ row.loanId }}</td>
                  <td>{{ productLabel(row.product) }}</td>
                  <td><span class="tag" :class="crmTone(row)">{{ crmLabel(row) }}</span></td>
                  <td>{{ row.crm && row.crm.note ? row.crm.note : "—" }}</td>
                  <td><button type="button" class="btn sm" @click="openTrace(row)">查看</button></td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>
    </div>
  </div>

  <div v-else-if="step === 9">
    <div class="panel">
      <div class="panel-head">
        <h3>第九步：RWA 结果（当时结果）</h3>
        <span class="sub">批次汇总和逐笔 RWA 都取自已保存批次，不会重新计算</span>
      </div>
      <div class="panel-body">
        <div v-if="!hasRwa" class="notice warn">
          <span class="ni">!</span>
          <div><b>该批次未保存此步结果。</b> 没有保存逐笔 RWA 结果。</div>
        </div>
        <template v-else>
          <div class="grid c4" style="margin-bottom: 14px">
            <div class="kpi accent"><div class="k-label">EAD 合计</div><div class="k-value">{{ shortMoney(summary.ead) }}</div><div class="k-foot">{{ money(summary.ead) }}</div></div>
            <div class="kpi"><div class="k-label">信用风险 RWA</div><div class="k-value">{{ shortMoney(summary.rwa) }}</div><div class="k-foot">{{ money(summary.rwa) }}</div></div>
            <div class="kpi"><div class="k-label">平均权重</div><div class="k-value sm">{{ pct(summary.rwaRate) }}</div></div>
            <div class="kpi"><div class="k-label">异常 / 待复核</div><div class="k-value sm">{{ summary.exception }} / {{ summary.warning }}</div></div>
          </div>
          <div class="notice" :class="totalsMatch ? 'ok' : 'warn'">
            <span class="ni">{{ totalsMatch ? "✓" : "!" }}</span>
            <div>
              批次汇总 EAD {{ money(summary.ead) }}、RWA {{ money(summary.rwa) }}；
              明细合计 EAD {{ money(lineTotals.ead) }}、RWA {{ money(lineTotals.rwa) }}。
              {{ totalsMatch ? "两者一致。" : "两者不一致，请以批次汇总为准并联系管理员核查。" }}
            </div>
          </div>
          <div class="table-wrap" style="margin-top: 12px">
            <table class="tbl compact cols-center">
              <thead><tr><th>债项编号</th><th>暴露大类</th><th>风险权重</th><th>EAD</th><th>RWA</th><th>步骤数</th><th>过程</th></tr></thead>
              <tbody>
                <tr v-for="row in rows" :key="row.loanId">
                  <td class="mono">{{ row.loanId }}</td>
                  <td>{{ row.exposureClass || "未分类" }}</td>
                  <td class="num">{{ pct(row.riskWeight) }}</td>
                  <td class="num">{{ money(row.ead) }}</td>
                  <td class="num">{{ money(row.rwa) }}</td>
                  <td class="num">{{ row.rwaSteps.length || "—" }}</td>
                  <td><button type="button" class="btn sm" :disabled="!row.hasDetail" @click="openTrace(row)">查看</button></td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>
    </div>
  </div>

  <Drawer :open="!!traceRow" wide :title="traceRow ? '债项 ' + traceRow.loanId + ' · 当时计算过程' : '当时计算过程'" @close="closeTrace">
    <template v-if="traceRow">
      <div class="grid c2" style="margin-bottom: 12px">
        <div class="kpi"><div class="k-label">产品族</div><div class="k-value sm">{{ productLabel(traceRow.product) }}</div></div>
        <div class="kpi"><div class="k-label">暴露类别</div><div class="k-value sm">{{ traceRow.exposureClass || "未分类" }}</div></div>
        <div class="kpi"><div class="k-label">风险权重</div><div class="k-value sm">{{ traceRow.riskWeight == null ? "人工复核" : pct(traceRow.riskWeight) }}</div></div>
        <div class="kpi"><div class="k-label">状态</div><div class="k-value sm">{{ statusLabel(traceRow.status) }}</div></div>
      </div>
      <p v-if="traceRow.exceptions.length" class="notice warn">
        <span class="ni">!</span><div>{{ exceptionText(traceRow) }}</div>
      </p>
      <h4>暴露分类命中</h4>
      <pre v-if="traceRow.classification" class="codeblock">{{ JSON.stringify(traceRow.classification, null, 2) }}</pre>
      <p v-else class="hint">该批次未保存分类过程。</p>
      <h4>风险权重命中</h4>
      <pre v-if="traceRow.weight" class="codeblock">{{ JSON.stringify(traceRow.weight, null, 2) }}</pre>
      <p v-else class="hint">该批次未保存风险权重过程。</p>
      <h4>字段值</h4>
      <pre v-if="traceRow.facts" class="codeblock">{{ JSON.stringify(traceRow.facts, null, 2) }}</pre>
      <p v-else class="hint">该批次未保存规则输入字段。</p>
      <h4>EAD 计算步骤</h4>
      <div v-if="traceRow.eadSteps.length" class="table-wrap">
        <table class="tbl compact">
          <thead><tr><th class="num">#</th><th>项目</th><th class="num">数值</th><th>显示</th></tr></thead>
          <tbody>
            <tr v-for="item in traceRow.eadSteps" :key="item.n">
              <td class="num">{{ item.n }}</td>
              <td class="mono">{{ item.label }}</td>
              <td class="num">{{ item.value == null ? "—" : money(item.value) }}</td>
              <td>{{ item.display == null ? "—" : item.display }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="hint">该批次未保存 EAD 计算步骤。</p>
      <h4>RWA 计算步骤</h4>
      <div v-if="traceRow.rwaSteps.length" class="table-wrap">
        <table class="tbl compact">
          <thead><tr><th class="num">#</th><th>项目</th><th class="num">数值</th><th>显示</th></tr></thead>
          <tbody>
            <tr v-for="item in traceRow.rwaSteps" :key="item.n">
              <td class="num">{{ item.n }}</td>
              <td class="mono">{{ item.label }}</td>
              <td class="num">{{ item.value == null ? "—" : money(item.value) }}</td>
              <td>{{ item.display == null ? "—" : item.display }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="hint">该批次未保存 RWA 计算步骤；未拆分时 RWA 按 EAD × 风险权重计算。</p>
      <h4>信用风险缓释</h4>
      <pre v-if="traceRow.crm" class="codeblock">{{ JSON.stringify(traceRow.crm, null, 2) }}</pre>
      <p v-else class="hint">该批次未保存信用风险缓释结果。</p>
      <h4>原始定位</h4>
      <p class="hint">
        <template v-if="traceRow.source">Sheet {{ traceRow.source.sheet || "—" }} · 第 {{ traceRow.source.excelRow || "—" }} 行</template>
        <template v-else>该批次未保存原始行号。</template>
      </p>
    </template>
  </Drawer>
</template>

<style scoped>
.hint { color: var(--muted); font-size: 12px; }
</style>
