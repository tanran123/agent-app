<script setup>
import { computed, nextTick, ref, watch } from "vue";
import Drawer from "@/components/Drawer.vue";
import LiquidityConditionGroup from "@/components/LiquidityConditionGroup.vue";
import LiquidityRuleTrialPanel from "@/components/LiquidityRuleTrialPanel.vue";
import LiquidityRuleHistoryPanel from "@/components/LiquidityRuleHistoryPanel.vue";
import {
  createLiquidityRule,
  fetchLiquidityRule,
  fetchLiquidityRuleOptions,
  saveLiquidityRule,
  validateLiquidityRule
} from "@/api/liquidity";
import { currentUser } from "@/utils/auth";
import { askConfirm } from "@/utils/confirm";

const props = defineProps({
  open: { type: Boolean, default: false },
  mode: { type: String, default: "edit" },
  ruleId: { type: String, default: "" },
  packageContext: { type: Object, default: null },
  defaultProduct: { type: String, default: "" },
  jurisdiction: { type: String, default: "HK" },
  version: { type: String, default: "" }
});
const emit = defineEmits(["close", "saved"]);

const EDIT_ROLES = new Set(["R0", "R1", "R2", "R3"]);
const ROLLBACK_ROLES = new Set(["R0", "R1", "R4"]);
const CREATE_ROLES = new Set(["R0", "R1"]);
const TOGGLE_ROLES = new Set(["R0", "R1"]);
const TYPE_LABEL = { CONDITION: "条件判断", LOGIC: "条件组合", LIST_MATCH: "名单匹配", ROUTING: "分类路由" };
const STATUS_LABEL = { ACTIVE: "启用", DISABLED: "停用" };
const STATE_LABEL = { UNMAPPED: "未映射", EMPTY: "空值", HAS_VALUE: "有值" };

const loading = ref(false);
const loadError = ref("");
const detail = ref(null);
const options = ref(null);
const form = ref(blankForm());
const routeBy = ref("level");
const validation = ref(null);
const actionError = ref("");
const saveMessage = ref("");
const busy = ref(false);
const hydrating = ref(false);
const initialKey = ref("");
const rootSingle = ref(false);
const activeTab = ref("edit");
const revisionCount = ref(0);
let loadToken = 0;

const creating = computed(() => props.mode === "create");
const packageId = computed(() => String((props.packageContext && props.packageContext.packageId) || ""));
const packageName = computed(() => String((props.packageContext && props.packageContext.packageName) || packageId.value));
const rule = computed(() => {
  if (creating.value) {
    return {
      ruleId: "保存后生成",
      name: form.value.name || "新规则",
      ruleType: form.value.ruleType,
      ruleTypeName: TYPE_LABEL[form.value.ruleType] || form.value.ruleType,
      status: "DISABLED",
      revision: 0,
      packageId: packageId.value,
      packageName: packageName.value,
      calculationNote: ""
    };
  }
  return detail.value ? detail.value.rule : null;
});
const ruleType = computed(() => (creating.value ? form.value.ruleType : (rule.value ? rule.value.ruleType : "")));
const isRouting = computed(() => ruleType.value === "ROUTING");
const roleId = computed(() => String((currentUser() || {}).roleId || ""));
const roleName = computed(() => String((currentUser() || {}).roleName || roleId.value || "未登录"));
const roleCanEdit = computed(() => EDIT_ROLES.has(roleId.value));
const roleCanCreate = computed(() => CREATE_ROLES.has(roleId.value));
const canToggleStatus = computed(() => !creating.value && TOGGLE_ROLES.has(roleId.value));
const readOnly = computed(() => (
  creating.value ? !roleCanCreate.value : (!detail.value || !detail.value.editable || !roleCanEdit.value)
));
const allowedRuleTypes = computed(() => {
  if (!creating.value) return [];
  return packageId.value.endsWith("_ELIG")
    ? ["CONDITION", "LOGIC", "LIST_MATCH"]
    : ["ROUTING"];
});
const canRollback = computed(() => !!detail.value && !!detail.value.editable && ROLLBACK_ROLES.has(roleId.value) && !!rule.value && Number(rule.value.revision) > 1);
const readOnlyReason = computed(() => {
  if (creating.value) return roleCanCreate.value ? "" : "当前角色「" + roleName.value + "」不能新建流动性规则；只有 R0/R1 可以新建";
  if (!detail.value) return "";
  const reasons = [];
  if (detail.value.readOnlyReason) reasons.push(detail.value.readOnlyReason);
  if (!roleCanEdit.value) reasons.push("当前角色「" + roleName.value + "」不能编辑流动性规则");
  if (!reasons.length && !detail.value.editable) reasons.push("当前规则只读");
  return reasons.join("；");
});
const drawerTitle = computed(() => creating.value ? "新建流动性规则" : "流动性规则 · " + (props.ruleId || ""));
const errors = computed(() => (validation.value && validation.value.errors) || []);
const warnings = computed(() => (validation.value && validation.value.warnings) || []);
const readiness = computed(() => {
  if (validation.value && validation.value.fieldReadiness) return validation.value.fieldReadiness;
  return detail.value ? detail.value.fieldReadiness : null;
});
const emptySemantics = computed(() => (detail.value && detail.value.emptySemantics) || null);

const basicErrors = computed(() => errors.value.filter(isBasicError));
const conditionErrors = computed(() => errors.value.filter((item) => /^condition(\.| |$)/.test(String(item))));
const resultErrors = computed(() => errors.value.filter((item) => !isBasicError(item) && !/^condition(\.| |$)/.test(String(item))));

const productOptions = computed(() => {
  if (!options.value) return [];
  return (options.value.products || []).filter((product) => product.status !== "DISABLED");
});
const productMap = computed(() => new Map(productOptions.value.map((product) => [product.code, product])));
const allFields = computed(() => {
  const map = new Map();
  productOptions.value.forEach((product) => {
    (product.fields || []).forEach((field) => { if (!map.has(field.code)) map.set(field.code, field); });
  });
  return [...map.values()];
});
const allFieldMap = computed(() => new Map(allFields.value.map((field) => [field.code, field])));
const builderFields = computed(() => {
  const codes = form.value.products || [];
  if (!codes.length) return [];
  const maps = codes.map((code) => {
    const product = productMap.value.get(code);
    return new Map(((product && product.fields) || []).map((field) => [field.code, field]));
  });
  const result = [];
  maps[0].forEach((field, code) => {
    if (maps.every((map) => map.has(code))) result.push(field);
  });
  // 已存条件里的字段如果只在部分产品存在，仍要显示出来，交给服务端校验报错。
  conditionFields(form.value.condition).forEach((code) => {
    if (result.some((field) => field.code === code)) return;
    const hit = allFieldMap.value.get(code);
    if (hit) result.push({ ...hit, partial: true });
  });
  return result;
});
const selectedProductNames = computed(() => (form.value.products || []).map((code) => {
  const product = productMap.value.get(code);
  return product ? product.name + "（" + code + "）" : code;
}));
const depthUsed = computed(() => treeDepth(form.value.condition));
const payloadKey = computed(() => JSON.stringify(buildPayload()));
const dirty = computed(() => !!initialKey.value && payloadKey.value !== initialKey.value);
const stateChips = computed(() => {
  if (!readiness.value) return [];
  return Object.keys(STATE_LABEL).map((key) => ({
    key,
    label: STATE_LABEL[key],
    value: Number((readiness.value.byState || {})[key] || 0)
  }));
});
const fieldRows = computed(() => {
  if (!readiness.value) return [];
  return Object.keys(readiness.value.byField || {}).map((code) => ({
    code,
    name: fieldName(code),
    ...readiness.value.byField[code]
  }));
});

function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}
function blankResult(routing) {
  return routing
    ? { level: "", category: "", resultKey: "" }
    : { status: "", disposition: "", reasonCode: "", reason: "" };
}
function blankForm() {
  return {
    name: "", priority: 1, products: [], status: "DISABLED", ruleType: "CONDITION", basis: "", description: "",
    condition: { type: "group", op: "and", children: [] },
    result: { status: "", disposition: "", reasonCode: "", reason: "" }
  };
}
function defaultRuleType() {
  return packageId.value.endsWith("_ELIG") ? "CONDITION" : "ROUTING";
}
function normalizeResult(result, routing) {
  const out = blankResult(routing);
  if (!result || typeof result !== "object") return out;
  Object.keys(out).forEach((key) => {
    if (result[key] != null) out[key] = result[key];
  });
  return out;
}
function conditionFields(node, out = []) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node.children)) {
    node.children.forEach((child) => conditionFields(child, out));
    return out;
  }
  if (node.field && !out.includes(node.field)) out.push(node.field);
  if (node.paramId) out.push(node.paramId);
  return out;
}
function treeDepth(node) {
  if (!node || typeof node !== "object") return 0;
  if (!Array.isArray(node.children)) return 1;
  const nested = node.children.filter((child) => child && Array.isArray(child.children));
  if (!nested.length) return 1;
  return 1 + Math.max(...nested.map(treeDepth));
}
function isSingleCondition(node) {
  return !!node && typeof node === "object" && !Array.isArray(node.children) && node.type !== "group";
}
function fieldName(code) {
  const field = allFieldMap.value.get(code);
  return field && field.name && field.name !== code ? field.name : code;
}
function fieldTitle(code) {
  const name = fieldName(code);
  return name === code ? code : name + "（" + code + "）";
}
function isBasicError(message) {
  const text = String(message);
  if (/规则名称|优先级|适用产品|监管依据|补充说明/.test(text)) return true;
  if (/^产品 .*不存在/.test(text)) return true;
  if (/规则适用产品不在规则包范围内/.test(text)) return true;
  if (/^status 只能是/.test(text)) return true;
  return false;
}
function clearFeedback() {
  validation.value = null;
  actionError.value = "";
  saveMessage.value = "";
}
function touch() {
  if (!hydrating.value) clearFeedback();
}
function errorText(err, fallback) {
  if (err && err.status === 401) return "登录状态已失效，请重新登录后再操作。";
  if (err && err.status === 403) return (err && err.message) || "当前角色没有权限修改这条规则。";
  if (err && err.status === 409) return (err && err.message) || "规则已被其他人修改，请刷新后重试。";
  return (err && err.message) || fallback;
}
function buildPayload() {
  const result = isRouting.value
    ? { resultKey: form.value.result.resultKey || "" }
    : {
        status: form.value.result.status || "",
        disposition: form.value.result.disposition || "",
        reasonCode: form.value.result.reasonCode || ""
      };
  if (isRouting.value) {
    if (routeBy.value === "level") result.level = form.value.result.level || "";
    else result.category = form.value.result.category || "";
  } else if (String(form.value.result.reason || "").trim()) {
    result.reason = String(form.value.result.reason).trim();
  }
  let condition = clone(form.value.condition);
  if (rootSingle.value && condition && Array.isArray(condition.children) && condition.children.length === 1 && isSingleCondition(condition.children[0])) {
    condition = condition.children[0];
  }
  const payload = {
    version: props.version,
    jurisdiction: props.jurisdiction,
    name: String(form.value.name || "").trim(),
    priority: Number(form.value.priority),
    products: [...(form.value.products || [])],
    status: form.value.status,
    ruleType: form.value.ruleType,
    basis: String(form.value.basis || "").trim(),
    description: String(form.value.description || ""),
    condition,
    result
  };
  if (creating.value) payload.packageId = packageId.value;
  return payload;
}
function applyDetail(data) {
  hydrating.value = true;
  detail.value = data;
  const item = data.rule;
  const routing = item.ruleType === "ROUTING";
  const condition = item.condition ? clone(item.condition) : { type: "group", op: "and", children: [] };
  rootSingle.value = isSingleCondition(condition);
  form.value = {
    name: item.name || "",
    priority: Number(item.priority) || 1,
    products: [...(item.products || [])],
    status: item.status || "ACTIVE",
    ruleType: item.ruleType || "CONDITION",
    basis: item.basis || "",
    description: item.description || "",
    condition: rootSingle.value ? { type: "group", op: "and", children: [condition] } : condition,
    result: normalizeResult(item.result, routing)
  };
  routeBy.value = routing && form.value.result.category && !form.value.result.level ? "category" : "level";
  initialKey.value = JSON.stringify(buildPayload());
  nextTick(() => { hydrating.value = false; });
}
function applyBlank() {
  hydrating.value = true;
  const type = defaultRuleType();
  detail.value = { editable: true, readOnlyReason: "", fieldReadiness: null, emptySemantics: null };
  form.value = {
    name: "",
    priority: 1,
    products: props.defaultProduct ? [props.defaultProduct] : [],
    status: "DISABLED",
    ruleType: type,
    basis: "",
    description: "",
    condition: { type: "group", op: "and", children: [] },
    result: blankResult(type === "ROUTING")
  };
  routeBy.value = "level";
  rootSingle.value = false;
  validation.value = null;
  initialKey.value = JSON.stringify(buildPayload());
  nextTick(() => { hydrating.value = false; });
}
async function load() {
  if (!props.open) return;
  if (!creating.value && !props.ruleId) return;
  const token = ++loadToken;
  loading.value = true;
  loadError.value = "";
  detail.value = null;
  options.value = null;
  validation.value = null;
  actionError.value = "";
  saveMessage.value = "";
  activeTab.value = "edit";
  revisionCount.value = 0;
  try {
    if (creating.value) {
      const optionData = await fetchLiquidityRuleOptions(props.jurisdiction, props.version);
      if (token !== loadToken) return;
      options.value = optionData;
      applyBlank();
    } else {
      const [ruleData, optionData] = await Promise.all([
        fetchLiquidityRule(props.ruleId, props.jurisdiction, props.version),
        fetchLiquidityRuleOptions(props.jurisdiction, props.version)
      ]);
      if (token !== loadToken) return;
      options.value = optionData;
      applyDetail(ruleData);
    }
  } catch (err) {
    if (token !== loadToken) return;
    loadError.value = err && err.status === 403
      ? "只读：" + ((err && err.message) || "没有该司法管辖区的访问权限")
      : errorText(err, "规则加载失败，请稍后重试。");
  } finally {
    if (token === loadToken) loading.value = false;
  }
}
async function runValidate() {
  if (!rule.value || readOnly.value) return false;
  busy.value = true;
  actionError.value = "";
  saveMessage.value = "";
  try {
    const res = await validateLiquidityRule(props.ruleId, buildPayload(), props.jurisdiction, props.version);
    validation.value = res;
    return !!res.ok;
  } catch (err) {
    validation.value = null;
    actionError.value = errorText(err, "校验请求失败，请稍后重试。");
    return false;
  } finally {
    busy.value = false;
  }
}
async function save() {
  if (!rule.value || readOnly.value || busy.value) return;
  busy.value = true;
  actionError.value = "";
  saveMessage.value = "";
  try {
    if (creating.value) {
      const created = await createLiquidityRule({
        ...buildPayload(),
        packageId: packageId.value,
        ruleType: form.value.ruleType,
        status: "DISABLED"
      });
      emit("saved", created);
      emit("close");
      return;
    }
    const check = await validateLiquidityRule(props.ruleId, buildPayload(), props.jurisdiction, props.version);
    validation.value = check;
    if (!check.ok) {
      actionError.value = "校验未通过（" + (check.errors || []).length + " 项），本次没有写入数据库。";
      return;
    }
    const saved = await saveLiquidityRule(props.ruleId, {
      ...buildPayload(),
      baseRevision: rule.value.revision
    });
    applyDetail(saved);
    await nextTick();
    saveMessage.value = "已保存，当前修订号 " + (saved.rule && saved.rule.revision);
    emit("saved", saved);
  } catch (err) {
    if (err && err.data && Array.isArray(err.data.errors)) {
      validation.value = { ok: false, errors: err.data.errors, warnings: err.data.warnings || [] };
    }
    actionError.value = errorText(err, "保存失败，请稍后重试。");
  } finally {
    busy.value = false;
  }
}
function onRuleTypeChange() {
  if (!creating.value) return;
  form.value.result = blankResult(isRouting.value);
  routeBy.value = "level";
  touch();
}
async function requestClose() {
  if (dirty.value) {
    const ok = await askConfirm("当前有未保存的修改，关闭后修改会丢失。", {
      title: "放弃修改？",
      confirmText: "放弃并关闭",
      danger: true
    });
    if (!ok) return;
  }
  emit("close");
}
function setRouteBy(value) {
  if (routeBy.value === value) return;
  routeBy.value = value;
  if (value === "level") form.value.result.category = "";
  else form.value.result.level = "";
  touch();
}
function onConditionUpdate(value) {
  form.value.condition = value;
  touch();
}
function onRolledBack(data) {
  applyDetail(data);
  saveMessage.value = "";
  emit("saved", data);
}

watch(
  () => [props.open, props.ruleId, props.jurisdiction, props.version],
  ([open]) => { if (open) load(); },
  { immediate: true }
);
watch(form, () => { touch(); }, { deep: true });
</script>

<template>
  <Drawer :open="open" :title="drawerTitle" wide @close="requestClose">
    <div v-if="loading" class="lre-loading">正在加载规则与字段字典…</div>
    <p v-else-if="loadError" class="notice danger">{{ loadError }}</p>
    <template v-else-if="detail && rule">
      <div class="lre-head">
        <div class="lre-head-main">
          <span class="lre-rule-id mono">{{ rule.ruleId }}</span>
          <strong class="lre-rule-name" :title="rule.name">{{ rule.name }}</strong>
        </div>
        <div class="lre-tags">
          <span class="tag accent">{{ rule.ruleTypeName || TYPE_LABEL[rule.ruleType] || rule.ruleType }}</span>
          <span class="tag" :class="rule.status === 'ACTIVE' ? 'green' : 'muted'">{{ STATUS_LABEL[rule.status] || rule.status }}</span>
          <span v-if="rule.revision" class="tag muted">修订 {{ rule.revision }}</span>
        </div>
      </div>

      <p v-if="readOnly" class="notice info lre-notice">
        <b>只读：</b>{{ readOnlyReason || "当前规则不可编辑。" }}
      </p>

      <div class="lre-tabs" role="tablist" aria-label="规则查看与编辑">
        <button type="button" data-tab="edit" :class="{ on: activeTab === 'edit' }" @click="activeTab = 'edit'">编辑</button>
        <button v-if="!creating" type="button" data-tab="trial" :class="{ on: activeTab === 'trial' }" @click="activeTab = 'trial'">试跑</button>
        <button v-if="!creating" type="button" data-tab="history" :class="{ on: activeTab === 'history' }" @click="activeTab = 'history'">
          修订历史<span v-if="revisionCount">（{{ revisionCount }}）</span>
        </button>
      </div>

      <template v-if="activeTab === 'edit'">
      <p v-if="actionError" class="notice danger lre-notice">{{ actionError }}</p>
      <p v-if="saveMessage" class="notice ok lre-notice">{{ saveMessage }}</p>

      <div v-if="validation" class="lre-check" :class="validation.ok ? 'ok' : 'bad'">
        <b>{{ validation.ok ? "校验通过" : "校验未通过 · " + errors.length + " 项" }}</b>
        <span v-if="validation.ok">服务端已确认条件结构、字段引用和受控字典；可以保存。</span>
        <span v-else>按下方汇总和字段定位修改；校验不通过不会写入数据库。</span>
      </div>
      <div v-if="errors.length" class="lre-error-summary">
        <ul>
          <li v-for="(item, index) in errors" :key="index">{{ item }}</li>
        </ul>
        <p v-if="warnings.length" class="lre-warn-line">提示：{{ warnings.join("；") }}</p>
      </div>

      <section class="lre-sec">
        <div class="lre-sec-head">
          <h4>1. 基本信息</h4>
          <span>{{ creating ? "编号由服务端按规则包前缀自动生成，保存后默认停用" : "编号、规则包和当前修订号由服务端维护" }}</span>
        </div>
        <dl v-if="readOnly" class="lre-kv">
          <div><dt>规则名称</dt><dd>{{ rule.name }}</dd></div>
          <div><dt>规则编号</dt><dd class="mono">{{ rule.ruleId }}</dd></div>
          <div><dt>规则包</dt><dd :title="rule.packageName + ' · ' + rule.packageId">{{ rule.packageName }} · {{ rule.packageId }}</dd></div>
          <div><dt>优先级</dt><dd>{{ rule.priority }}</dd></div>
          <div><dt>当前修订</dt><dd>第 {{ rule.revision }} 版</dd></div>
          <div><dt>启用状态</dt><dd>{{ STATUS_LABEL[rule.status] || rule.status }}</dd></div>
          <div class="wide"><dt>适用产品</dt><dd>{{ selectedProductNames.join("、") || "—" }}</dd></div>
          <div class="wide"><dt>监管依据</dt><dd>{{ rule.basis || "—" }}</dd></div>
          <div class="wide"><dt>补充说明</dt><dd>{{ rule.description || "—" }}</dd></div>
        </dl>
        <div v-else class="lre-grid">
          <label class="lre-field span2">
            <span>规则名称 <b>*</b></span>
            <input v-model="form.name" maxlength="60" placeholder="2–60 字" />
          </label>
          <label class="lre-field">
            <span>优先级 <b>*</b></span>
            <input v-model.number="form.priority" type="number" min="1" max="999" />
          </label>
          <div v-if="canToggleStatus" class="lre-field">
            <span>启用状态</span>
            <select v-model="form.status">
              <option value="ACTIVE">启用</option>
              <option value="DISABLED">停用</option>
            </select>
          </div>
          <div v-else class="lre-field">
            <span>启用状态</span>
            <div class="lre-static">{{ creating ? "停用（新建默认）" : (STATUS_LABEL[rule.status] || rule.status) }}</div>
          </div>
          <div class="lre-field">
            <span>规则编号</span>
            <div class="lre-static mono">{{ rule.ruleId }}</div>
          </div>
          <label v-if="creating" class="lre-field">
            <span>规则类型 <b>*</b></span>
            <select v-model="form.ruleType" @change="onRuleTypeChange">
              <option v-for="type in allowedRuleTypes" :key="type" :value="type">{{ TYPE_LABEL[type] }}</option>
            </select>
          </label>
          <div class="lre-field">
            <span>规则包</span>
            <div class="lre-static" :title="rule.packageName + ' · ' + rule.packageId">{{ rule.packageName }} · {{ rule.packageId }}</div>
          </div>
          <div class="lre-field span2">
            <span>适用产品 <b>*</b></span>
            <div class="lre-products">
              <label v-for="product in productOptions" :key="product.code" class="lre-product" :title="product.name + '（' + product.code + '）'">
                <input v-model="form.products" type="checkbox" :value="product.code" />
                <span>{{ product.name }}</span><i class="mono">{{ product.code }}</i>
              </label>
            </div>
            <p class="lre-hint">条件字段只列出所选产品的共同字段，避免保存时才发现产品缺失。</p>
          </div>
          <label class="lre-field">
            <span>监管依据 <b>*</b></span>
            <input v-model="form.basis" maxlength="120" />
          </label>
          <label class="lre-field span2">
            <span>补充说明</span>
            <textarea v-model="form.description" rows="2" maxlength="500" placeholder="不超过 500 字"></textarea>
          </label>
        </div>
        <ul v-if="basicErrors.length" class="lre-err-list">
          <li v-for="(item, index) in basicErrors" :key="index">{{ item }}</li>
        </ul>
      </section>

      <section class="lre-sec">
        <div class="lre-sec-head">
          <h4>2. 条件</h4>
          <span>条件组与条件行最多 3 层；字段、参数、名单、字典四类来源</span>
          <span class="spacer"></span>
          <span v-if="!readOnly && rule.conditionMode === 'STRUCTURED'" class="tag" :class="depthUsed > 3 ? 'red' : 'muted'">已用 {{ depthUsed }} / 3 层</span>
        </div>
        <template v-if="readOnly">
          <div class="lre-code-head">
            <span class="tag muted">{{ rule.conditionMode === "TEXT_FALLBACK" ? "存量文本" : "结构化条件" }}</span>
            <span class="lre-code-note">只读展示服务端保存的条件</span>
          </div>
          <pre class="lre-code">{{ rule.conditionText || "—" }}</pre>
        </template>
        <template v-else>
          <p v-if="!form.products.length" class="notice warn lre-notice">请先选择适用产品，条件字段才能按产品交集列出。</p>
          <LiquidityConditionGroup
            :model-value="form.condition"
            :fields="builderFields"
            :params="(options && options.params) || []"
            :lists="(options && options.lists) || []"
            :dictionaries="(options && options.dictionaries) || []"
            :version="version"
            :depth="1"
            :readonly="readOnly"
            @update:model-value="onConditionUpdate"
          />
          <p class="lre-hint">「字典 / 名单」只保存受控引用和快照，不允许自由输入码值；空值判断不携带比较值。</p>
        </template>
        <ul v-if="conditionErrors.length" class="lre-err-list">
          <li v-for="(item, index) in conditionErrors" :key="index">{{ item }}</li>
        </ul>
      </section>

      <section class="lre-sec">
        <div class="lre-sec-head">
          <h4>3. 结果</h4>
          <span>{{ isRouting ? "路由类：等级或类别 + 结果键" : "资格类：状态、处置动作与原因码" }}</span>
        </div>
        <template v-if="readOnly">
          <dl class="lre-kv">
            <template v-if="isRouting">
              <div v-if="rule.result && rule.result.level"><dt>等级</dt><dd>{{ rule.result.level }}</dd></div>
              <div v-if="rule.result && rule.result.category"><dt>类别</dt><dd>{{ rule.result.category }}</dd></div>
              <div><dt>结果键</dt><dd class="mono">{{ (rule.result && rule.result.resultKey) || "—" }}</dd></div>
            </template>
            <template v-else-if="rule.result">
              <div><dt>资格状态</dt><dd>{{ rule.result.status || "—" }}</dd></div>
              <div><dt>处置动作</dt><dd>{{ rule.result.disposition || "—" }}</dd></div>
              <div><dt>原因码</dt><dd class="mono">{{ rule.result.reasonCode || "—" }}</dd></div>
              <div class="wide"><dt>原因说明</dt><dd>{{ rule.result.reason || "—" }}</dd></div>
            </template>
            <div class="wide"><dt>服务端结果文本</dt><dd class="mono lre-wrap">{{ rule.resultText || "—" }}</dd></div>
          </dl>
        </template>
        <div v-else-if="isRouting && options" class="lre-grid">
          <div class="lre-field span2">
            <span>路由方式 <b>*</b></span>
            <div class="lre-segment">
              <button type="button" :class="{ on: routeBy === 'level' }" @click="setRouteBy('level')">按 HQLA 等级</button>
              <button type="button" :class="{ on: routeBy === 'category' }" @click="setRouteBy('category')">按现金流出类别</button>
            </div>
          </div>
          <label v-if="routeBy === 'level'" class="lre-field">
            <span>等级 <b>*</b></span>
            <select v-model="form.result.level">
              <option value="">请选择等级</option>
              <option v-for="code in options.result.levels" :key="code" :value="code">{{ code }}</option>
            </select>
          </label>
          <label v-else class="lre-field">
            <span>类别 <b>*</b></span>
            <select v-model="form.result.category">
              <option value="">请选择类别</option>
              <option v-for="code in options.result.categories" :key="code" :value="code">{{ code }}</option>
            </select>
          </label>
          <label class="lre-field">
            <span>结果键 <b>*</b></span>
            <select v-model="form.result.resultKey">
              <option value="">请选择结果键</option>
              <option v-for="code in options.result.resultKeys" :key="code" :value="code">{{ code }}</option>
            </select>
          </label>
          <p class="lre-hint span2">等级和类别只能二选一；保存时由服务端按字典再次校验。</p>
        </div>
        <div v-else-if="options" class="lre-grid">
          <label class="lre-field">
            <span>资格状态 <b>*</b></span>
            <select v-model="form.result.status">
              <option value="">请选择状态</option>
              <option v-for="code in options.result.statuses" :key="code" :value="code">{{ code }}</option>
            </select>
          </label>
          <label class="lre-field">
            <span>处置动作 <b>*</b></span>
            <select v-model="form.result.disposition">
              <option value="">请选择动作</option>
              <option v-for="code in options.result.dispositions" :key="code" :value="code">{{ code }}</option>
            </select>
          </label>
          <label class="lre-field span2">
            <span>原因码 <b>*</b></span>
            <select v-model="form.result.reasonCode">
              <option value="">请选择原因码</option>
              <option v-for="code in options.result.reasonCodes" :key="code" :value="code">{{ code }}</option>
            </select>
          </label>
          <label class="lre-field span2">
            <span>原因说明（可选，≤200 字）</span>
            <input v-model="form.result.reason" maxlength="200" placeholder="仅补充说明，原因码必须来自受控字典" />
          </label>
          <p class="lre-hint span2">资格状态、处置动作和原因码只能从受控字典选择，不能自由输入。</p>
        </div>
        <ul v-if="resultErrors.length" class="lre-err-list">
          <li v-for="(item, index) in resultErrors" :key="index">{{ item }}</li>
        </ul>
      </section>

      <section class="lre-sec">
        <div class="lre-sec-head">
          <h4>4. 字段影响面</h4>
          <span>只读统计，不执行计算</span>
        </div>
        <template v-if="readiness">
          <div class="lre-impact-head">
            <span><b>{{ readiness.recordsInScope }}</b> 条记录</span>
            <span><b>{{ readiness.fieldEvaluations }}</b> 次字段判断</span>
            <span class="tag muted" v-for="chip in stateChips" :key="chip.key">{{ chip.label }} {{ chip.value }}</span>
          </div>
          <div class="lre-impact-table">
            <table class="tbl">
              <thead><tr><th>字段</th><th class="num">记录</th><th class="num">未映射</th><th class="num">空值</th><th class="num">有值</th></tr></thead>
              <tbody>
                <tr v-for="row in fieldRows" :key="row.code">
                  <td :title="fieldTitle(row.code)"><span class="lre-ellipsis">{{ row.name }}</span> <span v-if="row.name !== row.code" class="mono lre-muted">{{ row.code }}</span></td>
                  <td class="num">{{ row.records }}</td>
                  <td class="num">{{ row.unmapped }}</td>
                  <td class="num">{{ row.empty }}</td>
                  <td class="num">{{ row.hasValue }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="emptySemantics" class="lre-hint">空值口径：{{ emptySemantics.definition }}；0、false、"0"、"false" 都算有值。</p>
        </template>
        <p v-else class="lre-hint">当前规则没有可判断的结构化字段，或所选产品没有记录，暂无影响面统计。</p>
      </section>
      </template>

      <LiquidityRuleTrialPanel
        v-else-if="activeTab === 'trial'"
        :key="rule.ruleId + '-trial'"
        :rule-id="rule.ruleId"
        :jurisdiction="jurisdiction"
        :version="version"
        :fields="allFields"
      />
      <LiquidityRuleHistoryPanel
        v-else
        :key="rule.ruleId + '-history-' + rule.revision"
        :rule-id="rule.ruleId"
        :jurisdiction="jurisdiction"
        :version="version"
        :current-revision="rule.revision"
        :can-rollback="canRollback"
        @rolled-back="onRolledBack"
        @loaded="revisionCount = $event"
      />
    </template>

    <template #footer>
      <button type="button" class="btn sm" @click="requestClose">关闭</button>
      <template v-if="detail && !readOnly && activeTab === 'edit'">
        <button v-if="!creating" type="button" class="btn sm" :disabled="busy" @click="runValidate">{{ busy ? "处理中…" : "校验" }}</button>
        <button type="button" class="btn sm primary" :disabled="busy || !dirty" @click="save">{{ creating ? "保存新建" : "保存" }}</button>
      </template>
    </template>
  </Drawer>
</template>

<style scoped>
.lre-loading { padding: 28px; text-align: center; color: #6b7a88; font-size: 13px; }
.lre-tabs { display: flex; align-items: center; gap: 2px; margin: 2px 0 10px; border-bottom: 1px solid #e1e8ee; }
.lre-tabs button { border: 0; background: none; color: #64748b; font-size: 12px; padding: 7px 10px 8px; cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; white-space: nowrap; }
.lre-tabs button:hover { color: #16222c; }
.lre-tabs button.on { color: #134e3a; font-weight: 700; border-bottom-color: #15803d; }
.lre-head { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 10px; min-width: 0; }
.lre-head-main { display: flex; align-items: baseline; gap: 8px; min-width: 0; flex: 1; }
.lre-rule-id { flex: 0 0 auto; color: #31566d; font-weight: 700; font-size: 12px; }
.lre-rule-name { font-size: 16px; color: #16222c; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lre-tags { display: flex; gap: 5px; flex-wrap: wrap; justify-content: flex-end; flex: 0 0 auto; }
.lre-notice { margin-bottom: 8px; padding: 8px 11px; font-size: 12px; line-height: 1.5; }
.lre-check { display: flex; align-items: baseline; gap: 8px; border-radius: 8px; padding: 8px 11px; font-size: 12px; margin-bottom: 8px; }
.lre-check.ok { background: #ecfdf5; border: 1px solid #b7e4ce; color: #166534; }
.lre-check.bad { background: #fff1f0; border: 1px solid #f1c7c3; color: #9f231b; }
.lre-check span { color: #52616e; }
.lre-error-summary { border: 1px solid #f1c7c3; background: #fff8f7; border-radius: 8px; padding: 8px 11px 8px 26px; margin-bottom: 10px; }
.lre-error-summary ul { margin: 0; padding: 0; list-style: disc; }
.lre-error-summary li { font-size: 12px; line-height: 1.55; color: #8a1d17; }
.lre-warn-line { margin: 6px 0 0; font-size: 11px; color: #8a6a1d; }
.lre-sec { background: #fff; border: 1px solid #e1e8ee; border-radius: 10px; padding: 11px 13px; margin-bottom: 10px; min-width: 0; }
.lre-sec-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; margin-bottom: 9px; min-width: 0; }
.lre-sec-head h4 { margin: 0; font-size: 13px; color: #16222c; white-space: nowrap; }
.lre-sec-head > span { font-size: 10.5px; color: #748391; line-height: 1.45; }
.lre-sec-head .spacer { flex: 1; }
.lre-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; }
.lre-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.lre-field.span2, .lre-hint.span2, .lre-grid > .span2 { grid-column: span 2; }
.lre-field > span { font-size: 10.5px; font-weight: 700; color: #5c6b78; letter-spacing: .01em; }
.lre-field > span b { color: #b4334a; font-weight: 700; }
.drawer .lre-field input:not([type="checkbox"]):not([type="radio"]), .drawer .lre-field select, .drawer .lre-field textarea {
  width: 100%; min-width: 0; box-sizing: border-box; border: 1px solid #d8e0e8; border-radius: 6px;
  background: #fff; font-size: 12px; height: 32px; padding: 0 8px; line-height: normal; color: #1e2c38;
}
.drawer .lre-field select { padding-right: 24px; }
.drawer .lre-field input[type="number"] { padding-right: 8px; }
.drawer .lre-field textarea { height: auto; min-height: 48px; padding: 6px 8px; line-height: 1.45; resize: vertical; }
.lre-field input:focus, .lre-field select:focus, .lre-field textarea:focus { outline: none; border-color: #7ea99a; box-shadow: 0 0 0 2px rgba(26, 95, 74, .1); }
.lre-static { min-height: 32px; display: flex; align-items: center; padding: 0 8px; border: 1px solid #e8edf2; border-radius: 6px; background: #f7f9fb; color: #52616e; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lre-hint { margin: 4px 0 0; font-size: 10.5px; color: #748391; line-height: 1.5; }
.lre-products { display: flex; flex-wrap: wrap; gap: 4px; max-height: 142px; overflow-y: auto; padding: 2px 0 4px; }
.lre-product { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; border: 1px solid #dfe6ed; border-radius: 999px; padding: 2px 7px 2px 5px; background: #fbfcfd; font-size: 11px; cursor: pointer; min-width: 0; }
.lre-product input { width: 12px; height: 12px; margin: 0; flex: 0 0 auto; }
.lre-product span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 150px; }
.lre-product i { font-style: normal; color: #8794a1; font-size: 9.5px; white-space: nowrap; }
.lre-kv { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 14px; margin: 0; }
.lre-kv > div { display: grid; grid-template-columns: 74px minmax(0, 1fr); gap: 6px; min-width: 0; font-size: 11.5px; line-height: 1.5; }
.lre-kv > div.wide { grid-column: span 2; }
.lre-kv dt { color: #748391; }
.lre-kv dd { margin: 0; color: #23313d; min-width: 0; overflow-wrap: anywhere; }
.lre-code-head { display: flex; align-items: center; gap: 8px; margin-bottom: 5px; }
.lre-code-note { font-size: 10.5px; color: #748391; }
.lre-code { margin: 0; padding: 9px 10px; border-radius: 7px; background: #f6f8fa; border: 1px solid #e3e9ef; color: #23313d; font-family: var(--mono); font-size: 11px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.lre-segment { display: inline-flex; border: 1px solid #d8e0e8; border-radius: 6px; overflow: hidden; width: fit-content; }
.lre-segment button { border: 0; background: #fff; color: #52616e; font-size: 11px; height: 30px; padding: 0 10px; line-height: normal; cursor: pointer; }
.lre-segment button + button { border-left: 1px solid #d8e0e8; }
.lre-segment button.on { background: #e8f3ee; color: #134e3a; font-weight: 700; }
.lre-impact-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11px; color: #52616e; margin-bottom: 6px; }
.lre-impact-head b { color: #16222c; font-size: 13px; }
.lre-impact-table { overflow-x: auto; }
.lre-impact-table .tbl { width: 100%; table-layout: fixed; font-size: 11px; }
.lre-impact-table .tbl th, .lre-impact-table .tbl td { padding: 5px 6px; }
.lre-impact-table .tbl th:first-child, .lre-impact-table .tbl td:first-child { width: 44%; }
.lre-ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: inline-block; max-width: 55%; vertical-align: bottom; }
.lre-muted { color: #8794a1; font-size: 9.5px; }
.lre-err-list { margin: 7px 0 0; padding: 0 0 0 18px; }
.lre-err-list li { font-size: 11px; line-height: 1.5; color: #9f231b; }
.lre-wrap { overflow-wrap: anywhere; }
@media (max-width: 720px) {
  .lre-grid, .lre-kv { grid-template-columns: 1fr; }
  .lre-field.span2, .lre-hint.span2, .lre-grid > .span2, .lre-kv > div.wide { grid-column: span 1; }
  .lre-head { flex-direction: column; }
  .lre-tags { justify-content: flex-start; }
}
</style>
