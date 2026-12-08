<script setup>
import { computed } from "vue";
import LiquidityMultiSelect from "@/components/LiquidityMultiSelect.vue";

const props = defineProps({
  modelValue: { type: Object, default: null },
  fields: { type: Array, default: () => [] },
  params: { type: Array, default: () => [] },
  lists: { type: Array, default: () => [] },
  dictionaries: { type: Array, default: () => [] },
  depth: { type: Number, default: 1 },
  version: { type: String, default: "" },
  readonly: { type: Boolean, default: false }
});
const emit = defineEmits(["update:modelValue"]);

const OP_LABELS = {
  eq: "等于", neq: "不等于", gt: "大于", gte: "大于等于",
  lt: "小于", lte: "小于等于", in: "属于", not_in: "不属于",
  in_list: "属于名单", contains: "包含", not_contains: "不包含",
  is_null: "为空", is_not_null: "不为空"
};
const NUMBER_OPS = ["eq", "neq", "gt", "gte", "lt", "lte", "is_null", "is_not_null"];
const DATE_OPS = ["eq", "neq", "gt", "gte", "lt", "lte", "is_null", "is_not_null"];
const BOOLEAN_OPS = ["eq", "is_null", "is_not_null"];
const STRING_OPS = ["eq", "neq", "contains", "not_contains", "is_null", "is_not_null"];

const group = computed(() => (props.modelValue && typeof props.modelValue === "object"
  ? props.modelValue
  : { type: "group", op: "and", children: [] }));
const children = computed(() => (Array.isArray(group.value.children) ? group.value.children : []));
const fieldMap = computed(() => new Map(props.fields.map((field) => [field.code, field])));
const dictionaryMap = computed(() => new Map(props.dictionaries.map((dict) => [dict.code, dict])));
const paramMap = computed(() => new Map(props.params.map((param) => [param.id, param])));
const listFields = computed(() => props.fields.filter((field) => String(field.dataType || "").toUpperCase() === "STRING"));
const dictFields = computed(() => props.fields.filter((field) => field.dictionary));

function clone(value) { return JSON.parse(JSON.stringify(value == null ? null : value)); }
function opLabel(op) { return OP_LABELS[op] || op || "—"; }
function isBoolean(field) { return String((field && field.dataType) || "").toUpperCase() === "BOOLEAN"; }
function isDate(field) { return String((field && field.dataType) || "").toUpperCase() === "DATE"; }
function isNumeric(field) {
  const type = String((field && field.dataType) || "").toUpperCase();
  return ["INTEGER", "DECIMAL", "NUMBER", "PERCENT"].includes(type) || (type === "CURRENCY" && !(field && field.dictionary));
}
function opsForField(field) {
  if (!field) return STRING_OPS;
  if (isBoolean(field)) return BOOLEAN_OPS;
  if (isNumeric(field)) return NUMBER_OPS;
  if (isDate(field)) return DATE_OPS;
  return STRING_OPS;
}
function sourceOf(node) {
  if (!node) return "FIELD";
  if (node.paramId) return "PARAM";
  if (node.operator === "in_list") return "LIST";
  if (node.dictCode) return "DICT";
  const field = fieldMap.value.get(node.field);
  if (field && field.dictionary && ["in", "not_in"].includes(node.operator)) return "DICT";
  return "FIELD";
}
function fieldOf(node) { return fieldMap.value.get(node && node.field) || null; }
function dictOf(node) {
  const field = fieldOf(node);
  return dictionaryMap.value.get((node && node.dictCode) || (field && field.dictionary) || "") || null;
}
function dictionaryItems(field) {
  const dict = dictionaryMap.value.get((field && field.dictionary) || "");
  return dict ? (dict.items || []).filter((item) => item.status === "ACTIVE") : [];
}
function fieldTitle(code) {
  const field = fieldMap.value.get(code);
  return field ? field.name + "（" + field.code + "）" : code || "";
}
function listTitle(id) {
  const list = props.lists.find((entry) => entry.id === id);
  return list ? list.title + "（" + list.version + "）" : id || "";
}
function dictBinding(code) {
  const dict = dictionaryMap.value.get(code || "");
  if (!dict) return { dictCode: code || "" };
  const items = (dict.items || []).filter((item) => item.status === "ACTIVE").map((item) => ({ code: item.code, name: item.name }));
  return { dictCode: dict.code, dictItems: items, dictItemCount: items.length, dictVersion: props.version };
}
function listBinding(id) {
  const list = props.lists.find((entry) => entry.id === id);
  if (!list) return { listId: id || "" };
  return {
    listId: list.id,
    listItems: list.items || [],
    listVersion: list.version || "",
    listItemCount: (list.items || []).length
  };
}
function defaultValue(field, op) {
  if (op === "is_null" || op === "is_not_null" || op === "in_list") return undefined;
  if (op === "in" || op === "not_in") return [];
  if (isBoolean(field)) return true;
  if (isNumeric(field)) return "";
  return "";
}
function firstValue(field, op) {
  const value = defaultValue(field, op);
  return value === undefined ? undefined : value;
}
function newCondition(source) {
  if (source === "PARAM") {
    const param = props.params[0];
    return param ? { type: "condition", paramId: param.id, operator: "eq", value: param.value } : null;
  }
  if (source === "LIST") {
    const field = listFields.value[0];
    const list = props.lists[0];
    return field && list ? { type: "condition", field: field.code, operator: "in_list", ...listBinding(list.id) } : null;
  }
  if (source === "DICT") {
    const field = dictFields.value[0];
    return field ? { type: "condition", field: field.code, operator: "in", value: [], ...dictBinding(field.dictionary) } : null;
  }
  const field = props.fields[0];
  if (!field) return null;
  const op = opsForField(field)[0];
  return { type: "condition", field: field.code, operator: op, value: firstValue(field, op) };
}
function commit(next) {
  emit("update:modelValue", clone(next));
}
function setGroupOp(value) {
  commit({ ...clone(group.value), op: value });
}
function replaceChild(index, node) {
  const next = clone(group.value);
  next.children[index] = node;
  commit(next);
}
function removeChild(index) {
  const next = clone(group.value);
  next.children.splice(index, 1);
  commit(next);
}
function addCondition() {
  const node = newCondition("FIELD");
  if (!node) return;
  const next = clone(group.value);
  next.children = next.children || [];
  next.children.push(node);
  commit(next);
}
function addGroup() {
  if (props.depth >= 3) return;
  const node = newCondition("FIELD");
  const next = clone(group.value);
  next.children = next.children || [];
  next.children.push({ type: "group", op: "and", children: node ? [node] : [] });
  commit(next);
}
function setSource(index, source) {
  const node = newCondition(source);
  if (node) replaceChild(index, node);
}
function setField(index, code) {
  const current = children.value[index] || {};
  const field = fieldMap.value.get(code);
  if (!field) return;
  const same = current.field === code;
  const source = sourceOf(current);
  if (source === "LIST") {
    const next = same ? { ...current } : { type: "condition", field: code };
    next.operator = "in_list";
    delete next.value;
    if (!next.listId) Object.assign(next, listBinding(props.lists[0] && props.lists[0].id));
    replaceChild(index, next);
    return;
  }
  if (source === "DICT") {
    const operator = ["in", "not_in"].includes(current.operator) ? current.operator : "in";
    const next = same ? { ...current } : { type: "condition", field: code };
    next.operator = operator;
    next.value = operator === "in" || operator === "not_in" ? (same && Array.isArray(current.value) ? current.value : []) : (same ? current.value || "" : "");
    if (!same || !next.dictCode) Object.assign(next, dictBinding(field.dictionary));
    replaceChild(index, next);
    return;
  }
  const allowed = opsForField(field);
  const operator = same && allowed.includes(current.operator) ? current.operator : allowed[0];
  const next = same ? { ...current } : { type: "condition", field: code, operator, value: firstValue(field, operator) };
  next.operator = operator;
  if (operator === "is_null" || operator === "is_not_null") delete next.value;
  else if (next.value === undefined) next.value = firstValue(field, operator);
  replaceChild(index, next);
}
function setParam(index, id) {
  const param = paramMap.value.get(id);
  if (!param) return;
  replaceChild(index, { type: "condition", paramId: id, operator: "eq", value: param.value });
}
function setOperator(index, operator) {
  const current = children.value[index] || {};
  const field = fieldOf(current);
  const next = { ...current, operator };
  if (operator === "is_null" || operator === "is_not_null") {
    delete next.value;
  } else if (operator === "in" || operator === "not_in") {
    next.value = Array.isArray(next.value) ? next.value : [];
    if (field && field.dictionary && !next.dictCode) Object.assign(next, dictBinding(field.dictionary));
  } else if (operator === "in_list") {
    delete next.value;
    if (!next.listId) Object.assign(next, listBinding(props.lists[0] && props.lists[0].id));
  } else {
    if (Array.isArray(next.value)) next.value = next.value[0] || "";
  }
  replaceChild(index, next);
}
function setValue(index, value) {
  replaceChild(index, { ...clone(children.value[index]), value });
}
function setMulti(index, values) {
  setValue(index, Array.isArray(values) ? values : []);
}
function setList(index, listId) {
  const next = { ...clone(children.value[index]) };
  delete next.listHash;
  replaceChild(index, { ...next, ...listBinding(listId) });
}
</script>

<template>
  <div class="lcg" :class="{ nested: depth > 1 }">
    <div class="lcg-head">
      <span class="lcg-title">{{ depth === 1 ? "条件组" : "子条件组" }} · 第 {{ depth }} 层</span>
      <select :value="group.op || 'and'" class="lcg-op" :disabled="readonly" @change="setGroupOp($event.target.value)">
        <option value="and">全部满足（AND）</option>
        <option value="or">任一满足（OR）</option>
      </select>
      <span class="lcg-hint">时命中</span>
      <span class="lcg-spacer"></span>
      <button type="button" class="btn xs" :disabled="readonly" @click="addCondition">＋ 条件</button>
      <button v-if="depth < 3" type="button" class="btn xs" :disabled="readonly" @click="addGroup">＋ 条件组</button>
      <span v-if="depth >= 3" class="lcg-limit">已到 3 层上限</span>
    </div>

    <div v-if="!children.length" class="lcg-empty">还没有条件行。点「＋ 条件」开始。</div>
    <div v-for="(child, index) in children" :key="index" class="lcg-child">
      <LiquidityConditionGroup
        v-if="child && (child.type === 'group' || Array.isArray(child.children))"
        :model-value="child"
        :fields="fields"
        :params="params"
        :lists="lists"
        :dictionaries="dictionaries"
        :depth="depth + 1"
        :version="version"
        :readonly="readonly"
        @update:model-value="replaceChild(index, $event)"
      />
      <div v-else class="lc-row">
        <select class="lc-source" :value="sourceOf(child)" :disabled="readonly" @change="setSource(index, $event.target.value)">
          <option value="FIELD">字段</option>
          <option value="PARAM">参数</option>
          <option value="LIST">名单</option>
          <option value="DICT">字典</option>
        </select>

        <template v-if="sourceOf(child) === 'PARAM'">
          <select class="lc-field" :value="child.paramId" :title="fieldTitle(child.paramId)" :disabled="readonly" @change="setParam(index, $event.target.value)">
            <option v-for="param in params" :key="param.id" :value="param.id">{{ param.name }}（{{ param.id }}）</option>
          </select>
          <select class="lc-operator" :value="child.operator" :disabled="readonly" @change="setOperator(index, $event.target.value)">
            <option v-for="op in NUMBER_OPS" :key="op" :value="op">{{ opLabel(op) }}</option>
          </select>
          <input v-if="!['is_null', 'is_not_null'].includes(child.operator)" class="lc-value" type="number" :value="child.value" :disabled="readonly" @input="setValue(index, $event.target.value)" />
          <span v-else class="lc-fixed">按参数值判断</span>
        </template>

        <template v-else-if="sourceOf(child) === 'LIST'">
          <select class="lc-field" :value="child.field" :title="fieldTitle(child.field)" :disabled="readonly" @change="setField(index, $event.target.value)">
            <option v-for="field in listFields" :key="field.code" :value="field.code">{{ field.name }}</option>
          </select>
          <span class="lc-fixed">属于名单</span>
          <select class="lc-value" :value="child.listId" :title="listTitle(child.listId)" :disabled="readonly" @change="setList(index, $event.target.value)">
            <option v-for="list in lists" :key="list.id" :value="list.id">{{ list.title }}</option>
          </select>
        </template>

        <template v-else-if="sourceOf(child) === 'DICT'">
          <select class="lc-field" :value="child.field" :title="fieldTitle(child.field)" :disabled="readonly" @change="setField(index, $event.target.value)">
            <option v-for="field in dictFields" :key="field.code" :value="field.code">{{ field.name }}</option>
          </select>
          <select class="lc-operator" :value="child.operator" :disabled="readonly" @change="setOperator(index, $event.target.value)">
            <option v-for="op in ['eq', 'neq', 'in', 'not_in', 'is_null', 'is_not_null']" :key="op" :value="op">{{ opLabel(op) }}</option>
          </select>
          <template v-if="!['is_null', 'is_not_null'].includes(child.operator)">
            <LiquidityMultiSelect
              v-if="['in', 'not_in'].includes(child.operator)"
              :model-value="Array.isArray(child.value) ? child.value : []"
              :items="dictionaryItems(fieldOf(child))"
              :disabled="readonly"
              @update:model-value="setMulti(index, $event)"
            />
            <select v-else class="lc-value" :title="child.value" :value="child.value" :disabled="readonly" @change="setValue(index, $event.target.value)">
              <option value="">请选择码值</option>
              <option v-for="item in dictionaryItems(fieldOf(child))" :key="item.code" :value="item.code">{{ item.name }}（{{ item.code }}）</option>
            </select>
          </template>
          <span v-else class="lc-fixed">不选择码值</span>
        </template>

        <template v-else>
          <select class="lc-field" :value="child.field" :title="fieldTitle(child.field)" :disabled="readonly" @change="setField(index, $event.target.value)">
            <option v-for="field in fields" :key="field.code" :value="field.code">{{ field.name }}</option>
          </select>
          <select class="lc-operator" :value="child.operator" :disabled="readonly" @change="setOperator(index, $event.target.value)">
            <option v-for="op in opsForField(fieldOf(child))" :key="op" :value="op">{{ opLabel(op) }}</option>
          </select>
          <template v-if="!['is_null', 'is_not_null'].includes(child.operator)">
            <select v-if="isBoolean(fieldOf(child))" class="lc-value" :value="String(child.value)" :disabled="readonly" @change="setValue(index, $event.target.value === 'true')">
              <option value="true">是</option>
              <option value="false">否</option>
            </select>
            <LiquidityMultiSelect
              v-else-if="dictionaryItems(fieldOf(child)).length && ['in', 'not_in'].includes(child.operator)"
              :model-value="Array.isArray(child.value) ? child.value : []"
              :items="dictionaryItems(fieldOf(child))"
              :disabled="readonly"
              @update:model-value="setMulti(index, $event)"
            />
            <select
              v-else-if="dictionaryItems(fieldOf(child)).length"
              class="lc-value"
              :value="child.value"
              :disabled="readonly"
              @change="setValue(index, $event.target.value)"
            >
              <option value="">请选择码值</option>
              <option v-for="item in dictionaryItems(fieldOf(child))" :key="item.code" :value="item.code">{{ item.name }}（{{ item.code }}）</option>
            </select>
            <input
              v-else
              class="lc-value"
              :type="isDate(fieldOf(child)) ? 'date' : isNumeric(fieldOf(child)) ? 'number' : 'text'"
              :value="child.value"
              :disabled="readonly"
              @input="setValue(index, $event.target.value)"
            />
          </template>
          <span v-else class="lc-fixed">不需要比较值</span>
        </template>

        <button type="button" class="btn xs danger lc-del" :disabled="readonly" @click="removeChild(index)">删除</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lcg { min-width: 0; }
.lcg.nested { border-left: 2px solid #d9e1e8; margin-left: 10px; padding-left: 10px; }
.lcg-head { display: flex; align-items: center; gap: 7px; min-width: 0; margin-bottom: 8px; flex-wrap: wrap; }
.lcg-title { font-size: 12px; font-weight: 700; color: #23313d; white-space: nowrap; }
.lcg-op { width: auto; min-width: 156px; height: 30px; padding: 0 26px 0 8px; font-size: 12px; line-height: normal; box-sizing: border-box; }
.lcg-hint, .lcg-limit { font-size: 11px; color: #6b7a88; white-space: nowrap; }
.lcg-spacer { flex: 1; }
.lcg-empty { border: 1px dashed #cbd5df; border-radius: 8px; padding: 14px; color: #748391; font-size: 12px; }
.lcg-child { margin-top: 7px; min-width: 0; }
.lc-row { display: grid; grid-template-columns: 78px minmax(130px, 1.15fr) 104px minmax(120px, 1.45fr) 34px; gap: 6px; align-items: center; min-width: 0; padding: 6px; border: 1px solid #e0e6ec; border-radius: 8px; background: #fff; }
.lc-row select, .lc-row input { width: 100%; min-width: 0; height: 30px; padding: 0 8px; font-size: 12px; line-height: normal; box-sizing: border-box; }
.lc-row select { padding-right: 24px; }
.lc-row input[type="number"] { padding-right: 8px; }
.lc-row select[multiple] { height: 52px; }
.lc-source { color: #31566d; font-weight: 600; }
.lc-fixed { font-size: 11px; color: #6b7a88; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lc-del { width: 34px; padding: 0; }
@media (max-width: 760px) {
  .lc-row { grid-template-columns: 72px minmax(0, 1fr) 92px; }
  .lc-value, .lc-del { grid-column: span 3; }
}
</style>
