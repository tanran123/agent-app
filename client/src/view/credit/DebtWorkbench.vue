<script setup>
import { computed, onUnmounted, ref, watch } from "vue";
import { fetchDebtHistory, saveDebtReview, watchDebt } from "@/api/credit";
import Drawer from "@/components/Drawer.vue";
import { askConfirm } from "@/utils/confirm";
import { currentUser } from "@/utils/auth";

const FIVE = ["正常", "关注", "次级", "可疑", "损失"];
const STAGES = ["未判断", "第一阶段", "第二阶段", "第三阶段"];

const props = defineProps({
  detail: { type: Object, required: true },
  files: { type: Array, default: () => [] },
  docs: { type: Array, default: () => [] },
  taskId: { type: String, default: "" }
});
const emit = defineEmits(["close", "switch", "go", "upload", "plan", "updated", "error"]);

const showItems = ref(true);
const showFin = ref(true);
const showRules = ref(true);
const dirMode = ref("open");
const rightMode = ref("normal");
const judgeTab = ref("判定");
const tableTab = ref("items");
const search = ref("");
const statusFilter = ref("");
const expand = ref("default");
const full = ref(false);
const moreOpen = ref(false);
const histOpen = ref(false);
const histTab = ref("时间轴");
const hist = ref({ adoptedRun: "", batches: [], jobs: [], timeline: [], extractHint: 0 });
const histLeft = ref("");
const histRight = ref("");
const histJob = ref("");
const HIST_TABS = ["时间轴", "批次对比", "执行记录"];
const execOpen = ref(false);
const fieldOpen = ref(null);
const editKey = ref("");
const editValue = ref("");
const editReason = ref("");
const dirtyEdits = ref({});
const form = ref({ auditorClass: "", auditorStage: "未判断", opinion: "", diffReason: "", notes: "" });
const saving = ref(false);
const aiQ = ref("");
const aiScope = ref("本笔借据");
const aiQuery = ref("");
const noteCat = ref("综合");
const noteDraft = ref("");
const proofs = ref([]);
const noteItems = ref([]);
const draftAt = ref("");
const basisOpen = ref(false);
const todoOpen = ref(false);
const evFilter = ref("查找原文");
const NOTE_CATS = ["综合", "经营", "财务", "履约", "担保"];
const AI_SCOPES = ["本笔借据", "当前客户", "当前任务", "当前文件"];
const AI_CHIPS = ["逾期", "担保", "诉讼", "现金流"];
let draftTimer = null;

const debt = computed(() => props.detail.debt || {});
const wb = computed(() => props.detail.workbook || { groups: [], statements: [], metricGroups: [], ruleGroups: [], siblings: [], form: {} });
const siblings = computed(() => wb.value.siblings || []);
const index = computed(() => Math.max(0, siblings.value.findIndex((row) => row.id === debt.value.id)));
const prev = computed(() => siblings.value[index.value - 1] || null);
const next = computed(() => siblings.value[index.value + 1] || null);
const locked = computed(() => !!debt.value.locked);
const needDiff = computed(() => {
  const suggested = debt.value.suggestedClass;
  return suggested && form.value.auditorClass && form.value.auditorClass !== suggested;
});
const groups = computed(() => (wb.value.groups || []).map((group, i) => ({
  ...group,
  seq: String(i + 1).padStart(2, "0"),
  title: String(i + 1) + " " + (group.label || group.name)
})));
const filteredGroups = computed(() => groups.value.map((group) => {
  const q = search.value.trim();
  const items = (group.items || []).filter((item) => {
    if (statusFilter.value && item.status !== statusFilter.value) return false;
    if (!q) return true;
    return [item.name, item.key, item.value, item.source].join(" ").includes(q);
  });
  return { ...group, items };
}).filter((group) => group.items.length || !search.value));
const activeGroup = computed(() => {
  if (tableTab.value.startsWith("g:")) return filteredGroups.value.find((group) => group.id === tableTab.value.slice(2)) || filteredGroups.value[0];
  return filteredGroups.value[0];
});
const gotCount = computed(() => wb.value.gotCount || 0);
const totalCount = computed(() => wb.value.totalCount || 0);
function fileLinked(file) {
  const d = debt.value;
  const ids = Array.isArray(file.debtIds) ? file.debtIds.map(String) : [];
  if (ids.includes(String(d.id))) return true;
  const blob = [file.name, file.path, file.matchedDebt, file.matchedCustomer].join(" ");
  if (d.debtNo && blob.includes(d.debtNo)) return true;
  if (d.customerName && blob.includes(d.customerName)) return true;
  const short = String(d.customerName || "").slice(0, 2);
  return short.length >= 2 && blob.includes(short);
}
const relatedFiles = computed(() => (props.files || []).filter(fileLinked));
const fileCount = computed(() => wb.value.fileCount || relatedFiles.value.length);
const dirtyCount = computed(() => Object.keys(dirtyEdits.value).length);
const relatedDocs = computed(() => (props.docs || []).filter((row) => {
  const text = String(row.fileName || "") + " " + (row.body || "") + " " + (row.matchedDebt || "") + " " + (row.matchedCustomer || "");
  return text.includes(debt.value.debtNo || "") || text.includes(debt.value.customerName || "");
}));
const scopedDocs = computed(() => {
  if (aiScope.value === "当前任务") return props.docs || [];
  if (aiScope.value === "当前客户") {
    return (props.docs || []).filter((row) => {
      const blob = String(row.fileName || "") + (row.body || "") + (row.matchedCustomer || "");
      return blob.includes(debt.value.customerName || "");
    });
  }
  if (aiScope.value === "当前文件") return relatedDocs.value.slice(0, 1);
  return relatedDocs.value;
});
const aiHits = computed(() => {
  const q = (aiQuery.value || aiQ.value).trim();
  const pool = scopedDocs.value;
  if (!q) return [];
  const hits = [];
  for (const row of pool) {
    const lines = String(row.body || "").split(/\n/);
    lines.forEach((line, i) => {
      if (line.includes(q)) hits.push({ id: row.id, fileName: row.fileName, line, i: i + 1, body: row.body });
    });
    if (!lines.length && String(row.fileName || "").includes(q)) hits.push({ id: row.id, fileName: row.fileName, line: row.fileName, i: 0, body: row.body });
  }
  return hits.slice(0, 20);
});
const hitRules = computed(() => (wb.value.ruleGroups || []).flatMap((group) => (group.items || []).filter((item) => item.result === "命中")));
const pendingRules = computed(() => (wb.value.ruleGroups || []).flatMap((group) => (group.items || []).filter((item) => item.result === "待核实")));
const debtSummary = computed(() => {
  const row = debt.value;
  return (row.customerName || "") + "的" + (row.productName || "贷款") + "余额为 " + Number(row.balanceWan || 0).toLocaleString("zh-CN") + " 万元，银行分类为" + (row.bankFiveTier || "未记录") + "。重点关注逾期 " + (row.overdueDays ?? "—") + " 天。本批次命中 " + (wb.value.hitCount || 0) + " 条规则，" + (wb.value.pendingCount || 0) + " 条待核实，系统建议为" + (row.suggestedClass || "未分析") + "。";
});
const draftHint = computed(() => {
  if (dirtyCount.value) return "请先保存底表修改";
  if (locked.value) return "已完成人工判定";
  if (draftAt.value) return "本地草稿已保存 · " + String(draftAt.value).slice(-8);
  return "输入后自动保存草稿";
});
const citeableItems = computed(() => (wb.value.groups || []).flatMap((group) => group.items || []).filter((item) => item.value && item.value !== "—"));

watch(() => props.detail, (value) => {
  const src = (value && value.workbook && value.workbook.form) || {};
  form.value = {
    auditorClass: src.auditorClass || "",
    auditorStage: src.auditorStage || "未判断",
    opinion: src.opinion || "",
    diffReason: src.diffReason || "",
    notes: src.notes || ""
  };
  proofs.value = Array.isArray(value && value.evidences) ? value.evidences.slice() : [];
  noteItems.value = Array.isArray(src.noteItems) ? src.noteItems.slice() : [];
  dirtyEdits.value = {};
  editKey.value = "";
  const local = readLocalDraft(value && value.debt && value.debt.id);
  if (local && !value.debt.locked) {
    form.value = { ...form.value, ...local.form };
    if (Array.isArray(local.proofs)) proofs.value = local.proofs;
    if (Array.isArray(local.noteItems)) noteItems.value = local.noteItems;
    draftAt.value = local.at || "";
  }
}, { immediate: true });

watch([form, proofs, noteItems], () => {
  if (locked.value) return;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(writeLocalDraft, 500);
}, { deep: true });

onUnmounted(() => clearTimeout(draftTimer));

function actor() {
  const user = currentUser();
  return (user && (user.name || user.username)) || "审计人员";
}

function nowStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
}

function draftKey(id) {
  return "rwa-debt-draft-" + (id || debt.value.id);
}

function readLocalDraft(id) {
  try {
    const raw = localStorage.getItem(draftKey(id));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeLocalDraft() {
  draftAt.value = nowStamp();
  try {
    localStorage.setItem(draftKey(), JSON.stringify({
      at: draftAt.value,
      form: form.value,
      proofs: proofs.value,
      noteItems: noteItems.value
    }));
  } catch {
    draftAt.value = "";
  }
}

function fail(err) {
  emit("error", err && err.message ? err.message : String(err || "操作失败"));
}

function reviewBody(extra) {
  return {
    reviewStatus: extra.reviewStatus || debt.value.reviewStatus || "审阅中",
    locked: !!extra.locked,
    auditorClass: form.value.auditorClass,
    auditorStage: form.value.auditorStage,
    conclusionBasis: form.value.opinion,
    diffReason: form.value.diffReason,
    notes: form.value.notes,
    noteItems: noteItems.value,
    evidences: proofs.value,
    fieldEdits: dirtyEdits.value,
    adoptedRun: extra.adoptedRun != null ? extra.adoptedRun : (debt.value.adoptedRun || (wb.value.form && wb.value.form.adoptedRun) || ""),
    actor: actor()
  };
}

async function persist(body, confirmText) {
  if (confirmText) {
    const ok = await askConfirm(confirmText, { title: "审计判定", confirmText: "确认" });
    if (!ok) return null;
  }
  saving.value = true;
  try {
    const nextDetail = await saveDebtReview(debt.value.id, body);
    emit("updated", nextDetail);
    if (body.locked) {
      try { localStorage.removeItem(draftKey()); } catch { /* keep */ }
    }
    return nextDetail;
  } catch (err) {
    fail(err);
    return null;
  } finally {
    saving.value = false;
  }
}

async function saveDraft() {
  writeLocalDraft();
  await persist(reviewBody({ reviewStatus: "审阅中", locked: false }));
}

async function complete(goNext) {
  if (!form.value.auditorClass) {
    emit("error", "请选择五级分类");
    return;
  }
  if (!String(form.value.opinion || "").trim()) {
    emit("error", "请填写审计意见");
    return;
  }
  if (needDiff.value && !String(form.value.diffReason || "").trim()) {
    emit("error", "与分析建议不同时请填写原因");
    return;
  }
  if (dirtyCount.value) {
    emit("error", "请先保存底表修改");
    return;
  }
  const saved = await persist(reviewBody({ reviewStatus: "已完成", locked: true }), goNext ? "确认完成本笔并进入下一笔？" : "确认完成认定并锁定本笔借据？");
  if (saved && goNext && next.value) emit("switch", next.value.id);
}

function adopt() {
  form.value.auditorClass = debt.value.suggestedClass || "";
  if (debt.value.suggestedStage) form.value.auditorStage = debt.value.suggestedStage;
}

function appendOpinion(text) {
  const chunk = String(text || "").trim();
  if (!chunk || locked.value) return;
  form.value.opinion = [form.value.opinion, chunk].filter(Boolean).join("\n");
  judgeTab.value = "判定";
}

function appendSummary() {
  appendOpinion(debtSummary.value);
}

function addNote(text, cat) {
  const body = String(text || "").trim();
  if (!body) return;
  noteItems.value = [{ cat: cat || noteCat.value || "综合", text: body, time: nowStamp(), by: actor() }, ...noteItems.value];
  form.value.notes = noteItems.value.map((row) => row.text).join("\n");
}

function saveNote() {
  if (!String(noteDraft.value || "").trim()) return;
  addNote(noteDraft.value, noteCat.value);
  noteDraft.value = "";
}

function proofTitle(row) {
  return row.name || row.doc || row.field || "证据";
}

function proofText(row) {
  return row.text || row.quote || row.snippet || row.value || "";
}

function proofWhere(row) {
  return [row.location, row.source, row.page, row.by, row.time].filter(Boolean).join(" · ");
}

function cite(name, text, extra) {
  if (locked.value) return;
  proofs.value = [{
    name: name || "证据",
    text: String(text || ""),
    rule: (extra && extra.rule) || "综合判断",
    location: (extra && extra.location) || "",
    by: actor(),
    time: nowStamp(),
    file: (extra && extra.file) || "",
    key: (extra && extra.key) || ""
  }, ...proofs.value];
}

function citeItem(item) {
  cite(item.name, displayValue(item), { location: item.source, key: item.key, rule: "综合判断" });
  judgeTab.value = "证据";
}

function removeProof(i) {
  if (locked.value) return;
  proofs.value = proofs.value.filter((_, index) => index !== i);
}

function runAiChip(word) {
  aiQ.value = word;
  aiQuery.value = word;
}

function openBasis() {
  basisOpen.value = true;
}

async function openHist(tab) {
  histTab.value = tab || "时间轴";
  histOpen.value = true;
  try {
    const data = await fetchDebtHistory(debt.value.id);
    hist.value = data || { adoptedRun: "", batches: [], jobs: [], timeline: [], extractHint: 0 };
    const runs = hist.value.batches || [];
    histLeft.value = (runs[1] && runs[1].id) || "";
    histRight.value = (runs[0] && runs[0].id) || "";
  } catch (err) {
    fail(err);
  }
}

function runLabel(row) {
  return [row.no || row.id, row.version, row.at].filter(Boolean).join(" · ");
}

function sourceLabel(item) {
  if (item.source === "Excel") return "Excel批量导入";
  if (item.source === "AI") return "提取文本";
  if (String(item.source || "").includes("财务")) return "财务分析输出";
  return item.source || "Excel批量导入";
}

function resultClass(text) {
  if (text === "命中") return "pill61 hit61";
  if (text === "未命中") return "pill61 miss61";
  if (text === "待核实") return "pill61 doing61";
  return "pill61";
}

const histItems = computed(() => (wb.value.groups || []).flatMap((group) => group.items || []));
const histCompare = computed(() => {
  const runs = hist.value.batches || [];
  const left = runs.find((row) => row.id === histLeft.value) || runs[1];
  const right = runs.find((row) => row.id === histRight.value) || runs[0];
  if (!left || !right) return [];
  const nos = [...new Set([...(left.rules || []).map((row) => row.no), ...(right.rules || []).map((row) => row.no)])];
  const cell = (batch, no) => {
    const hit = (batch.rules || []).find((row) => row.no === no);
    return hit ? (hit.hit + " " + (hit.terms || []).join(" ")).trim() : "无此规则";
  };
  const rows = [
    ["配置版本", left.version, right.version],
    ["关联资料", left.docs, right.docs],
    ["系统参考", left.suggest || "未分析", right.suggest || "未分析"],
    ["命中规则", left.hitCount, right.hitCount]
  ];
  for (const no of nos) {
    const a = cell(left, no);
    const b = cell(right, no);
    if (a !== b) rows.push([no, a, b]);
  }
  return rows;
});

async function adoptBatch(row) {
  if (locked.value) return;
  const ok = await askConfirm("确认将此批次用作判断参考？", { title: "采用批次", confirmText: "采用此批次" });
  if (!ok) return;
  const saved = await persist(reviewBody({ reviewStatus: debt.value.reviewStatus || "审阅中", locked: false, adoptedRun: row.id }));
  if (saved) hist.value = { ...hist.value, adoptedRun: row.id };
}

function patchVerify(item, value) {
  if (locked.value || !item.editable) return;
  dirtyEdits.value = { ...dirtyEdits.value, [item.key]: value };
}

function showHits(kind) {
  showRules.value = true;
  tableTab.value = "rules";
  statusFilter.value = kind === "待核实" ? "待核实" : "";
  if (kind === "命中") expand.value = "all";
}

function openFullAgent() {
  window.dispatchEvent(new Event("rwa-open-agent"));
}

function closeField() {
  fieldOpen.value = null;
  editKey.value = "";
  editReason.value = "";
}

function startEdit(item) {
  fieldOpen.value = item;
  if (locked.value || !item.editable) {
    editKey.value = "";
    return;
  }
  editKey.value = item.key;
  editValue.value = item.value === "—" ? "" : String(displayValue(item) ?? "");
  editReason.value = "";
}

function applyEdit() {
  const item = fieldOpen.value;
  if (!item) return;
  if (!String(editReason.value || "").trim()) {
    emit("error", "请填写修订原因");
    return;
  }
  dirtyEdits.value = { ...dirtyEdits.value, [item.key]: editValue.value };
  closeField();
}

function displayValue(item) {
  if (Object.prototype.hasOwnProperty.call(dirtyEdits.value, item.key)) return dirtyEdits.value[item.key];
  return item.value;
}

async function saveEdits() {
  await persist(reviewBody({ reviewStatus: debt.value.reviewStatus || "审阅中", locked: false }));
}

async function toggleWatch() {
  try {
    const row = await watchDebt(debt.value.id, !debt.value.watched);
    emit("updated", { ...props.detail, debt: { ...debt.value, ...row } });
  } catch (err) {
    fail(err);
  }
}

function extractHere() {
  emit("plan", { kind: "extract" });
}

function analyzeHere() {
  emit("plan", { kind: "analyze" });
}

function oneClick() {
  emit("plan", { kind: "oneclick" });
}

function exportSheet() {
  const blob = new Blob([JSON.stringify({ debt: debt.value, workbook: wb.value, form: form.value }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = (debt.value.debtNo || "workbook") + "-工作底表.json";
  a.click();
}

function jump(id) {
  if (!id) return;
  emit("switch", id);
}

function dirClick(kind, id) {
  if (kind === "items") {
    showItems.value = true;
    tableTab.value = id ? "g:" + id : "items";
  } else if (kind === "fin") {
    showFin.value = true;
    tableTab.value = id || "stmt";
  } else {
    showRules.value = true;
    tableTab.value = id || "rules";
  }
}

function noneChecked() {
  return !showItems.value && !showFin.value && !showRules.value;
}

const todos = computed(() => {
  const list = [];
  if (!(wb.value.fileCount || props.files.length)) list.push({ title: "已关联资料，可提取并分析", hint: "点信息提取或一键分析，先确认本笔范围。" });
  else if (!gotCount.value) list.push({ title: "已关联资料，可提取并分析", hint: "先提取本笔关联资料，再核对取值。" });
  if (dirtyCount.value) list.push({ title: "来源冲突 / 底表未保存", hint: "核实有效值、修订依据后再完成判定。" });
  if (pendingRules.value.length) list.push({ title: "规则待核实", hint: "定位具体规则，核对输入与原文。证据不足保持待核实。" });
  if (gotCount.value && !hitRules.value.length && !pendingRules.value.length) list.push({ title: "可执行分类分析", hint: "提取完成后运行分类分析。" });
  if (debt.value.reviewStatus !== "已完成" && (hitRules.value.length || form.value.auditorClass)) {
    list.push({ title: "已完成分析或认定", hint: "填写右栏意见或查历史判定。" });
  }
  return list;
});
</script>

<template>
  <div class="wb" :class="{ full: full, 'wb-wide': rightMode === 'wide', 'wb-noright': rightMode === 'hide', 'wb-nodir': dirMode === 'hide' }">
    <div class="wb-mast">
      <div class="wb-nav">
        <button type="button" class="wb-link" @click="$emit('close')">← 借据清单</button>
        <button type="button" class="wb-ghost" :disabled="!prev" @click="jump(prev && prev.id)">上一笔</button>
        <select class="wb-jump" :value="debt.id" @change="jump($event.target.value)">
          <option v-for="(row, i) in siblings" :key="row.id" :value="row.id">{{ i + 1 }} / {{ siblings.length }}</option>
        </select>
        <button type="button" class="wb-ghost" :disabled="!next" @click="jump(next && next.id)">下一笔</button>
        <span class="push"></span>
        <button type="button" class="wb-link" @click="openHist('时间轴')">历史记录</button>
        <button type="button" class="wb-ghost" @click="toggleWatch">{{ debt.watched ? '★ 已关注' : '☆ 关注' }}</button>
        <button type="button" class="wb-ghost" @click="full = !full">{{ full ? '退出全屏' : '全屏' }}</button>
      </div>

      <div class="wb-id">
        <div>
          <div class="wb-name">{{ debt.customerName }} <span class="wb-st">{{ debt.reviewStatus }}</span></div>
          <div class="wb-meta">
            <button type="button" class="wb-link" @click="fieldOpen = { name: '借据档案' }">{{ debt.debtNo }}</button>
            <span> · {{ debt.productName }} · {{ Number(debt.balanceWan || 0).toLocaleString('zh-CN') }} 万元 · 逾期 {{ debt.overdueDays }} 天</span>
          </div>
        </div>
        <div v-if="rightMode === 'hide'" class="wb-flow">
          <button type="button" class="wb-flow-cell" @click="fieldOpen = { name: '借据档案' }"><small>银行原分类</small><b>{{ debt.bankFiveTier || '—' }}</b></button>
          <button type="button" class="wb-flow-cell" @click="openBasis"><small>分析建议</small><b>{{ debt.suggestedClass || '待分析' }}</b></button>
          <button type="button" class="wb-flow-cell on" @click="rightMode = 'normal'; judgeTab = '判定'"><small>审计认定</small><b>{{ form.auditorClass || '待认定' }}</b></button>
        </div>
      </div>

      <div class="wb-prog">
        <b>当前进度</b>
        <span>{{ wb.hint || '已完成分析或认定。填写右栏意见或查历史判定。' }}</span>
        <span class="push"></span>
        <button type="button" class="wb-link" @click="todoOpen = true">查看待办</button>
        <button type="button" class="wb-link" @click="execOpen = !execOpen">{{ execOpen ? '收起详情 ▴' : '执行详情 ▾' }}</button>
      </div>
      <div v-if="execOpen" class="wb-steps">
        <button type="button" @click="$emit('go', 'w3')"><small>01 资料上传</small><b>{{ fileCount }} 份</b></button>
        <button type="button" @click="extractHere"><small>02 信息提取</small><b>已取得 {{ gotCount }} / {{ totalCount }} 项</b></button>
        <button type="button" @click="$emit('go', 'w4')"><small>03 财报处理</small><b>{{ (wb.statements || []).length }} 份报表</b></button>
        <button type="button" @click="analyzeHere"><small>04 分类分析</small><b>命中 {{ wb.hitCount || 0 }} · 待核实 {{ wb.pendingCount || 0 }}</b></button>
        <button type="button" @click="rightMode = 'normal'; judgeTab = '判定'"><small>05 审计认定</small><b>{{ debt.locked ? '已锁定' : (form.auditorClass || debt.reviewStatus || '待认定') }}</b></button>
      </div>

      <div class="wb-acts">
        <button type="button" class="wb-ghost" @click="$emit('upload')">上传资料</button>
        <button type="button" class="wb-ghost" @click="$emit('go', 'w4')">财报处理</button>
        <button type="button" class="wb-ghost" @click="extractHere">信息提取</button>
        <button type="button" class="wb-ghost" @click="analyzeHere">分类分析</button>
        <button type="button" class="wb-navy" @click="oneClick">✦ 一键分析</button>
        <div class="wb-more">
          <button type="button" class="wb-ghost" @click="moreOpen = !moreOpen">更多 ▾</button>
          <div v-if="moreOpen" class="wb-menu" @mouseleave="moreOpen = false">
            <button type="button" @click="fieldOpen = { name: '借据档案' }; moreOpen = false">借据档案</button>
            <button type="button" @click="exportSheet(); moreOpen = false">导出工作底表</button>
            <button type="button" @click="openHist('时间轴'); moreOpen = false">历史记录</button>
          </div>
        </div>
        <span class="push"></span>
        <button type="button" class="wb-link" @click="judgeTab = 'AI助手'; rightMode = 'normal'">AI 助手</button>
        <button type="button" class="wb-link" @click="$emit('go', 'w3')">资料 {{ fileCount }}</button>
      </div>
    </div>

    <div class="wb-body">
      <aside v-if="dirMode !== 'hide'" class="wb-dir" :class="{ slim: dirMode === 'slim' }">
        <div class="wb-dir-h">
          <span>审阅目录</span>
          <span class="push"></span>
          <button type="button" @click="dirMode = dirMode === 'slim' ? 'open' : 'slim'">{{ dirMode === 'slim' ? '»' : '«' }}</button>
          <button type="button" @click="dirMode = 'hide'">×</button>
        </div>
        <template v-if="dirMode === 'open'">
          <label><input type="checkbox" v-model="showItems"> 审计信息项</label>
          <label><input type="checkbox" v-model="showFin"> 财报</label>
          <label><input type="checkbox" v-model="showRules"> 五级分类规则</label>
          <div class="wb-dir-tools">
            <button type="button" @click="showItems = true; showFin = true; showRules = true">全选</button>
            <button type="button" @click="showItems = true; showFin = false; showRules = false">细选</button>
          </div>
          <input v-model="search" class="wb-find" placeholder="查找目录">
          <template v-if="showItems">
            <button type="button" class="wb-sec" @click="dirClick('items')">审计信息项 <small>{{ totalCount }}</small></button>
            <button v-for="group in groups" :key="group.id" type="button" class="wb-leaf" @click="dirClick('items', group.id)">{{ group.label }} <small>{{ group.items.length }}</small></button>
          </template>
          <template v-if="showFin">
            <button type="button" class="wb-sec" @click="dirClick('fin', 'stmt')">财务报表及科目</button>
            <button v-for="row in wb.statements || []" :key="'s'+row.name" type="button" class="wb-leaf" @click="dirClick('fin', 'stmt')">{{ row.name }} <small>{{ row.items.length }}</small></button>
            <button type="button" class="wb-sec" @click="dirClick('fin', 'metric')">财务指标及评价</button>
            <button v-for="row in wb.metricGroups || []" :key="'m'+row.name" type="button" class="wb-leaf" @click="dirClick('fin', 'metric')">{{ row.name }} <small>{{ row.items.length }}</small></button>
          </template>
          <template v-if="showRules">
            <button type="button" class="wb-sec" @click="dirClick('rules')">五级分类规则</button>
            <button v-for="row in wb.ruleGroups || []" :key="'r'+row.name" type="button" class="wb-leaf" @click="dirClick('rules')">{{ row.name }} <small>{{ row.items.length }}</small></button>
          </template>
        </template>
      </aside>

      <section class="wb-mid">
        <div class="wb-tools">
          <button v-if="dirMode === 'hide'" type="button" class="wb-mini" @click="dirMode = 'open'">目录</button>
          <input v-model="search" placeholder="搜索项目、编码、规则">
          <select v-model="expand">
            <option value="default">默认层级</option>
            <option value="fold">全部折叠</option>
            <option value="group">仅看分组</option>
            <option value="all">全部展开</option>
          </select>
          <select v-model="statusFilter">
            <option value="">全部状态</option>
            <option value="已取得">已取得</option>
            <option value="未取得">未取得</option>
          </select>
          <span class="push"></span>
          <button type="button" class="wb-mini" @click="exportSheet">导出</button>
          <button type="button" class="wb-mini" @click="full = !full">底表全屏</button>
        </div>
        <p v-if="noneChecked()" class="wb-empty">请重新勾选审阅目录中的内容。</p>
        <p v-if="dirtyCount" class="wb-dirty">未保存修改 {{ dirtyCount }} 项　<button type="button" class="wb-link" @click="saveEdits">保存修改</button></p>

        <div v-if="showItems && expand !== 'fold'" class="wb-sheet">
          <div class="wb-sheet-h">
            <b>{{ (activeGroup && (activeGroup.seq || '01')) || '01' }} 审计信息项 · {{ activeGroup && activeGroup.label ? activeGroup.label : '全部' }}</b>
            <span>{{ gotCount }} / {{ totalCount }} 已取得</span>
          </div>
          <table>
            <thead>
              <tr><th>审计信息项</th><th>当前有效值</th><th>来源</th><th>状态</th><th>规则</th><th>操作</th></tr>
            </thead>
            <tbody>
              <template v-for="group in (tableTab.startsWith('g:') ? [activeGroup].filter(Boolean) : filteredGroups)" :key="group.id">
                <tr v-if="expand !== 'group'" class="wb-g"><td colspan="6">{{ group.seq }} {{ group.label }} · {{ group.items.length }} 项</td></tr>
                <tr v-for="item in group.items" :key="item.key">
                  <td>{{ item.name }}</td>
                  <td>{{ displayValue(item) }}</td>
                  <td>{{ item.source }}</td>
                  <td><span :class="item.status === '已取得' ? 'ok' : 'miss'">{{ item.status }}</span></td>
                  <td>{{ item.ruleCount ? item.ruleCount + ' 条' : '—' }}</td>
                  <td class="wb-ops">
                    <button type="button" class="wb-link" @click="startEdit(item)">{{ item.editable && !locked ? '编辑' : '查看' }}</button>
                    <button type="button" class="wb-link" :disabled="locked" @click="citeItem(item)">引用</button>
                  </td>
                </tr>
              </template>
              <tr v-if="!filteredGroups.length"><td colspan="6" class="wb-empty">没有匹配的信息项。</td></tr>
            </tbody>
          </table>
        </div>

        <div v-if="showFin && (tableTab === 'stmt' || tableTab === 'items' || tableTab.startsWith('g:')) && expand !== 'fold'" class="wb-sheet">
          <div class="wb-sheet-h"><b>财务报表及科目</b></div>
          <div v-for="row in wb.statements || []" :key="row.name">
            <div class="wb-g">{{ row.name }} · {{ row.items.length }}</div>
            <table>
              <thead><tr><th>财务科目</th><th>本期</th><th>上期</th><th>单位</th></tr></thead>
              <tbody>
                <tr v-for="item in row.items" :key="item.code"><td>{{ item.name }}</td><td>{{ item.current }}</td><td>{{ item.prior }}</td><td>{{ item.unit }}</td></tr>
              </tbody>
            </table>
          </div>
          <p v-if="!(wb.statements || []).length" class="wb-empty">暂无科目。请先在财报处理确认报表。</p>
        </div>

        <div v-if="showFin && (tableTab === 'metric' || tableTab === 'items')" class="wb-sheet">
          <div class="wb-sheet-h"><b>财务指标及评价</b></div>
          <div v-for="row in wb.metricGroups || []" :key="row.name">
            <div class="wb-g">{{ row.name }} · {{ row.items.length }}</div>
            <table>
              <thead><tr><th>财务指标</th><th>数值</th><th>单位</th></tr></thead>
              <tbody>
                <tr v-for="item in row.items" :key="item.code"><td>{{ item.name }}</td><td>{{ item.value }}</td><td>{{ item.unit }}</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div v-if="showRules && (tableTab === 'rules' || tableTab === 'items')" class="wb-sheet">
          <div class="wb-sheet-h"><b>五级分类规则</b><span>命中 {{ wb.hitCount || 0 }}</span></div>
          <div v-for="row in wb.ruleGroups || []" :key="row.name">
            <div class="wb-g">{{ row.name }} · {{ row.items.length }}</div>
            <table>
              <thead><tr><th>规则</th><th>条件</th><th>结果</th><th>分类影响</th></tr></thead>
              <tbody>
                <tr v-for="item in row.items" :key="item.ruleNo">
                  <td>{{ item.ruleNo }} {{ item.name }}</td>
                  <td>{{ item.formula || item.mode }}</td>
                  <td class="wb-ops"><span :class="resultClass(item.result)">{{ item.result || '未分析' }}</span></td>
                  <td>{{ item.impact }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <button v-if="rightMode === 'hide'" type="button" class="wb-mini74" @click="rightMode = 'normal'">‹ 审计判定</button>
      <aside v-else class="wb-right">
        <div class="wb-right-h">
          <span>综合判断与审计判定</span>
          <span class="push"></span>
          <button type="button" @click="rightMode = rightMode === 'wide' ? 'normal' : 'wide'">{{ rightMode === 'wide' ? '还原' : '加宽' }}</button>
          <button type="button" @click="rightMode = 'hide'">»</button>
        </div>
        <div class="wb-rtabs">
          <button v-for="item in ['判定','AI助手','证据','笔记']" :key="item" type="button" :class="{ on: judgeTab === item }" @click="judgeTab = item">{{ item }}</button>
        </div>
        <div class="wb-triple">
          <div><small>银行原分类</small><b>{{ debt.bankFiveTier || '—' }}</b></div>
          <div><small>分析建议</small><b>{{ debt.suggestedClass || '未分析' }}</b></div>
          <div><small>审计判定</small><b>{{ form.auditorClass || '待判定' }}</b></div>
        </div>

        <div class="wb-right-body">
          <template v-if="judgeTab === '判定'">
            <div class="wb-hit">
              <button type="button" class="wb-link" @click="showHits('命中')">命中 {{ hitRules.length }}</button>
              <button type="button" class="wb-link" @click="showHits('待核实')">待核实 {{ pendingRules.length || wb.pendingCount || 0 }}</button>
              <span class="push"></span>
              <button type="button" class="wb-link" @click="openBasis">查看依据</button>
            </div>
            <div class="wb-fields">
              <label>五级分类
                <select v-model="form.auditorClass" :disabled="locked">
                  <option value="">请选择</option>
                  <option v-for="item in FIVE" :key="item" :value="item">{{ item }}</option>
                </select>
              </label>
              <label>ECL 阶段
                <select v-model="form.auditorStage" :disabled="locked">
                  <option v-for="item in STAGES" :key="item" :value="item">{{ item }}</option>
                </select>
              </label>
            </div>
            <button type="button" class="wb-link wb-adopt" :disabled="locked || !debt.suggestedClass" @click="adopt">采纳分析建议</button>
            <div class="wb-row">
              <b>审计意见</b>
              <span class="push"></span>
              <button type="button" class="wb-link" :disabled="locked" @click="appendSummary">追加摘要</button>
            </div>
            <textarea v-model="form.opinion" rows="5" :disabled="locked" placeholder="记录判断依据与风险事项…"></textarea>
            <textarea v-if="needDiff" v-model="form.diffReason" rows="3" :disabled="locked" placeholder="与建议不同的原因（必填）"></textarea>
            <button type="button" class="wb-link" @click="judgeTab = '证据'">引用证据 {{ proofs.length }} 条</button>
            <details>
              <summary>判断依据与风险事项</summary>
              <p v-for="rule in hitRules" :key="rule.ruleNo">{{ rule.ruleNo }} {{ rule.name }} · {{ rule.impact }}</p>
              <p v-if="!hitRules.length">暂无命中规则。</p>
            </details>
            <button type="button" class="wb-link" @click="openHist('批次对比')">历史判定</button>
          </template>

          <template v-else-if="judgeTab === 'AI助手'">
            <select v-model="aiScope">
              <option v-for="item in AI_SCOPES" :key="item">{{ item }}</option>
            </select>
            <p class="wb-hint">本地检索 {{ scopedDocs.length }} 份资料 · 未连接 WeKnora 或 AI 模型</p>
            <textarea v-model="aiQ" rows="3" placeholder="输入问题或检索词"></textarea>
            <div class="wb-chips">
              <button type="button" class="wb-navy" :disabled="!aiQ.trim()" @click="aiQuery = aiQ">查询</button>
              <button v-for="item in AI_CHIPS" :key="item" type="button" class="wb-mini" :class="{ on: aiQuery === item }" @click="runAiChip(item)">{{ item }}</button>
            </div>
            <div class="wb-card">
              <b>当前借据摘要</b>
              <p>{{ debtSummary }}</p>
              <div class="wb-row">
                <button type="button" class="wb-link" :disabled="locked" @click="addNote(debtSummary, '综合'); judgeTab = '笔记'">加入笔记</button>
                <button type="button" class="wb-link" :disabled="locked" @click="appendOpinion(debtSummary)">加入认定</button>
                <button type="button" class="wb-link" @click="openBasis">为什么这样分类</button>
              </div>
            </div>
            <p v-if="aiQuery && !aiHits.length" class="wb-empty">暂无匹配正文。先上传并解析资料。</p>
            <p v-if="aiQuery && aiHits.length" class="wb-hint">原文匹配 · {{ aiHits.length }} 条</p>
            <div v-for="(row, i) in aiHits" :key="row.id + '-' + i" class="wb-quote">
              <b>{{ row.fileName }}</b>
              <p>{{ row.line }}</p>
              <p class="wb-hint">正文第 {{ row.i }} 行</p>
              <div class="wb-row">
                <button type="button" class="wb-link" :disabled="locked" @click="cite(row.fileName, row.line, { location: '第 ' + row.i + ' 行', file: row.id }); judgeTab = '证据'">引用证据</button>
                <button type="button" class="wb-link" :disabled="locked" @click="addNote(row.line, '综合')">加入笔记</button>
              </div>
            </div>
            <button type="button" class="wb-link" @click="openFullAgent">打开完整助手</button>
          </template>

          <template v-else-if="judgeTab === '证据'">
            <div class="wb-chips">
              <button type="button" class="wb-mini" :class="{ on: evFilter === '查找原文' }" @click="evFilter = '查找原文'; judgeTab = 'AI助手'">查找原文</button>
              <button type="button" class="wb-mini" :class="{ on: evFilter === '引用信息项' }" @click="evFilter = '引用信息项'; dirClick('items')">引用信息项</button>
            </div>
            <div v-if="evFilter === '引用信息项'" class="wb-card">
              <p class="wb-hint">从底表信息项引用当前有效值。</p>
              <div v-for="item in citeableItems.slice(0, 12)" :key="item.key" class="wb-row">
                <span>{{ item.name }}　{{ displayValue(item) }}</span>
                <span class="push"></span>
                <button type="button" class="wb-link" :disabled="locked" @click="citeItem(item)">引用</button>
              </div>
            </div>
            <div v-for="(row, i) in proofs" :key="i" class="wb-quote">
              <div class="wb-row"><b>{{ proofTitle(row) }}</b><span class="wb-tag">{{ row.rule || '综合判断' }}</span></div>
              <p>{{ proofText(row) }}</p>
              <p class="wb-hint">{{ proofWhere(row) }}</p>
              <div class="wb-row">
                <button type="button" class="wb-link" :disabled="locked" @click="appendOpinion(proofTitle(row) + ' · ' + proofText(row))">加入认定</button>
                <button type="button" class="wb-link" :disabled="locked" @click="removeProof(i)">移除引用</button>
              </div>
            </div>
            <p v-if="!proofs.length" class="wb-empty">可从审计资料、财务指标、信息项或规则详情引用。</p>
          </template>

          <template v-else>
            <select v-model="noteCat">
              <option v-for="item in NOTE_CATS" :key="item">{{ item }}</option>
            </select>
            <textarea v-model="noteDraft" rows="5" :disabled="locked" placeholder="记录本笔审阅中的发现或疑问"></textarea>
            <button type="button" class="wb-navy" :disabled="locked || !noteDraft.trim()" @click="saveNote">保存笔记</button>
            <div v-for="(row, i) in noteItems" :key="i" class="wb-quote">
              <div class="wb-row"><b>{{ row.cat }}</b><span class="wb-hint">{{ row.time }}</span></div>
              <p>{{ row.text }}</p>
              <p class="wb-hint">{{ row.by }}</p>
              <div class="wb-row">
                <button type="button" class="wb-link" :disabled="locked" @click="appendOpinion(row.text)">加入认定</button>
                <button type="button" class="wb-link" :disabled="locked" @click="cite('审计笔记', row.text, { rule: row.cat, location: '笔记' }); judgeTab = '证据'">作为证据</button>
              </div>
            </div>
            <p class="wb-hint">单独保存笔记不会形成正式意见。</p>
          </template>
        </div>

        <div class="wb-foot">
          <span class="wb-foot-hint">{{ draftHint }}</span>
          <button type="button" class="wb-mini" :disabled="locked || saving" @click="saveDraft">保存草稿</button>
          <button type="button" class="wb-navy" :disabled="locked || saving" @click="complete(false)">完成审阅</button>
          <button type="button" class="wb-link" :disabled="locked || saving || !next" @click="complete(true)">完成并下一笔 →</button>
        </div>
      </aside>
    </div>

    <Drawer :open="todoOpen" title="待办" @close="todoOpen = false">
      <div v-for="(row, i) in todos" :key="i" class="wb-quote">
        <b>{{ row.title }}</b>
        <p>{{ row.hint }}</p>
      </div>
      <p v-if="!todos.length" class="wb-empty">当前没有待办。可继续填写右栏认定。</p>
    </Drawer>
    <Drawer :open="basisOpen" title="判断依据" @close="basisOpen = false">
      <p>银行原分类 {{ debt.bankFiveTier || '—' }} → 分析建议 {{ debt.suggestedClass || '未分析' }}</p>
      <p>命中 {{ hitRules.length }}　待核实 {{ pendingRules.length }}</p>
      <div v-for="rule in hitRules" :key="rule.ruleNo" class="wb-quote">
        <b>{{ rule.ruleNo }} {{ rule.name }}</b>
        <p>{{ rule.formula || rule.mode }}</p>
        <p class="wb-hint">{{ rule.impact }}</p>
      </div>
      <p v-if="!hitRules.length" class="wb-empty">暂无命中规则。运行分类分析后可查看依据。</p>
    </Drawer>
    <Drawer :open="histOpen" title="历史" wide @close="histOpen = false">
      <div class="hist70">
        <div class="hist70-tabs">
          <button v-for="item in HIST_TABS" :key="item" type="button" :class="histTab === item ? 'on52' : 'ctl52'" @click="histTab = item">{{ item }}</button>
        </div>

        <template v-if="histTab === '时间轴'">
          <div class="v75-box">
            <div class="v75-head"><h3>借据时间轴</h3><span class="v75-badge">{{ (hist.timeline || []).length }} 条</span></div>
            <div v-for="(row, i) in hist.timeline" :key="i" class="wb-quote">
              <div class="wb-row">
                <span class="hs-muted">{{ row.at }}</span>
                <b>{{ row.what }}</b>
                <span class="push"></span>
                <span>{{ row.by }}</span>
                <button v-if="row.op === '执行过程'" type="button" class="wb-link" @click="histTab = '执行记录'; histJob = row.jobId">执行过程</button>
              </div>
              <p v-if="row.detail">{{ row.detail }}</p>
            </div>
            <p v-if="!(hist.timeline || []).length" class="wb-empty">尚无本笔事件。上传资料、运行分析或完成认定后会出现在这里。</p>
          </div>
        </template>

        <template v-else-if="histTab === '批次对比'">
          <div class="v75-box">
            <div class="v75-head">
              <h3>分析批次对比</h3>
              <span class="v75-badge">{{ (hist.batches || []).length }} 次</span>
            </div>
            <div v-for="row in hist.batches" :key="row.id" class="hist70-run">
              <span class="hs-muted">{{ runLabel(row) }}</span>
              <span class="push"></span>
              <span v-if="row.suggest" class="wb-tag">{{ row.suggest }}</span>
              <button
                type="button"
                :class="hist.adoptedRun === row.id ? 'wb-ghost' : 'wb-navy'"
                :disabled="locked"
                @click="adoptBatch(row)"
              >{{ hist.adoptedRun === row.id ? '当前采用' : '采用此批次' }}</button>
            </div>
            <template v-if="(hist.batches || []).length > 1">
              <div class="hist70-run">
                <select v-model="histLeft">
                  <option v-for="row in hist.batches" :key="'l'+row.id" :value="row.id">{{ runLabel(row) }}</option>
                </select>
                <select v-model="histRight">
                  <option v-for="row in hist.batches" :key="'r'+row.id" :value="row.id">{{ runLabel(row) }}</option>
                </select>
              </div>
              <table class="hs-table dense">
                <thead><tr><th>对比项</th><th>前次</th><th>本次</th></tr></thead>
                <tbody>
                  <tr v-for="row in histCompare" :key="row[0]"><td>{{ row[0] }}</td><td>{{ row[1] }}</td><td>{{ row[2] }}</td></tr>
                </tbody>
              </table>
              <p class="hs-muted">{{ Math.max(0, histCompare.length - 4) }} 条规则的输入或判断发生变化</p>
            </template>
            <p v-else class="hs-muted">积累两个批次后可选择版本并查看输入与结果差异。</p>
          </div>

          <div class="v75-box">
            <div class="v75-head">
              <h3>信息核实</h3>
              <button type="button" class="wb-link">提取文本建议 · {{ hist.extractHint || 0 }}</button>
            </div>
            <p class="hs-muted">离线按“字段名: 值”提取，AI 和外部检索待接入。资产负债率 待补齐资产、负债总额</p>
            <table class="hs-table dense hist70-verify">
              <thead><tr><th>信息项</th><th>默认来源</th><th>核实值</th></tr></thead>
              <tbody>
                <tr v-for="item in histItems" :key="item.key">
                  <td>{{ item.name }}</td>
                  <td>{{ sourceLabel(item) }}</td>
                  <td>
                    <input
                      :value="displayValue(item) === '—' ? '' : displayValue(item)"
                      :disabled="locked || !item.editable"
                      @input="patchVerify(item, $event.target.value)"
                    >
                  </td>
                </tr>
              </tbody>
            </table>
            <p v-if="dirtyCount" class="wb-dirty">未保存核实 {{ dirtyCount }} 项　<button type="button" class="wb-link" @click="saveEdits">保存修改</button></p>
          </div>
        </template>

        <template v-else>
          <div v-for="row in hist.jobs" :key="row.id" class="v75-box">
            <div class="v75-head">
              <h3>{{ row.title || row.kind }}</h3>
              <span class="v75-badge">{{ row.state }}</span>
              <button type="button" class="wb-link" @click="histJob = histJob === row.id ? '' : row.id">查看过程</button>
            </div>
            <p class="hs-muted">{{ [row.id, row.at, row.via, row.actor, row.version, (row.index || 0) + '/' + (row.total || 0)].filter(Boolean).join(' · ') }}</p>
            <div v-if="histJob === row.id" class="logs53">
              <div v-for="(line, i) in row.logs" :key="i">{{ line.time }}　{{ line.type }}　{{ line.line }}</div>
              <p v-if="!(row.logs || []).length" class="hs-muted">没有逐步日志。</p>
            </div>
          </div>
          <p v-if="!(hist.jobs || []).length" class="wb-empty">尚无执行记录</p>
        </template>
      </div>
    </Drawer>
    <Drawer :open="!!fieldOpen" :title="editKey ? '修订有效值 · ' + ((fieldOpen && fieldOpen.name) || '') : ((fieldOpen && fieldOpen.name) || '取值与证据')" @close="closeField">
      <template v-if="fieldOpen && fieldOpen.key">
        <p>信息项 {{ fieldOpen.name }}</p>
        <p>有效值 {{ displayValue(fieldOpen) }}</p>
        <p>来源 {{ fieldOpen.source }} · {{ fieldOpen.status }}</p>
        <p>关联规则 {{ (fieldOpen.refsRules || []).join('、') || '—' }}</p>
        <div v-if="editKey === fieldOpen.key" class="form-grid" style="margin-top:16px">
          <label class="field full"><span>修订值</span><input v-model="editValue"></label>
          <label class="field full"><span>修订原因</span><textarea v-model="editReason" rows="3" placeholder="请填写修订原因"></textarea></label>
        </div>
      </template>
      <template v-else-if="fieldOpen">
        <p>客户 {{ debt.customerName }}</p>
        <p>产品 {{ debt.productName }}</p>
        <p>合同 {{ debt.contractNo }}</p>
        <p>余额 {{ debt.balanceWan }} 万元 · 发放 {{ debt.startDate }} · 到期 {{ debt.maturityDate }} · 利率 {{ debt.rate }}%</p>
        <p>担保 {{ debt.guaranteeMode }} · {{ debt.guarantor }}</p>
      </template>
      <template v-if="editKey" #footer>
        <button type="button" class="hs-btn" @click="closeField">取消</button>
        <button type="button" class="hs-btn navy" @click="applyEdit">确定</button>
      </template>
    </Drawer>
  </div>
</template>
