<script setup>
import { computed } from "vue";

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  items: { type: Array, default: () => [] },
  placeholder: { type: String, default: "选择码值" },
  disabled: { type: Boolean, default: false }
});
const emit = defineEmits(["update:modelValue"]);

const selected = computed(() => (Array.isArray(props.modelValue) ? props.modelValue : []));
const selectedItems = computed(() => {
  const map = new Map(props.items.map((item) => [item.code, item]));
  return selected.value.map((code) => map.get(code)).filter(Boolean);
});
const label = computed(() => {
  if (!selected.value.length) return props.placeholder;
  const names = selectedItems.value.map((item) => item.name || item.code);
  if (names.length <= 2) return names.join("、");
  return names[0] + " +" + (names.length - 1);
});
const fullLabel = computed(() => selectedItems.value.map((item) => item.name + "（" + item.code + "）").join("、"));

function toggle(code, checked) {
  if (props.disabled) return;
  const next = checked ? [...selected.value, code] : selected.value.filter((item) => item !== code);
  emit("update:modelValue", [...new Set(next)]);
}
function onSummaryClick(event) {
  if (props.disabled) event.preventDefault();
}
</script>

<template>
  <details class="lms" :class="{ disabled }">
    <summary :title="fullLabel || placeholder" @click="onSummaryClick">{{ label }}</summary>
    <div class="lms-menu">
      <label v-for="item in items" :key="item.code" class="lms-item">
        <input type="checkbox" :value="item.code" :checked="selected.includes(item.code)" :disabled="disabled" @change="toggle(item.code, $event.target.checked)" />
        <span>{{ item.name }}</span>
        <i>{{ item.code }}</i>
      </label>
      <p v-if="!items.length" class="lms-empty">没有可选码值</p>
    </div>
  </details>
</template>

<style scoped>
.lms { position: relative; min-width: 0; width: 100%; }
.lms summary { list-style: none; cursor: pointer; height: 30px; box-sizing: border-box; border: 1px solid #d8e0e8; border-radius: 6px; background: #fff; padding: 0 22px 0 8px; font-size: 12px; line-height: 28px; color: #23313d; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; position: relative; }
.lms summary::-webkit-details-marker { display: none; }
.lms summary::after { content: "▾"; position: absolute; right: 7px; top: 0; color: #7b8896; font-size: 10px; }
.lms[open] summary { border-color: #7ea99a; box-shadow: 0 0 0 2px rgba(26, 95, 74, .1); }
.lms.disabled summary { background: #f8fafc; color: #94a3b8; cursor: not-allowed; }
.lms-menu { position: absolute; z-index: 30; top: 33px; left: 0; width: max(100%, 260px); max-height: 220px; overflow-y: auto; background: #fff; border: 1px solid #d8e0e8; border-radius: 7px; box-shadow: 0 10px 24px rgba(15, 23, 42, .16); padding: 4px; }
.lms-item { display: flex; align-items: center; gap: 6px; padding: 4px 6px; border-radius: 4px; cursor: pointer; min-width: 0; font-size: 11px; line-height: 1.35; }
.lms-item:hover { background: #f0f7f4; }
.lms-item input { width: 13px; height: 13px; margin: 0; flex: 0 0 auto; }
.lms-item span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lms-item i { margin-left: auto; font-style: normal; color: #8794a1; font-size: 9.5px; white-space: nowrap; }
.lms-empty { margin: 0; padding: 6px; font-size: 11px; color: #8794a1; }
</style>
