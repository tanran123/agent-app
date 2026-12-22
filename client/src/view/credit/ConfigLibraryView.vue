<script setup>
import { computed, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  copyStandardField, createAccount, createDictItem, createDictType, createKnowledgeEntry, createKnowledgeRef, createMetric, createRule, createStandardField, fetchAccounts, fetchAiConfigs, fetchConfigChanges, fetchConfigVersions,
  fetchDicts, fetchDimensions, fetchEvaluationStandard, fetchEvaluationStandards, fetchKnowledgeEntries, fetchKnowledgeRefs, fetchMetrics, fetchProcedures, fetchProducts,
  fetchProject, fetchProjectConfigCheck, fetchProjectKnowledgeGaps, fetchProjectTasks, fetchRuleSets, fetchStandardFields,
  importEvalStandards, previewEvalImport, removeRule, removeStandardField, saveAccount, saveMetric, saveRuleItem, saveStandardField, toggleAccount, toggleMetric, toggleRule, toggleStandardField,
  validateRuleSet
} from "@/api/credit";
import AsyncView from "@/components/AsyncView.vue";
import ConfigBar from "@/components/ConfigBar.vue";
import Drawer from "@/components/Drawer.vue";
import { askConfirm } from "@/utils/confirm";

const CSV_COLS = ["编码", "名称", "信息所属维度/方面", "业务口径与用途", "数据类型", "取值要求", "默认获取方式", "财务引用编码", "状态", "单位", "小数位", "下限", "上限", "最大长度", "AI提取目标", "关联知识编码", "外部数据源", "共享字典"];
const TYPES = ["文本", "数值", "金额(万元)", "比例(%)", "日期", "布尔", "枚举", "多值"];
const SOURCES = ["Excel清单映射", "AI文档抽取", "外部数据检索", "财务配置库"];
const RULE_GROUPS = [
  { code: "G01", name: "01 逾期及履约约束规则" },
  { code: "G02", name: "02 信用减值及ECL阶段规则" },
  { code: "G03", name: "03 外部融资及征信风险规则" },
  { code: "G04", name: "04 财务状况及偿债能力规则" },
  { code: "G05", name: "05 资金用途与项目经营规则" },
  { code: "G06", name: "06 担保及第二还款来源规则" },
  { code: "G07", name: "07 债务重组及展期调整规则" },
  { code: "G08", name: "08 集团关联及舆情风险规则" }
];
const RULE_OPS = {
  "=": "等于", "!=": "不等于", ">": "大于", ">=": "大于或等于", "<": "小于", "<=": "小于或等于",
  between: "介于", in: "属于", notIn: "不属于", empty: "为空", notEmpty: "不为空", contains: "包含", notContains: "不包含"
};
const RULE_OP_LIST = [
  { v: "=", t: "等于 =" }, { v: "!=", t: "不等于 ≠" }, { v: ">", t: "大于 >" }, { v: ">=", t: "大于或等于 ≥" },
  { v: "<", t: "小于 <" }, { v: "<=", t: "小于或等于 ≤" }, { v: "between", t: "介于 BETWEEN" },
  { v: "in", t: "属于 IN" }, { v: "notIn", t: "不属于 NOT IN" }, { v: "empty", t: "为空" }, { v: "notEmpty", t: "不为空" },
  { v: "contains", t: "包含" }, { v: "notContains", t: "不包含" }
];
const FORMULA_GROUPS = [
  { name: "比较", tokens: ["等于 =", "不等于 ≠", "大于 >", "大于或等于 ≥", "小于 <", "小于或等于 ≤", "介于 BETWEEN", "属于 IN", "不属于 NOT IN"] },
  { name: "逻辑", tokens: ["且 AND", "或 OR", "非 NOT", "(", ")"] },
  { name: "运算", tokens: ["+", "-", "×", "÷"] },
  { name: "文本", tokens: ["包含", "不包含", "匹配正则", "为空", "不为空"] },
  { name: "财务期间", tokens: ["本期", "上期", "上年同期"] },
  { name: "评价标准", tokens: ["企业绩效评价", "标准值"] }
];
const FORMULA_INSERT = {
  "等于 =": " = ", "不等于 ≠": " ≠ ", "大于 >": " > ", "大于或等于 ≥": " ≥ ", "小于 <": " < ", "小于或等于 ≤": " ≤ ",
  "介于 BETWEEN": " BETWEEN ", "属于 IN": " IN ", "不属于 NOT IN": " NOT IN ",
  "且 AND": " 且 ", "或 OR": " 或 ", "非 NOT": " 非 ", "(": "(", ")": ")",
  "+": " + ", "-": " - ", "×": " × ", "÷": " ÷ ",
  "包含": " 包含 ", "不包含": " 不包含 ", "匹配正则": " 匹配 ", "为空": " 为空", "不为空": " 不为空",
  "本期": "本期", "上期": "上期", "上年同期": "上年同期", "企业绩效评价": "企业绩效评价()", "标准值": "标准值()"
};

const route = useRoute();
const router = useRouter();
const view = ref(null);
const error = ref("");
const selected = ref("");
const cat = ref("");
const status = ref("");
const keyword = ref("");
const typeFilter = ref("");
const srcFilter = ref("");
const order = ref("name");
const rev = ref(false);
const treeOpen = ref(true);
const mode = ref("清单");
const page = ref(1);
const size = ref(10);
const picked = ref([]);
const pane = ref("");
const refsOpen = ref(false);
const knowTab = ref("entry");
const selectedKnow = ref("");
const selectedRef = ref("");
const selectedGap = ref("");
const knowKw = ref("");
const knowCat = ref("");
const assist = ref("");
const dimName = ref("");
const dictForm = reactive({ code: "", name: "", values: "" });
const edit = ref(null);
const fin = ref(null);
const ruleForm = ref(null);
const formulaGroup = ref("比较");
const selectedRule = ref("");
const ruleKw = ref("");
const ruleMode = ref("");
const ruleStatus = ref("");
const ruleGroup = ref("");
const know = ref(null);
const importRows = ref([]);
const importFile = ref(null);
const finOrg = ref("一般企业");
const finKw = ref("");
const finStatement = ref("");
const finStatus = ref("");
const evForm = ref({ year: "2026", version: "V1", csv: "" });
const evPreview = ref(null);

const section = computed(() => {
  const raw = String(route.query.section || "info_items");
  if (raw === "shared") return "financial";
  if (raw === "references") return "knowledge";
  if (raw === "versions") return "info_items";
  return raw;
});
const sub = computed(() => String(route.query.sub || (section.value === "financial" ? "accounts" : section.value === "rules" ? "rule_set" : "")));

const load = async () => {
  const id = route.params.projectId;
  const [project, items, accounts, metrics, rules, procedures, dimensions, entries, refs, gaps, versions, changes, check, products, ai, tasks, dicts, evals] = await Promise.all([
    fetchProject(id), fetchStandardFields(id), fetchAccounts(id), fetchMetrics(id), fetchRuleSets(id),
    fetchProcedures(id), fetchDimensions(id), fetchKnowledgeEntries(id), fetchKnowledgeRefs(id),
    fetchProjectKnowledgeGaps(id), fetchConfigVersions(id), fetchConfigChanges(id), fetchProjectConfigCheck(id),
    fetchProducts(id), fetchAiConfigs(id), fetchProjectTasks(id), fetchDicts(), fetchEvaluationStandards(id)
  ]);
  let evalDetail = null;
  if (evals[0]) evalDetail = await fetchEvaluationStandard(evals[0].id);
  return { project, items, accounts, metrics, rules, procedures, dimensions, entries, refs, gaps, versions, changes, check, products, ai, tasks, dicts, evals, evalDetail };
};

function go(next) {
  router.replace({ query: next });
}

async function reload() {
  error.value = "";
  if (view.value) await view.value.reload();
}

async function run(fn) {
  error.value = "";
  try {
    await fn();
    await reload();
  } catch (err) {
    error.value = err.message;
  }
}

async function previewEval() {
  error.value = "";
  try {
    evPreview.value = await previewEvalImport(route.params.projectId, { csv: evForm.value.csv });
  } catch (err) {
    error.value = err.message;
  }
}

async function confirmEval() {
  const ok = await askConfirm("确认导入评价标准？将写入新版本，不改项目配置版本。", { title: "导入评价标准", confirmText: "确认导入" });
  if (!ok) return;
  await run(async () => {
    await importEvalStandards(route.params.projectId, {
      csv: evForm.value.csv,
      evalYear: evForm.value.year,
      version: evForm.value.version
    });
    evPreview.value = null;
    evForm.value.csv = "";
  });
}

function exportDef(data) {
  const body = {
    version: data.project.configVersion,
    infoItems: data.items.length,
    accounts: data.accounts.length,
    metrics: data.metrics.length,
    rules: data.rules.rules.length,
    knowledge: data.entries.length,
    refs: data.refs.length,
    gaps: data.gaps.length,
    products: data.products.length
  };
  const blob = new Blob([JSON.stringify(body, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "配置定义.json";
  a.click();
}

function incomplete(row) {
  return !(row.desc || row.definition) || !row.category || !row.dataType || !row.source;
}

function pending(row) {
  return row.status === "草稿" || incomplete(row);
}

function filtered(items) {
  return items.filter((row) => {
    if (cat.value && row.category !== cat.value) return false;
    if (status.value === "启用" || status.value === "草稿" || status.value === "停用") {
      if (row.status !== status.value) return false;
    }
    if (status.value === "待处理" && !pending(row)) return false;
    if (status.value === "待补齐" && !incomplete(row)) return false;
    if (typeFilter.value && row.dataType !== typeFilter.value) return false;
    if (srcFilter.value && row.source !== srcFilter.value) return false;
    const k = keyword.value.trim().toLowerCase();
    if (k && !(row.name || "").toLowerCase().includes(k) && !(row.key || "").toLowerCase().includes(k)) return false;
    return true;
  });
}

function ordered(items) {
  const rows = filtered(items).slice();
  const key = order.value;
  rows.sort((a, b) => String(a[key] || "").localeCompare(String(b[key] || ""), "zh"));
  if (rev.value) rows.reverse();
  return rows;
}

function paged(items) {
  const rows = ordered(items);
  const pages = Math.max(1, Math.ceil(rows.length / size.value));
  if (page.value > pages) page.value = pages;
  const start = (page.value - 1) * size.value;
  return rows.slice(start, start + size.value);
}

function pick(items) {
  const rows = paged(items);
  if (rows.some((row) => row.key === selected.value)) return selected.value;
  return rows[0] ? rows[0].key : "";
}

function cats(items) {
  const map = {};
  items.forEach((row) => {
    const name = row.category || "未分类";
    map[name] = (map[name] || 0) + 1;
  });
  return Object.keys(map).sort().map((name) => ({ name, count: map[name] }));
}

function uniq(list) {
  return [...new Set(list.filter(Boolean))];
}

function chosen(items) {
  return items.filter((row) => picked.value.includes(row.key));
}

function togglePick(key, on) {
  if (on) {
    if (!picked.value.includes(key)) picked.value = [...picked.value, key];
  } else {
    picked.value = picked.value.filter((item) => item !== key);
  }
}

function markPage(items) {
  const keys = paged(items).map((row) => row.key);
  picked.value = uniq([...picked.value, ...keys]);
}

function csvEscape(value) {
  return '"' + String(value ?? "").replace(/^([=+@-])/, "'$1").replaceAll('"', '""') + '"';
}

function downloadCsv(rows, name) {
  const csv = [CSV_COLS, ...rows].map((line) => line.map(csvEscape).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  a.download = name;
  a.click();
}

function exportItems(items) {
  const rows = (chosen(items).length ? chosen(items) : ordered(items)).map((row) => [
    row.key, row.name, row.category, row.desc || row.definition, row.dataType, row.requiredRule, row.source,
    row.finRefCode || "", row.status, row.unit, row.precision, row.min, row.max, row.maxLength,
    row.extractionRequirement || "", (row.knowledgeRefs || []).join("、"), "", row.dict || row.dictCode || ""
  ]);
  downloadCsv(rows, chosen(items).length ? "审计信息项-已选.csv" : "审计信息项清单.csv");
}

function templateCsv() {
  downloadCsv([], "信息项导入模板.csv");
}

function parseCsv(text) {
  const s = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n") + "\n";
  const rows = [];
  let r = [];
  let str = "";
  let quoted = false;
  for (let j = 0; j < s.length; j++) {
    const c = s[j];
    if (c === '"') {
      if (quoted && s[j + 1] === '"') { str += '"'; j++; }
      else quoted = !quoted;
    } else if (!quoted && (c === "," || c === "\n")) {
      r.push(str.trim().replace(/^'(?=[=+@-])/, ""));
      str = "";
      if (c === "\n") {
        if (r.some(Boolean)) rows.push(r);
        r = [];
      }
    } else str += c;
  }
  if (quoted) throw new Error("CSV 格式错误");
  return rows;
}

async function onImportFile(event, data) {
  error.value = "";
  importRows.value = [];
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  try {
    const rows = parseCsv(await file.text());
    if (!rows.length) throw new Error("请使用模板填写编码、名称及数据行。");
    const headers = rows.shift();
    if (!CSV_COLS.slice(0, 2).every((k) => headers.includes(k))) throw new Error("请使用模板填写编码、名称及数据行。");
    const existingName = new Set(data.items.map((row) => String(row.name).toLowerCase()));
    const existingKey = new Set(data.items.map((row) => String(row.key).toLowerCase()));
    const catsSet = new Set(data.items.map((row) => row.category));
    const errors = [];
    const parsed = [];
    rows.forEach((row, i) => {
      const get = (name) => row[headers.indexOf(name)] || "";
      const key = get("编码");
      const name = get("名称");
      const category = get("信息所属维度/方面");
      const dataType = get("数据类型") || "文本";
      const requiredRule = get("取值要求") || "必填";
      const source = get("默认获取方式") || "Excel清单映射";
      const err = [];
      if (!key || !name) err.push("编码和名称必填");
      if (existingName.has(name.toLowerCase())) err.push("名称重复");
      if (existingKey.has(key.toLowerCase())) err.push("编码重复");
      existingName.add(name.toLowerCase());
      existingKey.add(key.toLowerCase());
      if (category && !catsSet.has(category)) err.push("维度不存在");
      if (dataType && !TYPES.includes(dataType) && dataType !== "金额" && dataType !== "比例") err.push("数据类型无效");
      if (source && ![...SOURCES, "由财务配置库提供"].includes(source)) err.push("获取方式无效");
      if (requiredRule && !["必填", "选填", "条件必填"].includes(requiredRule)) err.push("取值要求无效");
      if (err.length) errors.push("第 " + (i + 2) + " 行 · " + err.join("、"));
      parsed.push({
        key, name, category, desc: get("业务口径与用途"), dataType, requiredRule,
        source: source === "由财务配置库提供" ? "财务配置库" : source,
        unit: get("单位"), status: "草稿"
      });
    });
    if (errors.length) throw new Error(errors.join("\n"));
    importRows.value = parsed;
  } catch (err) {
    error.value = err.message;
  }
}

async function confirmImport() {
  if (!importRows.value.length) return;
  const ok = await askConfirm("确认导入 " + importRows.value.length + " 项草稿？不会按输入状态直接启用。", {
    title: "批量导入审计信息项", confirmText: "确认导入"
  });
  if (!ok) return;
  await run(async () => {
    for (const row of importRows.value) {
      await createStandardField(route.params.projectId, row);
    }
  });
  importRows.value = [];
  pane.value = "";
  status.value = "草稿";
}

async function batch(items, next) {
  const targets = chosen(items).filter((row) => next === "停用" ? row.status === "启用" : row.status !== "启用");
  if (!targets.length) {
    error.value = next === "启用" ? "请选择草稿或停用项。" : "仅已启用项可停用。";
    return;
  }
  const bad = next === "启用" ? targets.filter(incomplete) : [];
  if (bad.length) {
    error.value = "未执行批量启用。请先完善：" + bad.map((row) => row.name).join("、");
    return;
  }
  const ok = await askConfirm("批量" + next + " · " + targets.length + " 项", {
    title: "批量" + next, confirmText: "确认" + next, detail: targets.map((row) => row.name + " · " + row.status).join("；")
  });
  if (!ok) return;
  await run(async () => {
    for (const row of targets) await toggleStandardField(route.params.projectId, row.key);
  });
  picked.value = [];
}

async function toggleItem(row) {
  if (row.status === "启用") {
    const ok = await askConfirm("确认停用「" + row.name + "」？停用前请核对产品与规则引用。", { title: "停用信息项", confirmText: "确认停用" });
    if (!ok) return;
  } else if (incomplete(row)) {
    error.value = "启用前需补齐定义、维度、类型和获取方式。";
    pane.value = "edit";
    edit.value = { ...row, creating: false };
    return;
  }
  await run(() => toggleStandardField(route.params.projectId, row.key));
}

async function dropItem(row) {
  const refs = (row.refsProducts || []).length;
  if (refs) {
    error.value = "暂时无法删除「" + row.name + "」。请先解除产品引用，或改用停用。";
    return;
  }
  const ok = await askConfirm("确认删除审计信息项？将永久删除本项，保留知识库和财务库中的原始定义。", {
    title: "删除信息项", confirmText: "确认删除", danger: true, detail: row.name + " · " + row.key
  });
  if (!ok) return;
  await run(() => removeStandardField(route.params.projectId, row.key));
}

function openEdit(row, copy) {
  edit.value = {
    creating: !row || copy,
    key: copy || !row ? "" : row.key,
    name: row ? row.name + (copy ? "（副本）" : "") : "",
    category: row ? row.category : "",
    desc: row ? (row.desc || row.definition || "") : "",
    dataType: row ? row.dataType : "文本",
    requiredRule: row ? row.requiredRule : "必填",
    source: row ? row.source : "Excel清单映射",
    unit: row ? row.unit : "",
    entityLevel: row ? row.entityLevel : "客户级",
    status: copy || !row ? "草稿" : row.status,
    copyFrom: copy && row ? row.key : ""
  };
  pane.value = "edit";
}

async function saveEdit() {
  const form = edit.value;
  if (!form) return;
  if (!String(form.name || "").trim() || (form.creating && !String(form.key || "").trim() && !form.copyFrom)) {
    error.value = "01 基本信息 · 名称和编码必填。";
    return;
  }
  if (form.status === "启用" && (!form.category || !form.desc || !form.dataType || !form.source)) {
    error.value = "启用时需维度和业务口径与用途，以及数据标准和获取方式。";
    return;
  }
  const ok = await askConfirm(form.creating ? "确认保存为草稿？不会直接启用。" : "确认保存信息项「" + form.name + "」？", {
    title: form.creating ? "新建审计信息项" : "编辑审计信息项", confirmText: "确认保存"
  });
  if (!ok) return;
  await run(async () => {
    if (form.copyFrom) {
      await copyStandardField(route.params.projectId, form.copyFrom);
      return;
    }
    if (form.creating) {
      await createStandardField(route.params.projectId, form);
      return;
    }
    await saveStandardField(route.params.projectId, form.key, form);
  });
  pane.value = "";
  edit.value = null;
}

async function copyDraft(row) {
  const ok = await askConfirm("确认复制「" + row.name + "」为草稿？已有编号不可改，副本将清空编码后缀为 _COPY。", {
    title: "复制为草稿", confirmText: "确认复制"
  });
  if (!ok) return;
  await run(() => copyStandardField(route.params.projectId, row.key));
}

async function renameDim(data, from) {
  const to = dimName.value.trim();
  if (!to || to.includes("/")) {
    error.value = "名称不可含斜杠。";
    return;
  }
  if (data.items.some((row) => row.category === to)) {
    error.value = "同路径不可重复。";
    return;
  }
  const ok = await askConfirm("确认将维度「" + from + "」改为「" + to + "」？将同步所属信息项。", {
    title: "修改维度", confirmText: "确认修改"
  });
  if (!ok) return;
  await run(async () => {
    for (const row of data.items.filter((item) => item.category === from)) {
      await saveStandardField(route.params.projectId, row.key, { ...row, category: to });
    }
  });
  dimName.value = "";
}

async function addDim(data) {
  const name = dimName.value.trim();
  if (!name || name.includes("/")) {
    error.value = "名称不可含斜杠。";
    return;
  }
  if (data.items.some((row) => row.category === name)) {
    error.value = "同路径不可重复。";
    return;
  }
  const ok = await askConfirm("确认新增维度「" + name + "」？目录以信息项所属路径为准，空目录在写入信息项后保留。", {
    title: "新增维度", confirmText: "确认新增"
  });
  if (!ok) return;
  cat.value = name;
  dimName.value = "";
  pane.value = "";
  openEdit(null, false);
  if (edit.value) edit.value.category = name;
}

async function saveDict() {
  if (!dictForm.name.trim() || !dictForm.values.trim()) {
    error.value = "保存时须有名称和至少一项取值。";
    return;
  }
  const ok = await askConfirm("确认保存共享字典「" + dictForm.name + "」？供枚举、多值选择。", {
    title: "数据字典维护", confirmText: "确认保存"
  });
  if (!ok) return;
  const code = dictForm.code.trim() || ("d" + Date.now());
  await run(async () => {
    await createDictType({ code, name: dictForm.name.trim() });
    const parts = dictForm.values.split(/[、,，]/).map((item) => item.trim()).filter(Boolean);
    for (let i = 0; i < parts.length; i++) {
      await createDictItem(code, { code: "v" + (i + 1), label: parts[i], sortNo: i + 1 });
    }
  });
  dictForm.code = "";
  dictForm.name = "";
  dictForm.values = "";
}

function orgOf(row) {
  return row.enterpriseType || "一般企业";
}

function finList(data) {
  return (sub.value === "metrics" ? data.metrics : data.accounts).filter((row) => orgOf(row) === finOrg.value);
}

function finCats(data) {
  return [...new Set(finList(data).map((row) => row.category).filter(Boolean))];
}

function filteredFin(data) {
  const metric = sub.value === "metrics";
  return finList(data).filter((row) => {
    if (finStatus.value && row.status !== finStatus.value) return false;
    if (!metric && finStatement.value && row.statement !== finStatement.value) return false;
    if (metric && finStatement.value && row.category !== finStatement.value) return false;
    const k = finKw.value.trim().toLowerCase();
    if (k && ![row.code, row.name, row.definition, row.extractionRequirement, row.formula, row.category].join(" ").toLowerCase().includes(k)) return false;
    return true;
  });
}

function finDef(row) {
  return [row.definition, row.extractionRequirement || row.valueBasis].filter(Boolean).join("\n") || "—";
}

function finLocked() {
  return fin.value && (fin.value.mode === "view" || (fin.value.isPlatform && fin.value.mode !== "copy"));
}

function finTitle() {
  if (!fin.value) return "财务信息项";
  const kind = fin.value.kind === "metric" ? "财务指标项" : "财务科目项";
  if (fin.value.mode === "view") return "查看" + kind;
  if (fin.value.mode === "copy") return "复制" + kind;
  if (fin.value.mode === "edit") return "编辑" + kind;
  return "新增" + kind;
}

function openFin(kind, row, mode, extras) {
  error.value = "";
  const copy = mode === "copy";
  const create = !row || copy;
  fin.value = {
    kind,
    mode: mode || (row ? "view" : "create"),
    id: create ? "" : row.id,
    code: copy ? "" : (row && row.code) || "",
    name: row ? row.name + (copy ? "（副本）" : "") : "",
    enterpriseType: (row && row.enterpriseType) || finOrg.value,
    statement: (row && row.statement) || "资产负债表",
    category: (row && row.category) || "",
    unit: (row && row.unit) || (kind === "metric" ? "%" : "元"),
    status: (row && row.status) || "启用",
    definition: (row && row.definition) || "",
    extractionRequirement: (row && (row.extractionRequirement || row.valueBasis)) || "",
    formula: (row && (row.formula || row.formulaExpression)) || "",
    dep: Array.isArray(row && row.dependentAccountCodes) ? row.dependentAccountCodes.join("、") : (row && row.dep) || "",
    formulaDescription: (row && row.formulaDescription) || "",
    isPlatform: copy ? false : !!(row && row.isPlatform),
    accountOptions: (extras && extras.accounts) || []
  };
  pane.value = "fin";
}

function insertFinOp(ch) {
  if (!fin.value || finLocked()) return;
  fin.value.formula = (fin.value.formula || "") + ch;
}

function insertFinAccount(code) {
  if (!fin.value || finLocked() || !code) return;
  fin.value.formula = (fin.value.formula || "") + code;
  const keys = String(fin.value.dep || "").split(/[、,，]/).map((item) => item.trim()).filter(Boolean);
  if (!keys.includes(code)) fin.value.dep = [...keys, code].join("、");
}

function formulaError(form) {
  const text = String(form.formula || "").trim();
  if (!text) return "请输入公式";
  if (!/[0-9A-Za-z一-龥]/.test(text)) return "公式缺少操作数";
  let n = 0;
  for (const c of text.replaceAll("（", "(").replaceAll("）", ")")) {
    if (c === "(") n += 1;
    if (c === ")" && --n < 0) return "括号不匹配";
  }
  if (n || /^[*/×÷]|[+*/×÷-]$|[+*/×÷-]\s*[*+/×÷]|\(\s*\)|[;{}=]/.test(text)) return "请检查括号和运算符";
  const keys = String(form.dep || "").split(/[、,，]/).map((item) => item.trim()).filter(Boolean);
  const used = text.match(/[A-Z]+_[A-Z0-9_]+/g) || [];
  if (used.some((k) => !keys.includes(k))) return "公式中的科目必须在依赖项中声明";
  const enabled = (form.accountOptions || []).filter((row) => orgOf(row) === form.enterpriseType && row.status === "启用");
  if (keys.some((k) => !enabled.some((row) => row.code === k))) return "依赖科目不存在或已停用";
  return "";
}

function finPayload(form) {
  return {
    code: String(form.code || "").trim(),
    name: String(form.name || "").trim(),
    enterpriseType: form.enterpriseType,
    statement: form.statement,
    category: form.category,
    unit: form.unit,
    status: form.status,
    definition: form.definition,
    extractionRequirement: form.extractionRequirement,
    formula: form.formula,
    formulaExpression: form.formula,
    dependentAccountCodes: String(form.dep || "").split(/[、,，]/).map((item) => item.trim()).filter(Boolean),
    dep: form.dep,
    formulaDescription: form.formulaDescription,
    isPlatform: false
  };
}

async function saveFin() {
  const form = fin.value;
  if (!form || form.mode === "view" || (form.isPlatform && form.mode !== "copy")) return;
  if (!String(form.code || "").trim() || !String(form.name || "").trim() || !form.enterpriseType || !form.status) {
    error.value = "请填写编码、名称、企业类型和状态";
    return;
  }
  if (form.kind === "metric") {
    const msg = formulaError(form);
    if (msg) { error.value = msg; return; }
  }
  const ok = await askConfirm("确认保存财务信息项？", { title: finTitle(), confirmText: "确认保存" });
  if (!ok) return;
  const body = finPayload(form);
  await run(() => {
    if (form.kind === "account") {
      return form.id ? saveAccount(route.params.projectId, form.id, body) : createAccount(route.params.projectId, body);
    }
    return form.id ? saveMetric(route.params.projectId, form.id, body) : createMetric(route.params.projectId, body);
  });
  pane.value = "";
  fin.value = null;
}

function groupName(code) {
  const row = RULE_GROUPS.find((item) => item.code === code);
  return row ? row.name : code || "未分组";
}

function typeShort(row) {
  const type = row.type || "";
  if (type.includes("分类约束")) return "分类约束";
  if (type.includes("ECL")) return "ECL 阶段";
  if (type.includes("风险特征")) return "风险识别";
  if (type.includes("辅助")) return "辅助参数";
  return row.mode || type || "规则";
}

function blankCond() {
  return { fieldKey: "", fieldLabel: "", op: "=", value: "", value2: "" };
}

function normalizeCond(item) {
  const op = (item && item.op) || "=";
  let value = (item && item.value) || "";
  let value2 = (item && item.value2) || "";
  if (op === "between" && !value2 && String(value).includes(",")) {
    const parts = String(value).split(",");
    value = parts[0] || "";
    value2 = parts[1] || "";
  }
  return { fieldKey: (item && item.fieldKey) || "", fieldLabel: (item && item.fieldLabel) || "", op, value, value2 };
}

function parseOutcome(row) {
  const o = (row && row.outcome) || {};
  const c = String(o.conclusion || "");
  let kind = "hint";
  let grade = "次级";
  if (c.includes("正常") && !c.includes("关注")) kind = "normal";
  else if (c.includes("关注")) { kind = "atLeast"; grade = "关注"; }
  else if (c.includes("次级")) { kind = "atLeast"; grade = "次级"; }
  else if (c.includes("可疑")) { kind = "atLeast"; grade = "可疑"; }
  else if (c.includes("损失")) { kind = "atLeast"; grade = "损失"; }
  else if (c.includes("仅提示") || c.includes("不定级") || c.includes("风险特征") || c.includes("辅助")) kind = "hint";
  const eclOn = Boolean((o.stage && o.stage !== "—") || c.includes("阶段"));
  const ecl = o.stage === "第三阶段" ? "至少阶段三" : "至少阶段二";
  return { outcomeKind: kind, grade, eclOn, ecl, suggestion: o.suggestion || "" };
}

function outcomeLine(form) {
  const kind = form.outcomeKind;
  let text = "仅提示风险，不定级";
  if (kind === "normal") text = "定为正常";
  if (kind === "atLeast") text = "至少为" + (form.grade || "次级") + "类";
  if (form.eclOn) text += "，同时约束 ECL " + (form.ecl || "至少阶段二");
  return text;
}

function condPhrase(item) {
  const field = item.fieldLabel || item.fieldKey || "待选信息项";
  const op = RULE_OPS[item.op] || item.op || "等于";
  if (item.op === "empty") return field + " 为空";
  if (item.op === "notEmpty") return field + " 不为空";
  if (item.op === "between") {
    let start = item.value;
    let end = item.value2;
    if (!end && String(start).includes(",")) {
      const parts = String(start).split(",");
      start = parts[0];
      end = parts[1];
    }
    return field + " 介于 " + (start || "待填写") + " 且 " + (end || "待填写");
  }
  return field + " " + op + " " + (item.value || "待填写");
}

function condPreview(form) {
  if (!form) return "待选信息项 等于 待填写";
  if (form.mode === "AI辅助识别") return form.aiQuestion || "按 AI 判断要求识别";
  if (form.condMode === "formula") return String(form.formula || "").trim() || "请输入公式";
  const list = form.conditions || [];
  if (!list.length) return "待选信息项 等于 待填写";
  const join = form.join === "或" ? " 或 " : " 且 ";
  return list.map(condPhrase).join(join);
}

function formulaFromRows(form) {
  const join = form.join === "或" ? " or " : " and ";
  return (form.conditions || []).filter((item) => item.fieldKey).map((item) => {
    const k = item.fieldKey;
    if (item.op === "empty") return k + " is empty";
    if (item.op === "notEmpty") return k + " is not empty";
    if (item.op === "between") return k + " BETWEEN " + item.value + " AND " + item.value2;
    if (item.op === "in") return k + " IN (" + item.value + ")";
    if (item.op === "notIn") return k + " NOT IN (" + item.value + ")";
    if (item.op === "contains") return k + " contains " + item.value;
    if (item.op === "notContains") return k + " not contains " + item.value;
    return k + " " + item.op + " " + item.value;
  }).join(join);
}

function condText(row) {
  const list = row.conditions || [];
  if (row.condMode === "formula" && row.formula) return row.formula;
  if (!list.length) return row.formula || "确定性规则决定判断方式，审计人员仍可独立判断。";
  const join = row.join === "或" ? " 或 " : " 且 ";
  return list.map(condPhrase).join(join);
}

function citedFields(form) {
  if (!form) return [];
  const keys = [];
  (form.conditions || []).forEach((item) => {
    if (item.fieldKey && !keys.includes(item.fieldKey)) keys.push(item.fieldLabel || item.fieldKey);
  });
  const text = String(form.formula || "");
  const matches = text.match(/\[([^\]]+)\]/g) || [];
  matches.forEach((item) => {
    const name = item.slice(1, -1);
    if (name && !keys.includes(name)) keys.push(name);
  });
  return keys;
}

function enabledItems(items) {
  const rows = (items || []).filter((row) => row.status === "启用");
  return rows.length ? rows : (items || []);
}

function setCondField(item, key, items) {
  const row = (items || []).find((entry) => entry.key === key);
  item.fieldKey = key;
  item.fieldLabel = row ? row.name : key;
}

function addCond() {
  const form = ruleForm.value;
  if (!form) return;
  form.conditions = [...(form.conditions || []), blankCond()];
}

function dropCond(index) {
  const form = ruleForm.value;
  if (!form) return;
  const next = (form.conditions || []).filter((_, i) => i !== index);
  form.conditions = next.length ? next : [blankCond()];
}

function insertFormula(token) {
  const form = ruleForm.value;
  if (!form) return;
  form.formula = String(form.formula || "") + (FORMULA_INSERT[token] || token);
}

function insertFormulaField(key, items) {
  const form = ruleForm.value;
  if (!form || !key) return;
  const row = (items || []).find((entry) => entry.key === key);
  const label = row && row.key ? row.key : key;
  form.formula = String(form.formula || "") + "[" + label + "]";
}

function blankRule(row) {
  const extra = parseOutcome(row);
  const conditions = ((row && row.conditions) || []).map(normalizeCond);
  return {
    ruleId: row && row.ruleId,
    ruleNo: (row && row.ruleNo) || "",
    name: (row && row.name) || "",
    mode: (row && row.mode) || "确定性规则",
    group: (row && row.group) || "G01",
    formula: (row && row.formula) || "",
    status: row && row.status,
    conditions: conditions.length ? conditions : [blankCond()],
    join: (row && row.join) || "且",
    condMode: (row && row.condMode) || (conditions.length ? "rows" : ((row && row.formula) ? "formula" : "rows")),
    aiQuestion: (row && row.aiQuestion) || "",
    aiHits: (row && row.aiHits) || "",
    aiExclude: (row && row.aiExclude) || "",
    ...extra
  };
}

function outcomeText(row) {
  return (row.outcome && (row.outcome.conclusion || row.outcome.suggestion)) || "—";
}

function ruleCats(rules) {
  return RULE_GROUPS.map((item) => ({
    ...item,
    count: rules.filter((row) => row.group === item.code).length
  }));
}

function filteredRules(rules) {
  return rules.filter((row) => {
    if (ruleGroup.value && row.group !== ruleGroup.value) return false;
    if (ruleMode.value && row.mode !== ruleMode.value) return false;
    if (ruleStatus.value && row.status !== ruleStatus.value) return false;
    const k = ruleKw.value.trim().toLowerCase();
    if (k && ![row.ruleNo, row.name, row.formula].join(" ").toLowerCase().includes(k)) return false;
    return true;
  }).slice().sort((a, b) => String(a.group || "").localeCompare(String(b.group || "")) || String(a.ruleNo || "").localeCompare(String(b.ruleNo || ""), "zh"));
}

function currentRule(rules) {
  const rows = filteredRules(rules);
  return rows.find((row) => row.ruleId === selectedRule.value) || rows[0] || null;
}

function openRule(row) {
  error.value = "";
  formulaGroup.value = "比较";
  ruleForm.value = blankRule(row && row.ruleId ? row : { group: ruleGroup.value || "G01" });
  pane.value = "rule";
}

function copyRule(row) {
  error.value = "";
  formulaGroup.value = "比较";
  const form = blankRule(row);
  form.ruleId = "";
  form.ruleNo = "";
  form.status = "";
  ruleForm.value = form;
  pane.value = "rule";
}

function knowRows(list, nameKey) {
  const key = nameKey || "name";
  return list.filter((row) => {
    if (knowCat.value && row.category !== knowCat.value && row.type !== knowCat.value) return false;
    const q = knowKw.value.trim();
    if (!q) return true;
    return [row[key], row.code, row.id, row.title, row.category, row.type].join(" ").includes(q);
  });
}

function currentKnow(list) {
  const rows = knowRows(list);
  return rows.find((row) => row.id === selectedKnow.value) || rows[0] || null;
}

function currentRef(list) {
  const rows = knowRows(list, "title");
  return rows.find((row) => row.id === selectedRef.value) || rows[0] || null;
}

function openKnow(kind) {
  error.value = "";
  know.value = kind === "ref"
    ? { kind: "ref", title: "", type: "" }
    : {
      kind: "entry", code: "", name: "", category: "", definition: "",
      coreElements: "", recognitionClues: "", exclusionScenarios: "",
      requiredEvidence: "", typicalCases: "", applicableScope: "", effectivePeriod: "",
      status: "草稿", originalBasisRefs: [], relatedKnowledgeIds: [], linkedClassificationRuleNos: []
    };
  pane.value = "know";
}

async function saveKnow() {
  const form = know.value;
  if (!form) return;
  if (form.kind === "entry") {
    if (!String(form.code || "").trim() || !String(form.name || "").trim() || !String(form.category || "").trim() || !String(form.definition || "").trim()) {
      error.value = "知识编码、名称、分类和定义必填。";
      return;
    }
  }
  if (form.kind === "ref" && !String(form.title || "").trim()) {
    error.value = "依据标题必填。";
    return;
  }
  await run(() => form.kind === "ref"
    ? createKnowledgeRef(route.params.projectId, form)
    : createKnowledgeEntry(route.params.projectId, { ...form, summary: form.definition }));
  pane.value = "";
  know.value = null;
}

function packRule(form) {
  const formula = form.mode === "AI辅助识别"
    ? (form.formula || form.aiQuestion || "")
    : (form.condMode === "formula" ? form.formula : formulaFromRows(form) || form.formula);
  const conclusion = outcomeLine(form);
  return {
    ...form,
    formula,
    conditions: (form.conditions || []).map((item) => ({
      fieldKey: item.fieldKey,
      fieldLabel: item.fieldLabel,
      op: item.op,
      value: item.op === "between" ? [item.value, item.value2].filter(Boolean).join(",") : item.value,
      value2: item.value2
    })),
    outcome: {
      conclusion,
      kind: form.outcomeKind,
      grade: form.grade,
      stage: form.eclOn ? (form.ecl === "至少阶段三" ? "第三阶段" : "第二阶段") : "—",
      suggestion: form.suggestion || conclusion
    }
  };
}

async function saveRule() {
  const form = ruleForm.value;
  if (!form) return;
  if (!String(form.ruleNo || "").trim() || !String(form.name || "").trim()) {
    error.value = "规则编号和名称必填。";
    return;
  }
  const title = form.ruleId ? "保存规则" : "新建分类规则";
  const ok = await askConfirm(form.ruleId ? "确认保存规则定义？" : "确认新增停用规则？启用前需完整条件或公式。", { title, confirmText: "确认保存" });
  if (!ok) return;
  const body = packRule(form);
  await run(() => form.ruleId
    ? saveRuleItem(form.ruleId, body)
    : createRule(route.params.projectId, body));
  pane.value = "";
  ruleForm.value = null;
}

async function dropRule(row) {
  const ok = await askConfirm("确认删除规则 " + row.ruleNo + "？正式版本与任务快照保留。", { title: "删除规则", confirmText: "确认删除", danger: true });
  if (!ok) return;
  await run(() => removeRule(route.params.projectId, row.ruleId));
  if (selectedRule.value === row.ruleId) selectedRule.value = "";
}

async function toggleFinance(kind, row) {
  const off = row.status === "启用";
  const ok = await askConfirm(off ? "确认停用？停用后不再参与取数与公式计算。" : "确认启用？", {
    title: (off ? "停用" : "启用") + (kind === "metric" ? "财务指标项" : "财务科目项"),
    confirmText: off ? "确认停用" : "确认启用"
  });
  if (!ok) return;
  await run(() => kind === "account" ? toggleAccount(route.params.projectId, row.id) : toggleMetric(route.params.projectId, row.id));
}

async function toggleRuleRow(row) {
  if (row.status === "启用") {
    const ok = await askConfirm("确认停用规则 " + row.ruleNo + "？正式版本与历史任务快照保持不变。", { title: "停用规则", confirmText: "确认停用" });
    if (!ok) return;
  }
  await run(() => toggleRule(row.ruleId));
}

function clearFilter() {
  keyword.value = "";
  cat.value = "";
  status.value = "";
  typeFilter.value = "";
  srcFilter.value = "";
  page.value = 1;
}

watch(() => selected.value, () => { refsOpen.value = false; });
watch(() => route.fullPath, () => { if (view.value) view.value.reload(); });
</script>

<template>
  <AsyncView ref="view" :load="load">
    <template #default="{ data }">
      <p v-if="error" class="notice danger" style="white-space: pre-wrap">{{ error }}</p>
      <p v-if="assist" class="hs-note">{{ assist }}</p>
      <div class="hs-stack tight">
        <div class="hs-page-h">
          <div>
            <h1>公共配置库</h1>
            <p class="hs-muted">与信贷产品配置共用项目版本</p>
          </div>
          <div class="hs-actions">
            <button type="button" class="hs-btn" @click="exportDef(data)">导出配置定义</button>
            <button type="button" class="hs-btn" @click="assist = '配置助手按项目上下文给出建议，需人工确认后才应用。当前未接通在线模型。'">AI 专业配置助手</button>
          </div>
        </div>
        <ConfigBar
          :project="data.project"
          :check="data.check"
          :changes="data.changes"
          :versions="data.versions"
          :tasks="data.tasks"
          :project-id="route.params.projectId"
          @published="reload"
        />
        <div class="hs-libtabs">
          <button type="button" :class="{ on: section === 'info_items' }" @click="go({ section: 'info_items' })">
            <span>审计信息项</span><b>{{ data.items.length }}</b>
            <div class="hs-muted">数据标准与获取来源</div>
          </button>
          <button type="button" :class="{ on: section === 'financial' }" @click="go({ section: 'financial', sub: 'accounts' })">
            <span>财务信息项配置</span><b>{{ data.accounts.length + data.metrics.length }}</b>
            <div class="hs-muted">财务科目与指标公式</div>
          </button>
          <button type="button" :class="{ on: section === 'rules' }" @click="go({ section: 'rules', sub: 'rule_set' })">
            <span>五级分类规则</span><b>{{ data.rules.rules.length }}</b>
            <div class="hs-muted">公式、AI 判断与结论</div>
          </button>
          <button type="button" :class="{ on: section === 'knowledge' }" @click="go({ section: 'knowledge' })">
            <span>专业知识与依据</span><b>{{ data.entries.length + data.refs.length + data.gaps.length }}</b>
            <div class="hs-muted">专业知识、制度与缺口</div>
          </button>
        </div>

        <template v-if="section === 'info_items'">
          <div class="hs-info-pane">
            <div class="hs-info-bar">
              <div class="hs-stats-ii">
                <button type="button" :class="{ on: !status }" @click="status = ''"><span>全部</span><b>{{ data.items.length }}</b></button>
                <button type="button" :class="{ on: status === '启用' }" @click="status = '启用'"><span>启用</span><b>{{ data.items.filter((row) => row.status === '启用').length }}</b></button>
                <button type="button" :class="{ on: status === '草稿' }" @click="status = '草稿'"><span>草稿</span><b>{{ data.items.filter((row) => row.status === '草稿').length }}</b></button>
                <button type="button" :class="{ on: status === '停用' }" @click="status = '停用'"><span>停用</span><b>{{ data.items.filter((row) => row.status === '停用').length }}</b></button>
                <button type="button" class="warn" :class="{ on: status === '待处理' }" @click="status = '待处理'"><span>待处理</span><b>{{ data.items.filter(pending).length }}</b></button>
                <button type="button" class="warn" :class="{ on: status === '待补齐' }" @click="status = '待补齐'"><span>待补齐</span><b>{{ data.items.filter(incomplete).length }}</b></button>
              </div>
              <div class="hs-actions">
                <button type="button" class="hs-btn" @click="pane = 'dim'; dimName = ''">维度维护</button>
                <button type="button" class="hs-btn" @click="pane = 'dict'">数据字典维护 →</button>
                <button type="button" class="hs-btn" @click="pane = 'external'">外部数据源</button>
                <button type="button" class="hs-btn navy" @click="pane = 'choose'">＋ 新建审计信息项</button>
              </div>
            </div>
            <div class="hs-info-bar hs-filters">
              <input v-model="keyword" placeholder="搜索名称、编码">
              <select v-model="cat">
                <option value="">信息所属维度/方面</option>
                <option v-for="row in cats(data.items)" :key="row.name" :value="row.name">{{ row.name }}</option>
              </select>
              <select v-model="typeFilter">
                <option value="">数据类型</option>
                <option v-for="item in uniq(data.items.map((row) => row.dataType))" :key="item" :value="item">{{ item }}</option>
              </select>
              <select v-model="srcFilter">
                <option value="">默认获取方式</option>
                <option v-for="item in uniq(data.items.map((row) => row.source))" :key="item" :value="item">{{ item }}</option>
              </select>
              <select v-model="order">
                <option value="name">默认排序</option>
                <option value="name">名称</option>
                <option value="key">编码</option>
                <option value="updatedAt">更新时间</option>
                <option value="category">信息所属维度/方面</option>
              </select>
              <button type="button" class="hs-btn" @click="rev = !rev">{{ rev ? '↓ 降序' : '↑ 升序' }}</button>
              <button type="button" class="hs-link" @click="clearFilter">清除筛选</button>
            </div>
            <div class="hs-info-bar hs-ii-tools">
              <button type="button" @click="treeOpen = !treeOpen">{{ treeOpen ? '收起目录' : '展开目录' }}</button>
              <button type="button" :class="{ on: mode === '清单' }" @click="mode = '清单'">清单</button>
              <button type="button" :class="{ on: mode === '表格' }" @click="mode = '表格'">表格</button>
              <button type="button" @click="markPage(data.items)">全选本页</button>
              <button type="button" @click="picked = []">清空已选 {{ picked.length }}</button>
              <span class="spacer"></span>
              <button type="button" :disabled="!picked.length" @click="batch(data.items, '启用')">批量启用</button>
              <button type="button" :disabled="!picked.length" @click="batch(data.items, '停用')">批量停用</button>
              <button type="button" @click="pane = 'import'; importRows = []; if (importFile) importFile.value = ''">批量导入</button>
              <button type="button" class="export" @click="exportItems(data.items)">批量导出 · {{ picked.length ? '已选 ' + picked.length : '筛选结果 ' + ordered(data.items).length }}</button>
            </div>
            <div class="hs-ii3" :class="{ notree: !treeOpen }">
              <aside v-if="treeOpen">
                <div class="hs-pane-h navy">信息所属维度/方面</div>
                <button type="button" class="hs-tree-item" :class="{ on: !cat }" @click="cat = ''">全部维度 <b>{{ data.items.length }}</b></button>
                <button v-for="row in cats(data.items)" :key="row.name" type="button" class="hs-tree-item" :class="{ on: cat === row.name }" @click="cat = row.name">{{ row.name }} <b>{{ row.count }}</b></button>
              </aside>
              <section>
                <div class="hs-pane-h navy">
                  <span>信息项清单 <small>{{ ordered(data.items).length }} 项</small></span>
                  <div class="hs-pages">
                    <select :value="size" @change="size = Number($event.target.value); page = 1">
                      <option :value="5">5 条/页</option>
                      <option :value="10">10 条/页</option>
                      <option :value="20">20 条/页</option>
                      <option :value="50">50 条/页</option>
                    </select>
                    <button type="button" :disabled="page <= 1" @click="page -= 1">上一页</button>
                    <span>{{ page }} / {{ Math.max(1, Math.ceil(ordered(data.items).length / size)) }}</span>
                    <button type="button" :disabled="page >= Math.max(1, Math.ceil(ordered(data.items).length / size))" @click="page += 1">下一页</button>
                  </div>
                </div>
                <div v-if="!ordered(data.items).length" class="hs-empty">
                  暂无审计信息项。可新建非财务项，或从财务配置库绑定。
                  <div class="hs-actions" style="justify-content: center; margin-top: 12px">
                    <button type="button" class="hs-btn navy" @click="pane = 'choose'">＋ 新建审计信息项</button>
                  </div>
                </div>
                <table v-else-if="mode === '表格'" class="hs-table">
                  <thead><tr><th></th><th>名称 / 编码</th><th>信息所属维度/方面</th><th>数据标准</th><th>默认获取方式</th><th>状态</th><th>操作</th></tr></thead>
                  <tbody>
                    <tr v-for="row in paged(data.items)" :key="row.key" class="clickable" @click="selected = row.key; mode = '清单'">
                      <td @click.stop><input type="checkbox" :checked="picked.includes(row.key)" @change="togglePick(row.key, $event.target.checked)"></td>
                      <td>{{ row.name }}<div class="hs-muted">{{ row.key }}</div></td>
                      <td>{{ row.category }}</td>
                      <td>{{ row.dataType }} · {{ row.requiredRule }}</td>
                      <td>{{ row.source }}</td>
                      <td>{{ row.status }}</td>
                      <td @click.stop>
                        <button type="button" class="hs-link" @click="openEdit(row, false)">编辑</button>
                        <button type="button" class="hs-link" @click="dropItem(row)">删除</button>
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div v-else v-for="row in paged(data.items)" :key="row.key" class="hs-ii-row" :class="{ on: (selected || pick(data.items)) === row.key }">
                  <input type="checkbox" :checked="picked.includes(row.key)" @click.stop @change="togglePick(row.key, $event.target.checked)">
                  <button type="button" @click="selected = row.key">
                    <div class="li-title">{{ row.name }} <span class="hs-badge" :class="row.status === '启用' ? 'ok' : 'warn'">{{ row.status }}</span></div>
                    <div class="li-code">{{ row.key }} · {{ row.entityLevel || '基础属性' }}</div>
                    <div class="li-desc">{{ row.source }} · {{ row.dataType }} · {{ row.requiredRule }}</div>
                  </button>
                </div>
              </section>
              <article v-for="row in data.items.filter((item) => item.key === (selected || pick(data.items)))" :key="row.key" class="hs-def">
                <div class="hs-def-id">
                  <div>
                    <h3>{{ row.name }} <span class="hs-badge" :class="row.status === '启用' ? 'ok' : 'warn'">{{ row.status }}</span></h3>
                    <div class="li-code">{{ row.key }}　/　{{ row.entityLevel || '基础属性' }}</div>
                  </div>
                  <div class="hs-actions">
                    <button v-if="row.status !== '启用'" type="button" class="hs-btn navy" @click="toggleItem(row)">{{ row.status === '草稿' ? '启用' : '重新启用' }}</button>
                    <button v-if="row.status !== '停用'" type="button" class="hs-btn" @click="openEdit(row, false)">编辑</button>
                    <button v-if="row.status === '启用'" type="button" class="hs-btn" @click="toggleItem(row)">停用</button>
                    <button type="button" class="hs-btn" @click="copyDraft(row)">复制为草稿</button>
                    <button v-if="row.status === '草稿'" type="button" class="hs-btn" @click="dropItem(row)">删除</button>
                  </div>
                </div>
                <div class="hs-sec"><span class="hs-serial">01</span><b>基本信息</b><span class="hs-muted">本项目 · 最新版本</span></div>
                <div class="hs-detail">
                  <div class="hs-field"><span>业务口径与用途</span><p>{{ row.desc || row.definition || '—' }}</p></div>
                  <div class="hs-trio">
                    <div class="hs-field"><span>业务层面</span><p>{{ row.entityLevel || '—' }}</p></div>
                    <div class="hs-field"><span>信息所属维度/方面</span><p>{{ row.category || '—' }}</p></div>
                    <div class="hs-field"><span>默认获取方式</span><p>{{ row.source || '—' }}</p></div>
                  </div>
                </div>
                <div class="hs-sec"><span class="hs-serial">02</span><b>数据标准</b></div>
                <div class="hs-detail">
                  <div class="hs-trio">
                    <div class="hs-field"><span>数据类型</span><p>{{ row.dataType }}</p></div>
                    <div class="hs-field"><span>取值要求</span><p>{{ row.requiredRule }}</p></div>
                    <div class="hs-field"><span>值域 / 单位</span><p>{{ row.unit || '未设置' }}</p></div>
                  </div>
                </div>
                <div class="hs-sec"><span class="hs-serial">03</span><b>{{ row.source === '财务配置库' || row.finRefCode ? '财务属性' : '默认获取方式与来源配置' }}</b></div>
                <div class="hs-detail">
                  <template v-if="row.source === '财务配置库' || row.finRefCode">
                    <div class="hs-trio">
                      <div class="hs-field"><span>引用类型</span><p>{{ row.finRefType || '—' }}</p></div>
                      <div class="hs-field"><span>名称与编码</span><p>{{ row.finRefCode || '—' }}</p></div>
                      <div class="hs-field"><span>企业类型</span><p>{{ row.finOrgType || '—' }}</p></div>
                    </div>
                    <p class="hs-muted">引用失效时先排查来源，可跳至财务配置库。</p>
                    <button type="button" class="hs-link" @click="go({ section: 'financial', sub: 'accounts' })">打开财务信息项配置</button>
                  </template>
                  <template v-else>
                    <div class="hs-trio">
                      <div class="hs-field"><span>默认获取方式</span><p>{{ row.source || '—' }}</p></div>
                      <div class="hs-field"><span>提取目标</span><p>{{ row.extractionRequirement || '—' }}</p></div>
                      <div class="hs-field"><span>共享字典</span><p>{{ row.dict || row.dictCode || '—' }}</p></div>
                    </div>
                  </template>
                </div>
                <div class="hs-sec">
                  <span class="hs-serial">04</span><b>引用情况</b>
                  <button type="button" class="hs-link" @click="refsOpen = !refsOpen">{{ refsOpen ? '收起' : '展开' }}</button>
                  <span class="hs-muted">{{ (row.refsProducts || []).length }} 类关联</span>
                </div>
                <div v-if="refsOpen" class="hs-detail">
                  <p class="hs-muted">停用或删除前先看谁在使用它。刷新后重新核对引用对象。</p>
                  <p>产品 {{ (row.refsProducts || []).join('、') || '无' }} · 规则 {{ (row.refsRules || []).join('、') || '无' }}</p>
                  <p class="hs-muted">最近更新　{{ row.updatedAt || '—' }}　{{ row.updatedBy || '' }}</p>
                </div>
              </article>
            </div>
          </div>
        </template>

        <div v-if="section === 'financial'" class="hs-card">
          <div class="hs-fin-bar">
            <div class="hs-tabs">
              <button type="button" :class="{ on: finOrg === '一般企业' }" @click="finOrg = '一般企业'">一般企业</button>
              <button type="button" :class="{ on: finOrg === '金融机构' }" @click="finOrg = '金融机构'">金融机构</button>
            </div>
            <div class="hs-fin-kinds">
              <button type="button" :class="{ on: sub !== 'metrics' }" @click="go({ section: 'financial', sub: 'accounts' })">财务科目项 · {{ data.accounts.filter((row) => orgOf(row) === finOrg).length }}</button>
              <button type="button" :class="{ on: sub === 'metrics' }" @click="go({ section: 'financial', sub: 'metrics' })">财务指标项 · {{ data.metrics.filter((row) => orgOf(row) === finOrg).length }}</button>
            </div>
          </div>
          <div class="hs-info-bar">
            <input v-model="finKw" :placeholder="sub === 'metrics' ? '搜索名称、编码、公式或要求' : '搜索名称、编码、要求或口径'">
            <select v-if="sub !== 'metrics'" v-model="finStatement">
              <option value="">所属报表</option>
              <option>资产负债表</option>
              <option>利润表</option>
              <option>现金流量表</option>
              <option>所有者权益变动表</option>
            </select>
            <select v-else v-model="finStatement">
              <option value="">指标分类</option>
              <option v-for="item in finCats(data)" :key="item">{{ item }}</option>
            </select>
            <select v-model="finStatus">
              <option value="">全部状态</option>
              <option>启用</option>
              <option>停用</option>
              <option>草稿</option>
            </select>
            <button type="button" class="hs-link" @click="finKw = ''; finStatement = ''; finStatus = ''">清除筛选</button>
            <div class="hs-actions">
              <button type="button" class="hs-btn navy" @click="openFin(sub === 'metrics' ? 'metric' : 'account', null, 'create', data)">＋ 新增</button>
            </div>
          </div>
          <div v-if="!finList(data).length" class="hs-empty">
            暂无{{ sub === 'metrics' ? '财务指标项' : '财务科目项' }}。可新增，按一般企业 / 金融机构隔离。
            <div class="hs-actions" style="justify-content: center; margin-top: 12px">
              <button type="button" class="hs-btn navy" @click="openFin(sub === 'metrics' ? 'metric' : 'account', null, 'create', data)">＋ 新增</button>
            </div>
          </div>
          <div v-else-if="!filteredFin(data).length" class="hs-empty">没有匹配项。</div>
          <table v-else class="hs-table">
            <thead>
              <tr>
                <th>编码 / 名称</th>
                <th>{{ sub === 'metrics' ? '分类' : '报表 / 分组' }}</th>
                <th>{{ sub === 'metrics' ? '公式与计算说明' : '定义与取数要求' }}</th>
                <th>单位</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in filteredFin(data)" :key="row.id">
                <td>
                  <div class="li-title">{{ row.name }}</div>
                  <div class="li-code">{{ row.code }}</div>
                  <div class="hs-muted">{{ row.isPlatform ? '平台内置' : '项目自定义' }}</div>
                </td>
                <td>
                  <div>{{ sub === 'metrics' ? (row.category || '—') : (row.statement || '—') }}</div>
                  <div v-if="sub !== 'metrics'" class="hs-muted">{{ row.category || '—' }}</div>
                </td>
                <td class="wrap">{{ sub === 'metrics' ? (row.formula || row.formulaDescription || '—') : finDef(row) }}</td>
                <td>{{ row.unit || (sub === 'metrics' ? '%' : '元') }}</td>
                <td><span class="hs-badge" :class="row.status === '启用' ? 'ok' : 'warn'">{{ row.status }}</span></td>
                <td>
                  <div class="row-actions">
                    <button type="button" class="hs-link" @click="openFin(sub === 'metrics' ? 'metric' : 'account', row, 'view', data)">查看</button>
                    <button v-if="!row.isPlatform" type="button" class="hs-link" @click="openFin(sub === 'metrics' ? 'metric' : 'account', row, 'edit', data)">编辑</button>
                    <button type="button" class="hs-link" @click="openFin(sub === 'metrics' ? 'metric' : 'account', row, 'copy', data)">复制</button>
                    <button type="button" class="hs-link" @click="toggleFinance(sub === 'metrics' ? 'metric' : 'account', row)">{{ row.status === '启用' ? '停用' : '启用' }}</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="section === 'rules'" class="hs-info-pane">
          <div class="hs-rule-hero">
            <div>
              <h2>五级分类规则</h2>
              <p class="hs-muted">以审计信息项为字段，用公式和 AI 判断配置规则。评价标准仅支持浏览当前配置、导出、直接编辑当前配置，发布时自动校验，新建任务冻结规则集与评价年度。</p>
            </div>
            <div class="hs-muted">本项目公共配置　|　随项目配置统一发布</div>
          </div>
          <div class="hs-rule-policy">
            <b>统一策略</b>
            <span class="hs-badge">取最严 / 孰低</span>
            <span class="hs-muted">多命中时采用最严格结论，最终分类不低于银行原分类。</span>
            <span class="spacer"></span>
            <button type="button" class="hs-link" @click="pane = 'ev'">企业绩效评价标准{{ data.evals[0] ? ' · ' + data.evals[0].evalYear + ' · ' + data.evals[0].benchmarkCount + ' 条基准' : '（尚未导入）' }} →</button>
            <button type="button" class="hs-btn navy" @click="openRule()">＋ 新增规则</button>
          </div>
          <div v-if="!data.rules.rules.length" class="hs-empty">
            暂无分类规则。可新建规则，默认停用，启用前需完整公式。
            <div class="hs-actions" style="justify-content: center; margin-top: 12px">
              <button type="button" class="hs-btn navy" @click="openRule()">＋ 新增规则</button>
            </div>
          </div>
          <div v-else class="hs-ii3 rules">
            <aside>
              <div class="hs-pane-h navy">
                <span>规则分类目录</span>
                <button type="button" class="hs-pages" @click="openRule()">＋ 新增</button>
              </div>
              <button type="button" class="hs-tree-item" :class="{ on: !ruleGroup }" @click="ruleGroup = ''">全部规则 <b>{{ data.rules.rules.length }}</b></button>
              <button v-for="row in ruleCats(data.rules.rules)" :key="row.code" type="button" class="hs-tree-item" :class="{ on: ruleGroup === row.code }" @click="ruleGroup = row.code">{{ row.name }} <b>{{ row.count }}</b></button>
            </aside>
            <section>
              <div class="hs-pane-h navy">
                <span>规则清单 · {{ filteredRules(data.rules.rules).length }}</span>
                <button type="button" class="hs-pages" @click="ruleKw = ''; ruleMode = ''; ruleStatus = ''; ruleGroup = ''">清除筛选</button>
              </div>
              <div class="hs-rule-filters">
                <input v-model="ruleKw" placeholder="搜索编号、名称、公式">
                <select v-model="ruleMode">
                  <option value="">规则类型</option>
                  <option v-for="item in uniq(data.rules.rules.map((row) => row.mode))" :key="item" :value="item">{{ item }}</option>
                </select>
                <select v-model="ruleStatus">
                  <option value="">全部状态</option>
                  <option>启用</option>
                  <option>停用</option>
                </select>
                <select v-model="ruleGroup">
                  <option value="">全部分组</option>
                  <option v-for="row in RULE_GROUPS" :key="row.code" :value="row.code">{{ row.name }}</option>
                </select>
              </div>
              <div v-if="!filteredRules(data.rules.rules).length" class="hs-empty">没有匹配规则。</div>
              <button
                v-for="row in filteredRules(data.rules.rules)"
                :key="row.ruleId"
                type="button"
                class="hs-rule-row"
                :class="{ on: (currentRule(data.rules.rules) && currentRule(data.rules.rules).ruleId) === row.ruleId }"
                @click="selectedRule = row.ruleId"
              >
                <div class="hs-rule-kicker">
                  <span class="li-code">{{ row.ruleNo }}</span>
                  <span class="hs-badge">{{ typeShort(row) }}</span>
                  <span class="spacer"></span>
                  <span class="hs-badge" :class="row.status === '启用' ? 'ok' : 'warn'">{{ row.status }}</span>
                </div>
                <div class="li-title">{{ row.name }}</div>
                <div class="li-desc">{{ row.mode }} · {{ groupName(row.group) }}</div>
                <div class="li-desc">{{ condText(row) }}</div>
                <div class="li-desc">{{ outcomeText(row) }}</div>
                <div class="hs-rule-ops" @click.stop>
                  <button type="button" class="hs-link" @click="openRule(row)">编辑</button>
                  <button type="button" class="hs-link" @click="toggleRuleRow(row)">{{ row.status === '启用' ? '停用' : '启用' }}</button>
                  <button type="button" class="hs-link" @click="dropRule(row)">删除</button>
                </div>
              </button>
            </section>
            <article v-if="currentRule(data.rules.rules)" class="hs-def">
              <div class="hs-def-id">
                <div>
                  <h3>{{ currentRule(data.rules.rules).name }} <span class="hs-badge" :class="currentRule(data.rules.rules).status === '启用' ? 'ok' : 'warn'">{{ currentRule(data.rules.rules).status }}</span></h3>
                </div>
                <div class="hs-actions">
                  <button type="button" class="hs-btn" @click="openRule(currentRule(data.rules.rules))">编辑</button>
                  <button type="button" class="hs-btn" @click="copyRule(currentRule(data.rules.rules))">复制</button>
                  <button type="button" class="hs-btn" @click="toggleRuleRow(currentRule(data.rules.rules))">{{ currentRule(data.rules.rules).status === '启用' ? '停用' : '启用' }}</button>
                  <button type="button" class="hs-btn" @click="dropRule(currentRule(data.rules.rules))">删除</button>
                </div>
              </div>
              <div class="hs-sec"><span class="hs-serial">01</span><b>基本信息</b></div>
              <div class="hs-detail">
                <div class="hs-duo">
                  <div class="hs-field"><span>规则编号</span><p>{{ currentRule(data.rules.rules).ruleNo }}</p></div>
                  <div class="hs-field"><span>规则名称</span><p>{{ currentRule(data.rules.rules).name }}</p></div>
                </div>
                <div class="hs-duo">
                  <div class="hs-field"><span>规则分组</span><p>{{ groupName(currentRule(data.rules.rules).group) }}</p></div>
                  <div class="hs-field"><span>规则类型</span><p>{{ currentRule(data.rules.rules).mode }}</p></div>
                </div>
              </div>
              <div class="hs-sec"><span class="hs-serial">02</span><b>条件与判断</b></div>
              <div class="hs-detail">
                <p>{{ condText(currentRule(data.rules.rules)) }}</p>
                <p class="hs-muted">引用审计信息项　{{ (currentRule(data.rules.rules).conditions || []).map((item) => item.fieldLabel || item.fieldKey).join("、") || "—" }}</p>
                <p class="hs-muted">字段缺失、无数据或 AI 证据不足时，结果为未知，待人工核实。不按 0 或空命中处理。</p>
              </div>
              <div class="hs-sec"><span class="hs-serial">03</span><b>命中后的结论</b></div>
              <div class="hs-detail">
                <p>{{ outcomeText(currentRule(data.rules.rules)) }}</p>
                <p class="hs-muted">{{ currentRule(data.rules.rules).outcome && currentRule(data.rules.rules).outcome.suggestion }}</p>
                <p class="hs-muted">启用规则参与发布校验与任务执行。停用规则仅保留在当前配置。</p>
              </div>
            </article>
          </div>
        </div>

        <div v-if="section === 'knowledge'" class="hs-card">
          <div v-if="data.gaps.filter((row) => row.status === '待补充').length" class="hs-note">
            待补充知识缺口 {{ data.gaps.filter((row) => row.status === '待补充').length }} 项
            <button type="button" class="hs-link" @click="knowTab = 'gap'">查看缺口 →</button>
          </div>
          <div class="hs-card-h">
            <h2>专业知识与依据</h2>
            <p class="hs-muted">{{ data.entries.length }} 条专业知识 · {{ data.refs.length }} 条原始依据 · {{ data.gaps.length }} 个知识缺口</p>
            <div class="hs-actions">
              <button type="button" class="hs-btn navy" @click="openKnow('entry')">＋ 新建专业知识</button>
              <button type="button" class="hs-btn" @click="openKnow('ref')">登记专业依据</button>
            </div>
          </div>
          <div class="hs-tabs" style="padding: 0 16px">
            <button type="button" :class="{ on: knowTab === 'entry' }" @click="knowTab = 'entry'">① 统一专业知识库 · {{ data.entries.length }}</button>
            <button type="button" :class="{ on: knowTab === 'ref' }" @click="knowTab = 'ref'">② 原始监管制度与专业依据 · {{ data.refs.length }}</button>
            <button type="button" :class="{ on: knowTab === 'gap' }" @click="knowTab = 'gap'">③ 知识缺口 · {{ data.gaps.length }}</button>
          </div>
          <div v-if="knowTab !== 'gap'" class="hs-info-bar hs-filters">
            <input v-model="knowKw" :placeholder="knowTab === 'ref' ? '搜索依据名称、编码' : '搜索名称、编码、分类'">
            <select v-model="knowCat">
              <option value="">全部分类</option>
              <option v-for="item in uniq((knowTab === 'ref' ? data.refs : data.entries).map((row) => row.category || row.type))" :key="item" :value="item">{{ item }}</option>
            </select>
            <button type="button" class="hs-link" @click="knowKw = ''; knowCat = ''">清除筛选</button>
          </div>
          <div v-if="knowTab === 'entry'" class="hs-ii3 notree">
            <section>
              <div class="hs-pane-h">条目清单 <span class="hs-muted">{{ knowRows(data.entries).length }}</span></div>
              <div v-if="!knowRows(data.entries).length" class="hs-empty">
                {{ data.entries.length ? '没有匹配条目。' : '暂无专业知识。编码唯一且不可改，草稿可编辑。' }}
                <div v-if="!data.entries.length" class="hs-actions" style="justify-content: center; margin-top: 12px">
                  <button type="button" class="hs-btn navy" @click="openKnow('entry')">＋ 新建专业知识</button>
                </div>
              </div>
              <button v-for="row in knowRows(data.entries)" :key="row.id" type="button" class="hs-ii-row" :class="{ on: (selectedKnow || (knowRows(data.entries)[0] && knowRows(data.entries)[0].id)) === row.id }" @click="selectedKnow = row.id">
                <div class="li-title">{{ row.name }}</div>
                <div class="li-meta">{{ row.code || row.id }} · {{ row.category }} · {{ row.status }}{{ row.version ? ' · ' + row.version : '' }}</div>
              </button>
            </section>
            <article v-if="currentKnow(data.entries)">
              <h3>{{ currentKnow(data.entries).name }}</h3>
              <p class="hs-muted">{{ currentKnow(data.entries).code }} · {{ currentKnow(data.entries).status }}{{ currentKnow(data.entries).version ? ' · ' + currentKnow(data.entries).version : '' }}</p>
              <p>{{ currentKnow(data.entries).summary || currentKnow(data.entries).content }}</p>
              <p v-if="currentKnow(data.entries).content && currentKnow(data.entries).summary" class="hs-muted" style="white-space: pre-wrap">{{ currentKnow(data.entries).content }}</p>
              <p class="hs-muted">依据 {{ currentKnow(data.entries).source || '—' }}</p>
            </article>
          </div>
          <div v-if="knowTab === 'ref'" class="hs-ii3 notree">
            <section>
              <div class="hs-pane-h">依据清单 <span class="hs-muted">{{ knowRows(data.refs, 'title').length }}</span></div>
              <div v-if="!knowRows(data.refs, 'title').length" class="hs-empty">
                {{ data.refs.length ? '没有匹配依据。' : '暂无原始监管制度与专业依据。' }}
                <div v-if="!data.refs.length" class="hs-actions" style="justify-content: center; margin-top: 12px">
                  <button type="button" class="hs-btn navy" @click="openKnow('ref')">登记专业依据</button>
                </div>
              </div>
              <button v-for="row in knowRows(data.refs, 'title')" :key="row.id" type="button" class="hs-ii-row" :class="{ on: (selectedRef || (knowRows(data.refs, 'title')[0] && knowRows(data.refs, 'title')[0].id)) === row.id }" @click="selectedRef = row.id">
                <div class="li-title">{{ row.title }}</div>
                <div class="li-meta">{{ row.type }} · {{ row.version || '—' }} · {{ row.status }}</div>
              </button>
            </section>
            <article v-if="currentRef(data.refs)">
              <h3>{{ currentRef(data.refs).title }}</h3>
              <p class="hs-muted">{{ currentRef(data.refs).type }} · {{ currentRef(data.refs).version || '—' }} · {{ currentRef(data.refs).status }}</p>
              <p>{{ currentRef(data.refs).summary }}</p>
              <p class="hs-muted">来源 {{ currentRef(data.refs).issuer || '—' }}　生效 {{ currentRef(data.refs).date || '—' }}</p>
            </article>
          </div>
          <div v-if="knowTab === 'gap'">
            <div v-if="!data.gaps.length" class="hs-empty">暂无知识缺口。</div>
            <table v-else class="hs-table dense">
              <thead><tr><th>编号与类型</th><th>缺失知识</th><th>影响信息项</th><th>状态</th><th>衔接知识缺口</th><th>操作</th></tr></thead>
              <tbody>
                <tr v-for="row in data.gaps" :key="row.id">
                  <td>{{ row.code || row.id }} · {{ row.type || '知识缺口' }}</td>
                  <td>{{ row.name }}</td>
                  <td>{{ (row.affected || []).join('、') || '—' }}</td>
                  <td>{{ row.status }}</td>
                  <td>{{ row.link || '未衔接' }}</td>
                  <td><button type="button" class="hs-link" @click="selectedGap = row.id">详情</button></td>
                </tr>
              </tbody>
            </table>
            <p v-if="selectedGap && data.gaps.find((row) => row.id === selectedGap)" class="hs-muted" style="padding: 12px 16px">{{ data.gaps.find((row) => row.id === selectedGap).desc }} · {{ data.gaps.find((row) => row.id === selectedGap).impact }}</p>
          </div>
        </div>
      </div>

      <Drawer :open="pane === 'choose'" title="01 / 选择信息项类型" center @close="pane = ''">
        <p class="hs-muted">选错时可从第二步返回上一步。宽屏并排，窄屏上下排列。</p>
        <div class="hs-pick-row" style="margin-top: 16px">
          <button type="button" class="hs-pick-card" @click="openEdit(null, false)">
            <b>非财务信息项</b>
            <p>适用于逾期天数等需要独立定义的事实。维护数据标准与获取来源。</p>
          </button>
          <button type="button" class="hs-pick-card" @click="go({ section: 'financial', sub: 'accounts' }); openFin('account', null, 'create', data)">
            <b>财务信息项</b>
            <p>适用于营业收入、速动比率等已有取数或计算口径的对象。由财务配置库绑定。</p>
          </button>
        </div>
      </Drawer>

      <Drawer :open="pane === 'know'" :title="know && know.kind === 'ref' ? '新建原始依据' : '专业知识'" @close="pane = ''; know = null">
        <p v-if="error" class="notice danger">{{ error }}</p>
        <div v-if="know && know.kind === 'entry'" class="form-grid">
          <div class="field"><label>知识编码 *</label><input v-model="know.code"></div>
          <div class="field"><label>名称 *</label><input v-model="know.name"></div>
          <div class="field"><label>分类 *</label><input v-model="know.category"></div>
          <div class="field full"><label>定义 *</label><textarea v-model="know.definition" rows="3"></textarea></div>
          <div class="field"><label>核心要素</label><textarea v-model="know.coreElements" rows="4"></textarea></div>
          <div class="field"><label>识别线索</label><textarea v-model="know.recognitionClues" rows="4"></textarea></div>
          <div class="field"><label>排除情形</label><textarea v-model="know.exclusionScenarios" rows="4"></textarea></div>
          <div class="field"><label>所需证据</label><textarea v-model="know.requiredEvidence" rows="3"></textarea></div>
          <div class="field"><label>典型案例</label><textarea v-model="know.typicalCases" rows="3"></textarea></div>
          <div class="field"><label>适用范围</label><textarea v-model="know.applicableScope" rows="3"></textarea></div>
          <div class="field"><label>有效期</label><input v-model="know.effectivePeriod"></div>
          <div class="field"><label>状态</label>
            <select v-model="know.status">
              <option>草稿</option>
              <option>已确认</option>
            </select>
          </div>
          <div class="field full">
            <label>原始依据</label>
            <div class="hs-check-list">
              <label v-for="row in data.refs" :key="row.id">
                <input type="checkbox" :value="row.id" v-model="know.originalBasisRefs">
                {{ row.title }}
              </label>
              <span v-if="!data.refs.length" class="hs-muted">暂无原始依据。</span>
            </div>
          </div>
          <div class="field full">
            <label>关联知识</label>
            <div class="hs-check-list">
              <label v-for="row in data.entries" :key="row.id">
                <input type="checkbox" :value="row.id" v-model="know.relatedKnowledgeIds">
                {{ row.name }}
              </label>
              <span v-if="!data.entries.length" class="hs-muted">暂无其他知识条目。</span>
            </div>
          </div>
          <div class="field full">
            <label>关联分类规则</label>
            <div class="hs-check-list">
              <label v-for="row in data.rules.rules" :key="row.ruleId">
                <input type="checkbox" :value="row.ruleNo" v-model="know.linkedClassificationRuleNos">
                {{ row.ruleNo }} {{ row.name }}
              </label>
              <span v-if="!data.rules.rules.length" class="hs-muted">暂无分类规则。</span>
            </div>
          </div>
        </div>
        <div v-else-if="know" class="form-grid">
          <div class="field full"><label>标题 *</label><input v-model="know.title"></div>
          <div class="field full"><label>类型</label><input v-model="know.type"></div>
        </div>
        <template #footer>
          <button type="button" class="hs-btn" @click="pane = ''; know = null">取消</button>
          <button type="button" class="hs-btn navy" @click="saveKnow">保存</button>
        </template>
      </Drawer>

      <Drawer :open="pane === 'fin'" :title="finTitle()" :center="false" side @close="pane = ''; fin = null">
        <div v-if="fin" class="form-grid">
          <div class="field"><label>编码 *</label><input v-model="fin.code" :disabled="finLocked() || fin.mode === 'edit'"></div>
          <div class="field"><label>名称 *</label><input v-model="fin.name" :disabled="finLocked()"></div>
          <div class="field"><label>企业类型</label>
            <select v-model="fin.enterpriseType" :disabled="finLocked()">
              <option>一般企业</option>
              <option>金融机构</option>
            </select>
          </div>
          <div v-if="fin.kind === 'account'" class="field"><label>所属报表</label>
            <select v-model="fin.statement" :disabled="finLocked()">
              <option>资产负债表</option>
              <option>利润表</option>
              <option>现金流量表</option>
              <option>所有者权益变动表</option>
            </select>
          </div>
          <div class="field"><label>{{ fin.kind === 'metric' ? '指标分类' : '科目分组' }}</label><input v-model="fin.category" :disabled="finLocked()"></div>
          <div class="field"><label>计量单位</label><input v-model="fin.unit" :disabled="finLocked()"></div>
          <div class="field"><label>状态</label>
            <select v-model="fin.status" :disabled="finLocked()">
              <option>启用</option>
              <option>停用</option>
            </select>
          </div>
          <div class="field full"><label>定义</label><textarea v-model="fin.definition" rows="3" :disabled="finLocked()"></textarea></div>
          <div v-if="fin.kind === 'account'" class="field full"><label>取数要求</label><textarea v-model="fin.extractionRequirement" rows="3" :disabled="finLocked()"></textarea></div>
          <template v-if="fin.kind === 'metric'">
            <div class="field full">
              <label>插入财务科目</label>
              <div class="hs-filters">
                <select :disabled="finLocked()" @change="insertFinAccount($event.target.value); $event.target.value = ''">
                  <option value="">插入财务科目</option>
                  <option v-for="row in fin.accountOptions.filter((item) => orgOf(item) === fin.enterpriseType && item.status === '启用')" :key="row.id" :value="row.code">{{ row.code }} {{ row.name }}</option>
                </select>
                <button type="button" class="hs-btn" :disabled="finLocked()" @click="insertFinOp('+')">+</button>
                <button type="button" class="hs-btn" :disabled="finLocked()" @click="insertFinOp('-')">-</button>
                <button type="button" class="hs-btn" :disabled="finLocked()" @click="insertFinOp('×')">×</button>
                <button type="button" class="hs-btn" :disabled="finLocked()" @click="insertFinOp('÷')">÷</button>
                <button type="button" class="hs-btn" :disabled="finLocked()" @click="insertFinOp('(')">(</button>
                <button type="button" class="hs-btn" :disabled="finLocked()" @click="insertFinOp(')')">)</button>
                <button type="button" class="hs-btn" :disabled="finLocked()" @click="error = formulaError(fin) || '通过本地语法与依赖检查'">公式校验</button>
              </div>
            </div>
            <div class="field full"><label>公式 *</label><textarea v-model="fin.formula" rows="3" :disabled="finLocked()"></textarea></div>
            <div class="field full"><label>依赖科目编码（顿号分隔）</label><input v-model="fin.dep" :disabled="finLocked()"></div>
            <div class="field full"><label>计算说明</label><textarea v-model="fin.formulaDescription" rows="2" :disabled="finLocked()"></textarea></div>
          </template>
        </div>
        <template #footer>
          <button type="button" class="hs-btn" @click="pane = ''; fin = null">{{ fin && fin.mode === 'view' ? '关闭' : '取消' }}</button>
          <button v-if="fin && fin.mode !== 'view' && (!fin.isPlatform || fin.mode === 'copy')" type="button" class="hs-btn navy" @click="saveFin">确认保存</button>
        </template>
      </Drawer>

      <Drawer :open="pane === 'ev'" :title="data.evalDetail && data.evalDetail.version ? '企业绩效评价标准 · ' + data.evalDetail.version.evalYear : '企业绩效评价标准'" wide @close="pane = ''">
        <p class="hs-muted">查看年度、行业、指标、五档值。与项目配置版本分开。历史只读。配置校验用，任务实际支持的条件见分析执行。</p>
        <p v-if="data.evals.length" class="hs-muted">已导入 {{ data.evals.length }} 个评价年度版本。</p>
        <table v-if="data.evalDetail && data.evalDetail.benchmarks.length" class="hs-table dense">
          <thead><tr><th>行业</th><th>指标</th><th>方向</th><th>优秀</th><th>良好</th><th>中等</th><th>较低</th><th>较差</th></tr></thead>
          <tbody>
            <tr v-for="row in data.evalDetail.benchmarks" :key="row.id">
              <td>{{ row.industryName }}</td><td>{{ row.metricName }}</td><td>{{ row.direction }}</td>
              <td>{{ row.excellent }}</td><td>{{ row.good }}</td><td>{{ row.medium }}</td><td>{{ row.lower }}</td><td>{{ row.poor }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="hs-muted">暂无基准。可用 CSV 导入（表头：行业,指标,优秀,良好,中等,较低,较差）。不要编造档位数字。</p>
        <div class="form-grid" style="margin-top:12px">
          <div class="field"><label>评价年度</label><input v-model="evForm.year"></div>
          <div class="field"><label>版本</label><input v-model="evForm.version"></div>
          <div class="field full"><label>CSV</label><textarea v-model="evForm.csv" rows="6" placeholder="行业,指标,优秀,良好,中等,较低,较差"></textarea></div>
        </div>
        <p v-if="evPreview" class="hs-muted">预览 {{ evPreview.rowCount }} 行。</p>
        <template #footer>
          <button type="button" class="hs-btn" @click="pane = ''">关闭</button>
          <button type="button" class="hs-btn" @click="previewEval">预览</button>
          <button type="button" class="hs-btn navy" @click="confirmEval">确认导入</button>
        </template>
      </Drawer>

      <Drawer :open="pane === 'rule'" :title="ruleForm && ruleForm.ruleId ? '编辑分类规则' : '新建分类规则'" wide @close="pane = ''; ruleForm = null">
        <p v-if="error" class="notice danger">{{ error }}</p>
        <template v-if="ruleForm">
          <div class="hs-sec"><span class="hs-serial">01</span><b>基本信息</b></div>
          <p class="hs-muted">规则类型决定判断方式，审计人员仍可独立判断。</p>
          <div class="form-grid">
            <div class="field"><label>规则编号 *</label><input v-model="ruleForm.ruleNo" :disabled="!!ruleForm.ruleId"></div>
            <div class="field"><label>规则名称 *</label><input v-model="ruleForm.name"></div>
            <div class="field"><label>规则分组</label>
              <select v-model="ruleForm.group">
                <option v-for="row in RULE_GROUPS" :key="row.code" :value="row.code">{{ row.name }}</option>
              </select>
            </div>
            <div class="field"><label>规则类型</label>
              <select v-model="ruleForm.mode">
                <option>确定性规则</option>
                <option>AI辅助识别</option>
                <option>混合型规则</option>
              </select>
            </div>
          </div>

          <div class="hs-sec"><span class="hs-serial">02</span><b>条件与判断</b></div>
          <template v-if="ruleForm.mode !== 'AI辅助识别'">
            <div class="hs-cond-bar">
              <div class="hs-actions">
                <button type="button" class="hs-btn" :class="{ navy: ruleForm.condMode === 'rows' }" @click="ruleForm.condMode = 'rows'">按条件填写</button>
                <button type="button" class="hs-btn" :class="{ navy: ruleForm.condMode === 'formula' }" @click="ruleForm.condMode = 'formula'">高级公式</button>
              </div>
              <span class="hs-muted">{{ ruleForm.condMode === 'formula' ? '适合运算、集合与财务函数' : '选择字段、比较方式，再填写条件值' }}</span>
            </div>
            <div v-if="ruleForm.condMode === 'rows'">
              <div class="field" style="max-width: 280px; margin-bottom: 10px">
                <label>组合方式</label>
                <select v-model="ruleForm.join">
                  <option value="且">全部满足（且）</option>
                  <option value="或">任意一条满足（或）</option>
                </select>
              </div>
              <div v-for="(item, index) in ruleForm.conditions" :key="index" class="hs-cond-card">
                <div class="hs-cond-card-h">
                  <span>条件 {{ index + 1 }}</span>
                  <button type="button" class="hs-link" @click="dropCond(index)">移除</button>
                </div>
                <div class="hs-cond-row">
                  <div class="field">
                    <label>审计信息项</label>
                    <select :value="item.fieldKey" @change="setCondField(item, $event.target.value, data.items)">
                      <option value="">选择审计信息项</option>
                      <option v-for="row in enabledItems(data.items)" :key="row.key" :value="row.key">{{ row.name }}</option>
                    </select>
                  </div>
                  <div class="field">
                    <label>比较方式</label>
                    <select v-model="item.op">
                      <option v-for="op in RULE_OP_LIST" :key="op.v" :value="op.v">{{ op.t }}</option>
                    </select>
                  </div>
                  <div v-if="item.op === 'between'" class="field">
                    <label>条件值</label>
                    <div class="hs-actions">
                      <input v-model="item.value" placeholder="起始">
                      <input v-model="item.value2" placeholder="结束">
                    </div>
                  </div>
                  <div v-else-if="item.op !== 'empty' && item.op !== 'notEmpty'" class="field">
                    <label>条件值</label>
                    <input v-model="item.value" :placeholder="item.fieldKey ? '待填写' : '请先选择信息项'">
                  </div>
                </div>
              </div>
              <button type="button" class="hs-btn" @click="addCond">＋ 添加条件</button>
            </div>
            <div v-else class="hs-formula-box">
              <div class="field">
                <label>插入字段 <span class="hs-muted" style="font-weight: 400">从启用的信息项中选择</span></label>
                <select @change="insertFormulaField($event.target.value, data.items); $event.target.value = ''">
                  <option value="">选择审计信息项</option>
                  <option v-for="row in enabledItems(data.items)" :key="row.key" :value="row.key">{{ row.name }}</option>
                </select>
              </div>
              <div class="hs-formula-tabs">
                <button v-for="group in FORMULA_GROUPS" :key="group.name" type="button" :class="{ on: formulaGroup === group.name }" @click="formulaGroup = group.name">{{ group.name }}</button>
              </div>
              <div class="hs-chips">
                <button v-for="token in (FORMULA_GROUPS.find((row) => row.name === formulaGroup) || FORMULA_GROUPS[0]).tokens" :key="token" type="button" class="hs-chip" @click="insertFormula(token)">{{ token }}</button>
              </div>
              <div class="field">
                <label>公式 · 可直接输入或在光标处插入</label>
                <textarea v-model="ruleForm.formula" rows="4" placeholder="例如：[OVERDUE_DAYS] BETWEEN 1 且 90"></textarea>
              </div>
              <p class="hs-muted">例如：[OVERDUE_DAYS] BETWEEN 1 且 90</p>
            </div>
          </template>
          <div class="hs-preview">
            <span>命中条件预览</span>
            <b>{{ condPreview(ruleForm) }}</b>
          </div>
          <p v-if="ruleForm.condMode === 'formula'" class="hs-muted">引用审计信息项　{{ citedFields(ruleForm).join("、") || "—" }}</p>
          <div v-if="ruleForm.mode === 'AI辅助识别' || ruleForm.mode === '混合型规则'" class="form-grid" style="margin-top: 8px">
            <div class="field full"><label>要判断什么 *</label><textarea v-model="ruleForm.aiQuestion" rows="2" placeholder="例如：判断放款后资金是否通过交易对手回流至借款人"></textarea></div>
            <div class="field full"><label>哪些迹象支持命中</label><textarea v-model="ruleForm.aiHits" rows="3" placeholder="每行一条可核对迹象"></textarea></div>
            <div class="field full"><label>哪些情况应排除</label><textarea v-model="ruleForm.aiExclude" rows="2"></textarea></div>
          </div>
          <p class="hs-muted">字段缺失、无数据或 AI 证据不足时，结果为未知，待人工核实。不按 0 或空命中处理。</p>

          <div class="hs-sec"><span class="hs-serial">03</span><b>命中后的结论</b></div>
          <div class="hs-outcome-row">
            <div class="field">
              <label>结论</label>
              <select v-model="ruleForm.outcomeKind">
                <option value="hint">仅提示风险，不定级</option>
                <option value="normal">定为正常</option>
                <option value="atLeast">至少为某类</option>
              </select>
            </div>
            <div v-if="ruleForm.outcomeKind === 'atLeast'" class="field">
              <label>分类下限</label>
              <select v-model="ruleForm.grade">
                <option>关注</option>
                <option>次级</option>
                <option>可疑</option>
                <option>损失</option>
              </select>
            </div>
            <label class="inline">
              <input type="checkbox" v-model="ruleForm.eclOn">
              同时约束 ECL 阶段
            </label>
            <div v-if="ruleForm.eclOn" class="field">
              <label>ECL 阶段</label>
              <select v-model="ruleForm.ecl">
                <option>至少阶段二</option>
                <option>至少阶段三</option>
              </select>
            </div>
          </div>
          <div class="hs-preview">
            <b>{{ outcomeLine(ruleForm) }}</b>
          </div>
          <p class="hs-muted">启用规则参与发布校验与任务执行。停用规则仅保留在当前配置。</p>
        </template>
        <template #footer>
          <button type="button" class="hs-btn" @click="pane = ''; ruleForm = null">取消</button>
          <button type="button" class="hs-btn navy" @click="saveRule">保存规则</button>
        </template>
      </Drawer>

      <Drawer :open="pane === 'edit'" :title="edit && edit.creating ? '02 / 新建审计信息项' : '编辑审计信息项'" wide @close="pane = ''; edit = null">
        <div v-if="edit" class="form-grid">
          <div class="field"><label>名称 *</label><input v-model="edit.name"></div>
          <div class="field"><label>编码 *</label><input v-model="edit.key" :disabled="!edit.creating || !!edit.copyFrom"></div>
          <div class="field"><label>信息所属维度/方面</label>
            <select v-model="edit.category">
              <option value="">请选择</option>
              <option v-for="row in cats(data.items)" :key="row.name" :value="row.name">{{ row.name }}</option>
            </select>
          </div>
          <div class="field"><label>取值要求</label>
            <select v-model="edit.requiredRule"><option>必填</option><option>选填</option><option>条件必填</option></select>
          </div>
          <div class="field full"><label>业务口径与用途</label><textarea v-model="edit.desc"></textarea></div>
          <div class="field"><label>数据类型</label>
            <select v-model="edit.dataType"><option v-for="item in TYPES" :key="item">{{ item }}</option></select>
          </div>
          <div class="field"><label>默认获取方式</label>
            <select v-model="edit.source"><option v-for="item in SOURCES" :key="item">{{ item }}</option></select>
          </div>
        </div>
        <template #footer>
          <button v-if="edit && edit.creating" type="button" class="hs-btn" @click="pane = 'choose'">上一步</button>
          <button type="button" class="hs-btn" @click="pane = ''; edit = null">取消</button>
          <button type="button" class="hs-btn" @click="edit.status = '草稿'; saveEdit()">保存草稿</button>
          <button type="button" class="hs-btn navy" @click="edit.status = '启用'; saveEdit()">保存并启用</button>
        </template>
      </Drawer>

      <Drawer :open="pane === 'dim'" title="维度维护" @close="pane = ''">
        <p class="hs-muted">目录以斜杠分层，名称不可含斜杠，同路径不可重复。改名同步所属信息项，非空不能删除。</p>
        <div class="field" style="margin: 12px 0"><label>维度名称</label><input v-model="dimName" placeholder="如 09 新增方面"></div>
        <table class="hs-table">
          <thead><tr><th>路径</th><th>信息项</th><th></th></tr></thead>
          <tbody>
            <tr v-if="!cats(data.items).length"><td colspan="3" class="hs-muted">暂无维度。可在上方填写名称后新增。</td></tr>
            <tr v-for="row in cats(data.items)" :key="row.name">
              <td>{{ row.name }}</td>
              <td>{{ row.count }}</td>
              <td>
                <button type="button" class="hs-link" @click="renameDim(data, row.name)">改为上方名称</button>
              </td>
            </tr>
          </tbody>
        </table>
        <template #footer>
          <button type="button" class="hs-btn" @click="pane = ''">取消</button>
          <button type="button" class="hs-btn navy" @click="addDim(data)">确认新增</button>
        </template>
      </Drawer>

      <Drawer :open="pane === 'dict'" title="数据字典维护" wide @close="pane = ''">
        <p class="hs-muted">共享字典维护名称及顿号分隔的取值，保存时须有名称和至少一项取值。供枚举、多值选择。</p>
        <table class="hs-table">
          <thead><tr><th>编码</th><th>名称</th><th>取值</th></tr></thead>
          <tbody>
            <tr v-if="!data.dicts.types.length"><td colspan="3" class="hs-muted">暂无共享字典。填写编码、名称和取值后保存。</td></tr>
            <tr v-for="row in data.dicts.types" :key="row.code">
              <td>{{ row.code }}</td>
              <td>{{ row.name }}</td>
              <td>{{ data.dicts.items.filter((item) => item.typeCode === row.code).map((item) => item.label).join('、') }}</td>
            </tr>
          </tbody>
        </table>
        <div class="form-grid" style="margin-top: 16px">
          <div class="field"><label>字典编码</label><input v-model="dictForm.code"></div>
          <div class="field"><label>字典名称 *</label><input v-model="dictForm.name"></div>
          <div class="field full"><label>取值（顿号分隔）*</label><input v-model="dictForm.values" placeholder="是、否"></div>
        </div>
        <template #footer>
          <button type="button" class="hs-btn" @click="pane = ''">取消</button>
          <button type="button" class="hs-btn navy" @click="saveDict">确认保存</button>
        </template>
      </Drawer>

      <Drawer :open="pane === 'external'" title="外部数据源" @close="pane = ''">
        <p class="hs-muted">此处登记配置不发起外部采集。当前库未建独立数据源表，列出已绑定 AI 抽取与外部检索的信息项。</p>
        <table class="hs-table">
          <thead><tr><th>信息项</th><th>获取方式</th><th>配置状态</th></tr></thead>
          <tbody>
            <tr v-if="!data.ai.length && !data.items.filter((item) => item.source === '外部数据检索').length"><td colspan="3" class="hs-muted">暂无外部数据源绑定。</td></tr>
            <tr v-for="row in data.ai" :key="row.id">
              <td>{{ row.itemName || row.itemKey }}</td>
              <td>AI文档抽取</td>
              <td>{{ row.configStatus }}</td>
            </tr>
            <tr v-for="row in data.items.filter((item) => item.source === '外部数据检索')" :key="row.key">
              <td>{{ row.name }}</td>
              <td>{{ row.source }}</td>
              <td>{{ row.status }}</td>
            </tr>
          </tbody>
        </table>
        <template #footer>
          <button type="button" class="hs-btn" @click="pane = ''">关闭</button>
        </template>
      </Drawer>

      <Drawer :open="pane === 'import'" title="批量导入审计信息项" wide @close="pane = ''">
        <p class="hs-muted">UTF-8 CSV · 仅新增草稿。编码和名称不可重复；维度请填写已有目录路径。存在错误不生成可提交预览。</p>
        <div class="hs-actions">
          <button type="button" class="hs-btn" @click="templateCsv">下载 CSV 模板</button>
          <input ref="importFile" type="file" accept=".csv" @change="onImportFile($event, data)">
        </div>
        <table v-if="importRows.length" class="hs-table">
          <thead><tr><th>编码</th><th>名称</th><th>信息所属维度/方面</th></tr></thead>
          <tbody>
            <tr v-for="row in importRows" :key="row.key"><td>{{ row.key }}</td><td>{{ row.name }}</td><td>{{ row.category }}</td></tr>
          </tbody>
        </table>
        <template #footer>
          <button type="button" class="hs-btn" @click="pane = ''">取消</button>
          <button type="button" class="hs-btn navy" :disabled="!importRows.length" @click="confirmImport">确认导入 {{ importRows.length }} 项</button>
        </template>
      </Drawer>
    </template>
  </AsyncView>
</template>
