USE credit_audit;

-- 空表补演示数据。评价标准分档数字按 API.md 不灌。金额只抄 customer_master / FA / FM。

INSERT INTO sample_task (id, name, source_path, status, result) VALUES
  ('ST-DEMO-1', '示例计算', 'samples/demo.txt', 'open', NULL);

INSERT INTO llm_config (id, owner, name, provider, base_url, model, api_key, temperature, max_tokens, timeout, status, is_default, last_test, calls) VALUES
  ('LLM-ADMIN-1', 'admin', '对话默认 · qwen-plus', '阿里云百炼', 'https://dashscope.aliyuncs.com/compatible-mode/v1', 'qwen-plus', '', 0.2, 8192, 60, 'on', 1, '', 0);

INSERT INTO login_log (at, username, name, ip, device, status, reason) VALUES
  ('2026-10-15 09:02:11', 'shenjianing', '沈佳宁', '127.0.0.1', '本机浏览器', 'success', ''),
  ('2026-10-15 09:08:40', 'linSiyuan', '林思远', '127.0.0.1', '本机浏览器', 'success', ''),
  ('2026-10-15 16:18:02', 'chenmingxuan', '陈明轩', '127.0.0.1', '本机浏览器', 'success', ''),
  ('2026-10-12 09:01:33', 'lead', '周文涛', '127.0.0.1', '本机浏览器', 'success', ''),
  ('2026-10-16 08:55:00', 'admin', '管理员', '127.0.0.1', '本机浏览器', 'fail', '密码错误');

INSERT INTO operation_log (at, actor, action, target, note) VALUES
  ('2026-10-15 16:40', '赵磊', '修改五级分类规则', 'R006_STRICT', '新增 R006_STRICT 并触发发布前冲突校验（阻断）。'),
  ('2026-10-15 14:08', '沈佳宁', '执行全量分类分析任务', 'ANA-2026Q3-003', '6 笔借据，4 笔存在分类差异。'),
  ('2026-10-14 17:30', '陈明轩', '复核通过并锁定借据', 'JJ-2026-FA01', '维持关注类/第二阶段，结论已锁定。'),
  ('2026-10-13 16:30', '沈佳宁', '保存并启用 AI 提取配置', 'ext.actualPurposeMatched', '关联专业知识 PK-002。'),
  ('2026-10-12 10:10', '林思远', '调整产品引用配置', 'PROD-WC', '新增引用 3 项审计信息项。'),
  ('2026-10-02 09:00', '沈佳宁', '发布配置版本', 'CFG-2026-Q3-V2.1', '固定第三季度任务配置版本。');

INSERT INTO token_log (at, request_id, model, scene, user_name, org_name, prompt_tokens, completion_tokens, latency, status) VALUES
  ('2026-10-09 09:18:00', 'TK-202610090918-001', 'qwen-plus', '2026Q3 借据资料 AI 信息提取（第一批）', '林思远', '示例机构', 0, 0, 0, 'success'),
  ('2026-10-12 15:06:00', 'TK-202610121506-001', 'qwen-plus', '2026Q3 资金用途语义提取', '林思远', '示例机构', 0, 0, 0, 'fail'),
  ('2026-10-15 14:08:00', 'TK-202610151408-001', 'qwen-plus', '全量借据规则复跑（含 AI 辅助识别）', '沈佳宁', '示例机构', 0, 0, 0, 'success');

INSERT INTO customer_financial_report (id, task_id, customer_id, report_date, status, payload_json) VALUES
  ('FR-10001-H1', 'TASK-2026-Q3', 'CUS-10001', '2026-06-30', '已识别', '{"id":"FR-10001-H1","taskId":"TASK-2026-Q3","customerId":"CUS-10001","customerName":"东海精密机械制造有限公司","period":"2026中报","reportDate":"2026-06-30","status":"已识别"}'),
  ('FR-10001-Y25', 'TASK-2026-Q3', 'CUS-10001', '2025-12-31', '已识别', '{"id":"FR-10001-Y25","taskId":"TASK-2026-Q3","customerId":"CUS-10001","customerName":"东海精密机械制造有限公司","period":"2025年报","reportDate":"2025-12-31","status":"已识别"}'),
  ('FR-10002-H1', 'TASK-2026-Q3', 'CUS-10002', '2026-06-30', '已识别', '{"id":"FR-10002-H1","taskId":"TASK-2026-Q3","customerId":"CUS-10002","customerName":"锦绣置业开发有限公司","period":"2026中报","reportDate":"2026-06-30","status":"已识别"}'),
  ('FR-10002-Y25', 'TASK-2026-Q3', 'CUS-10002', '2025-12-31', '待计算', '{"id":"FR-10002-Y25","taskId":"TASK-2026-Q3","customerId":"CUS-10002","customerName":"锦绣置业开发有限公司","period":"2025年报","reportDate":"2025-12-31","status":"待计算"}'),
  ('FR-10003-H1', 'TASK-2026-Q3', 'CUS-10003', '2026-06-30', '已识别', '{"id":"FR-10003-H1","taskId":"TASK-2026-Q3","customerId":"CUS-10003","customerName":"华星新能源装备股份有限公司","period":"2026中报","reportDate":"2026-06-30","status":"已识别"}'),
  ('FR-10004-H1', 'TASK-2026-Q3', 'CUS-10004', '2026-06-30', '已识别', '{"id":"FR-10004-H1","taskId":"TASK-2026-Q3","customerId":"CUS-10004","customerName":"恒通冷链物流发展有限公司","period":"2026中报","reportDate":"2026-06-30","status":"已识别"}');

INSERT INTO customer_financial_line (id, report_id, account_code, current_value, prior_value, payload_json) VALUES
  ('FLN-01H-007', 'FR-10001-H1', 'FA-007', 128500, 121000, '{"accountCode":"FA-007","name":"资产总计","currentValue":128500,"priorValue":121000}'),
  ('FLN-01H-012', 'FR-10001-H1', 'FA-012', 98200, 89200, '{"accountCode":"FA-012","name":"负债合计","currentValue":98200,"priorValue":89200}'),
  ('FLN-01H-014', 'FR-10001-H1', 'FA-014', 54300, 108600, '{"accountCode":"FA-014","name":"营业收入","currentValue":54300,"priorValue":108600}'),
  ('FLN-01H-015', 'FR-10001-H1', 'FA-015', -1180, 2140, '{"accountCode":"FA-015","name":"净利润","currentValue":-1180,"priorValue":2140}'),
  ('FLN-01H-016', 'FR-10001-H1', 'FA-016', -2450, 1860, '{"accountCode":"FA-016","name":"经营活动产生的现金流量净额","currentValue":-2450,"priorValue":1860}'),
  ('FLN-01Y-007', 'FR-10001-Y25', 'FA-007', 121000, 112400, '{"accountCode":"FA-007","name":"资产总计","currentValue":121000,"priorValue":112400}'),
  ('FLN-01Y-012', 'FR-10001-Y25', 'FA-012', 89200, 79800, '{"accountCode":"FA-012","name":"负债合计","currentValue":89200,"priorValue":79800}'),
  ('FLN-01Y-014', 'FR-10001-Y25', 'FA-014', 108600, 96500, '{"accountCode":"FA-014","name":"营业收入","currentValue":108600,"priorValue":96500}'),
  ('FLN-01Y-015', 'FR-10001-Y25', 'FA-015', 2140, 3260, '{"accountCode":"FA-015","name":"净利润","currentValue":2140,"priorValue":3260}'),
  ('FLN-01Y-016', 'FR-10001-Y25', 'FA-016', 1860, 4120, '{"accountCode":"FA-016","name":"经营活动产生的现金流量净额","currentValue":1860,"priorValue":4120}'),
  ('FLN-02H-007', 'FR-10002-H1', 'FA-007', 412500, 398000, '{"accountCode":"FA-007","name":"资产总计","currentValue":412500,"priorValue":398000}'),
  ('FLN-02H-012', 'FR-10002-H1', 'FA-012', 351800, 329600, '{"accountCode":"FA-012","name":"负债合计","currentValue":351800,"priorValue":329600}'),
  ('FLN-02H-014', 'FR-10002-H1', 'FA-014', 26400, 71200, '{"accountCode":"FA-014","name":"营业收入","currentValue":26400,"priorValue":71200}'),
  ('FLN-02H-015', 'FR-10002-H1', 'FA-015', -6850, 1200, '{"accountCode":"FA-015","name":"净利润","currentValue":-6850,"priorValue":1200}'),
  ('FLN-02H-016', 'FR-10002-H1', 'FA-016', -11200, -3800, '{"accountCode":"FA-016","name":"经营活动产生的现金流量净额","currentValue":-11200,"priorValue":-3800}'),
  ('FLN-02Y-007', 'FR-10002-Y25', 'FA-007', 398000, 365000, '{"accountCode":"FA-007","name":"资产总计","currentValue":398000,"priorValue":365000}'),
  ('FLN-02Y-012', 'FR-10002-Y25', 'FA-012', 329600, 292400, '{"accountCode":"FA-012","name":"负债合计","currentValue":329600,"priorValue":292400}'),
  ('FLN-02Y-014', 'FR-10002-Y25', 'FA-014', 71200, 88400, '{"accountCode":"FA-014","name":"营业收入","currentValue":71200,"priorValue":88400}'),
  ('FLN-02Y-015', 'FR-10002-Y25', 'FA-015', 1200, 5620, '{"accountCode":"FA-015","name":"净利润","currentValue":1200,"priorValue":5620}'),
  ('FLN-02Y-016', 'FR-10002-Y25', 'FA-016', -3800, 2300, '{"accountCode":"FA-016","name":"经营活动产生的现金流量净额","currentValue":-3800,"priorValue":2300}'),
  ('FLN-03H-007', 'FR-10003-H1', 'FA-007', 286000, 298000, '{"accountCode":"FA-007","name":"资产总计","currentValue":286000,"priorValue":298000}'),
  ('FLN-03H-012', 'FR-10003-H1', 'FA-012', 275600, 276400, '{"accountCode":"FA-012","name":"负债合计","currentValue":275600,"priorValue":276400}'),
  ('FLN-03H-014', 'FR-10003-H1', 'FA-014', 41200, 96800, '{"accountCode":"FA-014","name":"营业收入","currentValue":41200,"priorValue":96800}'),
  ('FLN-03H-015', 'FR-10003-H1', 'FA-015', -18600, -9200, '{"accountCode":"FA-015","name":"净利润","currentValue":-18600,"priorValue":-9200}'),
  ('FLN-03H-016', 'FR-10003-H1', 'FA-016', -9400, -5200, '{"accountCode":"FA-016","name":"经营活动产生的现金流量净额","currentValue":-9400,"priorValue":-5200}'),
  ('FLN-04H-007', 'FR-10004-H1', 'FA-007', 96800, 94100, '{"accountCode":"FA-007","name":"资产总计","currentValue":96800,"priorValue":94100}'),
  ('FLN-04H-012', 'FR-10004-H1', 'FA-012', 52300, 51300, '{"accountCode":"FA-012","name":"负债合计","currentValue":52300,"priorValue":51300}'),
  ('FLN-04H-014', 'FR-10004-H1', 'FA-014', 38500, 72800, '{"accountCode":"FA-014","name":"营业收入","currentValue":38500,"priorValue":72800}'),
  ('FLN-04H-015', 'FR-10004-H1', 'FA-015', 2800, 5100, '{"accountCode":"FA-015","name":"净利润","currentValue":2800,"priorValue":5100}'),
  ('FLN-04H-016', 'FR-10004-H1', 'FA-016', 4600, 8200, '{"accountCode":"FA-016","name":"经营活动产生的现金流量净额","currentValue":4600,"priorValue":8200}');

INSERT INTO customer_financial_metric (id, report_id, metric_code, status, payload_json) VALUES
  ('FMTR-01H-001', 'FR-10001-H1', 'FM-001', '待计算', '{"metricCode":"FM-001","name":"资产负债率","unit":"%","currentValue":76.42,"status":"待计算"}'),
  ('FMTR-01H-004', 'FR-10001-H1', 'FM-004', '待计算', '{"metricCode":"FM-004","name":"经营活动现金流净额","unit":"万元","currentValue":-2450,"status":"待计算"}'),
  ('FMTR-01H-005', 'FR-10001-H1', 'FM-005', '待计算', '{"metricCode":"FM-005","name":"净利润","unit":"万元","currentValue":-1180,"status":"待计算"}'),
  ('FMTR-01H-006', 'FR-10001-H1', 'FM-006', '待计算', '{"metricCode":"FM-006","name":"营业收入","unit":"万元","currentValue":54300,"status":"待计算"}'),
  ('FMTR-02H-001', 'FR-10002-H1', 'FM-001', '待计算', '{"metricCode":"FM-001","name":"资产负债率","unit":"%","currentValue":85.28,"status":"待计算"}'),
  ('FMTR-02H-004', 'FR-10002-H1', 'FM-004', '待计算', '{"metricCode":"FM-004","name":"经营活动现金流净额","unit":"万元","currentValue":-11200,"status":"待计算"}'),
  ('FMTR-02H-005', 'FR-10002-H1', 'FM-005', '待计算', '{"metricCode":"FM-005","name":"净利润","unit":"万元","currentValue":-6850,"status":"待计算"}'),
  ('FMTR-03H-001', 'FR-10003-H1', 'FM-001', '待计算', '{"metricCode":"FM-001","name":"资产负债率","unit":"%","currentValue":96.37,"status":"待计算"}'),
  ('FMTR-03H-004', 'FR-10003-H1', 'FM-004', '待计算', '{"metricCode":"FM-004","name":"经营活动现金流净额","unit":"万元","currentValue":-9400,"status":"待计算"}'),
  ('FMTR-03H-005', 'FR-10003-H1', 'FM-005', '待计算', '{"metricCode":"FM-005","name":"净利润","unit":"万元","currentValue":-18600,"status":"待计算"}'),
  ('FMTR-04H-001', 'FR-10004-H1', 'FM-001', '待计算', '{"metricCode":"FM-001","name":"资产负债率","unit":"%","currentValue":54.03,"status":"待计算"}'),
  ('FMTR-04H-004', 'FR-10004-H1', 'FM-004', '待计算', '{"metricCode":"FM-004","name":"经营活动现金流净额","unit":"万元","currentValue":4600,"status":"待计算"}'),
  ('FMTR-04H-005', 'FR-10004-H1', 'FM-005', '待计算', '{"metricCode":"FM-005","name":"净利润","unit":"万元","currentValue":2800,"status":"待计算"}');

INSERT INTO financial_process_log (id, report_id, at, action, payload_json) VALUES
  ('FL-01H-1', 'FR-10001-H1', '2026-10-10 14:00', '创建报表', '{"customerId":"CUS-10001","reportDate":"2026-06-30"}'),
  ('FL-01H-2', 'FR-10001-H1', '2026-10-10 14:09', '保存科目行', '{"count":5}'),
  ('FL-02H-1', 'FR-10002-H1', '2026-10-06 16:08', '创建报表', '{"customerId":"CUS-10002","reportDate":"2026-06-30"}'),
  ('FL-02H-2', 'FR-10002-H1', '2026-10-06 16:30', '保存科目行', '{"count":5}'),
  ('FL-02Y-1', 'FR-10002-Y25', '2026-10-06 16:32', '创建报表', '{"customerId":"CUS-10002","reportDate":"2025-12-31"}'),
  ('FL-02Y-2', 'FR-10002-Y25', '2026-10-06 16:35', '确认报表', '{}'),
  ('FL-03H-1', 'FR-10003-H1', '2026-10-11 10:30', '创建报表', '{"customerId":"CUS-10003","reportDate":"2026-06-30"}'),
  ('FL-03H-2', 'FR-10003-H1', '2026-10-11 10:41', '保存科目行', '{"count":5}'),
  ('FL-04H-1', 'FR-10004-H1', '2026-10-13 09:20', '创建报表', '{"customerId":"CUS-10004","reportDate":"2026-06-30"}'),
  ('FL-04H-2', 'FR-10004-H1', '2026-10-13 09:27', '保存科目行', '{"count":5}');

INSERT INTO risk_profile (debt_id, task_id, profile_status, payload_json)
SELECT 'DEBT-007', 'TASK-2026-Q3', '待提取', payload_json FROM risk_profile WHERE debt_id = 'DEBT-001';
INSERT INTO risk_profile (debt_id, task_id, profile_status, payload_json)
SELECT 'DEBT-008', 'TASK-2026-Q3', profile_status, payload_json FROM risk_profile WHERE debt_id = 'DEBT-002';
INSERT INTO risk_profile (debt_id, task_id, profile_status, payload_json)
SELECT 'DEBT-009', 'TASK-2026-Q3', '待确认', payload_json FROM risk_profile WHERE debt_id = 'DEBT-003';
INSERT INTO risk_profile (debt_id, task_id, profile_status, payload_json)
SELECT 'DEBT-010', 'TASK-2026-Q3', profile_status, payload_json FROM risk_profile WHERE debt_id = 'DEBT-004';
INSERT INTO risk_profile (debt_id, task_id, profile_status, payload_json)
SELECT 'DEBT-011', 'TASK-2026-Q3', '待确认', payload_json FROM risk_profile WHERE debt_id = 'DEBT-005';
INSERT INTO risk_profile (debt_id, task_id, profile_status, payload_json)
SELECT 'DEBT-012', 'TASK-2026-ZX1', '待提取', payload_json FROM risk_profile WHERE debt_id = 'DEBT-003';

INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json)
SELECT 'DEBT-007', financials_json, extractions_json, rules_json, evidences_json FROM debt_snapshot WHERE debt_id = 'DEBT-001';
INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json)
SELECT 'DEBT-008', financials_json, extractions_json, rules_json, evidences_json FROM debt_snapshot WHERE debt_id = 'DEBT-002';
INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json)
SELECT 'DEBT-009', financials_json, extractions_json, rules_json, evidences_json FROM debt_snapshot WHERE debt_id = 'DEBT-003';
INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json)
SELECT 'DEBT-010', financials_json, extractions_json, rules_json, evidences_json FROM debt_snapshot WHERE debt_id = 'DEBT-004';
INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json)
SELECT 'DEBT-011', financials_json, extractions_json, rules_json, evidences_json FROM debt_snapshot WHERE debt_id = 'DEBT-005';
INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json)
SELECT 'DEBT-012', financials_json, extractions_json, rules_json, evidences_json FROM debt_snapshot WHERE debt_id = 'DEBT-003';

INSERT INTO classification_analysis (debt_id, task_id, payload_json) VALUES
  ('DEBT-007', 'TASK-2026-Q3', '{"debtId":"DEBT-007","debtNo":"JJ-2026-WC03","customerName":"东海精密机械制造有限公司","bankFiveTier":"正常","bankEclStage":"第一阶段","aiClass":"关注","aiStage":"第二阶段","suggestion":"下调至关注 / 第二阶段","confidence":0.81,"hitRules":["RISK_BORROWER_004"],"diff":true,"analysisVersion":"ANA-2026Q3-001","updatedAt":"2026-10-16 09:10"}'),
  ('DEBT-009', 'TASK-2026-Q3', '{"debtId":"DEBT-009","debtNo":"JJ-2026-PF02","customerName":"锦绣置业开发有限公司","bankFiveTier":"关注","bankEclStage":"第二阶段","aiClass":"次级","aiStage":"第三阶段","suggestion":"下调至次级 / 第三阶段","confidence":0.89,"hitRules":["RISK_PROJECT_005","RISK_FINANCIAL_002"],"diff":true,"analysisVersion":"ANA-2026Q3-002","updatedAt":"2026-10-16 10:00"}'),
  ('DEBT-011', 'TASK-2026-Q3', '{"debtId":"DEBT-011","debtNo":"JJ-2026-FA04","customerName":"华星新能源装备股份有限公司","bankFiveTier":"关注","bankEclStage":"第二阶段","aiClass":"次级","aiStage":"第三阶段","suggestion":"下调至次级 / 第三阶段","confidence":0.96,"hitRules":["R001","R005","STG_002"],"diff":true,"analysisVersion":"ANA-2026Q3-003","updatedAt":"2026-10-16 11:00"}'),
  ('DEBT-012', 'TASK-2026-ZX1', '{"debtId":"DEBT-012","debtNo":"JJ-2026-PF03","customerName":"锦绣置业开发有限公司","bankFiveTier":"关注","bankEclStage":"第二阶段","aiClass":"次级","aiStage":"第三阶段","suggestion":"下调至次级 / 第三阶段","confidence":0.89,"hitRules":["RISK_PROJECT_005"],"diff":true,"analysisVersion":"","updatedAt":"2026-10-16 11:30"}');

INSERT INTO audit_judgment (debt_id, task_id, review_status, locked, payload_json) VALUES
  ('DEBT-007', 'TASK-2026-Q3', '审阅中', 0, '{"debtId":"DEBT-007","debtNo":"JJ-2026-WC03","customerName":"东海精密机械制造有限公司","bankFiveTier":"正常","auditorClass":"关注","auditorStage":"第二阶段","conclusionType":"","reviewStatus":"审阅中","assignee":"沈佳宁","reviewer":"陈明轩","submittedAt":"—","reviewedAt":"","locked":false,"conclusionBasis":""}'),
  ('DEBT-009', 'TASK-2026-Q3', '审阅中', 0, '{"debtId":"DEBT-009","debtNo":"JJ-2026-PF02","customerName":"锦绣置业开发有限公司","bankFiveTier":"关注","auditorClass":"次级","auditorStage":"第三阶段","conclusionType":"","reviewStatus":"审阅中","assignee":"陆清扬","reviewer":"陈明轩","submittedAt":"—","reviewedAt":"","locked":false,"conclusionBasis":""}'),
  ('DEBT-011', 'TASK-2026-Q3', '审阅中', 0, '{"debtId":"DEBT-011","debtNo":"JJ-2026-FA04","customerName":"华星新能源装备股份有限公司","bankFiveTier":"关注","auditorClass":"次级","auditorStage":"第三阶段","conclusionType":"","reviewStatus":"审阅中","assignee":"林思远","reviewer":"陈明轩","submittedAt":"—","reviewedAt":"","locked":false,"conclusionBasis":""}'),
  ('DEBT-012', 'TASK-2026-ZX1', '审阅中', 0, '{"debtId":"DEBT-012","debtNo":"JJ-2026-PF03","customerName":"锦绣置业开发有限公司","bankFiveTier":"关注","auditorClass":"次级","auditorStage":"第三阶段","conclusionType":"","reviewStatus":"审阅中","assignee":"陈明轩","reviewer":"林思远","submittedAt":"—","reviewedAt":"","locked":false,"conclusionBasis":""}');

INSERT INTO import_batch (id, task_id, name, status, payload_json) VALUES
  ('IMP-2026Q2-001', 'TASK-2026-Q2', '首次导入 · 流动资金贷款', '已确认', '{"id":"IMP-2026Q2-001","name":"首次导入 · 流动资金贷款","status":"已确认","added":2,"updated":0}'),
  ('IMP-2026Q2-002', 'TASK-2026-Q2', '首次导入 · 固定资产与项目融资', '已确认', '{"id":"IMP-2026Q2-002","name":"首次导入 · 固定资产与项目融资","status":"已确认","added":2,"updated":0}'),
  ('IMP-2026ZX-001', 'TASK-2026-ZX1', '专项抽样 · 房地产项目融资', '待确认', '{"id":"IMP-2026ZX-001","name":"专项抽样 · 房地产项目融资","status":"待确认","added":1,"updated":0}'),
  ('IMP-2026JN-001', 'TASK-2026-JN-Q3', '制造业流贷与技改固贷清单', '待确认', '{"id":"IMP-2026JN-001","name":"制造业流贷与技改固贷清单","status":"待确认","added":0,"updated":0}');

INSERT INTO raw_file (id, task_id, name, parse_status, payload_json) VALUES
  ('FILE-2026ZX-001', 'TASK-2026-ZX1', '锦绣云庭二期监理及预售资金报告.pdf', '解析成功', '{"id":"FILE-2026ZX-001","name":"锦绣云庭二期监理及预售资金报告.pdf","path":"2026专项信贷审计资料/锦绣置业/贷后管理资料/","format":"PDF","sizeKb":2890,"pages":10,"uploadedBy":"陈明轩","uploadedAt":"2026-09-06 10:05","parseStatus":"解析成功","method":"OCR + 文本整理","mdId":"MD-2026ZX-001","note":""}'),
  ('FILE-2026ZX-002', 'TASK-2026-ZX1', '企业2026中报财务报表.xlsx', '解析部分成功', '{"id":"FILE-2026ZX-002","name":"企业2026中报财务报表.xlsx","path":"2026专项信贷审计资料/锦绣置业/财务资料/","format":"XLSX","sizeKb":645,"pages":4,"uploadedBy":"林思远","uploadedAt":"2026-09-06 16:08","parseStatus":"解析部分成功","method":"表格识别 + 结构化整理","mdId":"MD-2026ZX-002","note":"附注摘要 Sheet 第18行公式报错 #REF!，需人工核实"}'),
  ('FILE-2026ZX-003', 'TASK-2026-ZX1', '授信审批报告001.pdf', '待解析', '{"id":"FILE-2026ZX-003","name":"授信审批报告001.pdf","path":"2026专项信贷审计资料/锦绣置业/授信审批资料/","format":"PDF","sizeKb":1840,"pages":12,"uploadedBy":"陈明轩","uploadedAt":"2026-09-05 14:20","parseStatus":"待解析","method":"","mdId":"","note":""}'),
  ('FILE-2026JN-001', 'TASK-2026-JN-Q3', '2026年度对公信贷审计总体工作方案.pdf', '待解析', '{"id":"FILE-2026JN-001","name":"2026年度对公信贷审计总体工作方案.pdf","path":"2026JN信贷审计资料/工作方案/","format":"PDF","sizeKb":920,"pages":8,"uploadedBy":"沈佳宁","uploadedAt":"2026-10-05 09:20","parseStatus":"待解析","method":"","mdId":"","note":"任务待启动"}');

INSERT INTO markdown_doc (id, task_id, file_name, status, match_status, body, payload_json) VALUES
  ('MD-2026ZX-001', 'TASK-2026-ZX1', '锦绣云庭二期监理及预售资金报告.md', '已发布', '已确认', '# 锦绣云庭二期监理及预售资金报告\n\n> 来源文件：锦绣云庭二期监理及预售资金报告.pdf\n\n## 核心摘要\n年去化率 36%、资金到位率 62%、缓工 28 天，预售监管账户余额 4,200 万元，资金缺口 3,600 万元。\n\n## 核查要点\n- 关联客户 / 借据 / 产品：CUS-10002 / DEBT-012 / PROD-PF。', '{"id":"MD-2026ZX-001","fileName":"锦绣云庭二期监理及预售资金报告.md","rawName":"锦绣云庭二期监理及预售资金报告.pdf","category":"贷后管理资料","version":"v1.0","status":"已发布","pages":10,"chunks":9,"matchStatus":"已确认","matchedCustomer":"CUS-10002","matchedDebt":"DEBT-012","matchedProduct":"PROD-PF","synced":true,"updatedAt":"2026-09-06 10:25"}'),
  ('MD-2026ZX-002', 'TASK-2026-ZX1', '企业2026中报财务报表.md', '已发布', '待确认', '# 企业2026中报财务报表\n\n> 来源文件：企业2026中报财务报表.xlsx\n\n## 核心摘要\n锦绣置业 2026 中报：总资产 412,500 万元、负债 351,800 万元、资产负债率 85.28%、净利润 -6,850 万元、经营现金流 -11,200 万元。', '{"id":"MD-2026ZX-002","fileName":"企业2026中报财务报表.md","rawName":"企业2026中报财务报表.xlsx","category":"财务资料","version":"v1.0","status":"已发布","pages":4,"chunks":10,"matchStatus":"待确认","matchedCustomer":"CUS-10002","matchedDebt":"DEBT-012","matchedProduct":"PROD-PF","synced":false,"updatedAt":"2026-09-06 16:30"}');

INSERT INTO workpaper_section (id, task_id, name, status, payload_json) VALUES
  ('WP-ZX-01', 'TASK-2026-ZX1', '一、借据与客户基本信息', '进行中', '{"id":"WP-ZX-01","name":"一、借据与客户基本信息","cols":18,"status":"进行中","filled":6,"updatedAt":"2026-10-16 11:30","owner":"陈明轩"}'),
  ('WP-ZX-02', 'TASK-2026-ZX1', '四、资金用途与项目经营', '进行中', '{"id":"WP-ZX-02","name":"四、资金用途与项目经营","cols":36,"status":"进行中","filled":8,"updatedAt":"2026-10-16 11:30","owner":"林思远"}'),
  ('WP-Q2-01', 'TASK-2026-Q2', '一、借据与客户基本信息', '已完成', '{"id":"WP-Q2-01","name":"一、借据与客户基本信息","cols":18,"status":"已完成","filled":18,"updatedAt":"2026-07-03 10:00","owner":"林思远"}'),
  ('WP-Q2-06', 'TASK-2026-Q2', '六、五级分类与审计结论', '已完成', '{"id":"WP-Q2-06","name":"六、五级分类与审计结论","cols":36,"status":"已完成","filled":36,"updatedAt":"2026-07-03 10:00","owner":"陈明轩"}');

INSERT INTO report_version (id, task_id, version, status, payload_json) VALUES
  ('RPT-ZX-1', 'TASK-2026-ZX1', 'V0.1', '草稿', '{"version":"V0.1","status":"草稿","createdAt":"2026-10-16 11:30","author":"陈明轩","summary":"专项抽样 JJ-2026-PF03 初稿。"}'),
  ('RPT-Q2-1', 'TASK-2026-Q2', 'V1.0', '已归档', '{"version":"V1.0","status":"已归档","createdAt":"2026-07-28 10:00","author":"沈佳宁","summary":"2026 年第二季度对公信贷审阅汇总报告（归档版）。"}');

INSERT INTO archive_check_item (task_id, id, label, done, hint) VALUES
  ('TASK-2026-ZX1', 'AC-01', '全部在审借据已完成人工复核并锁定', 0, '当前 0 / 1 笔已锁定'),
  ('TASK-2026-ZX1', 'AC-05', '规则版本与配置快照已固定', 1, 'CFG-2026-ZX-V1.0 / RULE-2026.Q3-V2.0'),
  ('TASK-2026-Q2', 'AC-01', '全部在审借据已完成人工复核并锁定', 1, '4 笔已锁定'),
  ('TASK-2026-Q2', 'AC-04', '季度汇总报告已定稿', 1, 'V1.0 已归档');

INSERT INTO saved_audit_evidence (id, task_id, debt_id, payload_json) VALUES
  ('SAV-004', 'TASK-2026-Q3', 'DEBT-009', '{"id":"SAV-004","debtId":"DEBT-009","doc":"锦绣云庭二期补充监理月报.pdf","section":"核心摘要","quote":"年去化率 36%、资金到位率 62%、缓工 28 天。","savedBy":"陆清扬","savedAt":"2026-10-16 10:10"}'),
  ('SAV-005', 'TASK-2026-ZX1', 'DEBT-012', '{"id":"SAV-005","debtId":"DEBT-012","doc":"锦绣云庭二期监理及预售资金报告.pdf","section":"关键经营与进度事实","quote":"年去化率 36%、资金到位率 62%，缓工 28 天。","savedBy":"陈明轩","savedAt":"2026-09-06 10:25"}');

INSERT INTO data_discrepancy (id, task_id, status, payload_json) VALUES
  ('DISC-004', 'TASK-2026-ZX1', '待核实', '{"id":"DISC-004","entityType":"客户","entityId":"CUS-10002","entityName":"锦绣置业开发有限公司","field":"资产负债率","sourceA":"2026中报财务报表","valueA":"85.28%","sourceB":"客户经理贷后报告","valueB":"82.81%","status":"待核实","note":"","detectedAt":"2026-09-06 16:40","resolvedBy":""}');

INSERT INTO profile_extraction_task (id, task_id, name, status, payload_json) VALUES
  ('EXT-2026ZX-001', 'TASK-2026-ZX1', '专项一期 项目进度提取', '待执行', '{"id":"EXT-2026ZX-001","name":"专项一期 项目进度提取","taskId":"TASK-2026-ZX1","scope":"借据 1 笔（PF03）","itemCount":5,"total":5,"success":0,"failed":0,"status":"待执行","startedAt":"—","finishedAt":"—","operator":"陈明轩","note":"待资料导入完成。"}');

INSERT INTO classification_analysis_task (id, task_id, name, status, payload_json) VALUES
  ('ANA-2026ZX-001', 'TASK-2026-ZX1', '房地产项目融资专项分类分析', '待执行', '{"id":"ANA-2026ZX-001","name":"房地产项目融资专项分类分析","taskId":"TASK-2026-ZX1","scope":"PROD-PF · 1 笔借据","ruleVersion":"V2.2","ruleCount":16,"debtCount":1,"diffCount":0,"status":"待执行","startedAt":"—","finishedAt":"—","operator":"陈明轩"}');

INSERT INTO evaluation_standard_version (id, project_id, eval_year, version, status, payload_json) VALUES
  ('EV-2026-V1', 'PRJ-2026-HB', '2026', 'V2026.1', '当前', '{"evalYear":"2026","version":"V2026.1","status":"当前","source":"KB-REF-004","summary":"企业绩效评价标准值 2026。分档数字未灌，请用 CSV 导入。"}');
