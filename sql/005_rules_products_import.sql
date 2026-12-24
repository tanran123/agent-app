USE credit_audit;

-- 文档 09 已列、种子未灌的两条通用分类规则。
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES
  ('PRJ-CR-016-V22', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'FIN_DETERIORATION_001', '企业财务恶化分类规则', '确定性规则', 'G04', '启用', 'financials.operatingCashFlow < 0 and financials.netProfit < 0', '{"ruleId":"PRJ-CR-016-V22","ruleNo":"FIN_DETERIORATION_001","name":"企业财务恶化分类规则","mode":"确定性规则","type":"五级分类约束规则","group":"G04","riskLevel":"高风险","status":"启用","version":"V2.2","inPublished":true,"hits":0,"formula":"financials.operatingCashFlow < 0 and financials.netProfit < 0","conditions":[{"fieldKey":"financials.operatingCashFlow","fieldLabel":"经营活动现金流净额","op":"<","value":"0","unit":"万元"},{"fieldKey":"financials.netProfit","fieldLabel":"净利润","op":"<","value":"0","unit":"万元"}],"outcome":{"conclusion":"至少下调至次级类","stage":"第三阶段","riskFeature":"财务恶化","suggestion":"结合连续两期报表判断，缺少财报时输出无法判断"},"basis":"《商业银行金融资产风险分类办法》第十四条","updatedAt":"2026-10-16","updatedBy":"赵磊（风控规则专家）"}'),
  ('PRJ-CR-017-V22', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'FIN_INSOLVENT_001', '借款人或保证人高负债资不抵债规则', '确定性规则', 'G04', '启用', 'financials.debtRatio > 100', '{"ruleId":"PRJ-CR-017-V22","ruleNo":"FIN_INSOLVENT_001","name":"借款人或保证人高负债资不抵债规则","mode":"确定性规则","type":"五级分类约束规则","group":"G04","riskLevel":"高风险","status":"启用","version":"V2.2","inPublished":true,"hits":0,"formula":"financials.debtRatio > 100","conditions":[{"fieldKey":"financials.debtRatio","fieldLabel":"最新资产负债率","op":">","value":"100","unit":"%"}],"outcome":{"conclusion":"借款人触发则至少次级类","stage":"第三阶段","riskFeature":"资不抵债","suggestion":"区分借款人与保证人，保证人触发则复核担保缓释"},"basis":"《商业银行金融资产风险分类办法》第十四条、第二十二条","updatedAt":"2026-10-16","updatedBy":"赵磊（风控规则专家）"}');

INSERT INTO audit_rule (rule_no, project_id, name, category, enabled, payload_json) VALUES
  ('AR-PJ-001', 'PRJ-2026-HB', '项目贷款资本金到位与特许经营现金流核查', '产品规则', 1, '{"ruleNo":"AR-PJ-001","name":"项目贷款资本金到位与特许经营现金流核查","category":"产品规则","mode":"确定性规则","dimension":"04 贷款用途与项目经营风险","products":"项目贷款","desc":"核查项目层面资本金到位率、工程进度与特许经营现金流。","enabled":true,"hits":0}'),
  ('AR-FC-001', 'PRJ-2026-HB', '保理应收账款真实性与中登网登记核查', '产品规则', 1, '{"ruleNo":"AR-FC-001","name":"保理应收账款真实性与中登网登记核查","category":"产品规则","mode":"AI辅助","dimension":"04 贷款用途与项目经营风险","products":"保理业务","desc":"核验基础购销合同、中登网应收账款质押/转让登记、核心买方确权及关联贸易。","enabled":true,"hits":0}'),
  ('AR-BA-001', 'PRJ-2026-HB', '银行承兑汇票保证金与垫款逾期核查', '产品规则', 1, '{"ruleNo":"AR-BA-001","name":"银行承兑汇票保证金与垫款逾期核查","category":"产品规则","mode":"确定性规则","dimension":"01 还款履约与贷款状态","products":"银行承兑汇票","desc":"核查保证金质押比例、真实贸易背景及承兑垫款逾期情况。","enabled":true,"hits":0}'),
  ('AR-MA-001', 'PRJ-2026-HB', '并购贷款自有资金出资比例核查', '产品规则', 1, '{"ruleNo":"AR-MA-001","name":"并购贷款自有资金出资比例核查","category":"产品规则","mode":"确定性规则","dimension":"04 贷款用途与项目经营风险","products":"并购贷款","desc":"核验并购交易价款中借款人自有资金占比是否不低于40%，以及标的股权质押落实情况。","enabled":true,"hits":0}');

-- 项目贷款 / 保理 / 银承：refs 对齐审计信息项键，导入模板才能出列。
UPDATE credit_product SET payload_json = JSON_SET(
  payload_json,
  '$.refs', JSON_ARRAY('customerNo','customerName','groupName','industrySub','latestInternalRating','bigLoanType','contractNo','debtNo','startDate','maturityDate','balanceWan','overdueDays','guaranteeMode','guarantorNames','bankFiveTier','bankEclStage','ext.projectName','ext.capitalArrivalPct','financials.debtRatio','financials.operatingCashFlow'),
  '$.owner', '林婧（信贷产品架构师）',
  '$.template', 'TPL-FA-V1.3',
  '$.effectiveDate', '2026-07-01'
) WHERE id = 'PROD-PJ';

UPDATE credit_product SET payload_json = JSON_SET(
  payload_json,
  '$.refs', JSON_ARRAY('customerNo','customerName','groupName','industrySub','bigLoanType','contractNo','debtNo','startDate','maturityDate','balanceWan','overdueDays','guaranteeMode','guarantorNames','bankFiveTier','bankEclStage','ext.tradeContractNo','ext.counterpartyName','financials.debtRatio'),
  '$.owner', '林婧（信贷产品架构师）',
  '$.template', 'TPL-TF-V1.2',
  '$.effectiveDate', '2026-07-01'
) WHERE id = 'PROD-FC';

UPDATE credit_product SET payload_json = JSON_SET(
  payload_json,
  '$.refs', JSON_ARRAY('customerNo','customerName','groupName','industrySub','bigLoanType','contractNo','debtNo','startDate','maturityDate','balanceWan','overdueDays','guaranteeMode','guarantorNames','bankFiveTier','bankEclStage'),
  '$.owner', '林婧（信贷产品架构师）',
  '$.template', 'TPL-WC-V2.1',
  '$.effectiveDate', '2026-07-01'
) WHERE id = 'PROD-BA';

UPDATE credit_product SET payload_json = JSON_SET(
  payload_json,
  '$.refs', JSON_ARRAY('customerNo','customerName','groupName','industrySub','bigLoanType','contractNo','debtNo','startDate','maturityDate','balanceWan','overdueDays','guaranteeMode','guarantorNames','bankFiveTier','bankEclStage','financials.debtRatio')
) WHERE id = 'PROD-MA';

UPDATE task_config_snapshot
SET payload_json = JSON_SET(payload_json, '$.products', JSON_ARRAY('PROD-WC','PROD-FA','PROD-PF','PROD-TF','PROD-PJ','PROD-FC','PROD-BA'))
WHERE id = 'TASK-2026-Q3-T-V1';
