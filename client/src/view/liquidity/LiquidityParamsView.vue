<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  deleteLiquidityDataStandard,
  fetchLiquidityDataStandards,
  fetchLiquidityDictionaries,
  fetchLiquidityMeta,
  fetchLiquidityParams,
  saveLiquidityDataStandard
} from "@/api/liquidity";
import { useContext } from "@/composables/useContext";
import LiquidityStandardDrawer from "@/components/LiquidityStandardDrawer.vue";
import { askConfirm } from "@/utils/confirm";

const route = useRoute();
const router = useRouter();
const { session, scopeVersion } = useContext();
const loading = ref(true);
const error = ref("");
const data = ref({ params: [], tables: [], lists: [], meta: null });
const dictionaries = ref([]);

const TABS = [
  ["params", "参数表"],
  ["tables", "系数表"],
  ["lists", "名单中心"],
  ["standards", "数据标准"]
];
function normalizeTab(value) {
  const key = String(value || "params");
  return TABS.some(([name]) => name === key) ? key : "params";
}
const tab = ref(normalizeTab(route.query.tab));

const jurisdiction = computed(() => String(route.query.jurisdiction || session.jurisdiction || "HK"));
const version = computed(() => String(route.query.version || scopeVersion.value || ""));
const versionRow = computed(() => (
  (session.versions || []).find((item) => (
    item.jurisdiction === jurisdiction.value && item.version === version.value
  )) || null
));
const published = computed(() => !!versionRow.value && versionRow.value.status === "published");

const standards = ref([]);
const standardSummary = ref({
  total: 0, active: 0, referenced: 0, unreferenced: 0,
  fieldTotal: 0, boundFields: 0, unboundFields: 0, products: 0
});
const standardLoading = ref(false);
const standardSummaryReady = ref(false);
const standardError = ref("");
const standardQuery = ref("");
const standardStatus = ref("");
const standardUsage = ref("");
const standardDrawerOpen = ref(false);
const standardEditing = ref(null);
const standardReadOnly = ref(false);
const standardSaving = ref(false);
const standardServerError = ref("");

const filteredStandards = computed(() => {
  const word = standardQuery.value.trim().toLowerCase();
  return standards.value.filter((item) => {
    if (standardStatus.value && item.status !== standardStatus.value) return false;
    const fields = (item.usage && item.usage.fields) || 0;
    if (standardUsage.value === "referenced" && fields === 0) return false;
    if (standardUsage.value === "unreferenced" && fields > 0) return false;
    if (!word) return true;
    return [item.standardCode, item.name, item.label, item.labelEn, item.dictionary, item.description]
      .some((value) => String(value || "").toLowerCase().includes(word));
  });
});

const standardLocked = computed(() => (
  !!standardEditing.value
  && !standardReadOnly.value
  && Number((standardEditing.value.usage && standardEditing.value.usage.fields) || 0) > 0
));

const statusText = (value) => (value === "DISABLED" ? "停用" : "启用");
const dictionaryText = (standard) => {
  if (standard.dictionary) {
    const dict = dictionaries.value.find((item) => item.code === standard.dictionary);
    return dict ? standard.dictionary + " · " + (dict.name || "") : standard.dictionary;
  }
  if (Array.isArray(standard.options) && standard.options.length) return standard.options.length + " 个枚举值";
  return "—";
};
const usageText = (standard) => {
  const usage = standard.usage || { fields: 0, products: 0 };
  return usage.fields + " 字段 / " + usage.products + " 产品";
};
const nameSubText = (standard) => [standard.name, standard.labelEn].filter(Boolean).join(" · ");
const unitText = (standard) => (
  (standard.unit || "—") + " / " + (standard.precision == null ? "—" : standard.precision)
);
const usageCount = (standard, key) => Number((standard.usage && standard.usage[key]) || 0);
const isNumericColumn = (rows, column) => (
  rows.length > 0 && rows.every((row) => typeof row[column] === "number")
);
const columnClass = (rows, column) => {
  if (isNumericColumn(rows, column)) return "lq-col-num";
  if (column === "basis_note") return "lq-col-note";
  if (/(_id|_key)$/.test(column)) return "lq-col-key";
  return "";
};
const cellText = (value) => (value == null ? "" : String(value));

async function loadStandards() {
  standardLoading.value = true;
  standardError.value = "";
  try {
    const result = await fetchLiquidityDataStandards(jurisdiction.value, version.value);
    standards.value = result.standards || [];
    standardSummaryReady.value = !!result.summary;
    if (result.summary) {
      standardSummary.value = result.summary;
    } else {
      const referenced = standards.value.filter((item) => Number((item.usage && item.usage.fields) || 0) > 0).length;
      standardSummary.value = {
        total: standards.value.length,
        active: standards.value.filter((item) => item.status === "ACTIVE").length,
        referenced,
        unreferenced: standards.value.length - referenced,
        fieldTotal: 0,
        boundFields: 0,
        unboundFields: 0,
        products: 0
      };
    }
  } catch (err) {
    standardError.value = err.message;
  } finally {
    standardLoading.value = false;
  }
}

async function load() {
  loading.value = true;
  error.value = "";
  try {
    if (route.query.jurisdiction && route.query.version) {
      const target = (session.versions || []).find(
        (item) => item.jurisdiction === jurisdiction.value && item.version === version.value
      );
      if (target) {
        session.jurisdiction = target.jurisdiction;
        session.versionId = target.id;
      }
    }
    const [params, meta, dictResult] = await Promise.all([
      fetchLiquidityParams(jurisdiction.value, version.value),
      fetchLiquidityMeta(jurisdiction.value, version.value).catch(() => null),
      fetchLiquidityDictionaries(jurisdiction.value, version.value).catch(() => ({ dictionaries: [] }))
    ]);
    data.value = { ...params, meta: params.meta || (meta ? meta.meta : null) };
    dictionaries.value = (dictResult && dictResult.dictionaries) || [];
    await loadStandards();
  } catch (err) {
    error.value = err.message;
  } finally {
    loading.value = false;
  }
}

function openStandardCreate() {
  if (published.value) return;
  standardEditing.value = null;
  standardReadOnly.value = false;
  standardServerError.value = "";
  standardDrawerOpen.value = true;
}
function openStandardEdit(standard) {
  if (published.value) {
    openStandardView(standard);
    return;
  }
  standardEditing.value = standard;
  standardReadOnly.value = false;
  standardServerError.value = "";
  standardDrawerOpen.value = true;
}
function openStandardView(standard) {
  standardEditing.value = standard;
  standardReadOnly.value = true;
  standardServerError.value = "";
  standardDrawerOpen.value = true;
}
function closeStandardDrawer() {
  if (standardSaving.value) return;
  standardDrawerOpen.value = false;
  standardServerError.value = "";
}

async function saveStandard(body) {
  if (standardSaving.value) return;
  standardSaving.value = true;
  standardServerError.value = "";
  try {
    await saveLiquidityDataStandard({
      ...body,
      jurisdiction: jurisdiction.value,
      version: version.value
    });
    standardDrawerOpen.value = false;
    await loadStandards();
  } catch (err) {
    standardServerError.value = err.message;
  } finally {
    standardSaving.value = false;
  }
}

async function removeStandard(standard) {
  const label = standard.label || standard.standardCode;
  const usage = standard.usage || { fields: 0, products: 0 };
  if (usage.fields > 0) {
    standardError.value = `数据标准「${label}」已被 ${usage.fields} 个字段引用，需先解除绑定。`;
    return;
  }
  const yes = await askConfirm(`删除数据标准「${label}」？`, { title: "删除数据标准", danger: true });
  if (!yes) return;
  standardSaving.value = true;
  standardServerError.value = "";
  try {
    await deleteLiquidityDataStandard(standard.standardCode, jurisdiction.value, version.value);
    standardDrawerOpen.value = false;
    await loadStandards();
  } catch (err) {
    standardServerError.value = err.message;
  } finally {
    standardSaving.value = false;
  }
}

watch(() => route.query.tab, (value) => { tab.value = normalizeTab(value); });
watch(() => route.query.version, () => { load(); });
watch(() => route.query.jurisdiction, () => { load(); });

onMounted(load);
</script>

<template>
  <p v-if="error" class="notice danger">{{ error }}</p>

  <div v-if="loading" class="empty">正在读取清单与参数…</div>

  <template v-else>
    <div class="lq-params-head">
      <div class="lq-tabs">
        <button v-for="[key, label] in TABS" :key="key" type="button" :class="{ on: tab === key }" @click="tab = key">{{ label }}</button>
      </div>
      <span class="spacer"></span>
      <span class="lq-params-scope">
        当前版本 <b class="pg-code-sm">{{ data.version || scopeVersion }}</b>
        <template v-if="data.meta">，LCR 规则集 {{ data.meta.lcrVersion || "—" }}</template>
      </span>
      <button type="button" class="btn sm" @click="router.push('/liquidity-config')">返回产品管理</button>
    </div>

    <div v-if="tab === 'params'" class="panel">
      <div class="panel-head"><h3>参数</h3><span class="sub">{{ data.params.length }} 个参数，规则集通过参数 ID 引用</span></div>
      <div class="panel-body tight">
        <table class="tbl lq-data-table lq-params-table">
          <thead>
            <tr>
              <th class="lq-p-id">参数 ID</th>
              <th class="lq-p-name">名称</th>
              <th class="lq-p-value num">值</th>
              <th class="lq-p-unit">单位</th>
              <th>依据</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="param in data.params" :key="param.id">
              <td class="mono" :title="param.id">{{ param.id }}</td>
              <td :title="param.name">{{ param.name }}</td>
              <td class="num mono">{{ param.value }}</td>
              <td :title="param.unit">{{ param.unit }}</td>
              <td class="dim" :title="param.basis">{{ param.basis }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <template v-else-if="tab === 'tables'">
      <div v-for="table in data.tables" :key="table.id" class="panel">
        <div class="panel-head">
          <h3>{{ table.title }}</h3>
          <span class="sub mono">{{ table.id }}，{{ table.rows.length }} 行</span>
        </div>
        <div class="panel-body tight">
          <table class="tbl lq-data-table lq-grid-table">
            <thead>
              <tr>
                <th v-for="column in Object.keys(table.rows[0] || {})" :key="column" :class="columnClass(table.rows, column)">{{ column }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, index) in table.rows" :key="index">
                <td
                  v-for="column in Object.keys(table.rows[0] || {})"
                  :key="column"
                  :class="[columnClass(table.rows, column), { mono: typeof row[column] === 'number' }]"
                  :title="cellText(row[column])"
                >
                  {{ row[column] }}
                </td>
              </tr>
            </tbody>
          </table>
          <p class="dim lq-table-note">{{ table.note }}</p>
        </div>
      </div>
    </template>

    <template v-else-if="tab === 'lists'">
      <div v-for="list in data.lists" :key="list.id" class="panel">
        <div class="panel-head">
          <h3>{{ list.title }}</h3>
          <span class="sub mono">{{ list.id }}，{{ list.version }}，{{ list.items.length }} 项</span>
        </div>
        <div class="panel-body tight">
          <table class="tbl lq-data-table lq-grid-table">
            <thead>
              <tr>
                <th v-for="column in Object.keys(list.items[0] || {})" :key="column" :class="columnClass(list.items, column)">{{ column }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, index) in list.items" :key="index">
                <td
                  v-for="column in Object.keys(list.items[0] || {})"
                  :key="column"
                  :class="columnClass(list.items, column)"
                  :title="cellText(item[column])"
                >
                  {{ item[column] }}
                </td>
              </tr>
            </tbody>
          </table>
          <p class="dim lq-table-note">{{ list.note }}</p>
        </div>
      </div>
    </template>

    <div v-else class="panel">
      <div class="panel-head">
        <h3>数据标准</h3>
        <span class="spacer"></span>
        <button v-if="!published" type="button" class="btn sm primary" @click="openStandardCreate">＋ 新增标准</button>
      </div>
      <div class="panel-body">
        <p v-if="published" class="notice info">当前版本已发布，数据标准只读。</p>
        <p v-if="standardError" class="notice danger">{{ standardError }}</p>
        <div class="lq-standard-toolbar">
          <div class="lq-standard-filters">
            <input v-model="standardQuery" type="search" placeholder="搜索编码 / 名称 / 说明 / 字典" />
            <select v-model="standardStatus">
              <option value="">全部状态</option>
              <option value="ACTIVE">启用</option>
              <option value="DISABLED">停用</option>
            </select>
            <select v-model="standardUsage">
              <option value="">全部引用</option>
              <option value="referenced">有引用</option>
              <option value="unreferenced">无引用</option>
            </select>
          </div>
          <p class="lq-standard-summary">
            <span>共 {{ standardSummary.total }} 个，当前显示 {{ filteredStandards.length }} 个</span>
            <span>有引用 {{ standardSummary.referenced }}</span>
            <span>无引用 {{ standardSummary.unreferenced }}</span>
            <span v-if="standardSummaryReady">字段已绑定 {{ standardSummary.boundFields }} / {{ standardSummary.fieldTotal }}</span>
          </p>
        </div>
        <p v-if="standardLoading" class="empty">正在读取数据标准…</p>
        <table v-else-if="filteredStandards.length" class="tbl lq-data-table lq-standards-table">
          <thead>
            <tr>
              <th class="lq-c-code">标准编码</th>
              <th class="lq-c-name">名称</th>
              <th class="lq-c-type">数据类型</th>
              <th class="lq-c-vtype">值域类型</th>
              <th class="lq-c-dict">字典 / 枚举</th>
              <th class="lq-c-unit">单位 / 精度</th>
              <th class="lq-c-usage num">引用</th>
              <th class="lq-c-status center">状态</th>
              <th class="lq-c-actions center">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="standard in filteredStandards" :key="standard.standardCode">
              <td>
                <button type="button" class="lq-link mono" :title="standard.standardCode" @click="openStandardView(standard)">{{ standard.standardCode }}</button>
              </td>
              <td>
                <span class="lq-name-label" :title="standard.label">{{ standard.label }}</span>
                <span class="lq-name-sub" :title="nameSubText(standard)">{{ nameSubText(standard) }}</span>
              </td>
              <td class="mono">{{ standard.dataType }}</td>
              <td class="mono">{{ standard.valueType }}</td>
              <td :title="dictionaryText(standard)">{{ dictionaryText(standard) }}</td>
              <td class="lq-unit" :title="unitText(standard)">
                <template v-if="standard.unit || standard.precision != null">
                  <span class="lq-unit-main">{{ standard.unit || "—" }}</span>
                  <span class="lq-unit-sub">精度 {{ standard.precision == null ? "—" : standard.precision }}</span>
                </template>
                <span v-else class="lq-unit-empty">—</span>
              </td>
              <td class="num lq-usage" :title="usageText(standard)">
                <span>{{ usageCount(standard, "fields") }} 字段</span>
                <span>{{ usageCount(standard, "products") }} 产品</span>
              </td>
              <td class="center"><span class="tag" :class="standard.status === 'DISABLED' ? 'muted' : 'green'">{{ statusText(standard.status) }}</span></td>
              <td class="center lq-actions">
                <button type="button" class="btn sm" @click="published ? openStandardView(standard) : openStandardEdit(standard)">
                  {{ published ? "查看" : "编辑" }}
                </button>
                <button v-if="!published" type="button" class="btn sm danger" :disabled="((standard.usage && standard.usage.fields) || 0) > 0" :title="((standard.usage && standard.usage.fields) || 0) > 0 ? '已被字段引用，不能删除' : '删除'" @click="removeStandard(standard)">删除</button>
              </td>
            </tr>
          </tbody>
        </table>
        <p v-else class="empty">没有符合条件的数据标准。</p>
      </div>
    </div>

    <LiquidityStandardDrawer
      :open="standardDrawerOpen"
      :standard="standardEditing"
      :dictionaries="dictionaries"
      :read-only="standardReadOnly || published"
      :locked="standardLocked"
      :saving="standardSaving"
      :error="standardServerError"
      @close="closeStandardDrawer"
      @save="saveStandard"
      @remove="removeStandard"
    />
  </template>
</template>

<style scoped>
.lq-params-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.lq-params-scope { font-size: 11.5px; color: var(--muted); }
.lq-params-scope b { font-weight: 400; color: var(--text); }
.lq-tabs { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.lq-tabs button { border: 1px solid var(--line); background: #fff; border-radius: 999px; padding: 5px 12px; font-size: 12px; color: #475569; }
.lq-tabs button.on { background: var(--accent-soft); border-color: #a9cdbf; color: #134e3a; font-weight: 600; }

/* 数据标准：筛选与摘要分两栏，摘要不再挤在标题行 */
.lq-standard-toolbar { display: flex; align-items: center; gap: 10px 16px; flex-wrap: wrap; margin-bottom: 10px; }
.lq-standard-filters { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
#auditBody .lq-standard-filters input[type="search"] {
  width: 260px; height: 30px; padding: 0 10px; box-sizing: border-box; font-size: 12px;
}
#auditBody .lq-standard-filters select {
  width: 118px; height: 30px; min-width: 0; padding: 0 8px; box-sizing: border-box; font-size: 12px;
}
.lq-standard-summary {
  margin: 0 0 0 auto; display: flex; align-items: center; gap: 4px 10px; flex-wrap: wrap;
  font-size: 11.5px; line-height: 1.5; color: var(--muted); font-variant-numeric: tabular-nums;
}
.lq-standard-summary span + span::before { content: "·"; margin-right: 8px; color: #cbd5e1; }

/* 四个页签共用的一套紧凑数据表：列宽固定、单行省略、悬停看全文 */
#auditBody .lq-data-table { table-layout: fixed; width: 100%; max-width: 100%; }
#auditBody .lq-data-table th {
  padding: 8px 10px; font-size: 11.5px; line-height: 1.4;
}
#auditBody .lq-data-table td {
  padding: 6px 10px; font-size: 12.5px; line-height: 1.4;
  vertical-align: middle; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
#auditBody .lq-data-table th.num,
#auditBody .lq-data-table td.num { text-align: right; }
#auditBody .lq-data-table th.center,
#auditBody .lq-data-table td.center { text-align: center; }
#auditBody .lq-data-table .mono { font-family: var(--mono); font-size: 11.5px; }
#auditBody .lq-data-table .btn.sm { padding: 3px 6px; font-size: 11.5px; }

/* 编码列：文本链，超长省略 */
#auditBody .lq-standards-table .lq-link {
  display: block; max-width: 100%; padding: 0; border: 0; background: none;
  font-family: var(--mono); font-size: 11.5px; line-height: 1.6; color: #1d4ed8;
  text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer;
}
#auditBody .lq-standards-table .lq-link:hover { text-decoration: underline; }

/* 名称：中文名在上、字段名/英文名在下，两级各自单行省略 */
#auditBody .lq-standards-table .lq-name-label {
  display: block; font-size: 12.5px; font-weight: 600; line-height: 1.3;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
#auditBody .lq-standards-table .lq-name-sub {
  display: block; font-size: 11px; line-height: 1.2; color: var(--muted);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
#auditBody .lq-standards-table .lq-usage span { display: block; line-height: 1.3; font-variant-numeric: tabular-nums; }
#auditBody .lq-standards-table .lq-usage span + span { color: var(--muted); }
#auditBody .lq-standards-table .lq-unit-main {
  display: block; font-family: var(--mono); font-size: 11.5px; line-height: 1.3;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
#auditBody .lq-standards-table .lq-unit-sub {
  display: block; font-size: 11px; line-height: 1.2; color: var(--muted); font-variant-numeric: tabular-nums;
}
#auditBody .lq-standards-table .lq-actions .btn.sm + .btn.sm { margin-left: 4px; }

/* 数据标准列宽：编码/类型/引用固定，名称与字典按比例分配 */
#auditBody .lq-standards-table th.lq-c-code { width: 165px; }
#auditBody .lq-standards-table th.lq-c-name { width: 16.5%; }
#auditBody .lq-standards-table th.lq-c-type { width: 82px; }
#auditBody .lq-standards-table th.lq-c-vtype { width: 104px; }
#auditBody .lq-standards-table th.lq-c-dict { width: 18.5%; }
#auditBody .lq-standards-table th.lq-c-unit { width: 112px; }
#auditBody .lq-standards-table th.lq-c-usage { width: 84px; }
#auditBody .lq-standards-table th.lq-c-status { width: 62px; }
#auditBody .lq-standards-table th.lq-c-actions { width: 100px; }

/* 参数表列宽 */
#auditBody .lq-params-table th.lq-p-id { width: 200px; }
#auditBody .lq-params-table th.lq-p-name { width: 32%; }
#auditBody .lq-params-table th.lq-p-value { width: 90px; }
#auditBody .lq-params-table th.lq-p-unit { width: 90px; }

/* 系数表 / 名单：数字右对齐、键列定宽、长说明列按比例 */
#auditBody .lq-grid-table th.lq-col-num { width: 96px; text-align: right; }
#auditBody .lq-grid-table th.lq-col-key { width: 210px; }
#auditBody .lq-grid-table th.lq-col-note { width: 42%; }
#auditBody .lq-grid-table td.lq-col-num { text-align: right; }

#auditBody .lq-table-note { margin: 0; padding: 8px 14px 10px; font-size: 11.5px; line-height: 1.5; }
</style>
