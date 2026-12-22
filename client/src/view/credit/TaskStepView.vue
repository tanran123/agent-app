<script setup>
import { computed, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  assignTaskDebts, confirmFinancialReport, createFinancialReport, createImportBatch, exportTaskDebts, uploadRawFile,
  fetchAnalyses, fetchAnalysisTasks, fetchAuditTask, fetchDebtDetail,
  fetchDeliverables, fetchFinancialReport, fetchFinancialReports, fetchImportBatches, fetchJudgments, fetchMarkdownDocs, fetchProjectMembers,
  fetchRawFiles, fetchRunLogs, fetchTaskChanges, fetchTaskCustomers, fetchTaskDebts, fetchTaskOverview, fetchTaskScope,
  parseRawFile, recycleDebt, runAnalyses, saveAuditTask, saveDebtReview, saveFinancialLines, saveTaskScope, watchDebt
} from "@/api/credit";
import { DEBT_TABS, TASK_INNER } from "@/utils/nav";
import AsyncView from "@/components/AsyncView.vue";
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
const scopeIds = ref([]);
const assignName = ref("");
const pickedDebts = ref([]);
const reportForm = ref(null);
const reportDetail = ref(null);
const reportLine = ref({ accountCode: "", currentValue: "", priorValue: "" });
let pollTimer = null;

function stopPoll() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function startPoll() {
  if (pollTimer) return;
  pollTimer = setInterval(() => {
    if (view.value) view.value.reload();
  }, 3000);
}

function syncPoll(files) {
  if ((files || []).some((row) => row.parseStatus === "解析中")) startPoll();
  else stopPoll();
}

onUnmounted(stopPoll);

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
    scopeIds.value = scope.productIds.slice();
    syncPoll(files);
    return { task, overview, members, files, debts: overview.debts, scope, changes, logs };
  }
  if (step.value === "w2") return { task, batches: await fetchImportBatches(id), debts: await fetchTaskDebts(id) };
  if (step.value === "w3" || step.value === "w8") {
    const files = await fetchRawFiles(id);
    syncPoll(files);
    return { task, files, docs: await fetchMarkdownDocs(id), debts: await fetchTaskDebts(id) };
  }
  if (step.value === "w4") {
    return {
      task,
      customers: await fetchTaskCustomers(id),
      debts: await fetchTaskDebts(id),
      reports: await fetchFinancialReports(id)
    };
  }
  if (step.value === "w5") {
    const debts = await fetchTaskDebts(id);
    if (route.query.debt) detail.value = await fetchDebtDetail(String(route.query.debt));
    const files = await fetchRawFiles(id);
    syncPoll(files);
    return { task, debts, files };
  }
  if (step.value === "w6") {
    return { task, analysisTasks: await fetchAnalysisTasks(id), analyses: await fetchAnalyses(id), judgments: await fetchJudgments(id) };
  }
  return { task, debts: await fetchTaskDebts(id), deliverables: await fetchDeliverables(id) };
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

async function uploadPicked(event) {
  const file = event.target && event.target.files && event.target.files[0];
  if (event.target) event.target.value = "";
  if (!file) return;
  error.value = "";
  try {
    const contentBase64 = await readBase64(file);
    const debts = await fetchTaskDebts(taskId.value);
    await uploadRawFile(taskId.value, {
      name: file.name,
      contentBase64,
      format: (file.name.split(".").pop() || "").toUpperCase(),
      debtIds: debts.map((row) => row.id)
    });
    if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}

async function parseFile(id) {
  const ok = await askConfirm("确认调用大模型解析该文件？将抽出审计信息项并保存 Markdown。", { title: "解析资料", confirmText: "确认解析" });
  if (!ok) return;
  await run(() => parseRawFile(id));
  startPoll();
}

async function addBatch() {
  const ok = await askConfirm("确认写入通过校验的记录？变动借据需重新审阅。", { title: "确认导入", confirmText: "确认导入" });
  if (!ok) return;
  await run(() => createImportBatch(taskId.value, { name: "追加新借据" }));
}

async function runAnalysesConfirm() {
  const ok = await askConfirm("确认执行待执行分析任务？未经确认不会改写已锁定结论。", { title: "执行分析", confirmText: "确认执行" });
  if (!ok) return;
  await run(() => runAnalyses(taskId.value));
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

watch(() => [route.params.taskId, route.params.step, route.query.debt].join("|"), () => {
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
        <div v-if="inner.length" class="hs-tabs">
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
            <button type="button" class="v75-btn" @click="go('w3')">上传资料</button>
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
          <div class="v75-box">
            <div class="v75-head"><h2>确认配置版本</h2><span class="v75-badge">{{ data.task.configVersion }}</span></div>
            <p class="v75-sub">任务沿用创建时锁定的配置。项目发布新版本后，已有任务保留原版本。</p>
            <p>规则 {{ data.task.ruleVersion }} · 锁定时间 {{ data.task.configLockedAt }}</p>
            <p>{{ data.task.objective }}</p>
          </div>
          <div class="v75-box">
            <div class="v75-head"><h3>任务产品范围</h3><button type="button" class="v75-btn navy" @click="persistScope">保存范围</button></div>
            <p class="v75-muted">勾选本任务覆盖的信贷产品。写入任务快照，不改项目配置版本。</p>
            <label v-for="row in data.scope.catalog" :key="row.id" style="display:block;margin:6px 0">
              <input type="checkbox" :value="row.id" v-model="scopeIds"> {{ row.name }} <span class="v75-muted">{{ row.code }} · {{ row.status }}</span>
            </label>
            <p v-if="!data.scope.catalog.length" class="v75-muted">项目尚无产品。请先在信贷产品配置中维护。</p>
          </div>
        </template>

        <template v-else-if="step === 'w2'">
          <div class="v75-box">
            <div class="v75-head">
              <h2>审计清单导入</h2>
              <button type="button" class="v75-btn navy" @click="addBatch">追加新借据</button>
            </div>
            <table class="v75-table">
              <thead><tr><th>批次</th><th>状态</th></tr></thead>
              <tbody>
                <tr v-if="!data.batches.length"><td colspan="2" class="v75-muted">暂无导入批次。可用「追加新借据」写入通过行。</td></tr>
                <tr v-for="row in data.batches" :key="row.id"><td>{{ row.name }}</td><td>{{ row.status }}</td></tr>
              </tbody>
            </table>
          </div>
          <div class="v75-box">
            <div class="v75-head"><h3>任务清单 · {{ data.debts.length }}</h3></div>
            <table class="v75-table">
              <thead><tr><th>借据</th><th>客户</th><th>产品</th><th>余额(万元)</th></tr></thead>
              <tbody>
                <tr v-if="!data.debts.length"><td colspan="4" class="v75-muted">暂无在审借据。先导入清单。</td></tr>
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
              <input ref="filePick" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.md,.csv,image/*" style="display:none" @change="uploadPicked">
              <button type="button" class="v75-btn navy" @click="filePick && filePick.click()">上传资料</button>
            </div>
            <table class="v75-table">
              <thead><tr><th>原件 / 解析文件</th><th>类型</th><th>正文状态</th><th>上传时间 / 人员</th><th></th></tr></thead>
              <tbody>
                <tr v-if="!data.files.length"><td colspan="5" class="v75-muted">暂无原始资料。请先上传 PDF、票据图片或文本。</td></tr>
                <tr v-for="row in data.files" :key="row.id" class="clickable" @click="selectedFile = row; docTab = '原始文件'">
                  <td>{{ row.name }}<div class="v75-muted">{{ row.mdId || '待导入解析正文' }}</div></td>
                  <td>{{ row.format || '—' }}</td>
                  <td>{{ row.parseStatus }}</td>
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
          <div v-if="!detail" class="hs-card">
            <div class="hs-card-h">
              <h2>借据审阅 · {{ data.debts.length }}</h2>
              <button type="button" class="hs-btn" @click="downloadDebts">导出清单</button>
            </div>
            <div class="hs-filters pad">
              <input v-model="query" placeholder="搜索借据、客户、合同或审阅人">
              <select v-model="reviewFilter">
                <option value="">审阅状态</option>
                <option v-for="item in [...new Set(data.debts.map((row) => row.reviewStatus).filter(Boolean))]" :key="item" :value="item">{{ item }}</option>
              </select>
              <select v-model="classFilter">
                <option value="">银行分类</option>
                <option v-for="item in [...new Set(data.debts.map((row) => row.bankFiveTier).filter(Boolean))]" :key="item" :value="item">{{ item }}</option>
              </select>
            </div>
            <div v-if="!data.debts.length" class="hs-empty">
              暂无在审借据。请先导入清单。
              <div class="hs-actions" style="justify-content: center; margin-top: 12px">
                <button type="button" class="hs-btn navy" @click="go('w2')">去导入清单</button>
              </div>
            </div>
            <table v-else class="hs-table dense">
              <thead><tr><th>客户 / 借据</th><th>产品 / 余额</th><th>信息提取</th><th>分类分析</th><th>五级分类</th><th>审阅状态</th><th></th></tr></thead>
              <tbody>
                <tr v-for="row in data.debts.filter((item) => (!query || [item.debtNo, item.customerName, item.assignee, item.contractNo].join(' ').includes(query)) && (!reviewFilter || item.reviewStatus === reviewFilter) && (!classFilter || item.bankFiveTier === classFilter))" :key="row.id" class="clickable" @click="openDebt(row)">
                  <td>{{ row.customerName }}<div class="hs-muted mono">{{ row.debtNo }} · {{ row.contractNo }}</div></td>
                  <td>{{ row.productName }}<div class="hs-muted">{{ row.balanceWan }} 万元</div></td>
                  <td>{{ row.profileStatus || '待提取' }}</td>
                  <td>{{ row.analysisVersion || '待分析' }}</td>
                  <td>银行 {{ row.bankFiveTier }}<div class="hs-muted">建议 {{ row.suggestedClass || '—' }}</div></td>
                  <td><span class="hs-badge" :class="row.reviewStatus === '已完成' || row.locked ? 'ok' : 'warn'">{{ row.reviewStatus }}</span></td>
                  <td><button type="button" class="hs-link" @click.stop="openDebt(row)">进入审阅</button></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="v75-stack">
            <div class="v75-box">
              <div class="v75-head">
                <div>
                  <h2>{{ detail.debt.debtNo }} · {{ detail.debt.customerName }}</h2>
                  <p class="v75-sub">{{ detail.debt.productName }} · 银行 {{ detail.debt.bankFiveTier }} · 建议 {{ detail.debt.suggestedClass }}</p>
                </div>
                <div class="v75-row">
                  <button type="button" class="v75-btn" @click="toggleWatch(detail.debt)">{{ detail.debt.watched ? '取消关注' : '关注' }}</button>
                  <button type="button" class="v75-btn" @click="toggleRecycle(detail.debt)">{{ detail.debt.recycled ? '取消回收' : '回收' }}</button>
                  <button type="button" class="v75-btn" @click="closeDebt">返回清单</button>
                </div>
              </div>
              <div class="v75-debt-tabs">
                <button v-for="(item, index) in DEBT_TABS" :key="item" type="button" :class="{ on: debtTab === index }" @click="debtTab = index">{{ item }}</button>
              </div>
            </div>
            <div class="v75-box">
              <template v-if="debtTab === 0">
                <p>{{ detail.debt.conclusionBasis }}</p>
                <p class="v75-muted">余额 {{ detail.debt.balanceWan }} 万元 · 逾期 {{ detail.debt.overdueDays }} 天 · {{ detail.debt.reviewStatus }}</p>
              </template>
              <template v-else-if="debtTab === 1">
                <p v-for="file in relatedFiles(data.files, detail.debt)" :key="file.id">{{ file.name }} · {{ file.parseStatus }}</p>
              </template>
              <template v-else-if="debtTab === 2">
                <p class="v75-muted">来自 PDF / 票据的 AI 抽取结果。缺证据为空，已核实值不会被覆盖。</p>
                <table class="v75-table">
                  <thead><tr><th>信息项</th><th>取值</th><th>原文</th><th>状态</th></tr></thead>
                  <tbody>
                    <tr v-if="!(detail.extractions || []).length"><td colspan="4" class="v75-muted">暂无抽取结果。请先在资料库上传并解析。</td></tr>
                    <tr v-for="item in detail.extractions || []" :key="item.key || item.name">
                      <td>{{ item.name || item.field || item.key }}<div class="v75-muted">{{ item.key }}</div></td>
                      <td>{{ item.value == null || item.value === '' ? '—' : item.value }}</td>
                      <td>{{ item.quote || item.source || '—' }}</td>
                      <td>{{ item.status || '待核实' }}</td>
                    </tr>
                  </tbody>
                </table>
              </template>
              <template v-else-if="debtTab === 3">
                <pre class="v75-pre">{{ detail.financials ? JSON.stringify(detail.financials, null, 2) : '暂无财务快照' }}</pre>
              </template>
              <template v-else-if="debtTab === 4">
                <p v-for="dim in (detail.profile && detail.profile.dimensions) || []" :key="dim.code">{{ dim.code }} {{ dim.title }} · {{ dim.status }} · {{ dim.summary }}</p>
              </template>
              <template v-else-if="debtTab === 5">
                <p v-for="rule in detail.rules || []" :key="rule.ruleNo || rule">{{ rule.ruleNo || rule }} {{ rule.name || '' }} {{ rule.result || '' }}</p>
              </template>
              <template v-else-if="debtTab === 6">
                <p>{{ detail.debt.conclusionType }}</p>
                <p>{{ detail.debt.conclusionBasis }}</p>
                <div class="hs-actions">
                  <button type="button" class="hs-btn navy" :disabled="detail.debt.locked" @click="submitReview(true)">完成认定</button>
                </div>
              </template>
              <template v-else>
                <p class="v75-muted">分析版本 {{ detail.debt.analysisVersion }} · 更新 {{ detail.debt.updatedAt }}</p>
              </template>
            </div>
          </div>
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
    </template>
  </AsyncView>
</template>
