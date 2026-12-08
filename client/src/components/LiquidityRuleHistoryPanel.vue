<script setup>
import { computed, onMounted, ref } from "vue";
import {
  fetchLiquidityRuleDiff,
  fetchLiquidityRuleRevisions,
  rollbackLiquidityRule
} from "@/api/liquidity";
import { askConfirm } from "@/utils/confirm";

const props = defineProps({
  ruleId: { type: String, default: "" },
  jurisdiction: { type: String, default: "HK" },
  version: { type: String, default: "" },
  currentRevision: { type: Number, default: 1 },
  canRollback: { type: Boolean, default: false }
});
const emit = defineEmits(["rolled-back", "loaded"]);

const ACTION_LABEL = { MIGRATE: "结构化迁移", UPDATE: "修改", ROLLBACK: "回滚", CREATE: "新建" };
const FIELD_LABEL = {
  condition: "条件",
  conditionJson: "条件",
  conditionMode: "条件模式",
  conditionHash: "条件哈希",
  conditionText: "条件文本",
  conditionTextOriginal: "原条件文本",
  conditionVersion: "条件版本",
  result: "结果",
  resultJson: "结果",
  resultText: "结果文本",
  revision: "修订号",
  name: "规则名称",
  priority: "优先级",
  products: "适用产品",
  status: "启用状态",
  basis: "监管依据",
  description: "补充说明"
};
const OP_LABEL = {
  eq: "等于", neq: "不等于", gt: "大于", gte: "大于等于", lt: "小于", lte: "小于等于",
  in: "属于", not_in: "不属于", in_list: "属于名单", contains: "包含", not_contains: "不包含",
  is_null: "为空", is_not_null: "不为空"
};

const loading = ref(false);
const error = ref("");
const revisions = ref([]);
const diff = ref(null);
const diffLoading = ref(false);
const diffError = ref("");
const diffFrom = ref(0);
const diffTo = ref(0);
const message = ref("");
const busyRevision = ref(0);
const rollbackError = ref("");

const current = computed(() => Number(props.currentRevision) || 0);
const canRollbackNow = computed(() => props.canRollback && current.value > 0);
const diffRangeLabel = computed(() => (diffFrom.value && diffTo.value ? "r" + diffFrom.value + " → r" + diffTo.value : "未选择修订"));
const changedCount = computed(() => (diff.value && diff.value.changedFields ? diff.value.changedFields.length : 0));
const conditionField = computed(() => (diff.value && diff.value.changedFields || []).find((item) => item.field === "condition" || item.field === "conditionJson"));
const diffRows = computed(() => {
  if (!diff.value) return [];
  return (diff.value.changedFields || [])
    .filter((item) => item.field !== "condition" && item.field !== "conditionJson")
    .map((item) => ({
      field: item.field,
      label: FIELD_LABEL[item.field] || item.field,
      before: formatValue(item.field, item.before),
      after: formatValue(item.field, item.after)
    }));
});
const conditionRows = computed(() => {
  if (!conditionField.value) return [];
  const left = flattenCondition(conditionField.value.before);
  const right = flattenCondition(conditionField.value.after);
  const length = Math.max(left.length, right.length);
  return Array.from({ length }, (_, index) => {
    const a = left[index];
    const b = right[index];
    return {
      index,
      label: a ? a.label : `条件 ${index + 1}`,
      depth: a ? a.depth : b ? b.depth : 0,
      left: a ? a.text : "",
      right: b ? b.text : "",
      changed: (a ? a.text : "") !== (b ? b.text : "")
    };
  });
});
const hasChanges = computed(() => diffRows.value.length > 0 || conditionRows.value.some((row) => row.changed));

function fieldLabel(field) { return FIELD_LABEL[field] || field; }
function actionLabel(action) { return ACTION_LABEL[String(action || "").toUpperCase()] || action || "—"; }
function fieldTags(revision) {
  const fields = Array.isArray(revision.changedFields) ? revision.changedFields : [];
  return fields.map(fieldLabel);
}
function visibleTags(revision) {
  const tags = fieldTags(revision);
  return { shown: tags.slice(0, 3), more: tags.length > 3 ? tags.length - 3 : 0, all: tags.join("、") };
}
function formatValue(field, value) {
  if (value === undefined || value === null || value === "") return "—";
  if (field === "conditionMode") return value === "TEXT_FALLBACK" ? "文本兼容" : value === "STRUCTURED" ? "结构化" : String(value);
  if (field === "status") return value === "ACTIVE" ? "启用" : value === "DISABLED" ? "停用" : String(value);
  if (field === "products") return Array.isArray(value) ? value.join("、") : String(value);
  if (field === "result" && typeof value === "object") {
    if (value.level || value.category || value.resultKey) {
      return [value.level ? "level=" + value.level : "", value.category ? "category=" + value.category : "", value.resultKey ? "resultKey=" + value.resultKey : ""].filter(Boolean).join(" · ");
    }
    return [value.status ? "status=" + value.status : "", value.disposition ? "disposition=" + value.disposition : "", value.reasonCode ? "reasonCode=" + value.reasonCode : "", value.reason ? "reason=" + value.reason : ""].filter(Boolean).join(" · ");
  }
  if (Array.isArray(value)) return value.join("、");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
function flattenCondition(condition) {
  const rows = [];
  if (!condition || typeof condition !== "object") return rows;
  let leafNo = 0;
  function walk(node, depth) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node.children)) {
      rows.push({ depth, text: (node.op === "or" ? "任一满足" : "全部满足") + " · " + node.children.length + " 条", label: "条件组" });
      node.children.forEach((child) => walk(child, depth + 1));
      return;
    }
    leafNo += 1;
    const name = node.field || node.paramId || "";
    let text = name + " " + (OP_LABEL[node.operator] || node.operator || "");
    if (node.operator === "in_list") text += " " + (node.listId || "");
    else if (node.operator !== "is_null" && node.operator !== "is_not_null") text += " " + formatRaw(node.value);
    rows.push({ depth, text, label: "条件 " + leafNo });
  }
  function formatRaw(value) {
    if (Array.isArray(value)) return "{" + value.map((item) => String(item)).join(", ") + "}";
    if (typeof value === "string") return '"' + value + '"';
    if (value === null) return "NULL";
    return String(value);
  }
  walk(condition, 0);
  return rows;
}
function revisionIndexOf(revisionNumber) {
  return revisions.value.findIndex((revision) => Number(revision.revision) === Number(revisionNumber));
}
async function loadRevisions() {
  if (!props.ruleId || loading.value) return;
  loading.value = true;
  error.value = "";
  rollbackError.value = "";
  try {
    const res = await fetchLiquidityRuleRevisions(props.ruleId, props.jurisdiction, props.version);
    revisions.value = res.revisions || [];
    emit("loaded", revisions.value.length);
    if (revisions.value.length >= 2) {
      await loadDiff(revisions.value[1].revision, revisions.value[0].revision);
    } else {
      diff.value = null;
      diffFrom.value = 0;
      diffTo.value = 0;
    }
  } catch (err) {
    error.value = (err && err.message) || "修订历史加载失败，请稍后重试。";
  } finally {
    loading.value = false;
  }
}
async function loadDiff(from, to) {
  if (!props.ruleId || !from || !to) return;
  diffLoading.value = true;
  diffError.value = "";
  try {
    diff.value = await fetchLiquidityRuleDiff(props.ruleId, from, to, props.jurisdiction, props.version);
    diffFrom.value = from;
    diffTo.value = to;
  } catch (err) {
    diff.value = null;
    diffError.value = (err && err.message) || "字段差异加载失败，请稍后重试。";
  } finally {
    diffLoading.value = false;
  }
}
async function showPrevious(revision) {
  const index = revisionIndexOf(revision.revision);
  const previous = index >= 0 ? revisions.value[index + 1] : null;
  if (!previous) return;
  await loadDiff(previous.revision, revision.revision);
}
async function confirmRollback(revision) {
  if (!canRollbackNow.value || busyRevision.value) return;
  const target = Number(revision.revision);
  if (target === current.value) return;
  const ok = await askConfirm(
    "回滚会覆盖当前草稿内容，并生成一个新的修订；现有历史修订不会被删除。确定回滚到修订 " + target + "？",
    {
      title: "确认回滚规则？",
      detail: "目标修订 r" + target + "；当前草稿 r" + current.value + "。回滚是不可逆操作，系统会保留历史记录。",
      confirmText: "确认回滚并生成新修订",
      cancelText: "取消",
      danger: true
    }
  );
  if (!ok) return;
  busyRevision.value = target;
  rollbackError.value = "";
  message.value = "";
  try {
    const data = await rollbackLiquidityRule(props.ruleId, {
      version: props.version,
      jurisdiction: props.jurisdiction,
      revisionNo: target
    });
    message.value = "已回滚到修订 " + target + "，生成新修订 " + (data.rule && data.rule.revision) + "。";
    emit("rolled-back", data);
    await loadRevisions();
  } catch (err) {
    if (err && err.data && Array.isArray(err.data.errors)) {
      rollbackError.value = "回滚校验没通过：" + err.data.errors.slice(0, 3).join("；");
    } else if (err && err.status === 403) {
      rollbackError.value = (err && err.message) || "当前角色不能回滚规则。";
    } else if (err && err.status === 409) {
      rollbackError.value = (err && err.message) || "目标修订不能被回滚。";
    } else {
      rollbackError.value = (err && err.message) || "回滚失败，请稍后重试。";
    }
  } finally {
    busyRevision.value = 0;
  }
}

onMounted(loadRevisions);
</script>

<template>
  <div class="lrh">
    <p class="notice info lre-notice lrh-rollback-note">
      <b>回滚说明：</b>回滚会生成一个新的修订，不删除历史；当前草稿内容会被回滚目标覆盖。{{ canRollback ? "" : "当前角色或版本只读，不显示回滚按钮。" }}
    </p>
    <p v-if="error" class="notice danger lre-notice">{{ error }}</p>
    <p v-if="rollbackError" class="notice danger lre-notice">{{ rollbackError }}</p>
    <p v-if="message" class="notice ok lre-notice">{{ message }}</p>
    <div v-if="loading" class="lrh-loading">正在加载修订历史…</div>

    <div v-else-if="revisions.length" class="lrh-layout">
      <section class="lrh-timeline-wrap">
        <div class="lrh-section-head"><h4>修订时间线</h4><span>{{ revisions.length }} 条</span></div>
        <ol class="lrh-timeline">
          <li v-for="revision in revisions" :key="revision.revision" class="lrh-item" :class="{ current: Number(revision.revision) === current, selected: Number(revision.revision) === Number(diffTo) }">
            <span class="lrh-dot"></span>
            <div class="lrh-item-main">
              <div class="lrh-item-head">
                <b>r{{ revision.revision }}</b>
                <span class="tag" :class="revision.action === 'MIGRATE' ? 'accent' : revision.action === 'ROLLBACK' ? 'amber' : 'muted'">{{ actionLabel(revision.action) }}</span>
                <span v-if="Number(revision.revision) === current" class="tag green">当前</span>
              </div>
              <div class="lrh-meta" :title="revision.actor + ' · ' + revision.createdAt">{{ revision.actor || "系统" }} · {{ revision.createdAt }}</div>
              <div class="lrh-field-tags">
                <span v-for="tag in visibleTags(revision).shown" :key="tag" class="lrh-field-tag" :title="tag">{{ tag }}</span>
                <span v-if="visibleTags(revision).more" class="lrh-field-tag more" :title="visibleTags(revision).all">+{{ visibleTags(revision).more }}</span>
              </div>
              <div class="lrh-actions">
                <button v-if="revisionIndexOf(revision.revision) + 1 < revisions.length" type="button" class="btn xs" @click="showPrevious(revision)">对比上一版</button>
                <button
                  v-if="canRollbackNow && Number(revision.revision) !== current"
                  type="button"
                  class="btn xs danger"
                  :disabled="busyRevision === Number(revision.revision)"
                  @click="confirmRollback(revision)"
                >
                  {{ busyRevision === Number(revision.revision) ? "回滚中…" : "回滚到此版" }}
                </button>
              </div>
            </div>
          </li>
        </ol>
      </section>

      <section class="lrh-diff-wrap">
        <div class="lrh-section-head">
          <h4>字段级差异</h4>
          <span>{{ diffRangeLabel }}</span>
          <span class="spacer"></span>
          <span v-if="diff" class="tag muted">{{ changedCount }} 个字段变化</span>
        </div>
        <p v-if="diffError" class="notice danger lre-notice">{{ diffError }}</p>
        <div v-if="diffLoading" class="lrh-loading">正在加载字段差异…</div>
        <template v-else-if="diff">
          <p v-if="!hasChanges" class="empty lrh-empty">这两个修订没有字段差异。</p>
          <div v-else class="lrh-diff-table-wrap">
            <table class="tbl lrh-diff-table">
              <thead><tr><th>字段</th><th>旧值 · r{{ diffFrom }}</th><th>新值 · r{{ diffTo }}</th></tr></thead>
              <tbody>
                <template v-if="conditionRows.length">
                  <tr class="lrh-group-row"><td colspan="3">条件（按条件行对齐）</td></tr>
                  <tr v-for="row in conditionRows" :key="'c' + row.index" :class="{ changed: row.changed }">
                    <td><span class="lrh-indent" :style="{ paddingLeft: (row.depth * 10) + 'px' }">{{ row.label }}</span></td>
                    <td :title="row.left">{{ row.left || "—" }}</td>
                    <td :title="row.right">{{ row.right || "—" }}</td>
                  </tr>
                </template>
                <tr v-for="row in diffRows" :key="row.field" class="changed">
                  <td :title="row.field">{{ row.label }}</td>
                  <td :title="row.before">{{ row.before }}</td>
                  <td :title="row.after">{{ row.after }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
        <p v-else class="lrh-hint">至少需要两个修订才能对比。</p>
      </section>
    </div>

    <p v-else-if="!loading && !error" class="empty">还没有修订记录。</p>
  </div>
</template>

<style scoped>
.lrh { min-width: 0; }
.lrh-rollback-note { margin-bottom: 8px; }
.lrh-loading { padding: 18px; text-align: center; font-size: 12px; color: #748391; }
.lrh-layout { display: grid; grid-template-columns: 256px minmax(0, 1fr); gap: 10px; align-items: start; min-width: 0; }
.lrh-section-head { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; margin-bottom: 7px; min-width: 0; }
.lrh-section-head h4 { margin: 0; font-size: 12.5px; color: #16222c; white-space: nowrap; }
.lrh-section-head > span { font-size: 10.5px; color: #748391; }
.lrh-section-head .spacer { flex: 1; }
.lrh-timeline-wrap { min-width: 0; }
.lrh-timeline { list-style: none; margin: 0; padding: 0 0 0 12px; position: relative; }
.lrh-timeline::before { content: ""; position: absolute; left: 3px; top: 4px; bottom: 4px; width: 1px; background: #dce4eb; }
.lrh-item { position: relative; padding: 0 0 9px 10px; min-width: 0; }
.lrh-item:last-child { padding-bottom: 0; }
.lrh-dot { position: absolute; left: -13px; top: 4px; width: 7px; height: 7px; border-radius: 50%; background: #cbd5df; border: 1px solid #fff; box-shadow: 0 0 0 1px #cbd5df; }
.lrh-item.current .lrh-dot { background: #15803d; box-shadow: 0 0 0 1px #15803d; }
.lrh-item.selected .lrh-dot { background: #31566d; box-shadow: 0 0 0 1px #31566d; }
.lrh-item-main { border: 1px solid #e1e8ee; border-radius: 7px; background: #fff; padding: 6px 7px; min-width: 0; }
.lrh-item.current .lrh-item-main { border-color: #b7e4ce; background: #f7fcf9; }
.lrh-item.selected .lrh-item-main { box-shadow: 0 0 0 2px rgba(49, 86, 109, .08); }
.lrh-item-head { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; min-width: 0; }
.lrh-item-head b { font-size: 12px; color: #16222c; }
.lrh-item-head .tag { padding: 0 5px; font-size: 9.5px; line-height: 1.7; }
.lrh-meta { margin-top: 2px; font-size: 9.5px; color: #748391; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lrh-field-tags { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 4px; }
.lrh-field-tag { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 9px; color: #52616e; background: #f1f5f9; border-radius: 3px; padding: 0 4px; }
.lrh-field-tag.more { color: #31566d; background: #e8f3ee; }
.lrh-actions { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 5px; }
.lrh-actions .btn.xs { padding: 1px 5px; font-size: 10px; }
.lrh-diff-wrap { min-width: 0; }
.lrh-diff-table-wrap { overflow-x: hidden; }
.lrh-diff-table { width: 100%; table-layout: fixed; font-size: 10.5px; }
.lrh-diff-table th, .lrh-diff-table td { padding: 5px 6px; vertical-align: top; }
.lrh-diff-table th:first-child, .lrh-diff-table td:first-child { width: 24%; }
.lrh-diff-table td { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lrh-diff-table tr.changed td { background: #fffdf5; }
.lrh-diff-table tr.changed td:nth-child(3) { color: #166534; }
.lrh-diff-table tr.changed td:nth-child(2) { color: #8a6a1d; }
.lrh-group-row td { background: #f8fafc; font-weight: 700; color: #52616e; }
.lrh-indent { display: inline-block; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lrh-hint { font-size: 10.5px; color: #748391; }
.lrh-empty { padding: 16px; }
@media (max-width: 760px) {
  .lrh-layout { grid-template-columns: 1fr; }
}
</style>
