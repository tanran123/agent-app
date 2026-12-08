/** 试跑四态判定：纯函数，不依赖数据库。 */
import { EMPTY_REASON } from "./liquidityRuleValues.js";

export const TRIAL_STATE_LABEL = {
  HIT: "命中",
  CONDITION_FALSE: "条件不成立",
  FIELD_MISSING: "字段缺失",
  SHADOWED: "被更高优先级遮蔽"
};

function display(value) {
  if (value === undefined) return "缺键";
  if (value === null) return "NULL";
  if (typeof value === "string") return value === "" ? "空串" : JSON.stringify(value);
  if (Array.isArray(value)) return value.length ? JSON.stringify(value) : "空数组";
  if (value && typeof value === "object") return Object.keys(value).length ? JSON.stringify(value) : "空对象";
  return String(value);
}

export function missingReason(leaf) {
  if (!leaf.mapped) return `字段 ${leaf.field} 未映射（配置问题）`;
  if (leaf.emptyReason === EMPTY_REASON.EMPTY_STRING) return `字段 ${leaf.field} 为空字符串`;
  if (leaf.emptyReason === EMPTY_REASON.NULL) return `字段 ${leaf.field} 为 NULL`;
  if (leaf.emptyReason === EMPTY_REASON.MISSING) return `字段 ${leaf.field} 缺键`;
  if (leaf.emptyReason === EMPTY_REASON.EMPTY_ARRAY) return `字段 ${leaf.field} 为空数组`;
  if (leaf.emptyReason === EMPTY_REASON.EMPTY_OBJECT) return `字段 ${leaf.field} 为空对象`;
  return `字段 ${leaf.field} 为空`;
}

export function trialStateFor(evaluation, shadowedBy = null) {
  if (evaluation.ok) {
    const emptyHits = evaluation.leaves.filter((leaf) => leaf.ok && leaf.emptyReason !== EMPTY_REASON.HAS_VALUE);
    const why = emptyHits.length
      ? "条件成立：" + emptyHits.map((leaf) => missingReason({ ...leaf, missing: true })).join("；")
      : "条件成立";
    if (shadowedBy) return { state: "SHADOWED", reason: `被 ${shadowedBy.ruleId}（优先级 ${shadowedBy.priority}）先命中`, hitBy: emptyHits.map((leaf) => leaf.field) };
    return { state: "HIT", reason: why, hitBy: emptyHits.map((leaf) => leaf.field) };
  }
  const missing = evaluation.leaves.filter((leaf) => leaf.missing);
  if (missing.length) return { state: "FIELD_MISSING", reason: missingReason(missing[0]), hitBy: [] };
  const failed = evaluation.leaves.find((leaf) => !leaf.ok);
  if (failed) {
    if (failed.operator === "is_null") {
      return { state: "CONDITION_FALSE", reason: `条件不成立：字段 ${failed.field} 有值（${display(failed.actual)}），不为空`, hitBy: [] };
    }
    if (failed.operator === "is_not_null") {
      return { state: "CONDITION_FALSE", reason: `条件不成立：字段 ${failed.field} 为空`, hitBy: [] };
    }
    return {
      state: "CONDITION_FALSE",
      reason: `条件不成立：${failed.field} ${failed.operator} ${display(failed.expected)}，实际 ${display(failed.actual)}`,
      hitBy: []
    };
  }
  return { state: "CONDITION_FALSE", reason: "条件不成立", hitBy: [] };
}
