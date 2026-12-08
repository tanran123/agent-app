<script setup>
import { computed, ref, watch } from "vue";
import Drawer from "@/components/Drawer.vue";

const props = defineProps({
  open: { type: Boolean, default: false },
  standard: { type: Object, default: null },
  dictionaries: { type: Array, default: () => [] },
  readOnly: { type: Boolean, default: false },
  locked: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
  error: { type: String, default: "" }
});
const emit = defineEmits(["close", "save", "remove"]);

const DATA_TYPES = ["STRING", "INTEGER", "DECIMAL", "DATE", "BOOLEAN", "CURRENCY", "PERCENT"];
const VALUE_TYPES = [
  { value: "FREE_TEXT", label: "自由文本" },
  { value: "CODE_DICT", label: "码值字典" },
  { value: "NUM_RANGE", label: "数值范围" },
  { value: "BOOLEAN", label: "布尔" },
  { value: "DATE_RANGE", label: "日期范围" }
];
const MISSING_POLICIES = [
  { value: "fail", label: "缺失即失败" },
  { value: "manual_review", label: "转人工复核" },
  { value: "not_applicable", label: "视为不适用" },
  { value: "default", label: "使用默认值" }
];

const form = ref(blank());
const errors = ref([]);
const codeTouched = ref(false);

function blank() {
  return {
    standardCode: "",
    originalCode: "",
    name: "",
    label: "",
    labelEn: "",
    dataType: "STRING",
    valueType: "FREE_TEXT",
    dictionary: "",
    optionsText: "",
    unit: "",
    precision: null,
    nullable: null,
    missingPolicy: "manual_review",
    description: "",
    aliasesText: "",
    status: "ACTIVE"
  };
}

function reset() {
  const source = props.standard || null;
  if (!source) {
    form.value = blank();
    codeTouched.value = false;
    errors.value = [];
    return;
  }
  form.value = {
    standardCode: source.standardCode || "",
    originalCode: source.standardCode || "",
    name: source.name || "",
    label: source.label || "",
    labelEn: source.labelEn || "",
    dataType: DATA_TYPES.includes(source.dataType) ? source.dataType : "STRING",
    valueType: VALUE_TYPES.some((item) => item.value === source.valueType) ? source.valueType : "FREE_TEXT",
    dictionary: source.dictionary || "",
    optionsText: (source.options || []).map((item) => item.code + (item.label ? "=" + item.label : "")).join("\n"),
    unit: source.unit || "",
    precision: source.precision == null ? null : source.precision,
    nullable: source.nullable == null ? null : !!source.nullable,
    missingPolicy: MISSING_POLICIES.some((item) => item.value === source.missingPolicy) ? source.missingPolicy : "manual_review",
    description: source.description || "",
    aliasesText: (source.aliases || []).join(", "),
    status: source.status || "ACTIVE"
  };
  codeTouched.value = true;
  errors.value = [];
}

watch(() => props.open, (open) => { if (open) reset(); });
watch(() => props.standard, () => { if (props.open) reset(); });

const isNew = computed(() => !props.standard);
const title = computed(() => (
  props.readOnly ? "数据标准详情" : isNew.value ? "新增数据标准" : "编辑数据标准"
));
const publicDictionaries = computed(() => (props.dictionaries || []).filter((item) => (
  item.type === "PUBLIC"
  && item.status !== "DISABLED"
  && (item.items || []).some((entry) => entry.status !== "DISABLED")
)));
const currentDictionary = computed(() => publicDictionaries.value.find((item) => item.code === form.value.dictionary) || null);
const usage = computed(() => (props.standard && props.standard.usage) || { fields: 0, products: 0 });
const fieldsLocked = computed(() => props.locked && !isNew.value);

function valueTypeLabel(value) {
  const hit = VALUE_TYPES.find((item) => item.value === value);
  return hit ? hit.label : value || "—";
}
function missingPolicyLabel(value) {
  const hit = MISSING_POLICIES.find((item) => item.value === value);
  return hit ? hit.label : value || "—";
}
function dictionaryLabel(code) {
  const hit = (props.dictionaries || []).find((item) => item.code === code);
  return hit ? hit.name || code : code || "—";
}
function optionsText(options) {
  return (options || []).map((item) => item.code + (item.label ? "=" + item.label : "")).join("、") || "—";
}
function suggestCode() {
  if (props.readOnly || form.value.originalCode || codeTouched.value) return;
  const semantic = String(form.value.name || "").trim();
  if (!semantic) return;
  form.value.standardCode = "LQ_" + semantic
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase();
}
function onCodeInput() {
  codeTouched.value = true;
}
function onValueTypeChange() {
  if (form.value.valueType === "CODE_DICT") return;
  form.value.dictionary = "";
}
function onDictionaryChange() {
  if (form.value.dictionary) form.value.valueType = "CODE_DICT";
}
function parsedOptions() {
  return String(form.value.optionsText || "")
    .split(/[\n;；]+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const index = line.indexOf("=");
      if (index < 0) return { code: line, label: line };
      return { code: line.slice(0, index).trim(), label: line.slice(index + 1).trim() };
    })
    .filter((item) => item.code);
}
function parsedAliases() {
  return String(form.value.aliasesText || "")
    .split(/[,，;；\s]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}
function save() {
  const next = form.value;
  const list = [];
  const standardCode = String(next.standardCode || "").trim().toUpperCase();
  if (!standardCode) list.push("标准编码不能为空");
  else if (!/^LQ_[A-Z0-9_]+$/.test(standardCode)) list.push("标准编码必须以 LQ_ 开头，只能使用大写字母、数字和下划线");
  if (!String(next.label || "").trim()) list.push("标准中文名不能为空");
  if (!DATA_TYPES.includes(next.dataType)) list.push("数据类型不合法");
  if (!VALUE_TYPES.some((item) => item.value === next.valueType)) list.push("值域类型不合法");
  if (next.valueType === "CODE_DICT" && !next.dictionary) list.push("值域类型为码值字典时必须选择 PUBLIC 码值字典");
  if (next.dictionary && !currentDictionary.value) list.push("所选码值字典不存在、已停用或不是 PUBLIC 字典");
  if (next.precision !== null && next.precision !== "" && (!Number.isInteger(Number(next.precision)) || Number(next.precision) < 0)) {
    list.push("精度必须是非负整数");
  }
  const parsed = parsedOptions();
  const seen = new Set();
  parsed.forEach((item) => {
    if (seen.has(item.code)) list.push("枚举编码 " + item.code + " 重复");
    seen.add(item.code);
  });
  errors.value = list;
  if (list.length) return;
  emit("save", {
    standardCode,
    originalCode: next.originalCode || "",
    name: String(next.name || "").trim() || standardCode.replace(/^LQ_/, "").toLowerCase(),
    label: String(next.label || "").trim(),
    labelEn: String(next.labelEn || "").trim(),
    dataType: next.dataType,
    valueType: next.valueType,
    dictionary: next.dictionary || "",
    options: ["CODE_DICT", "BOOLEAN", "DATE_RANGE"].includes(next.valueType) ? [] : parsed,
    unit: String(next.unit || "").trim(),
    precision: next.precision === null || next.precision === "" ? null : Number(next.precision),
    nullable: next.nullable,
    missingPolicy: next.missingPolicy,
    description: String(next.description || "").trim(),
    aliases: parsedAliases(),
    status: next.status
  });
}
function remove() {
  if (!props.standard) return;
  emit("remove", props.standard);
}
</script>

<template>
  <Drawer :open="open" wide :title="title" @close="emit('close')">
    <p v-if="error" class="notice danger">{{ error }}</p>

    <template v-if="readOnly">
      <div class="panel">
        <div class="panel-head">
          <h3>{{ form.label || form.standardCode }}</h3>
          <span class="tag" :class="form.status === 'ACTIVE' ? 'green' : form.status === 'DISABLED' ? 'muted' : 'red'">{{ form.status === "ACTIVE" ? "启用" : form.status === "DISABLED" ? "停用" : "已失效" }}</span>
          <span class="spacer"></span>
          <span class="mono small">{{ form.standardCode }}</span>
        </div>
        <div class="panel-body">
          <div class="kv small">
            <div class="k">语义名称</div><div class="mono">{{ form.name || "—" }}</div>
            <div class="k">英文名</div><div>{{ form.labelEn || "—" }}</div>
            <div class="k">数据类型</div><div class="mono">{{ form.dataType }}</div>
            <div class="k">值域类型</div><div>{{ valueTypeLabel(form.valueType) }}（{{ form.valueType }}）</div>
            <div class="k">码值字典</div><div class="mono">{{ form.dictionary || "—" }}<span v-if="form.dictionary" class="dim"> · {{ dictionaryLabel(form.dictionary) }}</span></div>
            <div class="k">枚举值</div><div class="mono small">{{ optionsText(props.standard && props.standard.options) }}</div>
            <div class="k">单位 / 精度</div><div>{{ form.unit || "—" }} / {{ form.precision == null ? "—" : form.precision }}</div>
            <div class="k">允许空值</div><div>{{ form.nullable == null ? "未指定" : form.nullable ? "是" : "否" }}</div>
            <div class="k">缺失策略</div><div>{{ missingPolicyLabel(form.missingPolicy) }}（{{ form.missingPolicy }}）</div>
            <div class="k">被引用</div><div>{{ usage.fields }} 个字段 / {{ usage.products }} 个产品</div>
            <div class="k">说明</div><div>{{ form.description || "—" }}</div>
            <div class="k">别名</div><div>{{ form.aliasesText || "—" }}</div>
          </div>
        </div>
      </div>
    </template>

    <template v-else>
      <p v-if="errors.length" class="notice danger">{{ errors.join("；") }}</p>
      <p v-if="fieldsLocked" class="notice warn">
        该标准已被 {{ usage.fields }} 个字段引用；标准编码、数据类型、值域、字典和状态不可修改。
      </p>

      <div class="panel">
        <div class="panel-head"><h3>基本信息</h3><span class="sub">标准编码统一使用 LQ_ 前缀，创建后不可修改</span></div>
        <div class="panel-body">
          <div class="grid c2">
            <div class="field">
              <label>标准编码</label>
              <input
                v-model="form.standardCode"
                :disabled="fieldsLocked || !isNew"
                placeholder="如 LQ_BOOK_VALUE"
                @input="onCodeInput"
              />
            </div>
            <div class="field"><label>语义名称</label><input v-model="form.name" placeholder="如 book_value" @input="suggestCode" /></div>
            <div class="field"><label>中文名</label><input v-model="form.label" placeholder="如 账面价值" /></div>
            <div class="field"><label>英文名</label><input v-model="form.labelEn" placeholder="如 Book Value" /></div>
            <div class="field">
              <label>数据类型</label>
              <select v-model="form.dataType" :disabled="fieldsLocked">
                <option v-for="type in DATA_TYPES" :key="type" :value="type">{{ type }}</option>
              </select>
            </div>
            <div class="field">
              <label>值域类型</label>
              <select v-model="form.valueType" :disabled="fieldsLocked" @change="onValueTypeChange">
                <option v-for="type in VALUE_TYPES" :key="type.value" :value="type.value">{{ type.label }}（{{ type.value }}）</option>
              </select>
            </div>
            <div class="field">
              <label>码值字典</label>
              <select v-model="form.dictionary" :disabled="fieldsLocked || form.valueType !== 'CODE_DICT'" @change="onDictionaryChange">
                <option value="">无</option>
                <option v-for="dict in publicDictionaries" :key="dict.code" :value="dict.code">{{ dict.name }}（{{ dict.code }}）</option>
              </select>
              <p class="hint">只允许选择 PUBLIC 且有效的码值字典。</p>
            </div>
            <div class="field"><label>单位</label><input v-model="form.unit" placeholder="HKD / DAYS" /></div>
            <div class="field"><label>精度</label><input v-model.number="form.precision" type="number" min="0" placeholder="如 2" /></div>
            <div class="field">
              <label>允许空值</label>
              <select v-model="form.nullable">
                <option :value="null">未指定</option>
                <option :value="true">是</option>
                <option :value="false">否</option>
              </select>
            </div>
            <div class="field">
              <label>缺失策略</label>
              <select v-model="form.missingPolicy">
                <option v-for="item in MISSING_POLICIES" :key="item.value" :value="item.value">{{ item.label }}</option>
              </select>
            </div>
            <div class="field">
              <label>状态</label>
              <select v-model="form.status" :disabled="fieldsLocked">
                <option value="ACTIVE">启用</option>
                <option value="DISABLED">停用</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>值域与说明</h3><span class="sub">枚举值每行一个，格式 code=名称</span></div>
        <div class="panel-body">
          <div v-if="!['CODE_DICT', 'BOOLEAN', 'DATE_RANGE'].includes(form.valueType)" class="field">
            <label>枚举值</label>
            <textarea v-model="form.optionsText" rows="3" placeholder="GRADE_1=一级&#10;GRADE_2=二级"></textarea>
          </div>
          <div v-if="form.dictionary" class="notice info">
            当前字典：{{ dictionaryLabel(form.dictionary) }}；字段绑定后会继承该字典。
          </div>
          <div class="field"><label>业务定义</label><textarea v-model="form.description" rows="2"></textarea></div>
          <div class="field"><label>别名（逗号或分号分隔）</label><input v-model="form.aliasesText" /></div>
        </div>
      </div>
    </template>

    <template #footer>
      <button v-if="readOnly" type="button" class="btn" @click="emit('close')">关闭</button>
      <template v-else>
        <button v-if="!isNew && !fieldsLocked" type="button" class="btn danger" :disabled="saving" @click="remove">删除标准</button>
        <span class="spacer"></span>
        <button type="button" class="btn" @click="emit('close')">取消</button>
        <button type="button" class="btn primary" :disabled="saving" @click="save">{{ saving ? "保存中…" : "保存" }}</button>
      </template>
    </template>
  </Drawer>
</template>
