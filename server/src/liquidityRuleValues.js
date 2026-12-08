/**
 * 流动性规则求值的值语义唯一实现。
 *
 * 空（EMPTY）= 键缺失 / NULL / trim 后空字符串 / 空数组 / 空对象。
 * 0、false、"0"、"false"、非空字符串、非空数组、非空对象都不算空。
 *
 * 试跑求值器和正式计算接入都必须调用这里，不要在各处另写 `!value` 或 `value == null`。
 * 数组/对象按浅层判断：[]、{} 为空；[null]、{a: null} 不为空。
 */

export const EMPTY_REASON = Object.freeze({
  MISSING: "MISSING",
  NULL: "NULL",
  EMPTY_STRING: "EMPTY_STRING",
  EMPTY_ARRAY: "EMPTY_ARRAY",
  EMPTY_OBJECT: "EMPTY_OBJECT",
  HAS_VALUE: "HAS_VALUE"
});

export const EMPTY_SEMANTICS = Object.freeze({
  id: "liquidity-empty-v1",
  definition: "空 = 键缺失 或 NULL 或 trim 后空字符串 或 空数组 或 空对象",
  missing: "键缺失算空",
  null: "NULL / undefined 算空",
  emptyString: "空字符串、纯空格算空",
  emptyArray: "空数组算空；非空数组算有值",
  emptyObject: "空对象算空；非空对象算有值",
  zero: "数字 0 算有值",
  false: "布尔 false 算有值",
  stringZero: "字符串 \"0\" 算有值",
  stringFalse: "字符串 \"false\" 算有值",
  arraysAndObjects: "数组/对象只做浅层判断，不递归检查元素是否为空"
});

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * @param {*} value 字段值
 * @param {boolean} present 字段键是否存在；缺键时传 false
 * @returns {string} EMPTY_REASON.*
 */
export function emptyReason(value, present = true) {
  if (!present) return EMPTY_REASON.MISSING;
  if (value === null || value === undefined) return EMPTY_REASON.NULL;
  if (typeof value === "string" && value.trim() === "") return EMPTY_REASON.EMPTY_STRING;
  if (Array.isArray(value) && value.length === 0) return EMPTY_REASON.EMPTY_ARRAY;
  if (isPlainObject(value) && Object.keys(value).length === 0) return EMPTY_REASON.EMPTY_OBJECT;
  return EMPTY_REASON.HAS_VALUE;
}

/** 规则 `is_null` / 「为空」的唯一判定入口。 */
export function isEmptyValue(value, present = true) {
  return emptyReason(value, present) !== EMPTY_REASON.HAS_VALUE;
}

/** 规则 `is_not_null` / 「不为空」的唯一判定入口。 */
export function isNotEmptyValue(value, present = true) {
  return !isEmptyValue(value, present);
}

/** 把字段状态压成接口/报告需要的三态：UNMAPPED / EMPTY / HAS_VALUE。 */
export function fieldState(mapped, value, present = true) {
  if (!mapped) return "UNMAPPED";
  return isEmptyValue(value, present) ? "EMPTY" : "HAS_VALUE";
}
