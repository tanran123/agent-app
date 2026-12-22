export const GLOBAL_NAV = [
  { id: "home", label: "工作台", path: "/" },
  { id: "clients", label: "审计客户", path: "/clients" },
  { id: "projects", label: "审计项目", path: "/projects" },
  { id: "knowledge", label: "个人经验与团队知识", path: "/knowledge" },
  { id: "system", label: "系统管理", path: "/system/governance" }
];

export const PROJECT_TABS = [
  { id: "overview", label: "项目概览", path: "overview", group: "main" },
  { id: "tasks", label: "审计任务", path: "tasks", group: "main" },
  { id: "config_overview", label: "配置总览", path: "config/overview", group: "config" },
  { id: "config_library", label: "公共配置库", path: "config/library", group: "config" },
  { id: "config_products", label: "信贷产品配置", path: "config/products", group: "config" }
];

export const TASK_GROUPS = [
  { id: "overview", label: "任务概览", path: "overview", ids: ["overview"] },
  { id: "w5", label: "借据审阅", path: "w5", ids: ["w5", "w4", "w6", "w2"] },
  { id: "w3", label: "审计资料库", path: "w3", ids: ["w3", "w8"] },
  { id: "w7", label: "审计成果", path: "w7", ids: ["w7"] },
  { id: "w1", label: "任务管理", path: "w1", ids: ["w1", "w9", "w10"] }
];

export const TASK_TABS = [
  { id: "overview", label: "任务概览", path: "overview" },
  { id: "w1", label: "审计范围与配置", path: "w1" },
  { id: "w2", label: "审计清单导入", path: "w2" },
  { id: "w3", label: "审计资料库", path: "w3" },
  { id: "w4", label: "客户档案", path: "w4" },
  { id: "w5", label: "借据审阅", path: "w5" },
  { id: "w6", label: "AI 分析中心", path: "w6" },
  { id: "w7", label: "审计成果", path: "w7" },
  { id: "w8", label: "知识库检索", path: "w8" },
  { id: "w9", label: "团队与分工", path: "w9" },
  { id: "w10", label: "任务变更记录", path: "w10" },
  { id: "debts", label: "借据画像", path: "debts" }
];

export const TASK_INNER = {
  w5: [
    { id: "w5", label: "借据清单" },
    { id: "w4", label: "客户档案" },
    { id: "w6", label: "分析批次" },
    { id: "w2", label: "清单导入" }
  ],
  w4: [
    { id: "w5", label: "借据清单" },
    { id: "w4", label: "客户档案" },
    { id: "w6", label: "分析批次" },
    { id: "w2", label: "清单导入" }
  ],
  w6: [
    { id: "w5", label: "借据清单" },
    { id: "w4", label: "客户档案" },
    { id: "w6", label: "分析批次" },
    { id: "w2", label: "清单导入" }
  ],
  w2: [
    { id: "w5", label: "借据清单" },
    { id: "w4", label: "客户档案" },
    { id: "w6", label: "分析批次" },
    { id: "w2", label: "清单导入" }
  ],
  w3: [
    { id: "w3", label: "资料清单" },
    { id: "w8", label: "WeKnora 知识库查询" }
  ],
  w8: [
    { id: "w3", label: "资料清单" },
    { id: "w8", label: "WeKnora 知识库查询" }
  ],
  w1: [
    { id: "w1", label: "范围与配置" },
    { id: "w9", label: "团队与分工" },
    { id: "w10", label: "变更记录" }
  ],
  w9: [
    { id: "w1", label: "范围与配置" },
    { id: "w9", label: "团队与分工" },
    { id: "w10", label: "变更记录" }
  ],
  w10: [
    { id: "w1", label: "范围与配置" },
    { id: "w9", label: "团队与分工" },
    { id: "w10", label: "变更记录" }
  ]
};

export const DEBT_TABS = ["审阅总览", "审计资料", "审计信息项", "财务分析", "风险分析", "五级分类判断", "审计结论", "历史记录"];

export const LIBRARY_TABS = [
  { id: "info_items", label: "审计信息项", desc: "数据标准与获取来源" },
  { id: "financial", label: "财务信息项配置", desc: "财务科目与指标公式" },
  { id: "rules", label: "五级分类规则", desc: "公式、AI 判断与结论" },
  { id: "knowledge", label: "专业知识与依据", desc: "专业知识、制度与缺口" }
];

export const KNOWLEDGE_TABS = [
  { id: "workbench", label: "AI经验工作台" },
  { id: "personal", label: "我的经验库" },
  { id: "team", label: "团队经验库" },
  { id: "discussions", label: "专业讨论区" },
  { id: "framework", label: "五级分类知识体系" },
  { id: "analytics", label: "经验分析与贡献" }
];

export const FIVE_TIER_FRAMEWORK = [
  { code: "正常类", domain: "正常类判断经验", regulation: "《商业银行金融资产风险分类办法》（2023年第1号令）第九条", coreCriterion: "债务人能够履行合同，没有客观证据表明本金、利息或收益不能按时足额偿付。", keyBoundary: "区分“表面未逾期但已出现经营恶化/资金回流”与真正经营稳健、现金流覆盖本息的正常资产。", mustVerify: "经营现金流覆盖率、核心结算流水、无隐性欠息挂账、无关联方违约传导。" },
  { code: "关注类", domain: "关注类判断经验", regulation: "1号令第十条（存在可能影响履约的不利因素）", coreCriterion: "虽然存在一些可能对履行合同产生不利影响的因素，但债务人目前有能力偿还本金、利息或收益。", keyBoundary: "连续亏损但仍按期付息、季节性停产、受托支付资金用途偏离、轻度逾期（≤90天）或重组观察期内未达不良标准的。", mustVerify: "付息资金真实来源穿透、财务趋势恶化原因、是否存在借新还旧或股东无约束力输血。" },
  { code: "次级类", domain: "次级类判断经验", regulation: "1号令第十一条、第十七条（已发生信用减值 / 逾期超 90 天）", coreCriterion: "债务人无法足额偿还本金、利息或收益，或金融资产已经发生信用减值；即使执行担保也可能会造成一定损失。", keyBoundary: "实质性停止经营且主要还款来源丧失（即便尚未逾期）、逾期超 90 天、同一非零售债务人不良超 10%、对外不良担保代偿超净资产 20%。", mustVerify: "用电量/发薪/订单交叉验证停产实质、核心抵押物重估折价覆盖率、同户不良占比测算。" },
  { code: "可疑类", domain: "可疑类判断经验", regulation: "1号令第十二条（逾期超 270 天或预计产生较大损失）", coreCriterion: "债务人已经无法足额偿还本金、利息或收益，金融资产已发生显著信用减值，预计会产生较大损失。", keyBoundary: "主体停摆叠加抵押物大幅缩水或存在司法首封/轮候查封，执行担保后仍存在显著回收缺口。", mustVerify: "独立重估报告与快速变现折价率、优先受偿权（税费/工程款/首封）扣减测算。" },
  { code: "损失类", domain: "损失类判断经验", regulation: "1号令第十三条（逾期超 360 天或采取所有措施后仅能收回极少部分）", coreCriterion: "在采取所有可能的措施后，只能收回极少部分金融资产，或损失全部金融资产。", keyBoundary: "债务人进入破产清算且无有效担保、主体吊销失联、抵押物已拍卖流拍且无剩余可执行财产。", mustVerify: "破产清算裁定书、债权申报及清偿率方案、终本执行裁定书。" },
  { code: "重组与集团专项", domain: "重组贷款经验", regulation: "1号令第十七条、第二十一条至第二十五条", coreCriterion: "财务困难引发的合同调整须认定为重组资产，设置至少 1 年观察期，且须穿透评估集团风险传染。", keyBoundary: "区分正常无还本续贷与财务困难重组；区分同一法人 10% 强制联动与集团跨法人实质传染。", mustVerify: "展期/续贷前 30 天现金余额、首次调整后还款日、集团资金池归集与互保敞口。" }
];

export const GOVERNANCE_ROLES = [
  { role: "平台管理员", scope: "全平台系统级", corePermissions: "用户与角色授权、系统安全策略、日志审计、全局配置维护", restrictions: "不得篡改已锁定审计底稿与原始银行导入文件" },
  { role: "项目负责人", scope: "所辖审计项目", corePermissions: "项目立项、成员配置、季度任务规划、跨产品复核审批、最终成果归档", restrictions: "仅限被授权项目范围数据" },
  { role: "任务负责人", scope: "所辖季度任务", corePermissions: "锁定产品模板与规则版本、清单导入确认、分工派单、任务级汇总导出", restrictions: "跨任务与历史季度严格隔离" },
  { role: "审计人员", scope: "分配借据与客户", corePermissions: "资料采集与核验、风险事实核实、审计核实层修订、AI审阅触发、提交底稿与个人经验沉淀", restrictions: "不可自审复核锁定，不可直接发布至团队共享知识库" },
  { role: "复核人员", scope: "待复核借据与结论", corePermissions: "逐笔复核审批、退回修改、结论锁定与解锁、知识分享质量把关", restrictions: "复核锁定后修改需留痕解锁原因" },
  { role: "产品模板管理员", scope: "产品与清单模板", corePermissions: "维护对公信贷产品目录、扩展字段定义、版本化 Excel 清单导入模板", restrictions: "不影响已锁定季度任务的历史模板快照" },
  { role: "规则管理员", scope: "风险维度与规则库", corePermissions: "维护 20 个可配置风险维度、通用/产品确定性审计规则启停与版本迭代", restrictions: "规则变更仅作用于新任务或显式重跑" },
  { role: "知识管理员", scope: "团队共享知识库", corePermissions: "经验脱敏合规审核、发布、版本修订、撤回与复用成效评估", restrictions: "不可查看他人未提交的个人私有经验草稿" },
  { role: "只读查看人员", scope: "授权任务只读", corePermissions: "查看客户档案、审阅底稿、溯源链路与审计汇总报告", restrictions: "无任何数据编辑、导入、审核及配置权限" }
];

export const GOVERNANCE_NODES = [
  "1. 清单导入存在警告/跨产品差异时的强制人工确认节点",
  "2. 跨清单客户属性不一致时的差异核实与保留来源节点",
  "3. AI 解析资料提取结果进入风险事实池前的人工确认节点",
  "4. 审计核实层修正银行口径时的原因与证据必填留痕节点",
  "5. 借据级“形成审计发现”或五级分类下调提交复核审批节点",
  "6. 复核锁定后如需重开修改的审批解锁与版本号递增节点",
  "7. 个人经验提交团队共享知识库前的自动脱敏与审核发布节点",
  "8. 季度任务全量底稿与审计报告脱敏导出审计留痕节点"
];

export const NAV = GLOBAL_NAV;

export function navLevel(path) {
  const p = String(path || "");
  if (/^\/tasks\/[^/]+/.test(p) && p !== "/tasks") return "task";
  if (/^\/projects\/[^/]+/.test(p)) return "project";
  return "global";
}

export function projectIdOf(path) {
  const m = String(path || "").match(/^\/projects\/([^/]+)/);
  return m ? m[1] : "";
}

export function taskIdOf(path) {
  const m = String(path || "").match(/^\/tasks\/([^/]+)/);
  return m && m[1] !== "" ? m[1] : "";
}

export function taskStepOf(path) {
  const m = String(path || "").match(/^\/tasks\/[^/]+\/([^/?]+)/);
  return m ? m[1] : "";
}

export function menuPath(path) {
  const p = String(path || "");
  if (p.indexOf("/system/") === 0) return p;
  if (p.indexOf("/clients") === 0) return p;
  if (p.indexOf("/projects") === 0) return p;
  if (p.indexOf("/knowledge") === 0) return "/knowledge";
  if (p === "/tasks" || p.indexOf("/tasks/") === 0) return p;
  if (p.indexOf("/sample") === 0) return "/sample";
  return p;
}

export const MENU_BY_PATH = {
  "/": "home",
  "/clients": "clients",
  "/projects": "projects",
  "/knowledge": "knowledge",
  "/sample": "sample",
  "/tasks": "tasks",
  "/system/governance": "system",
  "/system/users": "sys-users",
  "/system/roles": "sys-roles",
  "/system/permissions": "sys-perms",
  "/system/logs": "sys-logs",
  "/system/llm": "sys-llm",
  "/system/tokens": "sys-tokens",
  "/system/dictionaries": "sys-dict"
};

export function menuIdFor(path) {
  const p = String(path || "");
  if (p.indexOf("/system/") === 0) return MENU_BY_PATH[p] || "system";
  if (p.indexOf("/clients") === 0) return "clients";
  if (p.indexOf("/projects") === 0) return "projects";
  if (p.indexOf("/knowledge") === 0) return "knowledge";
  if (/^\/tasks\/[^/]+/.test(p)) return "projects";
  return MENU_BY_PATH[p] || "";
}

export function taskTitle(step) {
  const row = TASK_TABS.find((item) => item.path === step);
  return row ? row.label : "任务概览";
}

export function projectTitle(path) {
  const p = String(path || "");
  if (p.endsWith("/tasks")) return "审计任务";
  if (p.indexOf("/config/overview") >= 0) return "配置总览";
  if (p.indexOf("/config/library") >= 0) return "公共配置库";
  if (p.indexOf("/config/products") >= 0) return "信贷产品配置";
  return "项目概览";
}
