USE credit_audit;

-- 把 PRJ-2026-HB 公共配置库 + 信贷产品复制到江南农商 / 专项 / 2025。主键加后缀。
-- 本文件由 python 展开三次 INSERT；直接 source 时用下面三组。

INSERT IGNORE INTO standard_field
  (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json)
SELECT 'PRJ-2026-JN', field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json
FROM standard_field WHERE project_id = 'PRJ-2026-HB';
INSERT IGNORE INTO standard_field
  (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json)
SELECT 'PRJ-2026-ZX', field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json
FROM standard_field WHERE project_id = 'PRJ-2026-HB';
INSERT IGNORE INTO standard_field
  (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json)
SELECT 'PRJ-2025-HB', field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json
FROM standard_field WHERE project_id = 'PRJ-2026-HB';

INSERT IGNORE INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json)
SELECT CONCAT(id,'-JN'), 'PRJ-2026-JN', code, name, statement, category, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-JN')) FROM financial_account_standard WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json)
SELECT CONCAT(id,'-ZX'), 'PRJ-2026-ZX', code, name, statement, category, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-ZX')) FROM financial_account_standard WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json)
SELECT CONCAT(id,'-Y25'), 'PRJ-2025-HB', code, name, statement, category, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-Y25')) FROM financial_account_standard WHERE project_id='PRJ-2026-HB';

INSERT IGNORE INTO financial_metric_definition (id, project_id, code, name, category, unit, formula, status, payload_json)
SELECT CONCAT(id,'-JN'), 'PRJ-2026-JN', code, name, category, unit, formula, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-JN')) FROM financial_metric_definition WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO financial_metric_definition (id, project_id, code, name, category, unit, formula, status, payload_json)
SELECT CONCAT(id,'-ZX'), 'PRJ-2026-ZX', code, name, category, unit, formula, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-ZX')) FROM financial_metric_definition WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO financial_metric_definition (id, project_id, code, name, category, unit, formula, status, payload_json)
SELECT CONCAT(id,'-Y25'), 'PRJ-2025-HB', code, name, category, unit, formula, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-Y25')) FROM financial_metric_definition WHERE project_id='PRJ-2026-HB';

INSERT IGNORE INTO classification_rule_set (id, project_id, version, status, payload_json)
SELECT CONCAT(id,'-JN'), 'PRJ-2026-JN', version, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-JN')) FROM classification_rule_set WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO classification_rule_set (id, project_id, version, status, payload_json)
SELECT CONCAT(id,'-ZX'), 'PRJ-2026-ZX', version, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-ZX')) FROM classification_rule_set WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO classification_rule_set (id, project_id, version, status, payload_json)
SELECT CONCAT(id,'-Y25'), 'PRJ-2025-HB', version, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-Y25')) FROM classification_rule_set WHERE project_id='PRJ-2026-HB';

INSERT IGNORE INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json)
SELECT CONCAT(rule_id,'-JN'), 'PRJ-2026-JN', CONCAT(rule_set_id,'-JN'), rule_no, name, mode, group_code, status, formula, JSON_SET(COALESCE(payload_json,'{}'), '$.ruleId', CONCAT(rule_id,'-JN')) FROM classification_rule_item WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json)
SELECT CONCAT(rule_id,'-ZX'), 'PRJ-2026-ZX', CONCAT(rule_set_id,'-ZX'), rule_no, name, mode, group_code, status, formula, JSON_SET(COALESCE(payload_json,'{}'), '$.ruleId', CONCAT(rule_id,'-ZX')) FROM classification_rule_item WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json)
SELECT CONCAT(rule_id,'-Y25'), 'PRJ-2025-HB', CONCAT(rule_set_id,'-Y25'), rule_no, name, mode, group_code, status, formula, JSON_SET(COALESCE(payload_json,'{}'), '$.ruleId', CONCAT(rule_id,'-Y25')) FROM classification_rule_item WHERE project_id='PRJ-2026-HB';

INSERT IGNORE INTO audit_rule (rule_no, project_id, name, category, enabled, payload_json)
SELECT CONCAT(rule_no,'-JN'), 'PRJ-2026-JN', name, category, enabled, JSON_SET(COALESCE(payload_json,'{}'), '$.ruleNo', CONCAT(rule_no,'-JN')) FROM audit_rule WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO audit_rule (rule_no, project_id, name, category, enabled, payload_json)
SELECT CONCAT(rule_no,'-ZX'), 'PRJ-2026-ZX', name, category, enabled, JSON_SET(COALESCE(payload_json,'{}'), '$.ruleNo', CONCAT(rule_no,'-ZX')) FROM audit_rule WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO audit_rule (rule_no, project_id, name, category, enabled, payload_json)
SELECT CONCAT(rule_no,'-Y25'), 'PRJ-2025-HB', name, category, enabled, JSON_SET(COALESCE(payload_json,'{}'), '$.ruleNo', CONCAT(rule_no,'-Y25')) FROM audit_rule WHERE project_id='PRJ-2026-HB';

INSERT IGNORE INTO audit_procedure (id, project_id, code, name, payload_json)
SELECT CONCAT(id,'-JN'), 'PRJ-2026-JN', code, name, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-JN')) FROM audit_procedure WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO audit_procedure (id, project_id, code, name, payload_json)
SELECT CONCAT(id,'-ZX'), 'PRJ-2026-ZX', code, name, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-ZX')) FROM audit_procedure WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO audit_procedure (id, project_id, code, name, payload_json)
SELECT CONCAT(id,'-Y25'), 'PRJ-2025-HB', code, name, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-Y25')) FROM audit_procedure WHERE project_id='PRJ-2026-HB';

INSERT IGNORE INTO risk_dimension (project_id, code, name, enabled, payload_json)
SELECT 'PRJ-2026-JN', code, name, enabled, payload_json FROM risk_dimension WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO risk_dimension (project_id, code, name, enabled, payload_json)
SELECT 'PRJ-2026-ZX', code, name, enabled, payload_json FROM risk_dimension WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO risk_dimension (project_id, code, name, enabled, payload_json)
SELECT 'PRJ-2025-HB', code, name, enabled, payload_json FROM risk_dimension WHERE project_id='PRJ-2026-HB';

INSERT IGNORE INTO professional_knowledge_entry (id, project_id, code, name, category, status, payload_json)
SELECT CONCAT(id,'-JN'), 'PRJ-2026-JN', code, name, category, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-JN')) FROM professional_knowledge_entry WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO professional_knowledge_entry (id, project_id, code, name, category, status, payload_json)
SELECT CONCAT(id,'-ZX'), 'PRJ-2026-ZX', code, name, category, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-ZX')) FROM professional_knowledge_entry WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO professional_knowledge_entry (id, project_id, code, name, category, status, payload_json)
SELECT CONCAT(id,'-Y25'), 'PRJ-2025-HB', code, name, category, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-Y25')) FROM professional_knowledge_entry WHERE project_id='PRJ-2026-HB';

INSERT IGNORE INTO professional_reference (id, project_id, title, type, status, payload_json)
SELECT CONCAT(id,'-JN'), 'PRJ-2026-JN', title, type, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-JN')) FROM professional_reference WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO professional_reference (id, project_id, title, type, status, payload_json)
SELECT CONCAT(id,'-ZX'), 'PRJ-2026-ZX', title, type, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-ZX')) FROM professional_reference WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO professional_reference (id, project_id, title, type, status, payload_json)
SELECT CONCAT(id,'-Y25'), 'PRJ-2025-HB', title, type, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-Y25')) FROM professional_reference WHERE project_id='PRJ-2026-HB';

INSERT IGNORE INTO config_knowledge_gap (id, project_id, name, status, payload_json)
SELECT CONCAT(id,'-JN'), 'PRJ-2026-JN', name, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-JN')) FROM config_knowledge_gap WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO config_knowledge_gap (id, project_id, name, status, payload_json)
SELECT CONCAT(id,'-ZX'), 'PRJ-2026-ZX', name, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-ZX')) FROM config_knowledge_gap WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO config_knowledge_gap (id, project_id, name, status, payload_json)
SELECT CONCAT(id,'-Y25'), 'PRJ-2025-HB', name, status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-Y25')) FROM config_knowledge_gap WHERE project_id='PRJ-2026-HB';

INSERT IGNORE INTO credit_product (id, project_id, code, name, status, publish_status, version, payload_json)
SELECT CONCAT(id,'-JN'), 'PRJ-2026-JN', code, name, status, publish_status, version, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-JN')) FROM credit_product WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO credit_product (id, project_id, code, name, status, publish_status, version, payload_json)
SELECT CONCAT(id,'-ZX'), 'PRJ-2026-ZX', code, name, status, publish_status, version, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-ZX')) FROM credit_product WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO credit_product (id, project_id, code, name, status, publish_status, version, payload_json)
SELECT CONCAT(id,'-Y25'), 'PRJ-2025-HB', code, name, status, publish_status, version, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-Y25')) FROM credit_product WHERE project_id='PRJ-2026-HB';

INSERT IGNORE INTO ai_item_extraction_config (id, project_id, item_key, item_name, config_status, payload_json)
SELECT CONCAT(id,'-JN'), 'PRJ-2026-JN', item_key, item_name, config_status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-JN')) FROM ai_item_extraction_config WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO ai_item_extraction_config (id, project_id, item_key, item_name, config_status, payload_json)
SELECT CONCAT(id,'-ZX'), 'PRJ-2026-ZX', item_key, item_name, config_status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-ZX')) FROM ai_item_extraction_config WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO ai_item_extraction_config (id, project_id, item_key, item_name, config_status, payload_json)
SELECT CONCAT(id,'-Y25'), 'PRJ-2025-HB', item_key, item_name, config_status, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-Y25')) FROM ai_item_extraction_config WHERE project_id='PRJ-2026-HB';

INSERT IGNORE INTO project_kb_doc (id, project_id, name, category, payload_json)
SELECT CONCAT(id,'-JN'), 'PRJ-2026-JN', name, category, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-JN')) FROM project_kb_doc WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO project_kb_doc (id, project_id, name, category, payload_json)
SELECT CONCAT(id,'-ZX'), 'PRJ-2026-ZX', name, category, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-ZX')) FROM project_kb_doc WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO project_kb_doc (id, project_id, name, category, payload_json)
SELECT CONCAT(id,'-Y25'), 'PRJ-2025-HB', name, category, JSON_SET(COALESCE(payload_json,'{}'), '$.id', CONCAT(id,'-Y25')) FROM project_kb_doc WHERE project_id='PRJ-2026-HB';

INSERT IGNORE INTO evaluation_standard_version (id, project_id, eval_year, version, status, payload_json)
SELECT CONCAT(id,'-JN'), 'PRJ-2026-JN', eval_year, version, status, payload_json FROM evaluation_standard_version WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO evaluation_standard_version (id, project_id, eval_year, version, status, payload_json)
SELECT CONCAT(id,'-ZX'), 'PRJ-2026-ZX', eval_year, version, status, payload_json FROM evaluation_standard_version WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO evaluation_standard_version (id, project_id, eval_year, version, status, payload_json)
SELECT CONCAT(id,'-Y25'), 'PRJ-2025-HB', eval_year, version, status, payload_json FROM evaluation_standard_version WHERE project_id='PRJ-2026-HB';

INSERT IGNORE INTO project_config_version (id, project_id, version, status, payload_json)
SELECT 'CFG-2026-JN-V1.2', 'PRJ-2026-JN', 'V1.2', '当前生效版本', JSON_SET(COALESCE(payload_json,'{}'), '$.id', 'CFG-2026-JN-V1.2', '$.version', 'V1.2', '$.scope', 'PRJ-2026-JN', '$.status', '当前生效版本') FROM project_config_version WHERE id='CFG-2026-Q3-V2.1';
INSERT IGNORE INTO project_config_version (id, project_id, version, status, payload_json)
SELECT 'CFG-2026-ZX-V1.0', 'PRJ-2026-ZX', 'V1.0', '当前生效版本', JSON_SET(COALESCE(payload_json,'{}'), '$.id', 'CFG-2026-ZX-V1.0', '$.version', 'V1.0', '$.scope', 'PRJ-2026-ZX', '$.status', '当前生效版本') FROM project_config_version WHERE id='CFG-2026-Q3-V2.1';
INSERT IGNORE INTO project_config_version (id, project_id, version, status, payload_json)
SELECT 'CFG-2025-V1.0', 'PRJ-2025-HB', 'V1.0', '当前生效版本', JSON_SET(COALESCE(payload_json,'{}'), '$.id', 'CFG-2025-V1.0', '$.version', 'V1.0', '$.scope', 'PRJ-2025-HB', '$.status', '当前生效版本') FROM project_config_version WHERE id='CFG-2026-Q3-V2.1';

INSERT IGNORE INTO config_change_log (id, project_id, at, actor, module, action, target, summary, status)
SELECT CONCAT(id,'-JN'), 'PRJ-2026-JN', at, actor, module, action, target, summary, status FROM config_change_log WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO config_change_log (id, project_id, at, actor, module, action, target, summary, status)
SELECT CONCAT(id,'-ZX'), 'PRJ-2026-ZX', at, actor, module, action, target, summary, status FROM config_change_log WHERE project_id='PRJ-2026-HB';
INSERT IGNORE INTO config_change_log (id, project_id, at, actor, module, action, target, summary, status)
SELECT CONCAT(id,'-Y25'), 'PRJ-2025-HB', at, actor, module, action, target, summary, status FROM config_change_log WHERE project_id='PRJ-2026-HB';

UPDATE task_config_snapshot SET payload_json = JSON_SET(payload_json, '$.products', JSON_ARRAY('PROD-WC-JN','PROD-FA-JN')) WHERE id='TASK-2026-JN-Q3-T-V1';
UPDATE task_config_snapshot SET payload_json = JSON_SET(payload_json, '$.products', JSON_ARRAY('PROD-PF-ZX')) WHERE id='TASK-2026-ZX1-T-V1';
UPDATE credit_debt SET product_id = 'PROD-PF-ZX' WHERE task_id = 'TASK-2026-ZX1' AND product_id = 'PROD-PF';
UPDATE task_config_snapshot SET payload_json = JSON_SET(payload_json, '$.products', JSON_ARRAY('PROD-WC-Y25','PROD-FA-Y25')) WHERE id='TASK-2025-HB-T-V1';
