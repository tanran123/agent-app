/**
 * 流动性规则是否接入任务工作台计算的唯一开关。
 *
 * owner 尚未最终决定；切换时只改这里，页面、试跑和导出会一起变化。
 * 当前口径：68 条规则只用于配置与留痕，不参与资本/HQLA 计算。
 */
export const APPLIED_IN_CALCULATION = false;

export const CALCULATION_NOTE = APPLIED_IN_CALCULATION
  ? "当前规则已接入任务工作台计算；修改规则会影响后续重算结果。"
  : "当前规则仅用于配置与留痕，不参与资本/HQLA 计算；修改规则不会改变计算结果。";

export const CALCULATION_EXPORT_LABEL = APPLIED_IN_CALCULATION
  ? "是（任务工作台按规则库判定）"
  : "否（仅配置与留痕，不参与资本/HQLA 计算）";
