<script setup>
import { computed, ref, watch } from "vue";
import Drawer from "@/components/Drawer.vue";

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: "" },
  trace: { type: Object, default: null },
  loading: { type: Boolean, default: false },
  error: { type: String, default: "" },
  emptyText: { type: String, default: "该批次未保存规则明细" }
});
const emit = defineEmits(["close"]);

const TABS = [
  { key: "classification", label: "风险暴露划分规则" },
  { key: "weight", label: "风险权重划分规则" }
];
const tab = ref("classification");

watch(
  () => [props.open, props.trace],
  () => {
    if (!props.open) return;
    tab.value = props.trace && !props.trace.classification && props.trace.weight ? "weight" : "classification";
  },
  { immediate: true }
);

const active = computed(() => (props.trace ? props.trace[tab.value] || null : null));
const emptyMessage = computed(() => {
  if (props.trace && props.trace.available === false) return props.emptyText;
  return "这一笔没有保存" + (tab.value === "classification" ? "风险暴露划分规则" : "风险权重划分规则");
});

function pct(value) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  return +(Number(value) * 100).toFixed(2) + "%";
}
function weightTextOf(obj) {
  if (!obj) return "—";
  if (obj.manualReview) return "需要人工复核";
  if (obj.riskWeightText) return obj.riskWeightText;
  if (obj.riskWeight != null) return pct(obj.riskWeight);
  return "—";
}
const exposureClassText = computed(() => {
  if (!props.trace) return "—";
  const cls = props.trace.exposureClass || (props.trace.classification && props.trace.classification.exposureClass) || "";
  const label = (props.trace.classification && props.trace.classification.exposureClassLabel) || "";
  if (!cls && !label) return "—";
  if (label && label !== cls) return label + "（" + cls + "）";
  return cls || label;
});
const overallWeightText = computed(() => {
  if (!props.trace) return "—";
  if (props.trace.weight) return weightTextOf(props.trace.weight);
  if (props.trace.riskWeight != null) return pct(props.trace.riskWeight);
  return "—";
});
const statusText = computed(() => {
  const status = props.trace && props.trace.status;
  if (status === "ok") return "正常";
  if (status === "warning") return "待复核";
  if (status === "exception") return "异常";
  return status || "—";
});

const OP_TEXT = {
  eq: "=", ne: "≠", in: "属于", not_in: "不属于",
  gt: ">", gte: "≥", lt: "<", lte: "≤",
  is_null: "为空", not_null: "不为空",
  starts_with: "以…开头", ends_with: "以…结尾", contains: "包含", between: "介于"
};
function opText(op) {
  return OP_TEXT[op] || op || "—";
}
function valueText(value) {
  if (value === true) return "是";
  if (value === false) return "否";
  if (value == null || value === "") return "（空）";
  if (Array.isArray(value)) return value.map(valueText).join("、");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
function flatten(node, out) {
  if (!node) return out;
  if (Array.isArray(node)) {
    node.forEach((item) => flatten(item, out));
    return out;
  }
  if (node.items) {
    flatten(node.items, out);
    return out;
  }
  if (node.trace) {
    flatten(node.trace, out);
    return out;
  }
  if (node.condition) {
    flatten(node.condition, out);
    return out;
  }
  if (node.op && node.field) {
    out.push({
      field: node.field,
      op: node.op,
      match: node.match,
      actual: node.actual,
      ok: node.ok === true,
      missing: node.missing || []
    });
  }
  return out;
}
const conditions = computed(() => flatten((active.value && active.value.ruleTrace) || [], []));
const usedFacts = computed(() => {
  const seen = new Set();
  const rows = [];
  conditions.value.forEach((item) => {
    if (!item.field || seen.has(item.field)) return;
    seen.add(item.field);
    rows.push({ field: item.field, value: item.actual });
  });
  return rows;
});
const tableHits = computed(() =>
  ((active.value && active.value.tableTrace) || []).filter((item) => item && item.matched)
);
function matchedText(matched) {
  if (!matched || typeof matched !== "object") return valueText(matched);
  return Object.entries(matched)
    .filter(([, value]) => value != null && value !== "")
    .map(([key, value]) => key + " = " + valueText(value))
    .join("；");
}
function keyText(key) {
  if (!key || typeof key !== "object") return "—";
  return Object.entries(key).map(([name, value]) => name + " = " + valueText(value)).join("；") || "—";
}
const resultEntries = computed(() => {
  const obj = active.value;
  if (!obj) return [];
  return Object.entries(obj.attributes || {})
    .filter(([, value]) => value != null && value !== "")
    .map(([label, value]) => ({ label, value: valueText(value) }));
});
function stepText(step) {
  if (!step) return "—";
  if (step.display != null && step.display !== "") return String(step.display);
  if (step.value == null || step.value === "") return "—";
  if (typeof step.value === "number") return step.value.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return valueText(step.value);
}
const calcSteps = computed(() => {
  const trace = props.trace || {};
  const rows = [];
  (trace.eadSteps || []).forEach((step) => rows.push({ stage: "EAD", label: step.label || step.formula || "计算步骤", value: stepText(step) }));
  (trace.rwaSteps || []).forEach((step) => rows.push({ stage: "RWA", label: step.label || step.formula || "计算步骤", value: stepText(step) }));
  return rows;
});
const allFacts = computed(() => {
  const facts = props.trace && props.trace.facts;
  return facts && typeof facts === "object" && Object.keys(facts).length ? facts : null;
});
const crmInfo = computed(() => {
  const crm = props.trace && props.trace.crm;
  return crm && typeof crm === "object" && Object.keys(crm).length ? crm : null;
});
const sourceInfo = computed(() => {
  const source = props.trace && props.trace.source;
  return source && typeof source === "object" ? source : null;
});
const rawJson = computed(() => JSON.stringify(active.value || null, null, 2));
const exceptions = computed(() => (props.trace && props.trace.exceptions) || []);
</script>

<template>
  <Drawer :open="open" wide :title="title" @close="emit('close')">
    <div v-if="loading" class="loading"><span class="spin"></span>正在读取规则明细</div>
    <div v-else-if="error" class="notice danger"><span class="ni">!</span><div>{{ error }}</div></div>
    <template v-else-if="trace">
      <div class="grid c3" style="margin-bottom: 12px">
        <div class="kpi accent"><div class="k-label">暴露类别</div><div class="k-value sm">{{ exposureClassText }}</div></div>
        <div class="kpi"><div class="k-label">风险权重</div><div class="k-value sm">{{ overallWeightText }}</div></div>
        <div class="kpi"><div class="k-label">计量状态</div><div class="k-value sm">{{ statusText }}</div></div>
      </div>

      <div class="section-tabs" style="margin-bottom: 12px" role="tablist">
        <button
          v-for="item in TABS"
          :key="item.key"
          type="button"
          class="section-tab"
          :class="{ active: tab === item.key }"
          @click="tab = item.key"
        >{{ item.label }}</button>
      </div>

      <div v-if="!active" class="notice info"><span class="ni">i</span><div>{{ emptyMessage }}</div></div>
      <template v-else>
        <div class="panel" style="margin-bottom: 12px">
          <div class="panel-head"><h3>可读摘要</h3><span class="sub">{{ tab === "classification" ? "这一笔命中了哪条分类规则" : "这一笔命中了哪条权重规则" }}</span></div>
          <div class="panel-body">
            <div class="kv">
              <div class="k">命中规则</div>
              <div class="v">{{ active.ruleLabel || "—" }} <span class="mono dim">{{ active.ruleId || "" }}</span></div>
              <div class="k">命中路径</div><div class="v mono">{{ active.path || "—" }}</div>
              <div class="k">规则类别</div><div class="v">{{ active.category || "—" }}</div>
              <div v-if="tab === 'classification'" class="k">分类结果</div>
              <div v-if="tab === 'classification'" class="v">{{ active.exposureClassLabel || active.exposureClass || "未分类" }}</div>
              <div v-if="tab === 'weight'" class="k">风险权重</div>
              <div v-if="tab === 'weight'" class="v">{{ weightTextOf(active) }}</div>
              <div class="k">是否命中</div>
              <div class="v"><span class="tag" :class="active.matched ? 'ok' : 'danger'">{{ active.matched ? "已命中" : "未命中" }}</span></div>
              <div v-if="active.note" class="k">规则说明</div>
              <div v-if="active.note" class="v">{{ active.note }}</div>
            </div>
          </div>
        </div>

        <div v-if="resultEntries.length" class="panel" style="margin-bottom: 12px">
          <div class="panel-head"><h3>规则结果</h3><span class="sub">命中节点给出的结果属性</span></div>
          <div class="panel-body tight">
            <table class="tbl compact">
              <thead><tr><th>属性</th><th>取值</th></tr></thead>
              <tbody>
                <tr v-for="item in resultEntries" :key="item.label">
                  <td class="mono">{{ item.label }}</td>
                  <td>{{ item.value }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel" style="margin-bottom: 12px">
          <div class="panel-head"><h3>命中条件</h3><span class="sub">{{ conditions.length }} 条字段判断</span></div>
          <div class="panel-body tight">
            <div v-if="!conditions.length" class="notice info" style="margin: 12px 15px"><span class="ni">i</span><div>这一笔没有可展示的条件求值。</div></div>
            <table v-else class="tbl compact">
              <thead><tr><th>字段</th><th>要求</th><th>实际值</th><th>判定</th></tr></thead>
              <tbody>
                <tr v-for="(item, index) in conditions" :key="index">
                  <td class="mono">{{ item.field }}</td>
                  <td class="mono">{{ opText(item.op) }} {{ valueText(item.match) }}</td>
                  <td class="mono">{{ valueText(item.actual) }}</td>
                  <td>
                    <span v-if="item.ok" class="tag ok">成立</span>
                    <span v-else-if="item.missing && item.missing.length" class="tag danger">字段缺失</span>
                    <span v-else class="tag warn">不成立</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div v-if="usedFacts.length" class="panel" style="margin-bottom: 12px">
          <div class="panel-head"><h3>输入事实</h3><span class="sub">规则条件实际用到的字段</span></div>
          <div class="panel-body tight">
            <table class="tbl compact">
              <thead><tr><th>字段</th><th>取值</th></tr></thead>
              <tbody>
                <tr v-for="item in usedFacts" :key="item.field">
                  <td class="mono">{{ item.field }}</td>
                  <td>{{ valueText(item.value) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div v-if="tableHits.length" class="panel" style="margin-bottom: 12px">
          <div class="panel-head"><h3>参数表查询</h3><span class="sub">规则执行时命中的参数表行</span></div>
          <div class="panel-body tight">
            <table class="tbl compact">
              <thead><tr><th>参数表</th><th>查询键</th><th>命中行</th></tr></thead>
              <tbody>
                <tr v-for="(item, index) in tableHits" :key="index">
                  <td class="mono">{{ item.table_id || "—" }}</td>
                  <td class="mono dim">{{ keyText(item.key) }}</td>
                  <td>{{ matchedText(item.matched) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <details class="xp-json" style="margin-bottom: 12px">
          <summary>查看{{ tab === "classification" ? "风险暴露划分" : "风险权重划分" }}规则原始 JSON</summary>
          <pre class="codeblock">{{ rawJson }}</pre>
        </details>
      </template>

      <div v-if="active && calcSteps.length" class="panel" style="margin-bottom: 12px">
        <div class="panel-head"><h3>EAD 与 RWA 计算步骤</h3><span class="sub">批次保存时的逐笔计算过程</span></div>
        <div class="panel-body tight">
          <table class="tbl compact">
            <thead><tr><th>阶段</th><th>步骤</th><th>取值</th></tr></thead>
            <tbody>
              <tr v-for="(item, index) in calcSteps" :key="index">
                <td><span class="tag muted">{{ item.stage }}</span></td>
                <td class="mono">{{ item.label }}</td>
                <td class="num">{{ item.value }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <details v-if="active && allFacts" class="xp-json" style="margin-bottom: 12px">
        <summary>查看全部输入字段</summary>
        <pre class="codeblock">{{ JSON.stringify(allFacts, null, 2) }}</pre>
      </details>

      <div v-if="active && crmInfo" class="panel" style="margin-bottom: 12px">
        <div class="panel-head"><h3>信用风险缓释</h3><span class="sub">批次保存时的缓释结果</span></div>
        <div class="panel-body">
          <pre class="codeblock">{{ JSON.stringify(crmInfo, null, 2) }}</pre>
        </div>
      </div>

      <p v-if="active && sourceInfo" style="margin-bottom: 12px; color: var(--muted); font-size: 12px">
        原始定位：Sheet {{ sourceInfo.sheet || "—" }} · 第 {{ sourceInfo.excelRow || "—" }} 行
      </p>

      <div v-if="exceptions.length" class="panel">
        <div class="panel-head"><h3>提示</h3></div>
        <div class="panel-body">
          <div
            v-for="(item, index) in exceptions"
            :key="index"
            class="notice"
            :class="item.level === 'error' ? 'danger' : item.level === 'warn' ? 'warn' : 'info'"
          >
            <span class="ni">{{ item.level === 'error' || item.level === 'warn' ? '!' : 'ℹ' }}</span>
            <div>{{ item.text }}</div>
          </div>
        </div>
      </div>
    </template>
  </Drawer>
</template>
