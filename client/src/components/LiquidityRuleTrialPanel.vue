<script setup>
import { computed, onMounted, ref } from "vue";
import { trialLiquidityRule } from "@/api/liquidity";

const props = defineProps({
  ruleId: { type: String, default: "" },
  jurisdiction: { type: String, default: "HK" },
  version: { type: String, default: "" },
  fields: { type: Array, default: () => [] }
});

const STATE_ORDER = ["HIT", "CONDITION_FALSE", "FIELD_MISSING", "SHADOWED"];
const STATE_LABEL = {
  HIT: "命中",
  CONDITION_FALSE: "条件不成立",
  FIELD_MISSING: "字段缺失",
  SHADOWED: "被更高优先级遮蔽"
};
const STATE_TONE = {
  HIT: "green",
  CONDITION_FALSE: "amber",
  FIELD_MISSING: "red",
  SHADOWED: "blue"
};
const FIELD_STATE_LABEL = { UNMAPPED: "未映射", EMPTY: "空值", HAS_VALUE: "有值" };

const source = ref("builtin");
const loading = ref(false);
const error = ref("");
const result = ref(null);
const filterState = ref("ALL");
const fieldMap = computed(() => new Map(props.fields.map((field) => [field.code, field])));

const summaryItems = computed(() => {
  if (!result.value) return [];
  return STATE_ORDER.map((state) => ({
    state,
    label: STATE_LABEL[state],
    tone: STATE_TONE[state],
    count: Number((result.value.summary || {})[state] || 0)
  }));
});
const actualSourceLabel = computed(() => {
  if (!result.value) return "";
  return result.value.sampleSource === "HQLA_RECORD" ? "真实样本" : "内置样本";
});
const fallbackToBuiltin = computed(() => !!result.value && source.value === "real" && result.value.sampleSource === "BUILTIN");
const displayedSamples = computed(() => {
  if (!result.value) return [];
  const samples = result.value.samples || [];
  if (filterState.value === "ALL") return samples;
  return samples.filter((sample) => sample.state === filterState.value);
});
const totalSamples = computed(() => (result.value ? Number(result.value.sampleCount || 0) : 0));

function fieldLabel(code) {
  const field = fieldMap.value.get(code);
  return field && field.name && field.name !== code ? field.name : code;
}
function stateFields(sample, state) {
  return Object.entries(sample.fieldStates || {})
    .filter(([, entry]) => entry.state === state)
    .map(([code]) => fieldLabel(code));
}
function hasNonValueField(sample) {
  return Object.values(sample.fieldStates || {}).some((entry) => entry.state !== "HAS_VALUE");
}
function setSource(value) {
  if (source.value === value) return;
  source.value = value;
  error.value = "";
}
function setFilter(value) {
  filterState.value = value;
}
function formatValue(value) {
  if (value === undefined) return "缺键";
  if (value === null) return "NULL";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value)) return value.length ? value.map((item) => String(item)).join(", ") : "空数组";
  if (typeof value === "object") return JSON.stringify(value);
  if (value === "") return "空字符串";
  return String(value);
}
async function runTrial() {
  if (!props.ruleId || loading.value) return;
  loading.value = true;
  error.value = "";
  try {
    result.value = await trialLiquidityRule(props.ruleId, {
      version: props.version,
      jurisdiction: props.jurisdiction,
      useBuiltinSample: source.value === "builtin"
    });
    filterState.value = "ALL";
  } catch (err) {
    result.value = null;
    error.value = (err && err.message) || "试跑失败，请稍后重试。";
  } finally {
    loading.value = false;
  }
}

onMounted(runTrial);
</script>

<template>
  <div class="lrt">
    <div class="lrt-toolbar">
      <div class="lrt-source" role="group" aria-label="试跑样本来源">
        <button type="button" data-source="builtin" :class="{ on: source === 'builtin' }" @click="setSource('builtin')">内置样本</button>
        <button type="button" data-source="real" :class="{ on: source === 'real' }" @click="setSource('real')">真实样本</button>
      </div>
      <button type="button" class="btn sm primary lrt-run" :disabled="loading" @click="runTrial">{{ loading ? "试跑中…" : "运行试跑" }}</button>
      <span class="lrt-hint">只做命中预览，不写规则、不写业务结果、不参与计算。</span>
    </div>

    <p v-if="error" class="notice danger lre-notice">{{ error }}</p>
    <div v-if="loading && !result" class="lrt-loading">正在按样本逐条判断…</div>

    <template v-if="result">
      <p v-if="result.disabled" class="notice warn lre-notice">
        <b>已停用：</b>{{ result.disabledNotice }}
      </p>
      <div class="lrt-result-head">
        <div class="lrt-source-result">
          <span class="tag" :class="result.sampleSource === 'HQLA_RECORD' ? 'green' : 'accent'">
            {{ actualSourceLabel }}{{ fallbackToBuiltin ? "（真实样本无记录，已回退）" : "" }}
          </span>
          <span class="lrt-result-meta">{{ result.sampleCount }} 条 · {{ result.generatedAt }}</span>
        </div>
        <span class="lrt-note" :title="result.sampleNote">{{ result.sampleNote }}</span>
      </div>

      <div class="lrt-summary">
        <button type="button" class="lrt-chip" :class="{ on: filterState === 'ALL' }" data-state="ALL" @click="setFilter('ALL')">
          全部 <b>{{ totalSamples }}</b>
        </button>
        <button
          v-for="item in summaryItems"
          :key="item.state"
          type="button"
          class="lrt-chip"
          :class="[item.tone, { on: filterState === item.state }]"
          :data-state="item.state"
          @click="setFilter(item.state)"
        >
          {{ item.label }} <b>{{ item.count }}</b>
        </button>
      </div>

      <p class="lrt-config-note">
        <b>字段缺失是配置问题：</b>未映射字段会单独标为「配置问题 · 未映射」，不计入「条件不成立」；空值也会给出具体原因。
      </p>

      <p v-if="!displayedSamples.length" class="empty lrt-empty">当前筛选下没有样本。</p>
      <div class="lrt-samples">
        <article
          v-for="sample in displayedSamples"
          :key="sample.sampleId"
          class="lrt-sample"
          :class="'state-' + sample.state.toLowerCase()"
          :data-sample-state="sample.state"
        >
          <div class="lrt-sample-head">
            <span class="tag" :class="STATE_TONE[sample.state]">{{ sample.stateLabel || STATE_LABEL[sample.state] }}</span>
            <b class="mono lrt-sample-id">{{ sample.sampleId }}</b>
            <span class="lrt-sample-meta">{{ sample.productCode }} · 行 {{ sample.rowNo }} · 输入版本 {{ sample.inputVersion }}</span>
            <span class="tag muted">{{ sample.builtin ? "内置" : "真实" }}</span>
          </div>
          <p class="lrt-reason" :title="sample.reason">{{ sample.reason }}</p>

          <div v-if="sample.state === 'FIELD_MISSING'" class="lrt-issue">
            <b>{{ stateFields(sample, 'UNMAPPED').length ? "配置问题 · 字段未映射" : "数据问题 · 字段为空" }}</b>
            <span v-if="stateFields(sample, 'UNMAPPED').length" :title="stateFields(sample, 'UNMAPPED').join('、')">
              未映射：{{ stateFields(sample, 'UNMAPPED').join("、") }}
            </span>
            <span v-else :title="stateFields(sample, 'EMPTY').join('、')">空值：{{ stateFields(sample, 'EMPTY').join("、") }}</span>
          </div>

          <div v-if="sample.state === 'SHADOWED' && sample.shadowedBy" class="lrt-shadow">
            先命中：<b class="mono">{{ sample.shadowedBy.ruleId }}</b>（优先级 {{ sample.shadowedBy.priority }}）
          </div>

          <div class="lrt-fields">
            <template v-if="hasNonValueField(sample)">
              <span
                v-for="(entry, code) in sample.fieldStates"
                v-show="entry.state !== 'HAS_VALUE'"
                :key="code"
                class="lrt-field-tag"
                :class="entry.state === 'UNMAPPED' ? 'unmapped' : 'empty-value'"
                :title="fieldLabel(code) + '（' + code + '）· ' + FIELD_STATE_LABEL[entry.state]"
              >
                {{ fieldLabel(code) }} · {{ FIELD_STATE_LABEL[entry.state] }}
              </span>
            </template>
            <span v-else class="lrt-all-fields">条件字段均有值</span>
          </div>

          <details class="lrt-trace">
            <summary>查看逐条判断（{{ (sample.trace && sample.trace.leaves || []).length }} 条）</summary>
            <div class="lrt-trace-table">
              <table class="tbl">
                <thead><tr><th>字段</th><th>判断</th><th>结果</th><th>实际值</th><th>空值原因</th></tr></thead>
                <tbody>
                  <tr v-for="(leaf, index) in (sample.trace && sample.trace.leaves) || []" :key="index">
                    <td :title="fieldLabel(leaf.field) + '（' + leaf.field + '）'">{{ fieldLabel(leaf.field) }}</td>
                    <td class="mono">{{ leaf.operator }}</td>
                    <td><span class="tag" :class="leaf.ok ? 'green' : leaf.missing ? 'red' : 'amber'">{{ leaf.ok ? "成立" : leaf.missing ? "缺失" : "不成立" }}</span></td>
                    <td class="mono lrt-trace-value" :title="formatValue(leaf.actual)">{{ formatValue(leaf.actual) }}</td>
                    <td class="lrt-trace-value" :title="leaf.emptyReason || leaf.referenceError || ''">{{ leaf.emptyReason || leaf.referenceError || "—" }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </details>
        </article>
      </div>

      <p class="lrt-empty-note">试跑只返回命中预览；空值口径：{{ result.emptySemantics && result.emptySemantics.definition }}。`appliedInCalculation={{ result.appliedInCalculation }}`。</p>
    </template>
  </div>
</template>

<style scoped>
.lrt { min-width: 0; }
.lrt-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 9px; }
.lrt-source { display: inline-flex; border: 1px solid #d8e0e8; border-radius: 6px; overflow: hidden; }
.lrt-source button { border: 0; background: #fff; color: #52616e; height: 30px; padding: 0 10px; font-size: 11px; cursor: pointer; }
.lrt-source button + button { border-left: 1px solid #d8e0e8; }
.lrt-source button.on { background: #e8f3ee; color: #134e3a; font-weight: 700; }
.lrt-hint { font-size: 10.5px; color: #748391; }
.lrt-loading { padding: 22px; text-align: center; font-size: 12px; color: #748391; }
.lrt-result-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 7px; min-width: 0; }
.lrt-source-result { display: flex; align-items: center; gap: 6px; flex: 0 0 auto; }
.lrt-result-meta { font-size: 10.5px; color: #748391; white-space: nowrap; }
.lrt-note { flex: 1 1 240px; min-width: 0; font-size: 10.5px; color: #748391; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lrt-summary { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 7px; }
.lrt-chip { border: 1px solid #dfe6ed; background: #fff; color: #52616e; border-radius: 999px; height: 25px; padding: 0 9px; font-size: 11px; cursor: pointer; white-space: nowrap; }
.lrt-chip b { font-size: 11px; color: #16222c; margin-left: 2px; }
.lrt-chip.on { border-color: #31566d; box-shadow: 0 0 0 2px rgba(49, 86, 109, .1); color: #16222c; font-weight: 700; }
.lrt-chip.green b { color: #047857; }
.lrt-chip.amber b { color: #92400e; }
.lrt-chip.red b { color: #b4334a; }
.lrt-chip.blue b { color: #1d4ed8; }
.lrt-config-note { margin: 0 0 8px; padding: 6px 9px; border-radius: 6px; background: #fff8f7; border: 1px solid #f1d7d3; color: #8a4a43; font-size: 10.5px; line-height: 1.5; }
.lrt-config-note b { color: #8a1d17; }
.lrt-empty { padding: 14px; }
.lrt-samples { display: flex; flex-direction: column; gap: 6px; }
.lrt-sample { border: 1px solid #e1e8ee; border-left: 3px solid #cbd5df; border-radius: 7px; background: #fff; padding: 8px 10px; min-width: 0; }
.lrt-sample.state-hit { border-left-color: #10b981; }
.lrt-sample.state-condition_false { border-left-color: #d97706; }
.lrt-sample.state-field_missing { border-left-color: #dc2626; }
.lrt-sample.state-shadowed { border-left-color: #2563eb; }
.lrt-sample-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
.lrt-sample-id { font-size: 11px; color: #31566d; }
.lrt-sample-meta { font-size: 10.5px; color: #748391; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
.lrt-reason { margin: 4px 0 0; font-size: 11.5px; line-height: 1.45; color: #23313d; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.lrt-issue { margin-top: 4px; display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; font-size: 10.5px; color: #9f231b; background: #fff6f5; border-radius: 5px; padding: 4px 6px; }
.lrt-issue b { white-space: nowrap; }
.lrt-issue span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lrt-shadow { margin-top: 4px; font-size: 10.5px; color: #1d4ed8; background: #eff6ff; border-radius: 5px; padding: 4px 6px; }
.lrt-fields { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 5px; }
.lrt-field-tag { display: inline-block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 1px 5px; border-radius: 4px; font-size: 9.5px; }
.lrt-field-tag.unmapped { background: #fdecee; color: #9f231b; }
.lrt-field-tag.empty-value { background: #fef3c7; color: #92400e; }
.lrt-all-fields { font-size: 10px; color: #8794a1; }
.lrt-trace { margin-top: 6px; }
.lrt-trace summary { cursor: pointer; font-size: 10.5px; color: #31566d; }
.lrt-trace-table { margin-top: 4px; overflow-x: auto; }
.lrt-trace-table .tbl { width: 100%; table-layout: fixed; font-size: 10px; }
.lrt-trace-table .tbl th, .lrt-trace-table .tbl td { padding: 4px 5px; }
.lrt-trace-table .tbl th:nth-child(1), .lrt-trace-table .tbl td:nth-child(1) { width: 22%; }
.lrt-trace-table .tbl th:nth-child(2), .lrt-trace-table .tbl td:nth-child(2) { width: 12%; }
.lrt-trace-table .tbl th:nth-child(3), .lrt-trace-table .tbl td:nth-child(3) { width: 10%; }
.lrt-trace-value { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lrt-empty-note { margin: 8px 0 0; font-size: 10px; color: #8794a1; line-height: 1.5; }
@media (max-width: 720px) {
  .lrt-toolbar { align-items: flex-start; }
  .lrt-hint { flex: 1 1 100%; }
  .lrt-result-head { align-items: flex-start; }
  .lrt-note { flex: 1 1 100%; white-space: normal; }
}
</style>
