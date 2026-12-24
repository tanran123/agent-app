-- =============================================================================
-- 信审智核 完整库脚本（建库 + 演示数据）
-- 库名：credit_audit    字符集：utf8mb4
-- 登录演示账号：admin / kit2026
--
-- 同事执行（空库或新实例）：
--   mysql -u root -p < install_all.sql
--
-- 本文件按仓库 sql/ 顺序拼接：
--   001_schema.sql
--   002_seed.sql
--   003_more_debts.sql
--   004_fill_empty.sql
--   005_rules_products_import.sql
--   006_clone_config_library.sql
--
-- 若本机已有 credit_audit 且表已存在，CREATE TABLE 会报错。
-- 需要重灌时先备份，再执行：
--   DROP DATABASE IF EXISTS credit_audit;
-- =============================================================================


-- ---------- sql/001_schema.sql ----------
CREATE DATABASE IF NOT EXISTS credit_audit DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE credit_audit;

CREATE TABLE jurisdiction (
  code VARCHAR(16) NOT NULL PRIMARY KEY,
  label VARCHAR(64) NOT NULL,
  regulator VARCHAR(64) NOT NULL DEFAULT '',
  currency VARCHAR(8) NOT NULL DEFAULT '',
  currency_label VARCHAR(32) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE org_unit (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  name VARCHAR(128) NOT NULL,
  jurisdiction VARCHAR(16) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sample_version (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  jurisdiction VARCHAR(16) NOT NULL,
  version VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'draft'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sample_item (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  name VARCHAR(128) NOT NULL,
  note VARCHAR(255) NOT NULL DEFAULT '',
  updated_at VARCHAR(32) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sample_task (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  name VARCHAR(128) NOT NULL,
  source_path VARCHAR(512) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT 'open',
  result TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE app_role (
  id VARCHAR(16) NOT NULL PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  description VARCHAR(255) NOT NULL DEFAULT '',
  is_super TINYINT NOT NULL DEFAULT 0,
  status VARCHAR(8) NOT NULL DEFAULT 'on',
  menus_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE app_user (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  username VARCHAR(64) NOT NULL,
  name VARCHAR(64) NOT NULL,
  role_id VARCHAR(16) NOT NULL,
  dept VARCHAR(64) NOT NULL DEFAULT '',
  email VARCHAR(128) NOT NULL DEFAULT '',
  phone VARCHAR(32) NOT NULL DEFAULT '',
  password_hash CHAR(64) NOT NULL,
  status VARCHAR(8) NOT NULL DEFAULT 'on',
  orgs_json JSON NULL,
  last_login VARCHAR(32) NOT NULL DEFAULT '',
  UNIQUE KEY uk_app_user_username (username),
  KEY idx_app_user_role (role_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE login_log (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  at VARCHAR(32) NOT NULL,
  username VARCHAR(64) NOT NULL,
  name VARCHAR(64) NOT NULL DEFAULT '',
  ip VARCHAR(64) NOT NULL DEFAULT '',
  device VARCHAR(128) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL,
  reason VARCHAR(255) NOT NULL DEFAULT '',
  KEY idx_login_log_at (at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE operation_log (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  at VARCHAR(32) NOT NULL,
  actor VARCHAR(64) NOT NULL DEFAULT '',
  action VARCHAR(64) NOT NULL,
  target VARCHAR(128) NOT NULL DEFAULT '',
  note VARCHAR(255) NOT NULL DEFAULT '',
  KEY idx_operation_log_at (at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE llm_config (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  owner VARCHAR(64) NOT NULL,
  name VARCHAR(64) NOT NULL,
  provider VARCHAR(64) NOT NULL DEFAULT '',
  base_url VARCHAR(255) NOT NULL,
  model VARCHAR(64) NOT NULL,
  api_key VARCHAR(255) NOT NULL DEFAULT '',
  temperature DECIMAL(3, 1) NOT NULL DEFAULT 0.2,
  max_tokens INT NOT NULL DEFAULT 8192,
  timeout INT NOT NULL DEFAULT 60,
  status VARCHAR(8) NOT NULL DEFAULT 'on',
  is_default TINYINT NOT NULL DEFAULT 0,
  last_test VARCHAR(32) NOT NULL DEFAULT '',
  calls INT NOT NULL DEFAULT 0,
  KEY idx_llm_config_owner (owner)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_client (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL,
  short_name VARCHAR(64) NOT NULL DEFAULT '',
  type VARCHAR(32) NOT NULL DEFAULT '',
  group_name VARCHAR(128) NOT NULL DEFAULT '',
  profile VARCHAR(512) NOT NULL DEFAULT '',
  contact VARCHAR(64) NOT NULL DEFAULT '',
  phone VARCHAR(32) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT '正常',
  created_at VARCHAR(32) NOT NULL DEFAULT '',
  UNIQUE KEY uk_audit_client_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_project (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  no VARCHAR(32) NOT NULL DEFAULT '',
  client_id VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL,
  bank_name VARCHAR(128) NOT NULL DEFAULT '',
  institution VARCHAR(255) NOT NULL DEFAULT '',
  audit_type VARCHAR(32) NOT NULL DEFAULT '',
  scope VARCHAR(512) NOT NULL DEFAULT '',
  lead_name VARCHAR(64) NOT NULL DEFAULT '',
  mic_name VARCHAR(64) NOT NULL DEFAULT '',
  start_date VARCHAR(16) NOT NULL DEFAULT '',
  end_date VARCHAR(16) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT '执行中',
  updated_at VARCHAR(32) NOT NULL DEFAULT '',
  config_version VARCHAR(64) NOT NULL DEFAULT '',
  KEY idx_audit_project_client (client_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_task (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL,
  period_label VARCHAR(64) NOT NULL DEFAULT '',
  benchmark_date VARCHAR(16) NOT NULL DEFAULT '',
  objective VARCHAR(512) NOT NULL DEFAULT '',
  lead_name VARCHAR(64) NOT NULL DEFAULT '',
  mic_name VARCHAR(64) NOT NULL DEFAULT '',
  rule_version VARCHAR(64) NOT NULL DEFAULT '',
  config_version VARCHAR(64) NOT NULL DEFAULT '',
  config_locked_at VARCHAR(32) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT '待启动',
  updated_at VARCHAR(32) NOT NULL DEFAULT '',
  KEY idx_audit_task_project (project_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE credit_debt (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  debt_no VARCHAR(32) NOT NULL,
  task_id VARCHAR(32) NOT NULL,
  customer_id VARCHAR(32) NOT NULL DEFAULT '',
  customer_name VARCHAR(128) NOT NULL DEFAULT '',
  product_id VARCHAR(32) NOT NULL DEFAULT '',
  product_name VARCHAR(64) NOT NULL DEFAULT '',
  contract_no VARCHAR(64) NOT NULL DEFAULT '',
  balance_wan DECIMAL(14, 2) NOT NULL DEFAULT 0,
  overdue_days INT NOT NULL DEFAULT 0,
  bank_five_tier VARCHAR(16) NOT NULL DEFAULT '',
  bank_ecl_stage VARCHAR(16) NOT NULL DEFAULT '',
  review_status VARCHAR(16) NOT NULL DEFAULT '',
  suggested_class VARCHAR(16) NOT NULL DEFAULT '',
  suggested_stage VARCHAR(16) NOT NULL DEFAULT '',
  locked TINYINT NOT NULL DEFAULT 0,
  group_name VARCHAR(128) NOT NULL DEFAULT '',
  big_loan_type VARCHAR(64) NOT NULL DEFAULT '',
  branch VARCHAR(64) NOT NULL DEFAULT '',
  start_date VARCHAR(16) NOT NULL DEFAULT '',
  maturity_date VARCHAR(16) NOT NULL DEFAULT '',
  rate DECIMAL(8, 4) NOT NULL DEFAULT 0,
  guarantee_mode VARCHAR(32) NOT NULL DEFAULT '',
  guarantor VARCHAR(255) NOT NULL DEFAULT '',
  assignee VARCHAR(64) NOT NULL DEFAULT '',
  reviewer VARCHAR(64) NOT NULL DEFAULT '',
  profile_status VARCHAR(16) NOT NULL DEFAULT '',
  risk_level VARCHAR(8) NOT NULL DEFAULT '',
  conclusion_type VARCHAR(64) NOT NULL DEFAULT '',
  conclusion_basis VARCHAR(512) NOT NULL DEFAULT '',
  rules_hit_json JSON NULL,
  evidence_count INT NOT NULL DEFAULT 0,
  analysis_version VARCHAR(64) NOT NULL DEFAULT '',
  updated_at VARCHAR(32) NOT NULL DEFAULT '',
  review_json JSON NULL,
  KEY idx_credit_debt_task (task_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_project_member (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  name VARCHAR(64) NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT '',
  dept VARCHAR(64) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT '在岗',
  KEY idx_audit_project_member_project (project_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE business_log (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL DEFAULT '',
  task_id VARCHAR(32) NOT NULL DEFAULT '',
  at VARCHAR(32) NOT NULL DEFAULT '',
  actor VARCHAR(64) NOT NULL DEFAULT '',
  title VARCHAR(128) NOT NULL DEFAULT '',
  detail VARCHAR(512) NOT NULL DEFAULT '',
  KEY idx_business_log_project (project_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE standard_field (
  project_id VARCHAR(32) NOT NULL,
  field_key VARCHAR(64) NOT NULL,
  name VARCHAR(128) NOT NULL,
  category VARCHAR(64) NOT NULL DEFAULT '',
  entity_level VARCHAR(32) NOT NULL DEFAULT '',
  data_type VARCHAR(32) NOT NULL DEFAULT '',
  unit VARCHAR(16) NOT NULL DEFAULT '',
  required_rule VARCHAR(16) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT '草稿',
  source VARCHAR(32) NOT NULL DEFAULT '',
  payload_json JSON NULL,
  PRIMARY KEY (project_id, field_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE financial_account_standard (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL,
  statement VARCHAR(32) NOT NULL DEFAULT '',
  category VARCHAR(32) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT '启用',
  payload_json JSON NULL,
  KEY idx_financial_account_project (project_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE financial_metric_definition (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL,
  category VARCHAR(32) NOT NULL DEFAULT '',
  unit VARCHAR(16) NOT NULL DEFAULT '',
  formula VARCHAR(255) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT '启用',
  payload_json JSON NULL,
  KEY idx_financial_metric_project (project_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE classification_rule_set (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  version VARCHAR(32) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT '草稿',
  payload_json JSON NULL,
  KEY idx_classification_rule_set_project (project_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE classification_rule_item (
  rule_id VARCHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  rule_set_id VARCHAR(32) NOT NULL,
  rule_no VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL,
  mode VARCHAR(32) NOT NULL DEFAULT '',
  group_code VARCHAR(16) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT '停用',
  formula VARCHAR(512) NOT NULL DEFAULT '',
  payload_json JSON NULL,
  KEY idx_classification_rule_item_set (rule_set_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_rule (
  rule_no VARCHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL,
  category VARCHAR(32) NOT NULL DEFAULT '',
  enabled TINYINT NOT NULL DEFAULT 1,
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_procedure (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL,
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE risk_dimension (
  project_id VARCHAR(32) NOT NULL,
  code VARCHAR(8) NOT NULL,
  name VARCHAR(64) NOT NULL,
  enabled TINYINT NOT NULL DEFAULT 1,
  payload_json JSON NULL,
  PRIMARY KEY (project_id, code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE professional_knowledge_entry (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL,
  category VARCHAR(32) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE professional_reference (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  title VARCHAR(255) NOT NULL,
  type VARCHAR(32) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE config_knowledge_gap (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE project_config_version (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  version VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE config_change_log (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  at VARCHAR(32) NOT NULL DEFAULT '',
  actor VARCHAR(64) NOT NULL DEFAULT '',
  module VARCHAR(64) NOT NULL DEFAULT '',
  action VARCHAR(64) NOT NULL DEFAULT '',
  target VARCHAR(128) NOT NULL DEFAULT '',
  summary VARCHAR(512) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE credit_product (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  code VARCHAR(32) NOT NULL DEFAULT '',
  name VARCHAR(64) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT '',
  publish_status VARCHAR(16) NOT NULL DEFAULT '',
  version VARCHAR(32) NOT NULL DEFAULT '',
  payload_json JSON NULL,
  KEY idx_credit_product_project (project_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ai_item_extraction_config (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  item_key VARCHAR(64) NOT NULL,
  item_name VARCHAR(128) NOT NULL DEFAULT '',
  config_status VARCHAR(16) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE customer_master (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  customer_no VARCHAR(32) NOT NULL DEFAULT '',
  name VARCHAR(128) NOT NULL,
  group_name VARCHAR(128) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE credit_contract (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  contract_no VARCHAR(64) NOT NULL,
  customer_id VARCHAR(32) NOT NULL,
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE credit_group (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  name VARCHAR(128) NOT NULL,
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE import_batch (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  task_id VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT '',
  payload_json JSON NULL,
  KEY idx_import_batch_task (task_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE raw_file (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  task_id VARCHAR(32) NOT NULL,
  name VARCHAR(255) NOT NULL,
  parse_status VARCHAR(32) NOT NULL DEFAULT '',
  payload_json JSON NULL,
  KEY idx_raw_file_task (task_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE markdown_doc (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  task_id VARCHAR(32) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT '',
  match_status VARCHAR(16) NOT NULL DEFAULT '',
  body MEDIUMTEXT NULL,
  payload_json JSON NULL,
  KEY idx_markdown_doc_task (task_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE data_discrepancy (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  task_id VARCHAR(32) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE saved_audit_evidence (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  task_id VARCHAR(32) NOT NULL,
  debt_id VARCHAR(32) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE risk_profile (
  debt_id VARCHAR(32) NOT NULL PRIMARY KEY,
  task_id VARCHAR(32) NOT NULL,
  profile_status VARCHAR(16) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE profile_extraction_task (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  task_id VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE classification_analysis_task (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  task_id VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE classification_analysis (
  debt_id VARCHAR(32) NOT NULL PRIMARY KEY,
  task_id VARCHAR(32) NOT NULL,
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_judgment (
  debt_id VARCHAR(32) NOT NULL PRIMARY KEY,
  task_id VARCHAR(32) NOT NULL,
  review_status VARCHAR(16) NOT NULL DEFAULT '',
  locked TINYINT NOT NULL DEFAULT 0,
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE workpaper_section (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  task_id VARCHAR(32) NOT NULL,
  name VARCHAR(128) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE report_version (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  task_id VARCHAR(32) NOT NULL,
  version VARCHAR(16) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE archive_check_item (
  task_id VARCHAR(32) NOT NULL,
  id VARCHAR(16) NOT NULL,
  label VARCHAR(128) NOT NULL,
  done TINYINT NOT NULL DEFAULT 0,
  hint VARCHAR(128) NOT NULL DEFAULT '',
  PRIMARY KEY (task_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE project_kb_doc (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  name VARCHAR(255) NOT NULL,
  category VARCHAR(64) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_experience (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  scope VARCHAR(32) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ai_experience_discovery (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE professional_discussion (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE knowledge_gap (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  name VARCHAR(128) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE debt_snapshot (
  debt_id VARCHAR(32) NOT NULL PRIMARY KEY,
  financials_json JSON NULL,
  extractions_json JSON NULL,
  rules_json JSON NULL,
  evidences_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE task_config_snapshot (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  task_id VARCHAR(32) NOT NULL,
  version VARCHAR(32) NOT NULL DEFAULT '',
  source_version VARCHAR(64) NOT NULL DEFAULT '',
  payload_json JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE dict_type (
  code VARCHAR(32) NOT NULL PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  status VARCHAR(8) NOT NULL DEFAULT 'on'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE dict_item (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  type_code VARCHAR(32) NOT NULL,
  code VARCHAR(32) NOT NULL,
  label VARCHAR(64) NOT NULL,
  sort_no INT NOT NULL DEFAULT 0,
  status VARCHAR(8) NOT NULL DEFAULT 'on',
  KEY idx_dict_item_type (type_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE evaluation_standard_version (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(32) NOT NULL,
  eval_year VARCHAR(8) NOT NULL DEFAULT '',
  version VARCHAR(32) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT '当前',
  payload_json JSON NULL,
  KEY idx_evaluation_standard_project (project_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE evaluation_benchmark (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  version_id VARCHAR(32) NOT NULL,
  industry_code VARCHAR(32) NOT NULL DEFAULT '',
  industry_name VARCHAR(128) NOT NULL DEFAULT '',
  metric_code VARCHAR(32) NOT NULL DEFAULT '',
  metric_name VARCHAR(128) NOT NULL DEFAULT '',
  unit VARCHAR(16) NOT NULL DEFAULT '',
  direction VARCHAR(16) NOT NULL DEFAULT '',
  excellent VARCHAR(32) NOT NULL DEFAULT '',
  good VARCHAR(32) NOT NULL DEFAULT '',
  medium VARCHAR(32) NOT NULL DEFAULT '',
  lower VARCHAR(32) NOT NULL DEFAULT '',
  poor VARCHAR(32) NOT NULL DEFAULT '',
  payload_json JSON NULL,
  KEY idx_evaluation_benchmark_version (version_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE evaluation_import_log (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  version_id VARCHAR(32) NOT NULL,
  at VARCHAR(32) NOT NULL DEFAULT '',
  actor VARCHAR(64) NOT NULL DEFAULT '',
  row_count INT NOT NULL DEFAULT 0,
  payload_json JSON NULL,
  KEY idx_evaluation_import_version (version_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE customer_financial_report (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  task_id VARCHAR(32) NOT NULL,
  customer_id VARCHAR(32) NOT NULL DEFAULT '',
  report_date VARCHAR(16) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT '待识别',
  payload_json JSON NULL,
  KEY idx_customer_financial_report_task (task_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE customer_financial_line (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  report_id VARCHAR(32) NOT NULL,
  account_code VARCHAR(32) NOT NULL DEFAULT '',
  current_value DECIMAL(18, 4) NULL,
  prior_value DECIMAL(18, 4) NULL,
  payload_json JSON NULL,
  KEY idx_customer_financial_line_report (report_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE customer_financial_metric (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  report_id VARCHAR(32) NOT NULL,
  metric_code VARCHAR(32) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT '待计算',
  payload_json JSON NULL,
  KEY idx_customer_financial_metric_report (report_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE financial_process_log (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  report_id VARCHAR(32) NOT NULL,
  at VARCHAR(32) NOT NULL DEFAULT '',
  action VARCHAR(64) NOT NULL DEFAULT '',
  payload_json JSON NULL,
  KEY idx_financial_process_log_report (report_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE token_log (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  at VARCHAR(32) NOT NULL,
  request_id VARCHAR(40) NOT NULL,
  model VARCHAR(64) NOT NULL,
  scene VARCHAR(64) NOT NULL DEFAULT '',
  user_name VARCHAR(64) NOT NULL DEFAULT '',
  org_name VARCHAR(64) NOT NULL DEFAULT '',
  prompt_tokens INT NOT NULL DEFAULT 0,
  completion_tokens INT NOT NULL DEFAULT 0,
  latency DECIMAL(8, 2) NOT NULL DEFAULT 0,
  status VARCHAR(16) NOT NULL DEFAULT 'success',
  KEY idx_token_log_at (at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- sql/002_seed.sql ----------
USE credit_audit;

INSERT INTO jurisdiction (code, label, regulator, currency, currency_label) VALUES
  ('DEMO', '示例辖区', '内部', 'CNY', '人民币');

INSERT INTO org_unit (id, name, jurisdiction) VALUES
  ('demo-org', '示例机构', 'DEMO');

INSERT INTO sample_version (id, jurisdiction, version, name, status) VALUES
  ('kv-demo-1', 'DEMO', 'DEMO-1', '示例版本', 'published');

INSERT INTO sample_item (id, name, note, updated_at) VALUES
  ('item-1', '示例记录', '对话可以把名称改掉', '');

INSERT INTO app_role (id, name, description, is_super, status, menus_json) VALUES
  ('R_ADMIN', '超级管理员', '框架演示', 1, 'on', JSON_ARRAY('*'));

INSERT INTO app_user (id, username, name, role_id, dept, password_hash, status, orgs_json) VALUES
  ('U_ADMIN', 'admin', '管理员', 'R_ADMIN', '平台', '5f9ae6827152b4cd4b53c6262b5d1212a106c382f716ed235be6b7975ffebd84', 'on', JSON_ARRAY('demo-org'));

INSERT INTO audit_client (id, code, name, short_name, type, group_name, profile, contact, phone, status, created_at) VALUES
  ('AC-001', 'BK-HSB-001', '中国建设银行股份有限公司', '建行', '股份制银行', '中国建设银行', '全国性股份制商业银行，对公信贷聚焦先进制造、基建能源、房地产及供应链贸易融资。', '赵启明（内审部总经理）', '021-6880-3102', '正常', '2025-11-10'),
  ('AC-002', 'BK-JNR-002', '江苏银行股份有限公司', '江苏银行', '股份制银行', '江苏银行', '长三角区域重点商业银行，以县域制造业、涉农龙头企业及园区技改固定资产贷款为主。', '钱志远（风险合规部副总）', '0512-6522-8810', '正常', '2026-01-08'),
  ('AC-003', 'FL-XYJ-003', '渤海银行股份有限公司', '渤海银行', '股份制银行', '渤海银行', '全国性股份制商业银行，对公信贷聚焦先进制造、基建能源、房地产及供应链贸易融资，计划于2026年第四季度启动信贷资产风险专项审阅。', '孙慧敏（审计稽核部负责人）', '022-2339-4418', '正常', '2026-08-20');

INSERT INTO audit_project (id, no, client_id, name, bank_name, institution, audit_type, scope, lead_name, start_date, end_date, status, updated_at, config_version) VALUES
  ('PRJ-2026-HB', 'AUD-HSB-2026-01', 'AC-001', '建行对公信贷业务持续审计', '中国建设银行股份有限公司', '总行及华东、华南6家一级分行', '常规信贷审计', '覆盖流动资金贷款、固定资产贷款、项目融资贷款与贸易融资四大对公核心产品，统一维护跨季度复用的产品模板与规则库，按季度独立实施抽样审阅。', '周文涛（审计合伙人）', '2026-01-15', '2027-02-28', '执行中', '2026-10-12', 'CFG-2026.Q3-V2.2'),
  ('PRJ-2026-ZX', 'AUD-HSB-2026-02', 'AC-001', '建行房地产及大额集团授信专项核查', '中国建设银行股份有限公司', '总行授信管理部及重点分行', '专项信贷审计', '聚焦单户余额2亿元以上的房地产项目融资及跨分行集团关联客户穿透风险核查。', '周文涛（审计合伙人）', '2026-06-01', '2026-11-30', '执行中', '2026-10-08', 'CFG-2026-ZX-V1.0'),
  ('PRJ-2026-JN', 'AUD-JNR-2026-01', 'AC-002', '江苏银行对公制造业与技改贷款年度审计', '江苏银行股份有限公司', '总行公司金融部及苏南8家支行', '年度审计', '围绕县域制造业流动资金贷款与工业园区技改固定资产贷款开展风险分类准确性与资金用途穿透核查。', '王建国（项目合伙人）', '2026-03-01', '2026-12-31', '执行中', '2026-09-29', 'CFG-2026-JN-V1.2'),
  ('PRJ-2025-HB', 'AUD-HSB-2025-01', 'AC-001', '建行2025年度对公信贷审计', '中国建设银行股份有限公司', '总行及3家一级分行', '年度审计', '2025年度对公信贷资产质量、五级分类准确性与拨备充分性年度审计（已完成归档，只读）。', '周文涛（审计合伙人）', '2025-01-10', '2025-12-31', '已归档', '2025-12-30', 'CFG-2025-V1.0');

INSERT INTO audit_project_member (id, project_id, name, role, dept, status) VALUES ('PRJ-2026-HB-M1', 'PRJ-2026-HB', '周文涛', '项目负责人', '项目管理', '在岗');
INSERT INTO audit_project_member (id, project_id, name, role, dept, status) VALUES ('PRJ-2026-HB-M2', 'PRJ-2026-HB', '沈佳宁', '任务负责人', '审计组', '在岗');
INSERT INTO audit_project_member (id, project_id, name, role, dept, status) VALUES ('PRJ-2026-HB-M3', 'PRJ-2026-HB', '陈明轩', '复核人员', '复核组', '在岗');
INSERT INTO audit_project_member (id, project_id, name, role, dept, status) VALUES ('PRJ-2026-HB-M4', 'PRJ-2026-HB', '林思远', '审计人员', '审计组', '在岗');
INSERT INTO audit_project_member (id, project_id, name, role, dept, status) VALUES ('PRJ-2026-HB-M5', 'PRJ-2026-HB', '陆清扬', '知识管理员', '知识管理', '在岗');
INSERT INTO audit_project_member (id, project_id, name, role, dept, status) VALUES ('PRJ-2026-ZX-M1', 'PRJ-2026-ZX', '周文涛', '项目负责人', '项目管理', '在岗');
INSERT INTO audit_project_member (id, project_id, name, role, dept, status) VALUES ('PRJ-2026-ZX-M2', 'PRJ-2026-ZX', '陈明轩', '复核人员', '复核组', '在岗');
INSERT INTO audit_project_member (id, project_id, name, role, dept, status) VALUES ('PRJ-2026-ZX-M3', 'PRJ-2026-ZX', '林思远', '审计人员', '审计组', '在岗');
INSERT INTO audit_project_member (id, project_id, name, role, dept, status) VALUES ('PRJ-2026-JN-M1', 'PRJ-2026-JN', '王建国', '项目负责人', '项目管理', '在岗');
INSERT INTO audit_project_member (id, project_id, name, role, dept, status) VALUES ('PRJ-2026-JN-M2', 'PRJ-2026-JN', '沈佳宁', '任务负责人', '审计组', '在岗');
INSERT INTO audit_project_member (id, project_id, name, role, dept, status) VALUES ('PRJ-2026-JN-M3', 'PRJ-2026-JN', '林思远', '审计人员', '审计组', '在岗');
INSERT INTO audit_project_member (id, project_id, name, role, dept, status) VALUES ('PRJ-2025-HB-M1', 'PRJ-2025-HB', '周文涛', '项目负责人', '项目管理', '在岗');
INSERT INTO audit_project_member (id, project_id, name, role, dept, status) VALUES ('PRJ-2025-HB-M2', 'PRJ-2025-HB', '陈明轩', '复核人员', '复核组', '在岗');

INSERT INTO audit_task (id, project_id, name, period_label, benchmark_date, objective, lead_name, rule_version, config_version, config_locked_at, status, updated_at) VALUES
  ('TASK-2026-Q3', 'PRJ-2026-HB', '2026年第三季度对公信贷多产品审阅任务', '2026年第三季度', '2026-09-30', '针对四大对公信贷产品抽样借据开展资料完整性核查、客户与借据双层风险审阅、确定性规则检验及五级分类与ECL阶段复核。', '沈佳宁', 'V2.1', 'CFG-2026.Q3-V2.1', '2026-10-02 09:00', '执行中', '2026-10-12'),
  ('TASK-2026-Q2', 'PRJ-2026-HB', '2026年第二季度对公信贷半年度审阅任务', '2026年第二季度', '2026-06-30', '半年度对公信贷资产质量与拨备覆盖充分性审阅（已归档，版本锁定）。', '沈佳宁', 'RULE-2026.Q2-V1.8', 'CFG-2026-Q3-V2.0', '2026-07-03 10:00', '已归档', '2026-07-03'),
  ('TASK-2026-Q1', 'PRJ-2026-HB', '2026年第一季度对公信贷常规审阅任务', '2026年第一季度', '2026-03-31', '一季度开门红新增对公流动资金与固定资产贷款质量与授信合规核查（已完成归档）。', '沈佳宁', 'RULE-2026.Q1-V1.6', 'CFG-2026-Q1-V1.8', '2026-04-02 09:30', '已归档', '2026-04-02'),
  ('TASK-2026-ZX1', 'PRJ-2026-ZX', '房地产项目融资专项抽样核查', '2026年专项一期', '2026-08-31', '核查重点房地产开发贷款项目去化率、预售资金监管及烂尾隐患。', '陈明轩', 'RULE-2026.Q3-V2.0', 'CFG-2026-ZX-V1.0', '2026-09-05 09:00', '执行中', '2026-09-05'),
  ('TASK-2026-JN-Q3', 'PRJ-2026-JN', '江苏银行2026年第三季度制造业信贷抽样任务', '2026年第三季度', '2026-09-30', '针对流贷与技改固贷样本开展清单导入、用途核查与风险分类审计（待导入清单）。', '沈佳宁', 'RULE-2026.Q3-V2.0', 'CFG-2026-JN-V1.2', '2026-10-05 09:00', '待启动', '2026-10-05'),
  ('TASK-2025-HB', 'PRJ-2025-HB', '2025年度对公信贷审阅任务', '2025年度', '2025-12-31', '2025年度对公信贷资产质量年度审计（已归档）。', '周文涛', 'RULE-2025-V1.0', 'CFG-2025-V1.0', '2025-12-30 09:00', '已归档', '2025-12-30');

INSERT INTO task_config_snapshot (id, task_id, version, source_version, payload_json) VALUES ('TASK-2026-Q3-T-V1', 'TASK-2026-Q3', 'T-V1', 'CFG-2026-Q3-V2.1', '{"products":["PROD-WC","PROD-FA","PROD-PF","PROD-TF"],"members":["沈佳宁","陈明轩","林思远","陆清扬"],"steps":[{"id":"import","label":"审计清单管理","status":"done","desc":"3 个批次 · 有效 2 批 · 异常 1 批"},{"id":"docs","label":"审计资料中心","status":"done","desc":"原始文件 8 份 · MD 文档 7 份"},{"id":"extract","label":"AI 信息提取","status":"active","desc":"风险画像 6 笔 · 已确认 4 笔"},{"id":"debts","label":"借据审阅","status":"active","desc":"在审借据 6 笔 · 已锁定 2 笔"},{"id":"analysis","label":"AI 分析与审计判断","status":"active","desc":"分析任务 3 个 · 待复核 2 笔"},{"id":"deliverables","label":"成果与归档","status":"","desc":"底稿生成中 · 尚未归档"}],"ruleVersion":"RULE-2026.Q3-V2.0"}');
INSERT INTO task_config_snapshot (id, task_id, version, source_version, payload_json) VALUES ('TASK-2026-Q2-T-V1', 'TASK-2026-Q2', 'T-V1', 'CFG-2026-Q3-V2.0', '{"products":["PROD-WC","PROD-FA","PROD-PF"],"members":["沈佳宁","陈明轩","林思远"],"steps":[{"id":"import","label":"审计清单管理","status":"done","desc":"2 个批次 · 已确认"},{"id":"docs","label":"审计资料中心","status":"done","desc":"原始文件 5 份 · MD 文档 5 份"},{"id":"extract","label":"AI 信息提取","status":"done","desc":"风险画像 4 笔 · 全部确认"},{"id":"debts","label":"借据审阅","status":"done","desc":"在审借据 4 笔 · 全部锁定"},{"id":"analysis","label":"AI 分析与审计判断","status":"done","desc":"分析任务 1 个 · 分类差异 1 笔"},{"id":"deliverables","label":"成果与归档","status":"done","desc":"底稿已归档 · 报告已定稿"}],"ruleVersion":"RULE-2026.Q2-V1.8"}');
INSERT INTO task_config_snapshot (id, task_id, version, source_version, payload_json) VALUES ('TASK-2026-Q1-T-V1', 'TASK-2026-Q1', 'T-V1', 'CFG-2026-Q1-V1.8', '{"products":["PROD-WC","PROD-FA"],"members":["沈佳宁","陈明轩","林思远"],"steps":[],"ruleVersion":"RULE-2026.Q1-V1.6"}');
INSERT INTO task_config_snapshot (id, task_id, version, source_version, payload_json) VALUES ('TASK-2026-ZX1-T-V1', 'TASK-2026-ZX1', 'T-V1', 'CFG-2026-ZX-V1.0', '{"products":["PROD-PF"],"members":["陈明轩","林思远"],"steps":[{"id":"import","label":"审计清单管理","status":"active","desc":"1 个批次待确认"},{"id":"docs","label":"审计资料中心","status":"active","desc":"原始文件 3 份 · MD 文档 2 份"},{"id":"extract","label":"AI 信息提取","status":"","desc":"待资料导入完成"},{"id":"debts","label":"借据审阅","status":"","desc":"待提取完成"},{"id":"analysis","label":"AI 分析与审计判断","status":"","desc":"未开始"},{"id":"deliverables","label":"成果与归档","status":"","desc":"未开始"}],"ruleVersion":"RULE-2026.Q3-V2.0"}');
INSERT INTO task_config_snapshot (id, task_id, version, source_version, payload_json) VALUES ('TASK-2026-JN-Q3-T-V1', 'TASK-2026-JN-Q3', 'T-V1', 'CFG-2026-JN-V1.2', '{"products":["PROD-WC","PROD-FA"],"members":["沈佳宁","林思远"],"steps":[],"ruleVersion":"RULE-2026.Q3-V2.0"}');
INSERT INTO task_config_snapshot (id, task_id, version, source_version, payload_json) VALUES ('TASK-2025-HB-T-V1', 'TASK-2025-HB', 'T-V1', 'CFG-2025-V1.0', '{"products":["PROD-WC","PROD-FA"],"members":["周文涛","陈明轩"],"steps":[],"ruleVersion":"RULE-2025-V1.0"}');

INSERT INTO credit_debt (id, debt_no, task_id, customer_id, customer_name, product_id, product_name, contract_no, balance_wan, overdue_days, bank_five_tier, bank_ecl_stage, review_status, suggested_class, suggested_stage, locked, group_name, big_loan_type, branch, start_date, maturity_date, rate, guarantee_mode, guarantor, assignee, reviewer, profile_status, risk_level, conclusion_type, conclusion_basis, rules_hit_json, evidence_count, analysis_version, updated_at) VALUES
  ('DEBT-001', 'JJ-2026-WC01', 'TASK-2026-Q3', 'CUS-10001', '东海精密机械制造有限公司', 'PROD-WC', '流动资金贷款', 'HT-SH-2025-0881', 9500, 38, '正常', '第一阶段', '审阅中', '关注', '第二阶段', 0, '东海重工控股集团', '一般流动资金贷款', '上海分行嘉定支行', '2025-11-15', '2026-11-14', 4.35, '抵押+保证', '安亭工业园2号标准厂房；东海重工控股集团有限公司', '林思远', '陈明轩', '待确认', '高', '分类下调（正常→次级）', '本息实质逾期38天、欠息103.3万元；拆分自主支付规避受托支付且资金回流关联方，触发 R001/RISK_BORROWER_004 分类下限。', '["R001","R002","RISK_BORROWER_004","HYB_GUAR_001"]', 4, 'ANA-2026Q3-001', '2026-10-15 16:20'),
  ('DEBT-002', 'JJ-2026-TF01', 'TASK-2026-Q3', 'CUS-10001', '东海精密机械制造有限公司', 'PROD-TF', '贸易融资', 'HT-SH-2026-0219', 4000, 0, '正常', '第一阶段', '待补充资料', '关注', '第二阶段', 0, '东海重工控股集团', '保理融资', '上海分行嘉定支行', '2026-04-20', '2026-10-15', 4.1, '质押', '对宏达国际供应链应收账款质押（4,600万元）', '林思远', '陈明轩', '待核实', '中', '分类下调（正常→关注）', '未提供增值税发票与物流签收单，交易对手实缴资本为0且疑似关联方，保理回款专户余额仅18万元。', '["RISK_BORROWER_004","AI_OPINION_003"]', 3, 'ANA-2026Q3-001', '2026-10-15 10:05'),
  ('DEBT-003', 'JJ-2026-PF01', 'TASK-2026-Q3', 'CUS-10002', '锦绣置业开发有限公司', 'PROD-PF', '房地产及项目融资贷款', 'HT-HZ-2024-0312', 29800, 0, '关注', '第二阶段', '待复核', '次级', '第三阶段', 0, '锦绣城市建设集团', '房地产开发贷款', '杭州分行滨江支行', '2024-09-01', '2027-08-19', 5.15, '抵押+保证', '锦绣云庭二期在建工程及土地使用权；锦绣城市建设集团有限公司', '林思远', '陈明轩', '已确认', '高', '分类下调（关注→次级）', '项目年去化率36%（低于50%警戒线）、资金到位率62%，因总包结算争议缓工28天，预售资金缺口3,600万元，触发 RISK_PROJECT_005。', '["RISK_PROJECT_005","RISK_FINANCIAL_002","STG_002"]', 3, 'ANA-2026Q3-002', '2026-10-15 14:10'),
  ('DEBT-004', 'JJ-2026-FA01', 'TASK-2026-Q3', 'CUS-10002', '锦绣置业开发有限公司', 'PROD-FA', '固定资产贷款', 'HT-HZ-2025-0518', 16200, 0, '关注', '第二阶段', '审阅中', '次级', '第三阶段', 0, '锦绣城市建设集团', '购置固定资产贷款', '杭州分行滨江支行', '2025-03-10', '2030-02-28', 4.75, '抵押', '锦绣商业中心已建成写字楼（出租率84%）', '林思远', '陈明轩', '已确认', '中', '维持银行分类（关注）', '借款人评级 BB- 且集团关联风险仍存，维持关注类/第二阶段；项目进度与资本金到位情况正常。', '["STG_001","RISK_GROUP_006"]', 2, 'ANA-2026Q3-002', '2026-10-14 17:30'),
  ('DEBT-005', 'JJ-2026-FA02', 'TASK-2026-Q3', 'CUS-10003', '华星新能源装备股份有限公司', 'PROD-FA', '固定资产贷款', 'HT-NJ-2024-0190', 18500, 145, '关注', '第二阶段', '待复核', '次级', '第三阶段', 0, '华星能源科技集团', '技术改造贷款', '南京分行江宁支行', '2024-06-01', '2028-05-11', 4.85, '抵押', '江宁二期产线专用设备及厂房（已被司法查封）', '林思远', '陈明轩', '已确认', '高', '分类下调（关注→次级）', '本息逾期145天（超90天底线），抵押设备被首封、评估值缩水44.6%，资产负债率96.37%，触发 R001/R005/RISK_PROJECT_005。', '["R001","R005","RISK_PROJECT_005","RISK_FINANCIAL_002","STG_002"]', 4, 'ANA-2026Q3-003', '2026-10-15 17:05'),
  ('DEBT-006', 'JJ-2026-WC02', 'TASK-2026-Q3', 'CUS-10004', '恒通冷链物流发展有限公司', 'PROD-WC', '流动资金贷款', 'HT-SZ-2026-0104', 8000, 0, '正常', '第一阶段', '已完成', '正常', '第一阶段', 1, '独立法人', '循环流动资金贷款', '深圳分行前海支行', '2026-02-20', '2027-02-17', 3.45, '信用', '国有核心企业信用免担保', '林思远', '陈明轩', '已确认', '低', '维持银行分类（正常）', '贷款用途与合同一致、受托支付凭证完整，无逾期欠息，征信记录良好，维持正常类/第一阶段。', '[]', 2, 'ANA-2026Q3-003', '2026-10-13 11:00');

INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'customerNo', '客户编号', '01 客户与主体基础', '客户级', '文本', '', '必填', '启用', 'Excel清单映射', '{"key":"customerNo","name":"客户编号","category":"01 客户与主体基础","entityLevel":"客户级","dataType":"文本","unit":"","requiredRule":"必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"银行核心系统唯一客户标识，用于跨产品清单导入时的客户主档去重与归集。","definition":"同一法人借款人在银行核心信贷系统的唯一客户代码。","sample":"KH202100881","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF","PROD-MA"],"refsRules":["RISK_GROUP_006"],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'customerName', '客户名称', '01 客户与主体基础', '客户级', '文本', '', '必填', '启用', 'Excel清单映射', '{"key":"customerName","name":"客户名称","category":"01 客户与主体基础","entityLevel":"客户级","dataType":"文本","unit":"","requiredRule":"必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"借款人法定全称，用于工商主体穿透、司法涉诉匹配与知识库文档归属。","definition":"","sample":"东海精密机械制造有限公司","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF","PROD-MA"],"refsRules":[],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'groupName', '所属集团名称', '01 客户与主体基础', '集团级', '文本', '', '选填', '启用', 'Excel清单映射', '{"key":"groupName","name":"所属集团名称","category":"01 客户与主体基础","entityLevel":"集团级","dataType":"文本","unit":"","requiredRule":"选填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"借款人归属企业集团名称，用于集团关联担保、母公司违约传染及集团集中度识别。","definition":"","sample":"东海重工控股集团","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF"],"refsRules":["RISK_GROUP_006"],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'industrySub', '所属行业（国民经济小类）', '01 客户与主体基础', '客户级', '文本', '', '必填', '启用', 'Excel清单映射', '{"key":"industrySub","name":"所属行业（国民经济小类）","category":"01 客户与主体基础","entityLevel":"客户级","dataType":"文本","unit":"","requiredRule":"必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"用于识别房地产、产能过剩等重点监管行业的差异化审计程序。","definition":"","sample":"通用设备制造业","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF"],"refsRules":[],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'latestInternalRating', '最新内部信用评级', '01 客户与主体基础', '客户级', '枚举', '', '选填', '启用', 'Excel清单映射', '{"key":"latestInternalRating","name":"最新内部信用评级","category":"01 客户与主体基础","entityLevel":"客户级","dataType":"枚举","unit":"","requiredRule":"选填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"银行内部评级结果，用于对比跨期评级下迁及违约概率变动。","definition":"","sample":"BBB+","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA"],"refsRules":["STG_001"],"dict":"internal_rating","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"internal_rating","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'bigLoanType', '银行原始大贷种', '02 贷款合同与借据要素', '合同级', '文本', '', '必填', '启用', 'Excel清单映射', '{"key":"bigLoanType","name":"银行原始大贷种","category":"02 贷款合同与借据要素","entityLevel":"合同级","dataType":"文本","unit":"","requiredRule":"必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"银行核心账务大贷种分类，用于映射至审计标准信贷产品。","definition":"","sample":"一般流动资金贷款","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF","PROD-MA"],"refsRules":[],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'contractNo', '借款合同编号', '02 贷款合同与借据要素', '合同级', '文本', '', '必填', '启用', 'Excel清单映射', '{"key":"contractNo","name":"借款合同编号","category":"02 贷款合同与借据要素","entityLevel":"合同级","dataType":"文本","unit":"","requiredRule":"必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"主借款合同唯一编号，用于挂接授信额度、约定用途及限制性条款。","definition":"","sample":"HT-SH-2025-0881","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF","PROD-MA"],"refsRules":[],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'debtNo', '借据编号', '02 贷款合同与借据要素', '借据级', '文本', '', '必填', '启用', 'Excel清单映射', '{"key":"debtNo","name":"借据编号","category":"02 贷款合同与借据要素","entityLevel":"借据级","dataType":"文本","unit":"","requiredRule":"必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"单笔放款借据唯一编号，是信贷审阅、规则计算、风险画像与底稿输出的核心主键。","definition":"","sample":"JJ-2026-WC01","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF","PROD-MA"],"refsRules":["RISK_RESTRUCTURE_001"],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'balanceWan', '贷款余额（万元）', '02 贷款合同与借据要素', '借据级', '金额(万元)', '万元', '必填', '启用', 'Excel清单映射', '{"key":"balanceWan","name":"贷款余额（万元）","category":"02 贷款合同与借据要素","entityLevel":"借据级","dataType":"金额(万元)","unit":"万元","requiredRule":"必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"截至数据基准日借据本金余额（折人民币万元），用于不良占比、抵质押率与敞口汇总。","definition":"","sample":"9500.00","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF","PROD-MA"],"refsRules":["R005","R006","RISK_FINANCIAL_002"],"dict":"","formula":"balanceWan >= 0 且 balanceWan <= contractAmountWan","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"2","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'interestRatePct', '执行年利率（%）', '02 贷款合同与借据要素', '借据级', '比例(%)', '%', '选填', '启用', 'Excel清单映射', '{"key":"interestRatePct","name":"执行年利率（%）","category":"02 贷款合同与借据要素","entityLevel":"借据级","dataType":"比例(%)","unit":"%","requiredRule":"选填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"当前执行年化利率水平，用于异常低息展期重组与利息覆盖倍数测算。","definition":"","sample":"4.35%","methods":["Excel清单映射"],"refsProducts":["PROD-WC"],"refsRules":[],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"2","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'startDate', '借据起息日', '03 期限与还款行为', '借据级', '日期', '', '必填', '启用', 'Excel清单映射', '{"key":"startDate","name":"借据起息日","category":"03 期限与还款行为","entityLevel":"借据级","dataType":"日期","unit":"","requiredRule":"必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"贷款实际放款起息日期，用于核对受托支付 T+7 流水窗口与借新还旧时间间隔。","definition":"","sample":"2025-11-15","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF","PROD-MA"],"refsRules":[],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'maturityDate', '借据到期日', '03 期限与还款行为', '借据级', '日期', '', '必填', '启用', 'Excel清单映射', '{"key":"maturityDate","name":"借据到期日","category":"03 期限与还款行为","entityLevel":"借据级","dataType":"日期","unit":"","requiredRule":"必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"贷款约定到期日，用于测算剩余期限、展期判定与集中到期偿债压力。","definition":"","sample":"2026-11-14","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF","PROD-MA"],"refsRules":["RISK_RESTRUCTURE_001"],"dict":"","formula":"maturityDate > startDate","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'overdueDays', '本息逾期天数', '03 期限与还款行为', '借据级', '数值', '天', '必填', '启用', 'Excel清单映射', '{"key":"overdueDays","name":"本息逾期天数","category":"03 期限与还款行为","entityLevel":"借据级","dataType":"数值","unit":"天","requiredRule":"必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"截至基准日借据本金或利息逾期天数（孰高口径），触发五级分类与 ECL 阶段硬性底线规则。","definition":"max(本金逾期天数, 利息逾期天数)；核心系统挂账掩盖欠息的，以审计核实层确认的真实逾期天数为准。","sample":"38","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF","PROD-MA"],"refsRules":["R001","R002","STG_001","STG_002"],"dict":"","formula":"max(principalOverdueDays, interestOverdueDays)","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"0","rangeMode":"range","min":"0","max":"3650","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":["企业绩效评价标准 · 逾期风险"],"refsWorkpapers":["WP-03 逾期与分类底稿"]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'guaranteeMode', '主要担保方式', '04 担保与抵质押物', '借据级', '枚举', '', '必填', '启用', 'Excel清单映射', '{"key":"guaranteeMode","name":"主要担保方式","category":"04 担保与抵质押物","entityLevel":"借据级","dataType":"枚举","unit":"","requiredRule":"必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"借据主担保方式，决定担保核查程序适用范围。","definition":"","sample":"抵押+保证","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF"],"refsRules":["STG_002","R005"],"dict":"guarantee_mode","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"guarantee_mode","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'guarantorNames', '保证人/押品名称', '04 担保与抵质押物', '借据级', '多值', '', '条件必填', '启用', 'Excel清单映射', '{"key":"guarantorNames","name":"保证人/押品名称","category":"04 担保与抵质押物","entityLevel":"借据级","dataType":"多值","unit":"","requiredRule":"条件必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"担保方式非信用时必填，记录全部保证人或核心抵质押物名称，支持多值拆分。","definition":"","sample":"东海重工控股集团、安亭工业园2号标准厂房","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF"],"refsRules":["RISK_PROJECT_005","HYB_GUAR_001"],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'collateralAppraisedValueWan', '抵质押物最新评估值（万元）', '04 担保与抵质押物', '借据级', '金额(万元)', '万元', '条件必填', '启用', 'AI文档抽取', '{"key":"collateralAppraisedValueWan","name":"抵质押物最新评估值（万元）","category":"04 担保与抵质押物","entityLevel":"借据级","dataType":"金额(万元)","unit":"万元","requiredRule":"条件必填","status":"启用","source":"AI文档抽取","scope":"平台公共","desc":"最近一次有效评估报告确认的押品市场价值，用于计算抵质押率与第二还款来源覆盖率。","definition":"","sample":"11200.00","methods":["AI文档抽取"],"refsProducts":["PROD-FA","PROD-PF"],"refsRules":["R005"],"dict":"","formula":"","extractionRequirement":"从抵押物评估报告、押品重估报告或贷后检查报告中提取抵质押物的最新评估价值（万元），注明评估基准日与评估机构；若存在司法查封或价值缩水，同时标注查封顺位与缩水比例。","knowledgeRefs":["PK-004","KB-REF-003"],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"ai","precision":"2","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'collateralCoverageRatio', '押品覆盖率（%）', '04 担保与抵质押物', '借据级', '比例(%)', '%', '选填', '草稿', '未设置', '{"key":"collateralCoverageRatio","name":"押品覆盖率（%）","category":"04 担保与抵质押物","entityLevel":"借据级","dataType":"比例(%)","unit":"%","requiredRule":"选填","status":"草稿","source":"未设置","scope":"项目级","desc":"押品经折价后的可变现价值与贷款余额之比，低于100%提示第二还款来源不足。","definition":"","sample":"82.5%","methods":[],"refsProducts":[],"refsRules":["R005"],"dict":"","formula":"(collateralAppraisedValueWan * (1 - haircutPct)) / balanceWan * 100","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"","precision":"2","rangeMode":"range","min":"0","max":"100","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'externalGuaranteeNplRatio', '对外担保不良余额占净资产比（%）', '04 担保与抵质押物', '客户级', '比例(%)', '%', '选填', '启用', 'AI文档抽取', '{"key":"externalGuaranteeNplRatio","name":"对外担保不良余额占净资产比（%）","category":"04 担保与抵质押物","entityLevel":"客户级","dataType":"比例(%)","unit":"%","requiredRule":"选填","status":"启用","source":"AI文档抽取","scope":"平台公共","desc":"借款人对外提供连带担保中已出现不良的金额占借款人净资产比例，用于混合型规则代偿风险测算。","definition":"","sample":"24.30%","methods":["AI文档抽取"],"refsProducts":[],"refsRules":["HYB_GUAR_001"],"dict":"","formula":"externalGuaranteeNplAmountWan / netAssetsWan * 100","extractionRequirement":"从人行企业征信报告与财务报表附注中提取借款人对外担保余额、其中已列入不良的担保金额，以及最新一期所有者权益（净资产），计算对外担保不良余额占净资产比例（%），保留两位小数并注明数据日期。","knowledgeRefs":["KB-REF-005","KB-REF-006"],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"ai","precision":"2","rangeMode":"range","min":"0","max":"100","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'ext.paymentMode', '支付方式', '05 资金用途与项目进度', '产品扩展级', '枚举', '', '条件必填', '启用', 'Excel清单映射', '{"key":"ext.paymentMode","name":"支付方式","category":"05 资金用途与项目进度","entityLevel":"产品扩展级","dataType":"枚举","unit":"","requiredRule":"条件必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"流动资金贷款受托支付或自主支付方式标识，用于核查拆分自主支付规避受托支付风险。","definition":"","sample":"自主支付","methods":["Excel清单映射"],"refsProducts":["PROD-WC"],"refsRules":["RISK_BORROWER_004"],"dict":"payment_mode","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"payment_mode","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'ext.actualPurposeMatched', '资金用途是否与合同一致', '05 资金用途与项目进度', '产品扩展级', '布尔', '', '选填', '启用', 'AI文档抽取', '{"key":"ext.actualPurposeMatched","name":"资金用途是否与合同一致","category":"05 资金用途与项目进度","entityLevel":"产品扩展级","dataType":"布尔","unit":"","requiredRule":"选填","status":"启用","source":"AI文档抽取","scope":"平台公共","desc":"经资金支付流水及收款人穿透核查后的贷款用途合规标识。","definition":"","sample":"false","methods":["AI文档抽取"],"refsProducts":["PROD-WC"],"refsRules":["RISK_BORROWER_004"],"dict":"","formula":"","extractionRequirement":"核对借款合同约定的资金用途与实际支付流水（收款人、金额、时间、摘要）是否一致；如存在拆分支付、回流关联方或流入禁止性领域，判定为 false 并摘录对应流水条目与金额。","knowledgeRefs":["PK-002","KB-REF-002"],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"ai","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'ext.projectName', '对应项目名称', '05 资金用途与项目进度', '产品扩展级', '文本', '', '条件必填', '启用', 'Excel清单映射', '{"key":"ext.projectName","name":"对应项目名称","category":"05 资金用途与项目进度","entityLevel":"产品扩展级","dataType":"文本","unit":"","requiredRule":"条件必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"固定资产贷款及项目融资对应的底层建设项目全称。","definition":"","sample":"锦绣云庭二期住宅开发项目","methods":["Excel清单映射"],"refsProducts":["PROD-FA","PROD-PF"],"refsRules":["RISK_PROJECT_005"],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'ext.capitalArrivalPct', '项目资本金到位率（%）', '05 资金用途与项目进度', '产品扩展级', '比例(%)', '%', '选填', '启用', 'Excel清单映射', '{"key":"ext.capitalArrivalPct","name":"项目资本金到位率（%）","category":"05 资金用途与项目进度","entityLevel":"产品扩展级","dataType":"比例(%)","unit":"%","requiredRule":"选填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"项目实际到位自有资本金占计划资本金比例，低于70%触发预警规则。","definition":"","sample":"62%","methods":["Excel清单映射"],"refsProducts":["PROD-FA","PROD-PF"],"refsRules":["RISK_PROJECT_005"],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"1","rangeMode":"range","min":"0","max":"100","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'ext.annualSellThroughPct', '项目年去化率/达产率（%）', '05 资金用途与项目进度', '产品扩展级', '比例(%)', '%', '选填', '启用', 'Excel清单映射', '{"key":"ext.annualSellThroughPct","name":"项目年去化率/达产率（%）","category":"05 资金用途与项目进度","entityLevel":"产品扩展级","dataType":"比例(%)","unit":"%","requiredRule":"选填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"房地产开发贷款年销售去化率或基建运营项目达产率，低于50%触发高风险预警。","definition":"","sample":"36%","methods":["Excel清单映射"],"refsProducts":["PROD-PF"],"refsRules":["RISK_PROJECT_005"],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"1","rangeMode":"range","min":"0","max":"100","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'ext.tradeContractNo', '基础贸易合同编号', '05 资金用途与项目进度', '产品扩展级', '文本', '', '条件必填', '启用', 'Excel清单映射', '{"key":"ext.tradeContractNo","name":"基础贸易合同编号","category":"05 资金用途与项目进度","entityLevel":"产品扩展级","dataType":"文本","unit":"","requiredRule":"条件必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"贸易融资对应的基础商品或服务购销合同编号。","definition":"","sample":"GC-2026-HD009","methods":["Excel清单映射"],"refsProducts":["PROD-TF"],"refsRules":[],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'ext.counterpartyName', '核心交易对手名称', '05 资金用途与项目进度', '产品扩展级', '文本', '', '条件必填', '启用', 'Excel清单映射', '{"key":"ext.counterpartyName","name":"核心交易对手名称","category":"05 资金用途与项目进度","entityLevel":"产品扩展级","dataType":"文本","unit":"","requiredRule":"条件必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"贸易融资交易对手（买方/卖方）全称，用于排查隐性关联贸易空转。","definition":"","sample":"宏达国际供应链贸易有限公司","methods":["Excel清单映射"],"refsProducts":["PROD-TF"],"refsRules":["RISK_BORROWER_004"],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'financials.debtRatio', '最新资产负债率（%）', '06 财务与偿债指标', '客户级', '比例(%)', '%', '选填', '启用', '财务配置库', '{"key":"financials.debtRatio","name":"最新资产负债率（%）","category":"06 财务与偿债指标","entityLevel":"客户级","dataType":"比例(%)","unit":"%","requiredRule":"选填","status":"启用","source":"财务配置库","scope":"平台公共","desc":"由财务报表提取或计算的客户最近一期资产负债率，高于75%触发杠杆预警。","definition":"","sample":"81.4%","methods":[],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF","PROD-MA"],"refsRules":["RISK_FINANCIAL_002"],"dict":"","formula":"totalLiabilitiesWan / totalAssetsWan * 100","extractionRequirement":"从最新一期审计报告或财务报表中提取总资产、总负债，计算资产负债率（%），保留两位小数；若报表未经审计，请在提取结果中注明。","knowledgeRefs":["PK-008","KB-REF-001"],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"financial","acquisitionMethod":"","precision":"2","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"metric","finRefId":"FM-001","finRefCode":"FM-001","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'financials.operatingCashFlow', '经营活动现金流净额（万元）', '06 财务与偿债指标', '客户级', '金额(万元)', '万元', '选填', '启用', 'AI文档抽取', '{"key":"financials.operatingCashFlow","name":"经营活动现金流净额（万元）","category":"06 财务与偿债指标","entityLevel":"客户级","dataType":"金额(万元)","unit":"万元","requiredRule":"选填","status":"启用","source":"AI文档抽取","scope":"平台公共","desc":"借款人最近一期经营活动产生的现金流量净额，用于评估第一还款来源。","definition":"","sample":"-2450.00","methods":["AI文档抽取"],"refsProducts":["PROD-WC","PROD-FA"],"refsRules":["RISK_FINANCIAL_002","STG_002"],"dict":"","formula":"","extractionRequirement":"从现金流量表中提取最近一期“经营活动产生的现金流量净额”（万元）；同时提取上一年度同期数据用于趋势对比，净额转负时标注转负期间。","knowledgeRefs":["PK-008"],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"ai","precision":"2","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'financials.netProfit', '净利润（万元）', '06 财务与偿债指标', '客户级', '金额(万元)', '万元', '选填', '启用', '财务配置库', '{"key":"financials.netProfit","name":"净利润（万元）","category":"06 财务与偿债指标","entityLevel":"客户级","dataType":"金额(万元)","unit":"万元","requiredRule":"选填","status":"启用","source":"财务配置库","scope":"平台公共","desc":"借款人最近一期归母/合并净利润，用于评估主营盈利趋势。","definition":"","sample":"-1180.00","methods":[],"refsProducts":["PROD-WC"],"refsRules":["RISK_FINANCIAL_002"],"dict":"","formula":"","extractionRequirement":"从利润表中提取最近一期净利润（万元），并提取近两年数据用于盈利趋势判断；若为负值请说明主要亏损原因。","knowledgeRefs":["PK-008"],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"financial","acquisitionMethod":"","precision":"2","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"metric","finRefId":"FM-005","finRefCode":"FM-005","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'bankFiveTier', '银行五级分类结果', '07 风险分类与外部征信', '借据级', '枚举', '', '必填', '启用', 'Excel清单映射', '{"key":"bankFiveTier","name":"银行五级分类结果","category":"07 风险分类与外部征信","entityLevel":"借据级","dataType":"枚举","unit":"","requiredRule":"必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"被审计银行在基准日认定的五级分类结果。","definition":"","sample":"正常","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF","PROD-MA"],"refsRules":["R006"],"dict":"five_tier","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"five_tier","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'bankEclStage', '银行ECL阶段划分', '07 风险分类与外部征信', '借据级', '枚举', '', '必填', '启用', 'Excel清单映射', '{"key":"bankEclStage","name":"银行ECL阶段划分","category":"07 风险分类与外部征信","entityLevel":"借据级","dataType":"枚举","unit":"","requiredRule":"必填","status":"启用","source":"Excel清单映射","scope":"平台公共","desc":"银行预期信用损失减值三阶段分类。","definition":"","sample":"第一阶段","methods":["Excel清单映射"],"refsProducts":["PROD-WC","PROD-FA","PROD-PF","PROD-TF","PROD-MA"],"refsRules":["STG_001","STG_002"],"dict":"ecl_stage","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"ecl_stage","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'restructureFlag', '债务重组/展期标记', '08 关联交易与重组特征', '借据级', '枚举', '', '选填', '停用', 'Excel清单映射', '{"key":"restructureFlag","name":"债务重组/展期标记","category":"08 关联交易与重组特征","entityLevel":"借据级","dataType":"枚举","unit":"","requiredRule":"选填","status":"停用","source":"Excel清单映射","scope":"平台公共","desc":"标识借据是否经历展期、借新还旧、减免本息或合同条款调整等债务重组特征。","definition":"","sample":"财务困难展期","methods":["Excel清单映射"],"refsProducts":[],"refsRules":["RISK_RESTRUCTURE_001","HYB_RESTRUCT_002"],"dict":"restructure_flag","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-09-18","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"restructure_flag","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'interestPayCycle', '结息周期', '03 期限与还款行为', '借据级', '枚举', '', '选填', '停用', 'Excel清单映射', '{"key":"interestPayCycle","name":"结息周期","category":"03 期限与还款行为","entityLevel":"借据级","dataType":"枚举","unit":"","requiredRule":"选填","status":"停用","source":"Excel清单映射","scope":"平台公共","desc":"结息频率（季/月/到期一次），用于识别欠息与实质逾期。","definition":"","sample":"季","methods":["Excel清单映射"],"refsProducts":[],"refsRules":[],"dict":"pay_cycle","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-09-18","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"excel","precision":"","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"pay_cycle","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'customerNplExposureRatio', '同一客户本行不良敞口占比（%）', '08 关联交易与重组特征', '客户级', '比例(%)', '%', '选填', '草稿', '未设置', '{"key":"customerNplExposureRatio","name":"同一客户本行不良敞口占比（%）","category":"08 关联交易与重组特征","entityLevel":"客户级","dataType":"比例(%)","unit":"%","requiredRule":"选填","status":"草稿","source":"未设置","scope":"项目级","desc":"同一非零售债务人在本行已划分为不良类的借据余额占其本行总敞口比例，超过10%触发全户联动不良规则。","definition":"","sample":"16.8%","methods":[],"refsProducts":[],"refsRules":["R006","RISK_GROUP_006"],"dict":"","formula":"sum(nplDebtBalanceWan) / sum(allDebtBalanceWan) * 100","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"","precision":"2","rangeMode":"range","min":"0","max":"100","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO standard_field (project_id, field_key, name, category, entity_level, data_type, unit, required_rule, status, source, payload_json) VALUES ('PRJ-2026-HB', 'projectStalledMonths', '项目连续停工月数', '05 资金用途与项目进度', '产品扩展级', '数值', '月', '选填', '草稿', '未设置', '{"key":"projectStalledMonths","name":"项目连续停工月数","category":"05 资金用途与项目进度","entityLevel":"产品扩展级","dataType":"数值","unit":"月","requiredRule":"选填","status":"草稿","source":"未设置","scope":"项目级","desc":"在建项目连续停工/缓工的月数，用于识别烂尾风险。","definition":"","sample":"2","methods":[],"refsProducts":["PROD-PF"],"refsRules":["RISK_PROJECT_005"],"dict":"","formula":"","extractionRequirement":"","knowledgeRefs":[],"updatedAt":"2026-10-12","updatedBy":"管理员","kind":"ordinary","acquisitionMethod":"","precision":"2","rangeMode":"unlimited","min":"","max":"","minBound":"≥","maxBound":"≤","dateGranularity":"DATE","dateMin":"","dateMax":"","maxLength":"","dictCode":"","finRefType":"","finRefId":"","finRefCode":"","refsStandards":[],"refsWorkpapers":[]}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-001', 'PRJ-2026-HB', 'FA-001', '货币资金', '资产负债表', '流动资产', '启用', '{"id":"FA-001","code":"FA-001","name":"货币资金","statement":"资产负债表","category":"流动资产","isPlatform":true,"status":"启用","definition":"库存现金、银行存款及其他货币资金期末余额。","extractionRequirement":"从资产负债表“货币资金”行提取期末余额（万元）。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-002', 'PRJ-2026-HB', 'FA-002', '应收账款', '资产负债表', '流动资产', '启用', '{"id":"FA-002","code":"FA-002","name":"应收账款","statement":"资产负债表","category":"流动资产","isPlatform":true,"status":"启用","definition":"因销售商品、提供劳务等经营活动应收取的款项。","extractionRequirement":"提取应收账款期末余额，并关注关联方应收款占比。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-003', 'PRJ-2026-HB', 'FA-003', '存货', '资产负债表', '流动资产', '启用', '{"id":"FA-003","code":"FA-003","name":"存货","statement":"资产负债表","category":"流动资产","isPlatform":true,"status":"启用","definition":"日常活动中持有以备出售的产成品、在产品及原材料等。","extractionRequirement":"提取存货期末余额；房地产企业包含开发成本与开发产品。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-004', 'PRJ-2026-HB', 'FA-004', '流动资产合计', '资产负债表', '流动资产', '启用', '{"id":"FA-004","code":"FA-004","name":"流动资产合计","statement":"资产负债表","category":"流动资产","isPlatform":true,"status":"启用","definition":"流动资产的合计金额。","extractionRequirement":"提取“流动资产合计”期末余额。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-005', 'PRJ-2026-HB', 'FA-005', '固定资产', '资产负债表', '非流动资产', '启用', '{"id":"FA-005","code":"FA-005","name":"固定资产","statement":"资产负债表","category":"非流动资产","isPlatform":true,"status":"启用","definition":"固定资产账面价值（原值减累计折旧与减值准备）。","extractionRequirement":"提取固定资产期末账面价值，并关注抵押、查封情况。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-006', 'PRJ-2026-HB', 'FA-006', '在建工程', '资产负债表', '非流动资产', '启用', '{"id":"FA-006","code":"FA-006","name":"在建工程","statement":"资产负债表","category":"非流动资产","isPlatform":true,"status":"启用","definition":"尚未完工的工程物资与在建工程账面价值。","extractionRequirement":"提取在建工程期末余额，关注缓工/停工项目是否计提减值。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-007', 'PRJ-2026-HB', 'FA-007', '资产总计', '资产负债表', '资产合计', '启用', '{"id":"FA-007","code":"FA-007","name":"资产总计","statement":"资产负债表","category":"资产合计","isPlatform":true,"status":"启用","definition":"资产总额。","extractionRequirement":"提取“资产总计”期末余额。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-008', 'PRJ-2026-HB', 'FA-008', '短期借款', '资产负债表', '流动负债', '启用', '{"id":"FA-008","code":"FA-008","name":"短期借款","statement":"资产负债表","category":"流动负债","isPlatform":true,"status":"启用","definition":"向银行或其他金融机构借入的期限在一年以内的借款。","extractionRequirement":"提取短期借款期末余额。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-009', 'PRJ-2026-HB', 'FA-009', '应付账款', '资产负债表', '流动负债', '启用', '{"id":"FA-009","code":"FA-009","name":"应付账款","statement":"资产负债表","category":"流动负债","isPlatform":true,"status":"启用","definition":"因采购商品、接受劳务等应支付的款项。","extractionRequirement":"提取应付账款期末余额。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-010', 'PRJ-2026-HB', 'FA-010', '合同负债', '资产负债表', '流动负债', '启用', '{"id":"FA-010","code":"FA-010","name":"合同负债","statement":"资产负债表","category":"流动负债","isPlatform":true,"status":"启用","definition":"已收或应收客户对价而应向客户转让商品的义务。","extractionRequirement":"提取合同负债期末余额（房地产企业预收房款通常计入本科目）。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-011', 'PRJ-2026-HB', 'FA-011', '流动负债合计', '资产负债表', '流动负债', '启用', '{"id":"FA-011","code":"FA-011","name":"流动负债合计","statement":"资产负债表","category":"流动负债","isPlatform":true,"status":"启用","definition":"流动负债的合计金额。","extractionRequirement":"提取“流动负债合计”期末余额。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-012', 'PRJ-2026-HB', 'FA-012', '负债合计', '资产负债表', '负债合计', '启用', '{"id":"FA-012","code":"FA-012","name":"负债合计","statement":"资产负债表","category":"负债合计","isPlatform":true,"status":"启用","definition":"负债总额。","extractionRequirement":"提取“负债合计”期末余额。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-013', 'PRJ-2026-HB', 'FA-013', '所有者权益合计', '资产负债表', '所有者权益', '启用', '{"id":"FA-013","code":"FA-013","name":"所有者权益合计","statement":"资产负债表","category":"所有者权益","isPlatform":true,"status":"启用","definition":"归属于母公司所有者权益与少数股东权益合计。","extractionRequirement":"提取“所有者权益合计”期末余额。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-014', 'PRJ-2026-HB', 'FA-014', '营业收入', '利润表', '收入', '启用', '{"id":"FA-014","code":"FA-014","name":"营业收入","statement":"利润表","category":"收入","isPlatform":true,"status":"启用","definition":"本期确认的营业收入。","extractionRequirement":"提取营业收入本期发生额，并提取上年同期数据。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-015', 'PRJ-2026-HB', 'FA-015', '净利润', '利润表', '利润', '启用', '{"id":"FA-015","code":"FA-015","name":"净利润","statement":"利润表","category":"利润","isPlatform":true,"status":"启用","definition":"本期实现的净利润。","extractionRequirement":"提取净利润本期发生额。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-016', 'PRJ-2026-HB', 'FA-016', '经营活动产生的现金流量净额', '现金流量表', '经营现金流', '启用', '{"id":"FA-016","code":"FA-016","name":"经营活动产生的现金流量净额","statement":"现金流量表","category":"经营现金流","isPlatform":true,"status":"启用","definition":"经营活动现金流入减流出后的净额。","extractionRequirement":"提取经营活动产生的现金流量净额。","updatedAt":"2026-10-08"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-017', 'PRJ-2026-HB', 'FA-017', '受限资金', '资产负债表', '流动资产', '启用', '{"id":"FA-017","code":"FA-017","name":"受限资金","statement":"资产负债表","category":"流动资产","isPlatform":false,"status":"启用","definition":"保证金、监管专户等使用受限的货币资金。","extractionRequirement":"从报表附注“货币资金”明细提取受限资金金额及受限原因。","updatedAt":"2026-10-11"}');
INSERT INTO financial_account_standard (id, project_id, code, name, statement, category, status, payload_json) VALUES ('FA-018', 'PRJ-2026-HB', 'FA-018', '对外担保余额', '附注', '或有事项', '停用', '{"id":"FA-018","code":"FA-018","name":"对外担保余额","statement":"附注","category":"或有事项","isPlatform":false,"status":"停用","definition":"企业对外提供的保证担保余额（含关联方）。","extractionRequirement":"从或有事项附注提取对外担保余额及被担保方。","updatedAt":"2026-09-20"}');
INSERT INTO financial_metric_definition (id, project_id, code, name, category, unit, formula, status, payload_json) VALUES ('FM-001', 'PRJ-2026-HB', 'FM-001', '资产负债率', '偿债能力', '%', '负债合计 / 资产总计 * 100', '启用', '{"id":"FM-001","code":"FM-001","name":"资产负债率","category":"偿债能力","unit":"%","isPlatform":true,"status":"启用","formula":"负债合计 / 资产总计 * 100","formulaTokens":["FA-012 负债合计","÷","FA-007 资产总计","×","100"],"definition":"反映企业长期偿债能力，高于75%提示杠杆偏高。","dependencies":["FA-012","FA-007"],"updatedAt":"2026-10-08"}');
INSERT INTO financial_metric_definition (id, project_id, code, name, category, unit, formula, status, payload_json) VALUES ('FM-002', 'PRJ-2026-HB', 'FM-002', '流动比率', '偿债能力', '倍', '流动资产合计 / 流动负债合计', '启用', '{"id":"FM-002","code":"FM-002","name":"流动比率","category":"偿债能力","unit":"倍","isPlatform":true,"status":"启用","formula":"流动资产合计 / 流动负债合计","formulaTokens":["FA-004 流动资产合计","÷","FA-011 流动负债合计"],"definition":"衡量短期偿债能力，一般参考值 1.5–2.0。","dependencies":["FA-004","FA-011"],"updatedAt":"2026-10-08"}');
INSERT INTO financial_metric_definition (id, project_id, code, name, category, unit, formula, status, payload_json) VALUES ('FM-003', 'PRJ-2026-HB', 'FM-003', '速动比率', '偿债能力', '倍', '(流动资产合计 - 存货) / 流动负债合计', '启用', '{"id":"FM-003","code":"FM-003","name":"速动比率","category":"偿债能力","unit":"倍","isPlatform":true,"status":"启用","formula":"(流动资产合计 - 存货) / 流动负债合计","formulaTokens":["(","FA-004 流动资产合计","-","FA-003 存货",")","÷","FA-011 流动负债合计"],"definition":"剔除存货后的短期偿债能力指标。","dependencies":["FA-004","FA-003","FA-011"],"updatedAt":"2026-10-08"}');
INSERT INTO financial_metric_definition (id, project_id, code, name, category, unit, formula, status, payload_json) VALUES ('FM-004', 'PRJ-2026-HB', 'FM-004', '经营活动现金流净额', '现金流', '万元', 'FA-016', '启用', '{"id":"FM-004","code":"FM-004","name":"经营活动现金流净额","category":"现金流","unit":"万元","isPlatform":true,"status":"启用","formula":"FA-016","formulaTokens":["FA-016 经营活动产生的现金流量净额"],"definition":"直接取数指标，反映第一还款来源。","dependencies":["FA-016"],"updatedAt":"2026-10-08"}');
INSERT INTO financial_metric_definition (id, project_id, code, name, category, unit, formula, status, payload_json) VALUES ('FM-005', 'PRJ-2026-HB', 'FM-005', '净利润', '盈利能力', '万元', 'FA-015', '启用', '{"id":"FM-005","code":"FM-005","name":"净利润","category":"盈利能力","unit":"万元","isPlatform":true,"status":"启用","formula":"FA-015","formulaTokens":["FA-015 净利润"],"definition":"直接取数指标。","dependencies":["FA-015"],"updatedAt":"2026-10-08"}');
INSERT INTO financial_metric_definition (id, project_id, code, name, category, unit, formula, status, payload_json) VALUES ('FM-006', 'PRJ-2026-HB', 'FM-006', '营业收入', '盈利能力', '万元', 'FA-014', '启用', '{"id":"FM-006","code":"FM-006","name":"营业收入","category":"盈利能力","unit":"万元","isPlatform":true,"status":"启用","formula":"FA-014","formulaTokens":["FA-014 营业收入"],"definition":"直接取数指标。","dependencies":["FA-014"],"updatedAt":"2026-10-08"}');
INSERT INTO financial_metric_definition (id, project_id, code, name, category, unit, formula, status, payload_json) VALUES ('FM-007', 'PRJ-2026-HB', 'FM-007', '利息保障倍数', '偿债能力', '倍', '(净利润 + 利息费用) / 利息费用', '启用', '{"id":"FM-007","code":"FM-007","name":"利息保障倍数","category":"偿债能力","unit":"倍","isPlatform":true,"status":"启用","formula":"(净利润 + 利息费用) / 利息费用","formulaTokens":["(","FA-015 净利润","+","利息费用",")","÷","利息费用"],"definition":"衡量企业支付利息的能力；利息费用取自利润表财务费用附注。","dependencies":["FA-015"],"updatedAt":"2026-10-08"}');
INSERT INTO financial_metric_definition (id, project_id, code, name, category, unit, formula, status, payload_json) VALUES ('FM-008', 'PRJ-2026-HB', 'FM-008', '现金流动负债比', '现金流', '%', 'FA-016 / FA-011 * 100', '启用', '{"id":"FM-008","code":"FM-008","name":"现金流动负债比","category":"现金流","unit":"%","isPlatform":true,"status":"启用","formula":"FA-016 / FA-011 * 100","formulaTokens":["FA-016 经营活动产生的现金流量净额","÷","FA-011 流动负债合计","×","100"],"definition":"经营活动现金流对流动负债的覆盖程度。","dependencies":["FA-016","FA-011"],"updatedAt":"2026-10-08"}');
INSERT INTO financial_metric_definition (id, project_id, code, name, category, unit, formula, status, payload_json) VALUES ('FM-009', 'PRJ-2026-HB', 'FM-009', '资产负债率（剔除合同负债）', '偿债能力', '%', '(负债合计 - 合同负债) / 资产总计 * 100', '启用', '{"id":"FM-009","code":"FM-009","name":"资产负债率（剔除合同负债）","category":"偿债能力","unit":"%","isPlatform":false,"status":"启用","formula":"(负债合计 - 合同负债) / 资产总计 * 100","formulaTokens":["(","FA-012 负债合计","-","FA-010 合同负债",")","÷","FA-007 资产总计","×","100"],"definition":"剔除预收房款影响后的资产负债率，用于房地产企业“三道红线”口径参考。","dependencies":["FA-012","FA-010","FA-007"],"updatedAt":"2026-10-11"}');
INSERT INTO financial_metric_definition (id, project_id, code, name, category, unit, formula, status, payload_json) VALUES ('FM-010', 'PRJ-2026-HB', 'FM-010', '有息负债率', '偿债能力', '%', '(短期借款 + 长期借款) / 负债合计 * 100', '草稿', '{"id":"FM-010","code":"FM-010","name":"有息负债率","category":"偿债能力","unit":"%","isPlatform":false,"status":"草稿","formula":"(短期借款 + 长期借款) / 负债合计 * 100","formulaTokens":["(","FA-008 短期借款","+","长期借款",")","÷","FA-012 负债合计","×","100"],"definition":"有息负债占全部负债比例（项目自定义指标，草稿）。","dependencies":["FA-008","FA-012"],"updatedAt":"2026-10-14"}');
INSERT INTO financial_metric_definition (id, project_id, code, name, category, unit, formula, status, payload_json) VALUES ('FM-011', 'PRJ-2026-HB', 'FM-011', '毛利率', '盈利能力', '%', '(营业收入 - 营业成本) / 营业收入 * 100', '已停用', '{"id":"FM-011","code":"FM-011","name":"毛利率","category":"盈利能力","unit":"%","isPlatform":false,"status":"已停用","formula":"(营业收入 - 营业成本) / 营业收入 * 100","formulaTokens":["(","FA-014 营业收入","-","营业成本",")","÷","FA-014 营业收入","×","100"],"definition":"毛利占营业收入比例（已停用）。","dependencies":["FA-014"],"updatedAt":"2026-09-22"}');
INSERT INTO classification_rule_set (id, project_id, version, status, payload_json) VALUES ('RSET-2026Q3-V22', 'PRJ-2026-HB', 'V2.2', '草稿', '{"id":"RSET-2026Q3-V22","version":"V2.2","status":"草稿","date":"2026-10-15","author":"赵磊（风控规则专家）","ruleCount":16,"note":"基于 V2.1 修订：调整 R001 逾期边界并试新增 R006_STRICT（发布前检出分类下限冲突）。","publishedAt":"","publishedBy":""}');
INSERT INTO classification_rule_set (id, project_id, version, status, payload_json) VALUES ('RSET-2026Q3-V21', 'PRJ-2026-HB', 'V2.1', '已发布', '{"id":"RSET-2026Q3-V21","version":"V2.1","status":"已发布","date":"2026-07-01","author":"张华（质量复核经理）","ruleCount":15,"note":"建立确定性规则、AI 辅助识别、混合型规则三模式治理体系，覆盖 8 大业务类别 15 条核心审阅规则。","publishedAt":"2026-06-28 16:30","publishedBy":"周文涛（项目合伙人）"}');
INSERT INTO classification_rule_set (id, project_id, version, status, payload_json) VALUES ('RSET-2026Q2-V20', 'PRJ-2026-HB', 'V2.0', '已归档', '{"id":"RSET-2026Q2-V20","version":"V2.0","status":"已归档","date":"2026-04-01","author":"张华（质量复核经理）","ruleCount":14,"note":"补充逾期 1–90 天关注下限规则与房地产项目停工/押品查封专项约束规则。","publishedAt":"2026-03-29 11:20","publishedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_set (id, project_id, version, status, payload_json) VALUES ('RSET-2026Q1-V10', 'PRJ-2026-HB', 'V1.0', '已归档', '{"id":"RSET-2026Q1-V10","version":"V1.0","status":"已归档","date":"2026-01-15","author":"周文涛（项目合伙人）","ruleCount":11,"note":"建立基础逾期分类规则（R001/R002）与 ECL 阶段划分规则（STG_001/STG_002）。","publishedAt":"2026-01-15 09:00","publishedBy":"周文涛（项目合伙人）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-22-001', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'R001', '本金或利息逾期超过90天', '确定性规则', 'G01', '启用', 'overdueDays > 90', '{"ruleId":"PRJ-CR-22-001","ruleNo":"R001","name":"本金或利息逾期超过90天","mode":"确定性规则","type":"五级分类约束规则","group":"G01","riskLevel":"高风险","status":"启用","version":"V2.2","inPublished":true,"hits":2,"formula":"overdueDays > 90","conditions":[{"fieldKey":"overdueDays","fieldLabel":"本息逾期天数","op":">","value":"90","unit":"天","pass":null}],"outcome":{"conclusion":"至少下调至次级类","stage":"第三阶段","riskFeature":"逾期超90天底线约束","suggestion":"下调至次级类并转入第三阶段，核实欠息与还款意愿"},"basis":"《商业银行金融资产风险分类办法》第十一条","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-002-V22', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'R002', '本金或利息逾期1—90天', '确定性规则', 'G01', '启用', 'overdueDays >= 1 and overdueDays <= 90', '{"ruleId":"PRJ-CR-002-V22","ruleNo":"R002","name":"本金或利息逾期1—90天","mode":"确定性规则","type":"五级分类约束规则","group":"G01","riskLevel":"中风险","status":"启用","version":"V2.2","inPublished":true,"hits":1,"formula":"overdueDays >= 1 and overdueDays <= 90","conditions":[{"fieldKey":"overdueDays","fieldLabel":"本息逾期天数","op":"between","value":"1,90","unit":"天"}],"outcome":{"conclusion":"至少下调至关注类","stage":"第二阶段","riskFeature":"逾期1—90天履约风险","suggestion":"下调至关注类，核实欠息原因与后续还款计划"},"basis":"《商业银行金融资产风险分类办法》第十条","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-003-V22', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'STG_001', '逾期超过30天信用风险显著增加', '确定性规则', 'G02', '启用', 'overdueDays > 30', '{"ruleId":"PRJ-CR-003-V22","ruleNo":"STG_001","name":"逾期超过30天信用风险显著增加","mode":"确定性规则","type":"ECL阶段划分规则","group":"G02","riskLevel":"中风险","status":"启用","version":"V2.2","inPublished":true,"hits":2,"formula":"overdueDays > 30","conditions":[{"fieldKey":"overdueDays","fieldLabel":"本息逾期天数","op":">","value":"30","unit":"天"}],"outcome":{"conclusion":"至少转入第二阶段","stage":"第二阶段","riskFeature":"信用风险显著增加","suggestion":"测算整个存续期预期信用损失"},"basis":"《企业会计准则第22号——金融工具确认和计量》","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-004-V22', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'STG_002', '发生信用减值或逾期超90天', '确定性规则', 'G02', '启用', 'overdueDays > 90 or creditImpaired = true', '{"ruleId":"PRJ-CR-004-V22","ruleNo":"STG_002","name":"发生信用减值或逾期超90天","mode":"确定性规则","type":"ECL阶段划分规则","group":"G02","riskLevel":"高风险","status":"启用","version":"V2.2","inPublished":true,"hits":2,"formula":"overdueDays > 90 or creditImpaired = true","conditions":[{"fieldKey":"overdueDays","fieldLabel":"本息逾期天数","op":">","value":"90","unit":"天"},{"fieldKey":"ext.actualPurposeMatched","fieldLabel":"资金用途与合同一致","op":"=","value":"false"}],"outcome":{"conclusion":"转入第三阶段","stage":"第三阶段","riskFeature":"已发生信用减值","suggestion":"单项评估预期信用损失并计提减值准备"},"basis":"《企业会计准则第22号》第四十条","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-011-V22', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'R005', '抵质押物折后覆盖率不足预警', '确定性规则', 'G06', '启用', 'collateralCoverageRatio < 100', '{"ruleId":"PRJ-CR-011-V22","ruleNo":"R005","name":"抵质押物折后覆盖率不足预警","mode":"确定性规则","type":"风险特征识别规则","group":"G06","riskLevel":"高风险","status":"启用","version":"V2.2","inPublished":true,"hits":1,"formula":"collateralCoverageRatio < 100","conditions":[{"fieldKey":"collateralCoverageRatio","fieldLabel":"押品覆盖率","op":"<","value":"100","unit":"%"}],"outcome":{"conclusion":"风险特征命中（不单独决定分类）","stage":"—","riskFeature":"第二还款来源不足","suggestion":"核验押品评估值、查封顺位与变现能力，评估补充担保"},"basis":"行内押品管理办法及审计程序 PROC-005","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-012-V22', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'R006', '同一非零售债务人本行不良敞口超10%联动规则', '确定性规则', 'G08', '启用', 'customerNplExposureRatio > 10', '{"ruleId":"PRJ-CR-012-V22","ruleNo":"R006","name":"同一非零售债务人本行不良敞口超10%联动规则","mode":"确定性规则","type":"五级分类约束规则","group":"G08","riskLevel":"高风险","status":"启用","version":"V2.2","inPublished":true,"hits":0,"formula":"customerNplExposureRatio > 10","conditions":[{"fieldKey":"customerNplExposureRatio","fieldLabel":"同一客户本行不良敞口占比","op":">","value":"10","unit":"%"}],"outcome":{"conclusion":"至少下调至次级类","stage":"第三阶段","riskFeature":"同一债务人不良联动","suggestion":"对该债务人在本行全部债权统一下调为不良"},"basis":"《商业银行金融资产风险分类办法》第十七条","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-005-V22', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'RISK_EXTERNAL_003', '外部融资存在不良或商票逾期', '确定性规则', 'G03', '启用', 'otherBankNonPerforming = true or otherBankOverdueCount > 0', '{"ruleId":"PRJ-CR-005-V22","ruleNo":"RISK_EXTERNAL_003","name":"外部融资存在不良或商票逾期","mode":"确定性规则","type":"风险特征识别规则","group":"G03","riskLevel":"中风险","status":"启用","version":"V2.2","inPublished":true,"hits":1,"formula":"otherBankNonPerforming = true or otherBankOverdueCount > 0","conditions":[{"fieldKey":"creditBureau.otherBankOverdueCount","fieldLabel":"他行逾期笔数","op":">","value":"0","unit":"笔"}],"outcome":{"conclusion":"风险特征命中（建议下调至关注类及以上）","stage":"第二阶段","riskFeature":"外部融资违约记录","suggestion":"核实他行逾期原因及是否触发交叉违约条款"},"basis":"人行征信报告核查程序 AP-002","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-006-V22', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'RISK_FINANCIAL_002', '经营现金流转负且盈利显著下滑', '确定性规则', 'G04', '启用', 'financials.operatingCashFlow < 0 and financials.netProfit < 0', '{"ruleId":"PRJ-CR-006-V22","ruleNo":"RISK_FINANCIAL_002","name":"经营现金流转负且盈利显著下滑","mode":"确定性规则","type":"风险特征识别规则","group":"G04","riskLevel":"高风险","status":"启用","version":"V2.2","inPublished":true,"hits":3,"formula":"financials.operatingCashFlow < 0 and financials.netProfit < 0","conditions":[{"fieldKey":"financials.operatingCashFlow","fieldLabel":"经营活动现金流净额","op":"<","value":"0","unit":"万元"},{"fieldKey":"financials.netProfit","fieldLabel":"净利润","op":"<","value":"0","unit":"万元"}],"outcome":{"conclusion":"风险特征命中（建议下调至关注类及以上）","stage":"第二阶段","riskFeature":"经营现金流与盈利双恶化","suggestion":"穿透分析第一还款来源，评估持续经营能力"},"basis":"审计程序 PROC-004 财务偿债能力穿透分析","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-22-007', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'RISK_BORROWER_004', '资金挪用回流关联方与主营开工不足语义识别', 'AI辅助识别', 'G05', '启用', 'AI语义识别：资金用途真实性（置信度 ≥ 0.80）', '{"ruleId":"PRJ-CR-22-007","ruleNo":"RISK_BORROWER_004","name":"资金挪用回流关联方与主营开工不足语义识别","mode":"AI辅助识别","type":"风险特征识别规则","group":"G05","riskLevel":"高风险","status":"启用","version":"V2.2","inPublished":true,"hits":2,"formula":"AI语义识别：资金用途真实性（置信度 ≥ 0.80）","conditions":[{"fieldKey":"ext.actualPurposeMatched","fieldLabel":"资金用途与合同一致","op":"=","value":"false"}],"outcome":{"conclusion":"风险特征命中（建议下调至关注类及以上）","stage":"第二阶段","riskFeature":"资金挪用/回流关联方","suggestion":"核验受托支付凭证、收款人关联关系及资金最终流向"},"basis":"《流动资金贷款管理办法》第二十六条；专业知识 PK-002","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-008-V22', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'RISK_PROJECT_005', '项目停工缓工或抵押物被司法查封', '确定性规则', 'G05', '启用', 'stalledOrDispute = true or collateralSeized = true', '{"ruleId":"PRJ-CR-008-V22","ruleNo":"RISK_PROJECT_005","name":"项目停工缓工或抵押物被司法查封","mode":"确定性规则","type":"五级分类约束规则","group":"G05","riskLevel":"高风险","status":"启用","version":"V2.2","inPublished":true,"hits":2,"formula":"stalledOrDispute = true or collateralSeized = true","conditions":[{"fieldKey":"ext.projectStalledMonths","fieldLabel":"项目连续停工月数","op":">=","value":"1","unit":"月"},{"fieldKey":"collateralSeized","fieldLabel":"抵押物被司法查封","op":"=","value":"true"}],"outcome":{"conclusion":"至少下调至次级类","stage":"第三阶段","riskFeature":"项目烂尾或押品被查封","suggestion":"下调分类并评估押品变现价值与缺口"},"basis":"《固定资产与房地产项目融资尽调及贷后管理指引（2026版）》","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-013-V22', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'HYB_GUAR_001', '对外担保不良余额占净资产超20%混合研判规则', '混合型规则', 'G06', '启用', 'externalGuaranteeNplRatio > 20 AND AI研判存在代偿可能', '{"ruleId":"PRJ-CR-013-V22","ruleNo":"HYB_GUAR_001","name":"对外担保不良余额占净资产超20%混合研判规则","mode":"混合型规则","type":"五级分类约束规则","group":"G06","riskLevel":"高风险","status":"启用","version":"V2.2","inPublished":true,"hits":1,"formula":"externalGuaranteeNplRatio > 20 AND AI研判存在代偿可能","conditions":[{"fieldKey":"externalGuaranteeNplRatio","fieldLabel":"对外担保不良余额占净资产比","op":">","value":"20","unit":"%"}],"outcome":{"conclusion":"至少下调至次级类","stage":"第三阶段","riskFeature":"或有负债代偿风险","suggestion":"取得被担保方偿债能力资料，测算代偿金额与影响"},"basis":"《银行保险机构关联交易管理办法》；专业知识 PK-006","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-009-V22', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'RISK_RESTRUCTURE_001', '重组贷款观察期与实质财务困难展期识别', '确定性规则', 'G07', '启用', 'restructureFlag != "" and restructureFlag != "无"', '{"ruleId":"PRJ-CR-009-V22","ruleNo":"RISK_RESTRUCTURE_001","name":"重组贷款观察期与实质财务困难展期识别","mode":"确定性规则","type":"五级分类约束规则","group":"G07","riskLevel":"中风险","status":"启用","version":"V2.2","inPublished":true,"hits":0,"formula":"restructureFlag != \\"\\" and restructureFlag != \\"无\\"","conditions":[{"fieldKey":"restructureFlag","fieldLabel":"债务重组/展期标记","op":"!=","value":"无"}],"outcome":{"conclusion":"至少下调至关注类（观察期内）","stage":"第二阶段","riskFeature":"展期或重组","suggestion":"核实重组原因是否属于财务困难，观察期内不得上调分类"},"basis":"《商业银行金融资产风险分类办法》第十六条","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-014-V22', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'HYB_RESTRUCT_002', '隐性借新还旧与过桥资金续贷穿透混合规则', '混合型规则', 'G07', '启用', '新发放贷款用于归还本行到期贷款 AND (资金来源异常 OR 借款人财务困难)', '{"ruleId":"PRJ-CR-014-V22","ruleNo":"HYB_RESTRUCT_002","name":"隐性借新还旧与过桥资金续贷穿透混合规则","mode":"混合型规则","type":"五级分类约束规则","group":"G07","riskLevel":"高风险","status":"启用","version":"V2.2","inPublished":true,"hits":0,"formula":"新发放贷款用于归还本行到期贷款 AND (资金来源异常 OR 借款人财务困难)","conditions":[{"fieldKey":"restructureFlag","fieldLabel":"债务重组/展期标记","op":"in","value":"借新还旧,过桥续贷"}],"outcome":{"conclusion":"至少下调至关注类","stage":"第二阶段","riskFeature":"隐性借新还旧","suggestion":"穿透新贷款资金流向，识别过桥资金与实质展期"},"basis":"《商业银行金融资产风险分类办法》第十六条","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-010-V22', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'RISK_GROUP_006', '集团重大诉讼及关联互保传染评估', '确定性规则', 'G08', '启用', 'groupLitigationCount > 0 or groupMutualGuarantee = true', '{"ruleId":"PRJ-CR-010-V22","ruleNo":"RISK_GROUP_006","name":"集团重大诉讼及关联互保传染评估","mode":"确定性规则","type":"辅助分析参数","group":"G08","riskLevel":"中风险","status":"启用","version":"V2.2","inPublished":true,"hits":2,"formula":"groupLitigationCount > 0 or groupMutualGuarantee = true","conditions":[{"fieldKey":"groupName","fieldLabel":"所属集团","op":"!=","value":"独立法人"}],"outcome":{"conclusion":"辅助分析参数（提示复核集团风险）","stage":"—","riskFeature":"集团关联风险","suggestion":"评估集团内互保与风险传染，必要时按集团口径统一分类"},"basis":"《商业银行金融资产风险分类办法》第十七条","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-015-V22', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'AI_OPINION_003', '外部司法失信、环保停产与实控人负面舆情识别', 'AI辅助识别', 'G08', '启用', 'AI识别外部司法失信/停产/负面舆情（置信度 ≥ 0.75）', '{"ruleId":"PRJ-CR-015-V22","ruleNo":"AI_OPINION_003","name":"外部司法失信、环保停产与实控人负面舆情识别","mode":"AI辅助识别","type":"风险特征识别规则","group":"G08","riskLevel":"中风险","status":"启用","version":"V2.2","inPublished":true,"hits":1,"formula":"AI识别外部司法失信/停产/负面舆情（置信度 ≥ 0.75）","conditions":[{"fieldKey":"externalOpinion","fieldLabel":"外部负面舆情/司法失信","op":"=","value":"存在"}],"outcome":{"conclusion":"风险特征命中（建议下调至关注类及以上）","stage":"第二阶段","riskFeature":"外部负面事件","suggestion":"核实司法失信、停产及实控人负面舆情对公司经营与还款能力的影响"},"basis":"专业知识 PK-006；外部司法与舆情核查程序","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）"}');
INSERT INTO classification_rule_item (rule_id, project_id, rule_set_id, rule_no, name, mode, group_code, status, formula, payload_json) VALUES ('PRJ-CR-22-012B', 'PRJ-2026-HB', 'RSET-2026Q3-V22', 'R006_STRICT', '同一非零售债务人本行不良敞口超10%（收紧至可疑类下限 · 演示下限冲突）', '确定性规则', 'G08', '启用', 'customerNplExposureRatio > 10', '{"ruleId":"PRJ-CR-22-012B","ruleNo":"R006_STRICT","name":"同一非零售债务人本行不良敞口超10%（收紧至可疑类下限 · 演示下限冲突）","mode":"确定性规则","type":"五级分类约束规则","group":"G08","riskLevel":"高风险","status":"启用","version":"V2.2","inPublished":false,"hits":0,"formula":"customerNplExposureRatio > 10","conditions":[{"fieldKey":"customerNplExposureRatio","fieldLabel":"同一客户本行不良敞口占比","op":">","value":"10","unit":"%"}],"outcome":{"conclusion":"至少下调至可疑类","stage":"第三阶段","riskFeature":"同一债务人不良联动（收紧口径）","suggestion":"按可疑类下限执行并评估是否需要更严格分类"},"basis":"项目组草稿收紧口径（待发布校验）","updatedAt":"2026-10-15","updatedBy":"赵磊（风控规则专家）","conflict":true}');
INSERT INTO audit_rule (rule_no, project_id, name, category, enabled, payload_json) VALUES ('AR-GEN-001', 'PRJ-2026-HB', '逾期天数真实性核实', '通用规则', 1, '{"ruleNo":"AR-GEN-001","name":"逾期天数真实性核实","category":"通用规则","mode":"确定性规则","dimension":"01 还款履约与贷款状态","products":"全部产品","desc":"比对银行台账逾期天数与还款流水/欠息明细，识别手工挂账或延后结息掩盖逾期。","enabled":true,"hits":2}');
INSERT INTO audit_rule (rule_no, project_id, name, category, enabled, payload_json) VALUES ('AR-GEN-002', 'PRJ-2026-HB', '五级分类与 ECL 阶段底线复核', '通用规则', 1, '{"ruleNo":"AR-GEN-002","name":"五级分类与 ECL 阶段底线复核","category":"通用规则","mode":"确定性规则","dimension":"08 五级分类标准与风险判断","products":"全部产品","desc":"核对借据分类与阶段是否满足监管底线（逾期90天至少次级、逾期30天至少第二阶段）。","enabled":true,"hits":4}');
INSERT INTO audit_rule (rule_no, project_id, name, category, enabled, payload_json) VALUES ('AR-GEN-003', 'PRJ-2026-HB', '财务偿债能力与经营现金流穿透', '通用规则', 1, '{"ruleNo":"AR-GEN-003","name":"财务偿债能力与经营现金流穿透","category":"通用规则","mode":"AI辅助","dimension":"03 财务状况与偿债能力","products":"全部产品","desc":"提取近两期财务报表，分析资产负债率、经营现金流、净利润趋势，识别第一还款来源恶化。","enabled":true,"hits":3}');
INSERT INTO audit_rule (rule_no, project_id, name, category, enabled, payload_json) VALUES ('AR-GEN-004', 'PRJ-2026-HB', '押品有效性、重估价值与司法查封核查', '通用规则', 1, '{"ruleNo":"AR-GEN-004","name":"押品有效性、重估价值与司法查封核查","category":"通用规则","mode":"确定性规则","dimension":"05 抵质押与第二还款来源","products":"全部产品","desc":"核验押品权属、评估值、折后覆盖率及查封顺位。","enabled":true,"hits":2}');
INSERT INTO audit_rule (rule_no, project_id, name, category, enabled, payload_json) VALUES ('AR-WC-001', 'PRJ-2026-HB', '流动资金受托支付拆分与回流核查', '产品规则', 1, '{"ruleNo":"AR-WC-001","name":"流动资金受托支付拆分与回流核查","category":"产品规则","mode":"确定性规则","dimension":"04 贷款用途与项目经营风险","products":"流动资金贷款","desc":"识别化整为零规避受托支付、资金回流集团或流入禁止性领域。","enabled":true,"hits":1}');
INSERT INTO audit_rule (rule_no, project_id, name, category, enabled, payload_json) VALUES ('AR-TF-001', 'PRJ-2026-HB', '贸易背景真实性五流合一核查', '产品规则', 1, '{"ruleNo":"AR-TF-001","name":"贸易背景真实性五流合一核查","category":"产品规则","mode":"AI辅助","dimension":"04 贷款用途与项目经营风险","products":"贸易融资","desc":"交叉核对贸易合同、增值税发票、物流单据、资金流与货物流。","enabled":true,"hits":1}');
INSERT INTO audit_rule (rule_no, project_id, name, category, enabled, payload_json) VALUES ('AR-FA-001', 'PRJ-2026-HB', '固定资产贷款资本金与进度匹配核查', '产品规则', 1, '{"ruleNo":"AR-FA-001","name":"固定资产贷款资本金与进度匹配核查","category":"产品规则","mode":"确定性规则","dimension":"04 贷款用途与项目经营风险","products":"固定资产贷款","desc":"核查资本金同比例到位、工程进度与放款进度匹配、超概算情况。","enabled":true,"hits":1}');
INSERT INTO audit_rule (rule_no, project_id, name, category, enabled, payload_json) VALUES ('AR-PF-001', 'PRJ-2026-HB', '房地产项目去化、预售监管与缓工核查', '产品规则', 1, '{"ruleNo":"AR-PF-001","name":"房地产项目去化、预售监管与缓工核查","category":"产品规则","mode":"确定性规则","dimension":"04 贷款用途与项目经营风险","products":"房地产及项目融资贷款","desc":"核查年去化率、预售资金监管专户与停工缓工情况。","enabled":true,"hits":1}');
INSERT INTO audit_rule (rule_no, project_id, name, category, enabled, payload_json) VALUES ('AR-DAT-001', 'PRJ-2026-HB', '跨产品清单数据差异核查', '数据规则', 0, '{"ruleNo":"AR-DAT-001","name":"跨产品清单数据差异核查","category":"数据规则","mode":"确定性规则","dimension":"03 财务状况与偿债能力","products":"全部产品","desc":"识别同一客户/借据在不同清单中的字段冲突，保留双源不静默覆盖。","enabled":false,"hits":0}');
INSERT INTO audit_procedure (id, project_id, code, name, payload_json) VALUES ('PROC-001', 'PRJ-2026-HB', 'AP-001', '贷款资金用途及受托支付流向核查程序', '{"id":"PROC-001","code":"AP-001","name":"贷款资金用途及受托支付流向核查程序","desc":"核实流动资金及贸易融资贷款是否按借款合同约定用途使用，识别化整为零规避受托支付、资金回流集团或流入禁止性领域等违规行为。","products":["PROD-WC","PROD-TF"],"dimensions":["05","04"],"rules":["AR-WC-001","AR-TF-001"],"fields":["debtNo","balanceWan","startDate","ext.paymentMode","ext.actualPurposeMatched"],"docs":["KB-PRJ-002","KB-PRJ-003"]}');
INSERT INTO audit_procedure (id, project_id, code, name, payload_json) VALUES ('PROC-002', 'PRJ-2026-HB', 'AP-002', '本息逾期核实与五级分类/ECL阶段底线复核程序', '{"id":"PROC-002","code":"AP-002","name":"本息逾期核实与五级分类/ECL阶段底线复核程序","desc":"核验银行信贷台账逾期天数真实性，排查手工挂账或延后结息掩盖逾期情形，并复核五级分类及 ECL 三阶段划分是否符合 11 号令底线标准。","products":[],"dimensions":["01","02","03","07"],"rules":["AR-GEN-001","AR-GEN-002"],"fields":["customerNo","debtNo","balanceWan","overdueDays","bankFiveTier","bankEclStage"],"docs":["KB-PRJ-001"]}');
INSERT INTO audit_procedure (id, project_id, code, name, payload_json) VALUES ('PROC-003', 'PRJ-2026-HB', 'AP-003', '固定资产与项目融资资本金、建设进度及去化核查程序', '{"id":"PROC-003","code":"AP-003","name":"固定资产与项目融资资本金、建设进度及去化核查程序","desc":"评估固定资产投资及房地产开发项目的资本金合规性、建设进度匹配度、销售去化及现金流自偿能力，及时识别停工烂尾风险。","products":["PROD-FA","PROD-PF"],"dimensions":["06","18"],"rules":["AR-FA-001","AR-PF-001"],"fields":["debtNo","balanceWan","ext.projectName","ext.capitalArrivalPct","ext.annualSellThroughPct"],"docs":["KB-PRJ-004","KB-PRJ-005"]}');
INSERT INTO audit_procedure (id, project_id, code, name, payload_json) VALUES ('PROC-004', 'PRJ-2026-HB', 'AP-004', '借款人财务偿债能力与经营现金流穿透分析程序', '{"id":"PROC-004","code":"AP-004","name":"借款人财务偿债能力与经营现金流穿透分析程序","desc":"通过对借款人近两期财务报表（合并及母公司口径）及审计报告的趋势分析，识别高杠杆、持续亏损、现金流恶化及表外隐性债务风险。","products":[],"dimensions":["10","11","12","14"],"rules":["AR-GEN-003"],"fields":["customerNo","customerName","financials.debtRatio","financials.operatingCashFlow","financials.netProfit"],"docs":["KB-PRJ-005"]}');
INSERT INTO audit_procedure (id, project_id, code, name, payload_json) VALUES ('PROC-005', 'PRJ-2026-HB', 'AP-005', '押品有效性、重估价值及司法查封顺位核查程序', '{"id":"PROC-005","code":"AP-005","name":"押品有效性、重估价值及司法查封顺位核查程序","desc":"核实抵质押物权属登记、重估价值公允性、抵质押率合规性及司法查封冻结状况，评估第二还款来源的实际缓释能力。","products":[],"dimensions":["15","16","20"],"rules":["AR-GEN-004"],"fields":["debtNo","balanceWan","guaranteeMode","guarantorNames","collateralAppraisedValueWan"],"docs":["KB-PRJ-006"]}');
INSERT INTO risk_dimension (project_id, code, name, enabled, payload_json) VALUES ('PRJ-2026-HB', '01', '还款履约与贷款状态', 1, '{"code":"01","name":"还款履约与贷款状态","desc":"逾期天数、欠息、展期与借新还旧","enabled":true}');
INSERT INTO risk_dimension (project_id, code, name, enabled, payload_json) VALUES ('PRJ-2026-HB', '02', '征信与外部融资风险', 1, '{"code":"02","name":"征信与外部融资风险","desc":"他行逾期、不良、对外担保与征信查询","enabled":true}');
INSERT INTO risk_dimension (project_id, code, name, enabled, payload_json) VALUES ('PRJ-2026-HB', '03', '财务状况与偿债能力', 1, '{"code":"03","name":"财务状况与偿债能力","desc":"资产负债率、盈利、经营现金流与偿债指标","enabled":true}');
INSERT INTO risk_dimension (project_id, code, name, enabled, payload_json) VALUES ('PRJ-2026-HB', '04', '贷款用途与项目经营风险', 1, '{"code":"04","name":"贷款用途与项目经营风险","desc":"受托支付、资金回流、项目进度与去化","enabled":true}');
INSERT INTO risk_dimension (project_id, code, name, enabled, payload_json) VALUES ('PRJ-2026-HB', '05', '抵质押与第二还款来源', 1, '{"code":"05","name":"抵质押与第二还款来源","desc":"押品评估、覆盖率、查封与保证人实力","enabled":true}');
INSERT INTO risk_dimension (project_id, code, name, enabled, payload_json) VALUES ('PRJ-2026-HB', '06', '债务重组与还款安排调整', 1, '{"code":"06","name":"债务重组与还款安排调整","desc":"展期、借新还旧、减免本息与过桥资金","enabled":true}');
INSERT INTO risk_dimension (project_id, code, name, enabled, payload_json) VALUES ('PRJ-2026-HB', '07', '借款人及集团风险特征', 1, '{"code":"07","name":"借款人及集团风险特征","desc":"集团关系、关联互保、实控人与舆情","enabled":true}');
INSERT INTO risk_dimension (project_id, code, name, enabled, payload_json) VALUES ('PRJ-2026-HB', '08', '五级分类标准与风险判断', 1, '{"code":"08","name":"五级分类标准与风险判断","desc":"分类下调依据、ECL 阶段与审计结论","enabled":true}');
INSERT INTO professional_knowledge_entry (id, project_id, code, name, category, status, payload_json) VALUES ('PK-001', 'PRJ-2026-HB', 'PK-001', '逾期超90天分类底线判定口径', '五级分类', '已确认', '{"id":"PK-001","code":"PK-001","name":"逾期超90天分类底线判定口径","category":"五级分类","status":"已确认","summary":"本金、利息或收益逾期超过90天至少归为次级类；逾期超过270天至少归为可疑类；以审计核实层确认的真实逾期天数为准。","content":"1. 逾期天数取本金逾期与利息逾期孰高；\\n2. 银行台账通过手工挂账、延后结息掩盖欠息的，应以还款流水与欠息明细复核后的天数为准；\\n3. 逾期超90天触发 R001（至少次级）与 STG_002（第三阶段）；\\n4. 逾期1–90天触发 R002（至少关注）与 STG_001（第二阶段）。","source":"《商业银行金融资产风险分类办法》第十一条","linkedRules":["R001","R002","STG_001","STG_002"],"updatedAt":"2026-09-20","updatedBy":"陆清扬"}');
INSERT INTO professional_knowledge_entry (id, project_id, code, name, category, status, payload_json) VALUES ('PK-002', 'PRJ-2026-HB', 'PK-002', '受托支付拆分与资金回流识别要点', '资金用途', '已确认', '{"id":"PK-002","code":"PK-002","name":"受托支付拆分与资金回流识别要点","category":"资金用途","status":"已确认","summary":"识别化整为零规避受托支付、T+2 日内回流关联方或流入禁止性领域的资金轨迹，重点核对收款人关联关系与贸易背景。","content":"核查步骤：\\n1. 取得借款合同约定用途与支付方式条款；\\n2. 提取放款后 T+7 日支付流水，关注单笔略低于受托支付起点的连续支付；\\n3. 穿透收款人工商股权与实控人，识别关联方；\\n4. 核对发票、合同、入库单与物流单据；\\n5. 形成资金流向图与违规事实描述，引用原件页码。","source":"《流动资金贷款管理办法》第二十六条；项目经验","linkedRules":["RISK_BORROWER_004","AR-WC-001"],"updatedAt":"2026-10-02","updatedBy":"林思远"}');
INSERT INTO professional_knowledge_entry (id, project_id, code, name, category, status, payload_json) VALUES ('PK-003', 'PRJ-2026-HB', 'PK-003', '项目去化率与缓工风险研判', '项目融资', '已确认', '{"id":"PK-003","code":"PK-003","name":"项目去化率与缓工风险研判","category":"项目融资","status":"已确认","summary":"年去化率低于50%、资本金到位率低于70%、因结算争议缓工超过1个月的房地产项目，应重点核查交付与现金流缺口。","content":"1. 获取监理报告、预售资金监管账户流水与去化统计表；\\n2. 计算资金缺口 = 剩余建安工程款 - 监管账户余额；\\n3. 核查是否存在停工缓工、总包诉讼、交付延期；\\n4. 命中 RISK_PROJECT_005 时至少下调至次级类。","source":"《固定资产与房地产项目融资尽调及贷后管理指引（2026版）》","linkedRules":["RISK_PROJECT_005","AR-PF-001"],"updatedAt":"2026-10-05","updatedBy":"林思远"}');
INSERT INTO professional_knowledge_entry (id, project_id, code, name, category, status, payload_json) VALUES ('PK-004', 'PRJ-2026-HB', 'PK-004', '押品查封与价值重估核查', '担保与押品', '已确认', '{"id":"PK-004","code":"PK-004","name":"押品查封与价值重估核查","category":"担保与押品","status":"已确认","summary":"押品被司法首封、评估值较放款时缩水超过30%或折后覆盖率低于100%的，第二还款来源实质性不足。","content":"1. 核对他项权证、抵押登记与顺位；\\n2. 取得最新重估报告并关注评估基准日；\\n3. 计算折后覆盖率 = 评估值 × (1 - 折价率) / 贷款余额；\\n4. 核实司法查封裁定书与执行案号；\\n5. 评估变现周期与缺口。","source":"审计程序 PROC-005","linkedRules":["R005","AR-GEN-004"],"updatedAt":"2026-09-28","updatedBy":"陆清扬"}');
INSERT INTO professional_knowledge_entry (id, project_id, code, name, category, status, payload_json) VALUES ('PK-005', 'PRJ-2026-HB', 'PK-005', '贸易背景真实性五流合一核验', '贸易融资', '已确认', '{"id":"PK-005","code":"PK-005","name":"贸易背景真实性五流合一核验","category":"贸易融资","status":"已确认","summary":"贸易融资须交叉核对合同流、发票流、物流、资金流与货物流，识别关联交易与融资性贸易。","content":"1. 基础购销合同与框架协议区分；\\n2. 增值税专用发票查验（国家税务总局平台）；\\n3. 物流签收单、提单与出入库记录；\\n4. 回款是否进入保理专户、交易对手是否关联；\\n5. 对实缴资本为0、成立时间短、经营范围不符的对手方提高警惕。","source":"贸易融资真实性核查补充指引（草案）","linkedRules":["AR-TF-001","RISK_BORROWER_004"],"updatedAt":"2026-10-10","updatedBy":"陆清扬"}');
INSERT INTO professional_knowledge_entry (id, project_id, code, name, category, status, payload_json) VALUES ('PK-006', 'PRJ-2026-HB', 'PK-006', '集团关联互保传染评估', '集团风险', '已确认', '{"id":"PK-006","code":"PK-006","name":"集团关联互保传染评估","category":"集团风险","status":"已确认","summary":"集团内互保、对外担保不良余额占净资产比例超过20%、实控人负面舆情或成员企业不良时，应评估风险传染。","content":"1. 绘制集团股权结构与担保关系图；\\n2. 统计集团口径敞口、不良与对外担保；\\n3. 核实成员企业司法诉讼与被执行记录；\\n4. 评估核心企业支持能力与资金归集政策；\\n5. 必要时按集团口径统一分类。","source":"《银行保险机构关联交易管理办法》","linkedRules":["HYB_GUAR_001","RISK_GROUP_006"],"updatedAt":"2026-09-30","updatedBy":"陆清扬"}');
INSERT INTO professional_knowledge_entry (id, project_id, code, name, category, status, payload_json) VALUES ('PK-007', 'PRJ-2026-HB', 'PK-007', '重组贷款观察期判定', '五级分类', '待更新', '{"id":"PK-007","code":"PK-007","name":"重组贷款观察期判定","category":"五级分类","status":"待更新","summary":"观察期内重组贷款至少归为关注类；观察期一般为至少1年，观察期内不得上调分类。","content":"1. 区分财务困难展期与正常商业调整；\\n2. 识别借新还旧、过桥资金续贷；\\n3. 观察期起算日为重组协议生效日；\\n4. 观察期内还款记录良好且财务恢复方可上调。","source":"《商业银行金融资产风险分类办法》第十六条","linkedRules":["RISK_RESTRUCTURE_001","HYB_RESTRUCT_002"],"updatedAt":"2026-09-12","updatedBy":"陆清扬"}');
INSERT INTO professional_knowledge_entry (id, project_id, code, name, category, status, payload_json) VALUES ('PK-008', 'PRJ-2026-HB', 'PK-008', '财务恶化与经营现金流转负信号', '财务分析', '已确认', '{"id":"PK-008","code":"PK-008","name":"财务恶化与经营现金流转负信号","category":"财务分析","status":"已确认","summary":"资产负债率超过75%、经营现金流转负且净利润为负、货币资金受限比例高的企业，第一还款来源明显不足。","content":"1. 提取近两期合并及母公司报表；\\n2. 计算资产负债率、速动比率、现金流动负债比；\\n3. 关注非经常性损益、关联方往来与表外负债；\\n4. 核对受限资金与短期债务到期分布；\\n5. 结合行业标准值进行对标。","source":"审计程序 PROC-004","linkedRules":["RISK_FINANCIAL_002"],"updatedAt":"2026-10-08","updatedBy":"陆清扬"}');
INSERT INTO professional_reference (id, project_id, title, type, status, payload_json) VALUES ('KB-REF-001', 'PRJ-2026-HB', '商业银行金融资产风险分类办法（银保监会 11 号令）及行内细则', '监管制度', '启用', '{"id":"KB-REF-001","title":"商业银行金融资产风险分类办法（银保监会 11 号令）及行内细则","type":"监管制度","issuer":"原银保监会 / 建行","date":"2023-07-01","version":"V2","status":"启用","summary":"第十一条：本金、利息或收益逾期超过90天的，至少归为次级类；逾期超过270天的，至少归为可疑类；第十七条：非零售债务人在本行债权超过10%被分为不良的，全部债权均应归为不良。","linked":["R001","R002","R006","STG_002"]}');
INSERT INTO professional_reference (id, project_id, title, type, status, payload_json) VALUES ('KB-REF-002', 'PRJ-2026-HB', '流动资金贷款管理办法（2024修订）受托支付与用途监管条款', '监管制度', '启用', '{"id":"KB-REF-002","title":"流动资金贷款管理办法（2024修订）受托支付与用途监管条款","type":"监管制度","issuer":"国家金融监督管理总局","date":"2024-07-01","version":"V1","status":"启用","summary":"第二十六条：单笔支付金额超过1,000万元（行内从严500万元）的流动资金贷款原则上应采用受托支付；严禁化整为零规避受托支付、资金回流或流入禁止性领域。","linked":["RISK_BORROWER_004"]}');
INSERT INTO professional_reference (id, project_id, title, type, status, payload_json) VALUES ('KB-REF-003', 'PRJ-2026-HB', '固定资产与房地产项目融资尽调及贷后管理指引（2026版）', '行内制度', '启用', '{"id":"KB-REF-003","title":"固定资产与房地产项目融资尽调及贷后管理指引（2026版）","type":"行内制度","issuer":"建行","date":"2026-01-01","version":"V1","status":"启用","summary":"项目资本金到位率低于70%、累计投资超概算20%或房开贷年去化率低于50%的，应重点核查第一还款来源恶化及减值风险。","linked":["RISK_PROJECT_005"]}');
INSERT INTO professional_reference (id, project_id, title, type, status, payload_json) VALUES ('KB-REF-004', 'PRJ-2026-HB', '企业绩效评价标准值 2026', '专业标准', '启用', '{"id":"KB-REF-004","title":"企业绩效评价标准值 2026","type":"专业标准","issuer":"国务院国资委","date":"2026-01-01","version":"V2026.1","status":"启用","summary":"分行业企业绩效评价标准值，用于财务指标对标与分类研判。","linked":[]}');
INSERT INTO professional_reference (id, project_id, title, type, status, payload_json) VALUES ('KB-REF-005', 'PRJ-2026-HB', '银行保险机构关联交易管理办法', '监管制度', '启用', '{"id":"KB-REF-005","title":"银行保险机构关联交易管理办法","type":"监管制度","issuer":"原银保监会","date":"2022-03-01","version":"V1","status":"启用","summary":"关联方认定、关联交易审批与信息披露要求，用于集团关联及担保传染评估。","linked":["HYB_GUAR_001","RISK_GROUP_006"]}');
INSERT INTO professional_reference (id, project_id, title, type, status, payload_json) VALUES ('KB-REF-006', 'PRJ-2026-HB', '贸易融资真实性核查补充指引（草案）', '审计底稿', '草稿', '{"id":"KB-REF-006","title":"贸易融资真实性核查补充指引（草案）","type":"审计底稿","issuer":"项目组","date":"2026-10-08","version":"V1","status":"草稿","summary":"针对国内保理与信用证项下融资，须交叉核对基础购销合同、增值税发票查验记录及第三方物流提单，排查买方与借款人隐性关联。","linked":["AI_OPINION_003"]}');
INSERT INTO config_knowledge_gap (id, project_id, name, status, payload_json) VALUES ('GAP-001', 'PRJ-2026-HB', '房地产项目预售资金监管专户核查细则', '待补充', '{"id":"GAP-001","code":"GAP-001","name":"房地产项目预售资金监管专户核查细则","impact":"影响 trail 分析","affected":["ext.annualSellThroughPct","ext.capitalArrivalPct","RISK_PROJECT_005"],"status":"待补充","desc":"现有知识缺少预售资金监管专户流水核对与工程款支付节点匹配的操作指引。","owner":"陆清扬","updatedAt":"2026-10-12"}');
INSERT INTO knowledge_gap (id, name, status, payload_json) VALUES ('GAP-001', '民营控股集团资金池归集与成员企业连带违约传染边界案例不足', '专题讨论中', '{"id":"GAP-001","domain":"集团风险经验","title":"民营控股集团资金池归集与成员企业连带违约传染边界案例不足","name":"民营控股集团资金池归集与成员企业连带违约传染边界案例不足","status":"专题讨论中","currentCaseCount":1,"targetCaseCount":5}');
INSERT INTO config_knowledge_gap (id, project_id, name, status, payload_json) VALUES ('GAP-002', 'PRJ-2026-HB', '并购贷款自有资金出资比例核查口径', '待补充', '{"id":"GAP-002","code":"GAP-002","name":"并购贷款自有资金出资比例核查口径","impact":"影响规划产品 PROD-MA","affected":["PROD-MA"],"status":"待补充","desc":"并购贷款产品草稿缺少自有资金出资比例（≥40%）的核查证据清单与认定口径。","owner":"林思远","updatedAt":"2026-10-14"}');
INSERT INTO knowledge_gap (id, name, status, payload_json) VALUES ('GAP-002', '工业厂房/专用设备抵押物二次查封与折价变现核查方法缺少系统总结', '待建设', '{"id":"GAP-002","domain":"第二还款来源经验","title":"工业厂房/专用设备抵押物二次查封与折价变现核查方法缺少系统总结","name":"工业厂房/专用设备抵押物二次查封与折价变现核查方法缺少系统总结","status":"待建设","currentCaseCount":1,"targetCaseCount":4}');
INSERT INTO config_knowledge_gap (id, project_id, name, status, payload_json) VALUES ('GAP-003', 'PRJ-2026-HB', '地方 AMC 与特殊资产处置回收率参考数据', '规划', '{"id":"GAP-003","code":"GAP-003","name":"地方 AMC 与特殊资产处置回收率参考数据","impact":"影响押品变现评估","affected":["R005"],"status":"规划","desc":"押品覆盖率测算缺少分区域、分业态的处置回收率与周期参考数据。","owner":"陆清扬","updatedAt":"2026-10-09"}');
INSERT INTO knowledge_gap (id, name, status, payload_json) VALUES ('GAP-003', '次级类与可疑类在“较大损失不确定性”维度的定量测算范例偏少', '待建设', '{"id":"GAP-003","domain":"可疑类判断经验","title":"次级类与可疑类在“较大损失不确定性”维度的定量测算范例偏少","name":"次级类与可疑类在“较大损失不确定性”维度的定量测算范例偏少","status":"待建设","currentCaseCount":1,"targetCaseCount":4}');
INSERT INTO config_knowledge_gap (id, project_id, name, status, payload_json) VALUES ('GAP-004', 'PRJ-2026-HB', '外部司法与舆情数据源的置信度校准', '规划', '{"id":"GAP-004","code":"GAP-004","name":"外部司法与舆情数据源的置信度校准","impact":"影响 AI_OPINION_003","affected":["AI_OPINION_003"],"status":"规划","desc":"AI 辅助识别外部负面事件的置信度阈值缺少历史命中率验证数据。","owner":"陆清扬","updatedAt":"2026-10-05"}');
INSERT INTO knowledge_gap (id, name, status, payload_json) VALUES ('GAP-004', '公开市场债券展期/他行欠息/实控人限高信息交叉印证指引待完善', '待建设', '{"id":"GAP-004","domain":"外部风险信息经验","title":"公开市场债券展期/他行欠息/实控人限高信息交叉印证指引待完善","name":"公开市场债券展期/他行欠息/实控人限高信息交叉印证指引待完善","status":"待建设","currentCaseCount":2,"targetCaseCount":5}');
INSERT INTO knowledge_gap (id, name, status, payload_json) VALUES ('GAP-005', '破产重整计划草案与破产清算债转股情形下的损失类认定指引', '待建设', '{"id":"GAP-005","domain":"损失类判断经验","title":"破产重整计划草案与破产清算债转股情形下的损失类认定指引","name":"破产重整计划草案与破产清算债转股情形下的损失类认定指引","status":"待建设","currentCaseCount":0,"targetCaseCount":3}');
INSERT INTO project_config_version (id, project_id, version, status, payload_json) VALUES ('CFG-2026-Q3-V2.1', 'PRJ-2026-HB', 'V2.1', '当前生效版本', '{"id":"CFG-2026-Q3-V2.1","version":"V2.1","status":"当前生效版本","publishedAt":"2026-10-02 09:00","publishedBy":"沈佳宁","scope":"PRJ-2026-HB","summary":"第三季度任务固定配置：审计信息项 34 条、财务科目 16 项 / 指标 11 项、五级分类规则 V2.1（15 条）、产品模板 WC v2.1 / FA v1.3 / PF v2.0 / TF v1.2。","checks":"通过（0 阻断）"}');
INSERT INTO project_config_version (id, project_id, version, status, payload_json) VALUES ('CFG-2026-Q2-V1.9', 'PRJ-2026-HB', 'V1.9', '已归档', '{"id":"CFG-2026-Q2-V1.9","version":"V1.9","status":"已归档","publishedAt":"2026-07-03 10:00","publishedBy":"沈佳宁","scope":"PRJ-2026-HB · TASK-2026-Q2","summary":"第二季度任务固定配置快照（归档只读）。","checks":"通过"}');
INSERT INTO project_config_version (id, project_id, version, status, payload_json) VALUES ('CFG-2026-Q1-V1.8', 'PRJ-2026-HB', 'V1.8', '已归档', '{"id":"CFG-2026-Q1-V1.8","version":"V1.8","status":"已归档","publishedAt":"2026-04-02 09:30","publishedBy":"沈佳宁","scope":"PRJ-2026-HB · TASK-2026-Q1","summary":"第一季度任务固定配置快照（归档只读）。","checks":"通过"}');
INSERT INTO project_config_version (id, project_id, version, status, payload_json) VALUES ('CFG-2026-V1.0', 'PRJ-2026-HB', 'V1.0', '已归档', '{"id":"CFG-2026-V1.0","version":"V1.0","status":"已归档","publishedAt":"2026-01-15 09:00","publishedBy":"周文涛","scope":"PRJ-2026-HB","summary":"项目初始公共配置版本。","checks":"通过"}');
INSERT INTO config_change_log (id, project_id, at, actor, module, action, target, summary, status) VALUES ('CHG-1', 'PRJ-2026-HB', '2026-10-15 16:40', '赵磊', '五级分类规则', '修改规则', 'R006_STRICT', '新增收紧口径规则 R006_STRICT（分类下限可疑类）→ 触发发布前冲突校验（阻断）。', '未发布');
INSERT INTO config_change_log (id, project_id, at, actor, module, action, target, summary, status) VALUES ('CHG-2', 'PRJ-2026-HB', '2026-10-15 15:12', '赵磊', '五级分类规则', '修改规则', 'R001', '调整逾期边界说明与结论建议措辞，条件保持 overdueDays > 90。', '未发布');
INSERT INTO config_change_log (id, project_id, at, actor, module, action, target, summary, status) VALUES ('CHG-3', 'PRJ-2026-HB', '2026-10-14 17:20', '林思远', '审计信息项', '停用信息项', 'restructureFlag', '停用「债务重组/展期标记」并保留历史引用。', '未发布');
INSERT INTO config_change_log (id, project_id, at, actor, module, action, target, summary, status) VALUES ('CHG-4', 'PRJ-2026-HB', '2026-10-14 11:05', '林思远', '财务指标项', '新增指标', 'FM-010 有息负债率', '新增项目级指标草稿（公式引用短期借款、负债合计）。', '未发布');
INSERT INTO config_change_log (id, project_id, at, actor, module, action, target, summary, status) VALUES ('CHG-5', 'PRJ-2026-HB', '2026-10-13 16:30', '沈佳宁', 'AI 提取配置', '保存并启用', 'ext.actualPurposeMatched', '补充提取要求并关联专业知识 PK-002，保存并启用。', '未发布');
INSERT INTO config_change_log (id, project_id, at, actor, module, action, target, summary, status) VALUES ('CHG-6', 'PRJ-2026-HB', '2026-10-12 10:10', '林思远', '信贷产品配置', '修改引用', 'PROD-WC', '为流动资金贷款补充引用 financials.netProfit 等 3 项审计信息项。', '未发布');
INSERT INTO config_change_log (id, project_id, at, actor, module, action, target, summary, status) VALUES ('CHG-7', 'PRJ-2026-HB', '2026-10-02 09:00', '沈佳宁', '配置版本', '发布版本', 'CFG-2026-Q3-V2.1', '发布第三季度任务固定配置版本 V2.1。', '已发布');
INSERT INTO config_change_log (id, project_id, at, actor, module, action, target, summary, status) VALUES ('CHG-8', 'PRJ-2026-HB', '2026-09-28 15:40', '陆清扬', '专业知识与依据', '新建知识', 'PK-004 押品查封与价值重估核查', '新增专业知识条目并关联规则 R005。', '已发布');
INSERT INTO credit_product (id, project_id, code, name, status, publish_status, version, payload_json) VALUES ('PROD-WC', 'PRJ-2026-HB', 'P001', '流动资金贷款', '启用', '已发布', 'V2.1', '{"id":"PROD-WC","code":"P001","name":"流动资金贷款","category":"对公流动资金类","scenario":"对公日常经营周转、营运资金补足及供应链采购周转场景","desc":"用于借款人日常生产经营周转的对公流动资金贷款，重点关注资金用途真实性、经营现金流与短期偿债能力。","status":"启用","publishStatus":"已发布","version":"V2.1","template":"TPL-WC-V2.1","effectiveDate":"2026-07-01","owner":"林婧（信贷产品架构师）","refs":["customerNo","customerName","groupName","industrySub","latestInternalRating","bigLoanType","contractNo","debtNo","startDate","maturityDate","balanceWan","interestRatePct","overdueDays","guaranteeMode","guarantorNames","bankFiveTier","bankEclStage","ext.paymentMode","ext.actualPurposeMatched","financials.debtRatio","financials.operatingCashFlow","financials.netProfit"],"fields":[{"bankHeader":"客户编号","key":"customerNo","label":"客户编号","entity":"客户级","required":"必填","mapped":"已映射"},{"bankHeader":"客户名称","key":"customerName","label":"客户名称","entity":"客户级","required":"必填","mapped":"已映射"},{"bankHeader":"所属集团","key":"groupName","label":"所属集团","entity":"客户级","required":"选填","mapped":"已映射"},{"bankHeader":"所属行业","key":"industrySub","label":"所属行业","entity":"客户级","required":"必填","mapped":"已映射"},{"bankHeader":"最新内部评级","key":"latestInternalRating","label":"最新内部评级","entity":"客户评级级","required":"选填","mapped":"已映射"},{"bankHeader":"大贷种","key":"bigLoanType","label":"大贷种","entity":"产品及业务属性","required":"必填","mapped":"已映射"},{"bankHeader":"合同编号","key":"contractNo","label":"合同编号","entity":"合同级","required":"必填","mapped":"已映射"},{"bankHeader":"借据编号","key":"debtNo","label":"借据编号","entity":"借据级","required":"必填","mapped":"已映射"},{"bankHeader":"贷款余额（万元）","key":"balanceWan","label":"贷款余额（万元）","entity":"借据数据快照","required":"必填","mapped":"已映射"},{"bankHeader":"逾期天数","key":"overdueDays","label":"逾期天数","entity":"借据数据快照","required":"必填","mapped":"已映射"},{"bankHeader":"五级分类","key":"bankFiveTier","label":"银行五级分类","entity":"借据数据快照","required":"必填","mapped":"已映射"},{"bankHeader":"支付方式","key":"ext.paymentMode","label":"支付方式","entity":"产品扩展属性","required":"条件必填","mapped":"已映射"},{"bankHeader":"资金用途是否一致","key":"ext.actualPurposeMatched","label":"资金用途是否与合同一致","entity":"产品扩展属性","required":"选填","mapped":"待确认"}]}');
INSERT INTO credit_product (id, project_id, code, name, status, publish_status, version, payload_json) VALUES ('PROD-FA', 'PRJ-2026-HB', 'P002', '固定资产贷款', '启用', '已发布', 'V1.3', '{"id":"PROD-FA","code":"P002","name":"固定资产贷款","category":"对公固定资产与项目类","scenario":"厂房建设、设备购置、产线技术改造及园区基础设施固定资产投资","desc":"用于企业固定资产投资与技改扩建的中长期贷款，重点审阅项目资本金到位、建设进度与超支情况。","status":"启用","publishStatus":"已发布","version":"V1.3","template":"TPL-FA-V1.3","effectiveDate":"2026-07-01","owner":"林婧（信贷产品架构师）","refs":["customerNo","customerName","groupName","industrySub","latestInternalRating","bigLoanType","contractNo","debtNo","startDate","maturityDate","balanceWan","overdueDays","guaranteeMode","guarantorNames","bankFiveTier","bankEclStage","ext.projectName","ext.capitalArrivalPct","financials.debtRatio","financials.operatingCashFlow"],"fields":[{"bankHeader":"客户编号","key":"customerNo","label":"客户编号","entity":"客户级","required":"必填","mapped":"已映射"},{"bankHeader":"客户名称","key":"customerName","label":"客户名称","entity":"客户级","required":"必填","mapped":"已映射"},{"bankHeader":"行业","key":"industrySub","label":"所属行业","entity":"客户级","required":"必填","mapped":"已映射"},{"bankHeader":"合同编号","key":"contractNo","label":"合同编号","entity":"合同级","required":"必填","mapped":"已映射"},{"bankHeader":"借据编号","key":"debtNo","label":"借据编号","entity":"借据级","required":"必填","mapped":"已映射"},{"bankHeader":"贷款余额(万元)","key":"balanceWan","label":"贷款余额(万元)","entity":"借据数据快照","required":"必填","mapped":"已映射"},{"bankHeader":"项目名称","key":"ext.projectName","label":"对应项目名称","entity":"产品扩展属性","required":"必填","mapped":"已映射"},{"bankHeader":"资本金到位率(%)","key":"ext.capitalArrivalPct","label":"资本金到位率","entity":"产品扩展属性","required":"选填","mapped":"已映射"},{"bankHeader":"押品评估值(万元)","key":"collateralAppraisedValueWan","label":"抵质押物最新评估值（万元）","entity":"借据级","required":"选填","mapped":"待确认"}]}');
INSERT INTO credit_product (id, project_id, code, name, status, publish_status, version, payload_json) VALUES ('PROD-PF', 'PRJ-2026-HB', 'P003', '房地产及项目融资贷款', '启用', '已发布', 'V2.0', '{"id":"PROD-PF","code":"P003","name":"房地产及项目融资贷款","category":"对公固定资产与项目类","scenario":"房地产开发项目、保交楼专项及依赖底层项目现金流还款的基建/PPP项目","desc":"主要依赖项目自身产生现金流偿还的项目融资，重点核查项目主体、销售去化、预售资金监管与停工烂尾风险。","status":"启用","publishStatus":"已发布","version":"V2.0","template":"TPL-PF-V2.0","effectiveDate":"2026-07-01","owner":"林婧（信贷产品架构师）","refs":["customerNo","customerName","groupName","industrySub","bigLoanType","contractNo","debtNo","startDate","maturityDate","balanceWan","overdueDays","guaranteeMode","guarantorNames","bankFiveTier","bankEclStage","ext.projectName","ext.capitalArrivalPct","ext.annualSellThroughPct","financials.debtRatio"],"fields":[{"bankHeader":"客户编号","key":"customerNo","label":"客户编号","entity":"客户级","required":"必填","mapped":"已映射"},{"bankHeader":"合同编号","key":"contractNo","label":"合同编号","entity":"合同级","required":"必填","mapped":"已映射"},{"bankHeader":"借据编号","key":"debtNo","label":"借据编号","entity":"借据级","required":"必填","mapped":"已映射"},{"bankHeader":"贷款余额(万元)","key":"balanceWan","label":"贷款余额(万元)","entity":"借据数据快照","required":"必填","mapped":"已映射"},{"bankHeader":"项目名称","key":"ext.projectName","label":"项目名称","entity":"产品扩展属性","required":"必填","mapped":"已映射"},{"bankHeader":"资金到位率(%)","key":"ext.capitalArrivalPct","label":"项目资金到位率","entity":"产品扩展属性","required":"选填","mapped":"已映射"},{"bankHeader":"年去化率(%)","key":"ext.annualSellThroughPct","label":"年去化率","entity":"产品扩展属性","required":"选填","mapped":"已映射"},{"bankHeader":"项目停工缓工情况","key":"projectStalledMonths","label":"项目连续停工月数","entity":"产品扩展属性","required":"选填","mapped":"未映射"}]}');
INSERT INTO credit_product (id, project_id, code, name, status, publish_status, version, payload_json) VALUES ('PROD-TF', 'PRJ-2026-HB', 'P004', '贸易融资', '启用', '已发布', 'V1.2', '{"id":"PROD-TF","code":"P004","name":"贸易融资","category":"对公贸易融资类","scenario":"国内信用证、商票贴现、应收账款保理及订单贸易供应链融资","desc":"依托真实商品或服务贸易背景的短期融资，重点核查贸易合同、发票物流单据、关联交易及资金闭环回流。","status":"启用","publishStatus":"已发布","version":"V1.2","template":"TPL-TF-V1.2","effectiveDate":"2026-07-01","owner":"林婧（信贷产品架构师）","refs":["customerNo","customerName","groupName","industrySub","bigLoanType","contractNo","debtNo","startDate","maturityDate","balanceWan","overdueDays","guaranteeMode","guarantorNames","bankFiveTier","bankEclStage","ext.tradeContractNo","ext.counterpartyName","financials.debtRatio"],"fields":[{"bankHeader":"客户编号","key":"customerNo","label":"客户编号","entity":"客户级","required":"必填","mapped":"已映射"},{"bankHeader":"借据编号","key":"debtNo","label":"借据编号","entity":"借据级","required":"必填","mapped":"已映射"},{"bankHeader":"基础贸易合同号","key":"ext.tradeContractNo","label":"基础贸易合同编号","entity":"产品扩展属性","required":"条件必填","mapped":"已映射"},{"bankHeader":"核心交易对手","key":"ext.counterpartyName","label":"核心交易对手名称","entity":"产品扩展属性","required":"条件必填","mapped":"已映射"},{"bankHeader":"发票核验结果","key":"invoiceVerified","label":"增值税发票是否已核验","entity":"产品扩展属性","required":"选填","mapped":"未映射"}]}');
INSERT INTO credit_product (id, project_id, code, name, status, publish_status, version, payload_json) VALUES ('PROD-PJ', 'PRJ-2026-HB', 'P006', '项目贷款', '启用', '已发布', 'V2.0', '{"id":"PROD-PJ","code":"P006","name":"项目贷款","category":"对公固定资产与项目类","scenario":"基础设施建设、绿色能源及园区大型专项工程项目贷款","desc":"用于特定大型工程或基础设施项目建设，重点关注项目层面资本金到位率、工程进度与特许经营现金流。","status":"启用","publishStatus":"已发布","version":"V2.0","refs":["CUSTOMER_ID","CUSTOMER_NAME","GROUP_NAME","CONTRACT_ID","LOAN_ID","LOAN_BALANCE","OVERDUE_DAYS","BANK_FIVE_TIER","ECL_STAGE","IS_RESTRUCTURED","GUARANTOR_NAME","FIN_REVENUE","FIN_NET_PROFIT","FIN_OPERATING_CASHFLOW","FIN_TOTAL_ASSETS","FIN_TOTAL_LIABILITIES","CREDIT_APPROVAL_CONDITIONS","POST_LOAN_KEY_RISK","COLLATERAL_APPRAISED_VALUE","PROJECT_CAPITAL_ARRIVAL_PCT","PROJECT_CONSTRUCTION_STATUS","EXT_LITIGATION_SUMMARY","EXT_ENFORCEMENT_RISK"]}');
INSERT INTO credit_product (id, project_id, code, name, status, publish_status, version, payload_json) VALUES ('PROD-FC', 'PRJ-2026-HB', 'P007', '保理业务', '启用', '已发布', 'V1.5', '{"id":"PROD-FC","code":"P007","name":"保理业务","category":"对公贸易融资类","scenario":"有追索权/无追索权国内商业保理及核心企业供应链应收账款融资","desc":"依托真实应收账款转让的对公保理融资，重点核查核心企业信用、应收账款真实性及中登网登记。","status":"启用","publishStatus":"已发布","version":"V1.5","refs":["CUSTOMER_ID","CUSTOMER_NAME","GROUP_NAME","CONTRACT_ID","LOAN_ID","LOAN_BALANCE","OVERDUE_DAYS","BANK_FIVE_TIER","ECL_STAGE","IS_RESTRUCTURED","FIN_REVENUE","FIN_OPERATING_CASHFLOW","FIN_RECEIVABLES","CREDIT_APPROVAL_CONDITIONS","POST_LOAN_KEY_RISK","FACTORING_AR_AUTHENTICITY","CORE_ENTERPRISE_CREDIT_RISK","EXT_LITIGATION_SUMMARY","EXT_ENFORCEMENT_RISK"]}');
INSERT INTO credit_product (id, project_id, code, name, status, publish_status, version, payload_json) VALUES ('PROD-BA', 'PRJ-2026-HB', 'P008', '银行承兑汇票', '启用', '已发布', 'V1.4', '{"id":"PROD-BA","code":"P008","name":"银行承兑汇票","category":"表外与专项类","scenario":"对公银行承兑汇票签发、保证金质押及敞口垫款风险审阅","desc":"银行承兑汇票表外授信及潜在垫款风险审阅，重点核查保证金质押比例、真实贸易背景及承兑垫款逾期情况。","status":"启用","publishStatus":"已发布","version":"V1.4","refs":["CUSTOMER_ID","CUSTOMER_NAME","GROUP_NAME","CONTRACT_ID","LOAN_ID","LOAN_BALANCE","OVERDUE_DAYS","BANK_FIVE_TIER","ECL_STAGE","GUARANTOR_NAME","CREDIT_APPROVAL_CONDITIONS","POST_LOAN_KEY_RISK","COLLATERAL_APPRAISED_VALUE","EXT_LITIGATION_SUMMARY","EXT_ENFORCEMENT_RISK"]}');
INSERT INTO credit_product (id, project_id, code, name, status, publish_status, version, payload_json) VALUES ('PROD-MA', 'PRJ-2026-HB', 'P005', '并购贷款', '启用', '草稿', 'V1.0-draft', '{"id":"PROD-MA","code":"P005","name":"并购贷款","category":"表外与专项类","scenario":"企业股权收购、控制权并购交易及并购整合专项融资（草稿待发布）","desc":"用于支付并购交易价款与费用的专项贷款，重点核查并购交易合规性、自有资金出资比例（≥40%）、标的股权质押及并购后协同还款能力。","status":"启用","publishStatus":"草稿","version":"V1.0-draft","template":"TPL-FA-V1.3","effectiveDate":"2026-10-12","owner":"林婧（信贷产品架构师）","refs":["customerNo","customerName","bigLoanType","contractNo","debtNo","balanceWan","overdueDays","bankFiveTier","financials.debtRatio"],"fields":[{"bankHeader":"客户编号","key":"customerNo","label":"客户编号","entity":"客户级","required":"必填","mapped":"已映射"},{"bankHeader":"借据编号","key":"debtNo","label":"借据编号","entity":"借据级","required":"必填","mapped":"已映射"},{"bankHeader":"并购自有资金出资比例(%)","key":"maEquityPct","label":"并购自有资金出资比例","entity":"产品扩展属性","required":"条件必填","mapped":"未映射"}]}');
INSERT INTO ai_item_extraction_config (id, project_id, item_key, item_name, config_status, payload_json) VALUES ('AIC-001', 'PRJ-2026-HB', 'externalGuaranteeNplRatio', '对外担保不良余额占净资产比（%）', '已确认', '{"id":"AIC-001","itemKey":"externalGuaranteeNplRatio","itemName":"对外担保不良余额占净资产比（%）","uiStatus":"enabled","configStatus":"已确认","objective":"从人行企业征信报告与财务报表附注中提取借款人对外担保余额、其中已列入不良的担保金额，以及最新一期所有者权益（净资产），计算对外担保不良余额占净资产比例（%），保留两位小数并注明数据日期。","knowledgeRefs":["KB-REF-005","KB-REF-006"],"updatedAt":"2026-10-12 14:20","updatedBy":"沈佳宁"}');
INSERT INTO ai_item_extraction_config (id, project_id, item_key, item_name, config_status, payload_json) VALUES ('AIC-002', 'PRJ-2026-HB', 'collateralAppraisedValueWan', '抵质押物最新评估值（万元）', '已确认', '{"id":"AIC-002","itemKey":"collateralAppraisedValueWan","itemName":"抵质押物最新评估值（万元）","uiStatus":"enabled","configStatus":"已确认","objective":"从抵押物评估报告、押品重估报告或贷后检查报告中提取抵质押物的最新评估价值（万元），注明评估基准日与评估机构；若存在司法查封或价值缩水，同时标注查封顺位与缩水比例。","knowledgeRefs":["PK-004","KB-REF-003"],"updatedAt":"2026-10-11 09:40","updatedBy":"林思远"}');
INSERT INTO ai_item_extraction_config (id, project_id, item_key, item_name, config_status, payload_json) VALUES ('AIC-003', 'PRJ-2026-HB', 'financials.debtRatio', '最新资产负债率（%）', '已确认', '{"id":"AIC-003","itemKey":"financials.debtRatio","itemName":"最新资产负债率（%）","uiStatus":"enabled","configStatus":"已确认","objective":"从最新一期审计报告或财务报表中提取总资产、总负债，计算资产负债率（%），保留两位小数；若报表未经审计，请在提取结果中注明。","knowledgeRefs":["PK-008","KB-REF-001"],"updatedAt":"2026-10-10 16:05","updatedBy":"沈佳宁"}');
INSERT INTO ai_item_extraction_config (id, project_id, item_key, item_name, config_status, payload_json) VALUES ('AIC-004', 'PRJ-2026-HB', 'financials.operatingCashFlow', '经营活动现金流净额（万元）', '待更新', '{"id":"AIC-004","itemKey":"financials.operatingCashFlow","itemName":"经营活动现金流净额（万元）","uiStatus":"enabled","configStatus":"待更新","objective":"从现金流量表中提取最近一期“经营活动产生的现金流量净额”（万元）；同时提取上一年度同期数据用于趋势对比，净额转负时标注转负期间。","knowledgeRefs":["PK-008"],"updatedAt":"2026-10-09 11:30","updatedBy":"林思远"}');
INSERT INTO ai_item_extraction_config (id, project_id, item_key, item_name, config_status, payload_json) VALUES ('AIC-005', 'PRJ-2026-HB', 'financials.netProfit', '净利润（万元）', '草稿', '{"id":"AIC-005","itemKey":"financials.netProfit","itemName":"净利润（万元）","uiStatus":"draft","configStatus":"草稿","objective":"从利润表中提取最近一期净利润（万元），并提取近两年数据用于盈利趋势判断；若为负值请说明主要亏损原因。","knowledgeRefs":["PK-008"],"updatedAt":"2026-10-14 15:10","updatedBy":"林思远"}');
INSERT INTO ai_item_extraction_config (id, project_id, item_key, item_name, config_status, payload_json) VALUES ('AIC-006', 'PRJ-2026-HB', 'ext.actualPurposeMatched', '资金用途是否与合同一致', '已确认', '{"id":"AIC-006","itemKey":"ext.actualPurposeMatched","itemName":"资金用途是否与合同一致","uiStatus":"enabled","configStatus":"已确认","objective":"核对借款合同约定的资金用途与实际支付流水（收款人、金额、时间、摘要）是否一致；如存在拆分支付、回流关联方或流入禁止性领域，判定为 false 并摘录对应流水条目与金额。","knowledgeRefs":["PK-002","KB-REF-002"],"updatedAt":"2026-10-13 16:30","updatedBy":"沈佳宁"}');
INSERT INTO ai_item_extraction_config (id, project_id, item_key, item_name, config_status, payload_json) VALUES ('AIC-007', 'PRJ-2026-HB', 'ext.capitalArrivalPct', '项目资本金到位率（%）', '已确认', '{"id":"AIC-007","itemKey":"ext.capitalArrivalPct","itemName":"项目资本金到位率（%）","uiStatus":"enabled","configStatus":"已确认","objective":"从项目进度报告、资本金验资报告或监理报告中提取项目资本金计划金额与实际到位金额，计算到位率（%）。","knowledgeRefs":["PK-003","KB-REF-003"],"updatedAt":"2026-10-08 10:15","updatedBy":"林思远"}');
INSERT INTO ai_item_extraction_config (id, project_id, item_key, item_name, config_status, payload_json) VALUES ('AIC-008', 'PRJ-2026-HB', 'ext.annualSellThroughPct', '项目年去化率/达产率（%）', '已确认', '{"id":"AIC-008","itemKey":"ext.annualSellThroughPct","itemName":"项目年去化率/达产率（%）","uiStatus":"enabled","configStatus":"已确认","objective":"从销售去化统计表、监理报告或贷后检查报告中提取项目近12个月累计销售面积与可售面积，计算年去化率（%）。","knowledgeRefs":["PK-003","KB-REF-003"],"updatedAt":"2026-10-08 10:20","updatedBy":"林思远"}');
INSERT INTO ai_item_extraction_config (id, project_id, item_key, item_name, config_status, payload_json) VALUES ('AIC-009', 'PRJ-2026-HB', 'ext.projectName', '对应项目名称', '已停用', '{"id":"AIC-009","itemKey":"ext.projectName","itemName":"对应项目名称","uiStatus":"stopped","configStatus":"已停用","objective":"（已停用）从合同或借据资料中提取底层项目名称。","knowledgeRefs":[],"updatedAt":"2026-09-18 09:00","updatedBy":"沈佳宁"}');
INSERT INTO customer_master (id, customer_no, name, group_name, payload_json) VALUES ('CUS-10001', 'KH202100881', '东海精密机械制造有限公司', '东海重工控股集团', '{"id":"CUS-10001","customerNo":"KH202100881","name":"东海精密机械制造有限公司","groupName":"东海重工控股集团","industry":"制造业 / 通用设备制造业","nature":"民营企业","type":"中型企业","creditCode":"91320500MA1W88210X","branch":"上海分行 · 嘉定支行","verifiedStatus":"已核实","rating":"BBB+","previousRating":"A-","ratingTrend":"下调","exposureWan":13500,"debtCount":2,"riskLevel":"高","actualController":"张建国","legalRep":"张建国","established":"2016-04-18","registeredCapitalWan":12000,"address":"上海市嘉定区安亭工业园88号","businessScope":"数控机床、汽车零部件制造及工业贸易出口。","shareholders":"东海重工控股集团有限公司（72%）、张建国（28%）","creditBureau":{"queryDate":"2026-09-26","otherBankBalanceWan":24500,"otherBankOverdueCount":2,"otherBankNonPerforming":true,"externalGuaranteeWan":8500,"note":"人行征信显示他行一笔4,000万元流动资金贷款已逾期42天并被划入关注类，同时对外关联担保8,500万元。"},"financials":[{"period":"2026中报","totalAssets":128500,"totalLiab":98200,"revenue":54300,"netProfit":-1180,"ocf":-2450,"debtRatio":76.42},{"period":"2025年报","totalAssets":121000,"totalLiab":89200,"revenue":108600,"netProfit":2140,"ocf":1860,"debtRatio":73.72},{"period":"2024年报","totalAssets":112400,"totalLiab":79800,"revenue":96500,"netProfit":3260,"ocf":4120,"debtRatio":71}],"litigation":"保证人东海重工控股集团有限公司存在2起买卖合同纠纷被执行记录；实控人张建国被限制高消费（2026-08）。","groupRole":"核心子公司（借款人）","groupNote":"东海重工控股集团持股72%，集团对外担保余额8,500万元，其中不良担保2,100万元。"}');
INSERT INTO customer_master (id, customer_no, name, group_name, payload_json) VALUES ('CUS-10002', 'KH202003412', '锦绣置业开发有限公司', '锦绣城市建设集团', '{"id":"CUS-10002","customerNo":"KH202003412","name":"锦绣置业开发有限公司","groupName":"锦绣城市建设集团","industry":"房地产业 / 房地产开发经营","nature":"混合所有制","type":"大型企业","creditCode":"91330100MA2877129Y","branch":"杭州分行 · 滨江支行","verifiedStatus":"已核实","rating":"BB-","previousRating":"BB","ratingTrend":"下调","exposureWan":46000,"debtCount":2,"riskLevel":"高","actualController":"锦绣城市建设集团","legalRep":"陈志远","established":"2018-09-10","registeredCapitalWan":50000,"address":"浙江省杭州市滨江区江南大道1200号","businessScope":"住宅与商业地产开发、物业运营管理。","shareholders":"锦绣城市建设集团（80%）、杭城国资投资平台（20%）","creditBureau":{"queryDate":"2026-09-25","otherBankBalanceWan":82000,"otherBankOverdueCount":1,"otherBankNonPerforming":false,"externalGuaranteeWan":15000,"note":"他行存在1笔非标信托展期记录，银行表内贷款暂未出现90天以上逾期。"},"financials":[{"period":"2026中报","totalAssets":412500,"totalLiab":351800,"revenue":26400,"netProfit":-6850,"ocf":-11200,"debtRatio":85.28},{"period":"2025年报","totalAssets":398000,"totalLiab":329600,"revenue":71200,"netProfit":1200,"ocf":-3800,"debtRatio":82.81},{"period":"2024年报","totalAssets":365000,"totalLiab":292400,"revenue":88400,"netProfit":5620,"ocf":2300,"debtRatio":80.11}],"litigation":"锦绣云庭二期总包工程款结算争议涉诉（标的约3,200万元）；在建工程及土地已抵押。","groupRole":"核心子公司（借款人）","groupNote":"锦绣城市建设集团持股80%，集团内互保余额15,000万元，杭城国资投资平台参股20%。"}');
INSERT INTO customer_master (id, customer_no, name, group_name, payload_json) VALUES ('CUS-10003', 'KH201905520', '华星新能源装备股份有限公司', '华星能源科技集团', '{"id":"CUS-10003","customerNo":"KH201905520","name":"华星新能源装备股份有限公司","groupName":"华星能源科技集团","industry":"制造业 / 电气机械和器材制造业","nature":"民营企业","type":"大型企业","creditCode":"91320100MA1Q55021K","branch":"南京分行 · 江宁支行","verifiedStatus":"已核实","rating":"CCC","previousRating":"B+","ratingTrend":"下调","exposureWan":18500,"debtCount":1,"riskLevel":"高","actualController":"王振华","legalRep":"王振华","established":"2015-06-12","registeredCapitalWan":35000,"address":"江苏省南京市江宁开发区新能源大道66号","businessScope":"储能变流器、光伏组件及智能微电网设备制造。","shareholders":"华星能源科技集团（61%）、社会公众股（39%）","creditBureau":{"queryDate":"2026-09-27","otherBankBalanceWan":64000,"otherBankOverdueCount":4,"otherBankNonPerforming":true,"externalGuaranteeWan":19000,"note":"多笔他行银承发生垫款，已列入他行次级类；本行固定资产贷款亦出现长期逾期。"},"financials":[{"period":"2026中报","totalAssets":286000,"totalLiab":275600,"revenue":41200,"netProfit":-18600,"ocf":-9400,"debtRatio":96.37},{"period":"2025年报","totalAssets":298000,"totalLiab":276400,"revenue":96800,"netProfit":-9200,"ocf":-5200,"debtRatio":92.75},{"period":"2024年报","totalAssets":305000,"totalLiab":271500,"revenue":120400,"netProfit":2100,"ocf":1100,"debtRatio":89.02}],"litigation":"南京市中级人民法院对二期产线核心抵押设备首封；另有3起供应商货款诉讼，被执行金额合计4,700万元。","groupRole":"上市子公司（借款人）","groupNote":"华星能源科技集团持股61%，集团对外担保余额19,000万元，关联公司2家已出现不良。"}');
INSERT INTO customer_master (id, customer_no, name, group_name, payload_json) VALUES ('CUS-10004', 'KH202309104', '恒通冷链物流发展有限公司', '独立法人', '{"id":"CUS-10004","customerNo":"KH202309104","name":"恒通冷链物流发展有限公司","groupName":"独立法人","industry":"交通运输、仓储和邮政业 / 多式联运和运输代理业","nature":"国有企业","type":"中型企业","creditCode":"91440300MA5H91043P","branch":"深圳分行 · 前海支行","verifiedStatus":"已核实","rating":"AA-","previousRating":"AA-","ratingTrend":"稳定","exposureWan":8000,"debtCount":1,"riskLevel":"低","actualController":"深圳市国资委","legalRep":"李明远","established":"2019-11-02","registeredCapitalWan":25000,"address":"广东省深圳市前海深港合作区临海大道59号","businessScope":"港口冷链仓储、跨境生鲜物流配送及供应链管理。","shareholders":"前海港口控股集团（100%）","creditBureau":{"queryDate":"2026-09-25","otherBankBalanceWan":18000,"otherBankOverdueCount":0,"otherBankNonPerforming":false,"externalGuaranteeWan":0,"note":"征信记录良好，无逾期、无欠息、无对外异常担保。"},"financials":[{"period":"2026中报","totalAssets":96800,"totalLiab":52300,"revenue":38500,"netProfit":2800,"ocf":4600,"debtRatio":54.03},{"period":"2025年报","totalAssets":94100,"totalLiab":51300,"revenue":72800,"netProfit":5100,"ocf":8200,"debtRatio":54.52},{"period":"2024年报","totalAssets":90200,"totalLiab":49500,"revenue":68400,"netProfit":4720,"ocf":7600,"debtRatio":54.88}],"litigation":"无重大未决诉讼或被执行记录。","groupRole":"独立法人","groupNote":"前海港口控股集团全资子公司，无对外担保。"}');
INSERT INTO credit_contract (id, contract_no, customer_id, payload_json) VALUES ('CTR-001', 'HT-SH-2025-0881', 'CUS-10001', '{"id":"CTR-001","contractNo":"HT-SH-2025-0881","customerId":"CUS-10001","productName":"流动资金贷款","branch":"上海分行嘉定支行","signDate":"2025-11-10","maturityDate":"2026-11-09","amountWan":10000,"purpose":"采购数控机床核心零部件及日常原材料周转","covenant":"资产负债率不超70%，单笔支付超500万元须采用受托支付。"}');
INSERT INTO credit_contract (id, contract_no, customer_id, payload_json) VALUES ('CTR-002', 'HT-SH-2026-0219', 'CUS-10001', '{"id":"CTR-002","contractNo":"HT-SH-2026-0219","customerId":"CUS-10001","productName":"贸易融资","branch":"上海分行嘉定支行","signDate":"2026-04-15","maturityDate":"2026-10-15","amountWan":4500,"purpose":"基于对宏达国际供应链应收账款的保理融资","covenant":"回款须直接进入本行保理专户，严禁关联方虚假贸易。"}');
INSERT INTO credit_contract (id, contract_no, customer_id, payload_json) VALUES ('CTR-003', 'HT-HZ-2024-0312', 'CUS-10002', '{"id":"CTR-003","contractNo":"HT-HZ-2024-0312","customerId":"CUS-10002","productName":"房地产及项目融资贷款","branch":"杭州分行滨江支行","signDate":"2024-08-20","maturityDate":"2027-08-19","amountWan":35000,"purpose":"锦绣云庭二期住宅项目工程建设款支付","covenant":"项目自有资金到位率不低于35%，销售回款100%归集监管专户。"}');
INSERT INTO credit_contract (id, contract_no, customer_id, payload_json) VALUES ('CTR-004', 'HT-HZ-2025-0518', 'CUS-10002', '{"id":"CTR-004","contractNo":"HT-HZ-2025-0518","customerId":"CUS-10002","productName":"固定资产贷款","branch":"杭州分行滨江支行","signDate":"2025-03-01","maturityDate":"2030-02-28","amountWan":18000,"purpose":"置换锦绣商业中心前期建设借款及装修改造","covenant":"物业租金收入作为第一还款来源按季归集。"}');
INSERT INTO credit_contract (id, contract_no, customer_id, payload_json) VALUES ('CTR-005', 'HT-NJ-2024-0190', 'CUS-10003', '{"id":"CTR-005","contractNo":"HT-NJ-2024-0190","customerId":"CUS-10003","productName":"固定资产贷款","branch":"南京分行江宁支行","signDate":"2024-05-12","maturityDate":"2028-05-11","amountWan":22000,"purpose":"储能变流器智能化二期产线建设","covenant":"分期按工程进度放款，不得挪用于流动资金或偿还他行债务。"}');
INSERT INTO credit_contract (id, contract_no, customer_id, payload_json) VALUES ('CTR-006', 'HT-SZ-2026-0104', 'CUS-10004', '{"id":"CTR-006","contractNo":"HT-SZ-2026-0104","customerId":"CUS-10004","productName":"流动资金贷款","branch":"深圳分行前海支行","signDate":"2026-02-18","maturityDate":"2027-02-17","amountWan":8000,"purpose":"冷链港口仓储日常运维与跨境运力采购","covenant":"保持年度经营现金流为正，资产负债率不超过65%。"}');
INSERT INTO credit_group (id, name, payload_json) VALUES ('GRP-001', '东海重工控股集团', '{"id":"GRP-001","name":"东海重工控股集团","type":"民营产业集团","memberCount":3,"exposureWan":21800,"nplWan":4600,"riskLevel":"高","coreCustomerId":"CUS-10001","note":"集团对外担保8,500万元，其中不良担保2,100万元；成员间互保比例高，存在风险传染。","members":[{"name":"东海精密机械制造有限公司","role":"核心子公司 / 借款人","customerId":"CUS-10001","exposureWan":13500,"risk":"高"},{"name":"东海重工控股集团有限公司","role":"母公司 / 保证人","customerId":null,"exposureWan":5000,"risk":"高"},{"name":"东海装备制造集团有限公司","role":"关联方（资金回流对象）","customerId":null,"exposureWan":3300,"risk":"中"}]}');
INSERT INTO credit_group (id, name, payload_json) VALUES ('GRP-002', '锦绣城市建设集团', '{"id":"GRP-002","name":"锦绣城市建设集团","type":"混合所有制城投系","memberCount":4,"exposureWan":61200,"nplWan":0,"riskLevel":"中高","coreCustomerId":"CUS-10002","note":"集团内互保余额15,000万元，房地产开发项目集中去化承压。","members":[{"name":"锦绣置业开发有限公司","role":"核心子公司 / 借款人","customerId":"CUS-10002","exposureWan":46000,"risk":"高"},{"name":"锦绣城市建设集团有限公司","role":"母公司 / 保证人","customerId":null,"exposureWan":8200,"risk":"中"},{"name":"杭城锦绣物业投资有限公司","role":"关联方 / 保证人","customerId":null,"exposureWan":4000,"risk":"中"},{"name":"锦绣商业运营管理有限公司","role":"关联方","customerId":null,"exposureWan":3000,"risk":"低"}]}');
INSERT INTO credit_group (id, name, payload_json) VALUES ('GRP-003', '华星能源科技集团', '{"id":"GRP-003","name":"华星能源科技集团","type":"民营上市系","memberCount":3,"exposureWan":18500,"nplWan":18500,"riskLevel":"高","coreCustomerId":"CUS-10003","note":"成员企业在他行已列入不良，核心抵押设备被司法查封，集团关联担保余额19,000万元。","members":[{"name":"华星新能源装备股份有限公司","role":"上市子公司 / 借款人","customerId":"CUS-10003","exposureWan":18500,"risk":"高"},{"name":"华星能源科技集团有限公司","role":"母公司","customerId":null,"exposureWan":0,"risk":"高"},{"name":"华星储能技术（江苏）有限公司","role":"关联方","customerId":null,"exposureWan":0,"risk":"高"}]}');
INSERT INTO credit_group (id, name, payload_json) VALUES ('GRP-004', '独立法人（恒通冷链）', '{"id":"GRP-004","name":"独立法人（恒通冷链）","type":"国有独资","memberCount":1,"exposureWan":8000,"nplWan":0,"riskLevel":"低","coreCustomerId":"CUS-10004","note":"无集团关联担保，核心企业信用免担保。","members":[{"name":"恒通冷链物流发展有限公司","role":"借款人","customerId":"CUS-10004","exposureWan":8000,"risk":"低"}]}');
INSERT INTO import_batch (id, task_id, name, status, payload_json) VALUES ('IMP-2026Q3-001', 'TASK-2026-Q3', '首次导入 · 流动资金贷款', '已确认', '{"id":"IMP-2026Q3-001","name":"首次导入 · 流动资金贷款","status":"已确认"}');
INSERT INTO import_batch (id, task_id, name, status, payload_json) VALUES ('IMP-2026Q3-002', 'TASK-2026-Q3', '首次导入 · 固定资产与项目融资', '已确认', '{"id":"IMP-2026Q3-002","name":"首次导入 · 固定资产与项目融资","status":"已确认"}');
INSERT INTO import_batch (id, task_id, name, status, payload_json) VALUES ('IMP-2026Q3-003', 'TASK-2026-Q3', '贸易融资清单', '异常', '{"id":"IMP-2026Q3-003","name":"贸易融资清单","status":"异常"}');
INSERT INTO raw_file (id, task_id, name, parse_status, payload_json) VALUES ('FILE-2026Q3-001', 'TASK-2026-Q3', '授信审批报告001.pdf', '解析成功', '{"id":"FILE-2026Q3-001","name":"授信审批报告001.pdf","path":"2026Q3信贷审计资料/东海精密机械/授信审批资料/","format":"PDF","sizeKb":1840,"pages":12,"uploadedBy":"沈佳宁","uploadedAt":"2026-10-03 14:20","parseStatus":"解析成功","method":"文本提取 + 表格识别","mdId":"MD-2026Q3-001","note":""}');
INSERT INTO raw_file (id, task_id, name, parse_status, payload_json) VALUES ('FILE-2026Q3-002', 'TASK-2026-Q3', '流动资金借款合同001.pdf', '解析成功', '{"id":"FILE-2026Q3-002","name":"流动资金借款合同001.pdf","path":"2026Q3信贷审计资料/东海精密机械/合同资料/","format":"PDF","sizeKb":2410,"pages":16,"uploadedBy":"沈佳宁","uploadedAt":"2026-10-03 14:20","parseStatus":"解析成功","method":"OCR + 文本整理","mdId":"MD-2026Q3-002","note":"含骑缝章及签字页"}');
INSERT INTO raw_file (id, task_id, name, parse_status, payload_json) VALUES ('FILE-2026Q3-003', 'TASK-2026-Q3', '资金受托支付凭证及流水001.pdf', '待人工检查', '{"id":"FILE-2026Q3-003","name":"资金受托支付凭证及流水001.pdf","path":"2026Q3信贷审计资料/东海精密机械/资金支付资料/","format":"SCAN_PDF","sizeKb":3120,"pages":8,"uploadedBy":"林思远","uploadedAt":"2026-10-04 09:42","parseStatus":"待人工检查","method":"OCR识别","mdId":"MD-2026Q3-003","note":"第7页手写批注字迹较浅，已标注[待核实]"}');
INSERT INTO raw_file (id, task_id, name, parse_status, payload_json) VALUES ('FILE-2026Q3-004', 'TASK-2026-Q3', '2026Q3贷后检查报告001.docx', '解析成功', '{"id":"FILE-2026Q3-004","name":"2026Q3贷后检查报告001.docx","path":"2026Q3信贷审计资料/东海精密机械/贷后管理资料/","format":"DOCX","sizeKb":920,"pages":7,"uploadedBy":"林思远","uploadedAt":"2026-10-05 11:15","parseStatus":"解析成功","method":"文本提取","mdId":"MD-2026Q3-005","note":""}');
INSERT INTO raw_file (id, task_id, name, parse_status, payload_json) VALUES ('FILE-2026Q3-005', 'TASK-2026-Q3', '企业2026中报财务报表.xlsx', '解析部分成功', '{"id":"FILE-2026Q3-005","name":"企业2026中报财务报表.xlsx","path":"2026Q3信贷审计资料/锦绣置业/财务资料/","format":"XLSX","sizeKb":645,"pages":4,"uploadedBy":"林思远","uploadedAt":"2026-10-06 16:08","parseStatus":"解析部分成功","method":"表格识别 + 结构化整理","mdId":"MD-2026Q3-007","note":"附注摘要 Sheet 第18行公式报错 #REF!，需人工核实"}');
INSERT INTO raw_file (id, task_id, name, parse_status, payload_json) VALUES ('FILE-2026Q3-006', 'TASK-2026-Q3', '锦绣云庭二期监理及预售资金报告.pdf', '解析成功', '{"id":"FILE-2026Q3-006","name":"锦绣云庭二期监理及预售资金报告.pdf","path":"2026Q3信贷审计资料/锦绣置业/贷后管理资料/","format":"PDF","sizeKb":2890,"pages":10,"uploadedBy":"陈明轩","uploadedAt":"2026-10-07 10:05","parseStatus":"解析成功","method":"OCR + 文本整理","mdId":"MD-2026Q3-006","note":""}');
INSERT INTO raw_file (id, task_id, name, parse_status, payload_json) VALUES ('FILE-2026Q3-007', 'TASK-2026-Q3', '抵押物重估报告2026.pdf', '待解析', '{"id":"FILE-2026Q3-007","name":"抵押物重估报告2026.pdf","path":"2026Q3信贷审计资料/华星新能源/担保资料/","format":"SCAN_PDF","sizeKb":4150,"pages":14,"uploadedBy":"林思远","uploadedAt":"2026-10-08 15:30","parseStatus":"待解析","method":"OCR识别（待执行）","mdId":"","note":""}');
INSERT INTO raw_file (id, task_id, name, parse_status, payload_json) VALUES ('FILE-2026Q3-008', 'TASK-2026-Q3', '华星新能源_江宁产线抵押设备司法查封裁定书及现场贷后报告.pdf', '解析成功', '{"id":"FILE-2026Q3-008","name":"华星新能源_江宁产线抵押设备司法查封裁定书及现场贷后报告.pdf","path":"2026Q3信贷审计资料/华星新能源/外部司法资料/","format":"PDF","sizeKb":1260,"pages":9,"uploadedBy":"林思远","uploadedAt":"2026-10-08 16:10","parseStatus":"解析成功","method":"文本提取","mdId":"MD-2026Q3-008","note":""}');
INSERT INTO markdown_doc (id, task_id, file_name, status, match_status, body, payload_json) VALUES ('MD-2026Q3-001', 'TASK-2026-Q3', '授信审批报告001.md', '已发布', '已确认', '# 授信审批报告（JSB-SX-2026-0118）

> 来源文件：授信审批报告001.pdf · 解析版本：v1.0 · 原始页码：第1–12页

## 一、客户基本情况 [原始PDF第1页]
- 客户名称：东海精密机械制造有限公司；客户编号：KH202100881
- 所属行业：通用设备制造业（精密数控机床）

## 二、授信审批方案与限制性条件 [原始PDF第3页]
- 综合授信总额度：18,000 万元
- 流动资金贷款分项：12,000 万元，**用途限定为采购精密数控机床用特种钢材及核心零部件**，单笔超过 500 万元须采取受托支付。
- 国内保理贸易融资分项：6,000 万元，放款前须核验增值税专用发票原件、第三方物流签收单及贸易对手非关联性。', '{"id":"MD-2026Q3-001","fileName":"授信审批报告001.md","rawName":"授信审批报告001.pdf","category":"授信审批资料","version":"v1.0","status":"已发布","pages":12,"chunks":8,"matchStatus":"已确认","matchedCustomer":"CUS-10001","matchedDebt":"DEBT-001 / DEBT-002","matchedProduct":"PROD-WC / PROD-TF","synced":true,"updatedAt":"2026-10-03 14:35","summary":"综合授信 18,000 万元，流贷 12,000 万元用途限定为采购特种钢材及核心零部件，单笔超 500 万元须受托支付。","body":"# 授信审批报告（JSB-SX-2026-0118）\\n\\n> 来源文件：授信审批报告001.pdf · 解析版本：v1.0 · 原始页码：第1–12页\\n\\n## 一、客户基本情况 [原始PDF第1页]\\n- 客户名称：东海精密机械制造有限公司；客户编号：KH202100881\\n- 所属行业：通用设备制造业（精密数控机床）\\n\\n## 二、授信审批方案与限制性条件 [原始PDF第3页]\\n- 综合授信总额度：18,000 万元\\n- 流动资金贷款分项：12,000 万元，**用途限定为采购精密数控机床用特种钢材及核心零部件**，单笔超过 500 万元须采取受托支付。\\n- 国内保理贸易融资分项：6,000 万元，放款前须核验增值税专用发票原件、第三方物流签收单及贸易对手非关联性。"}');
INSERT INTO markdown_doc (id, task_id, file_name, status, match_status, body, payload_json) VALUES ('MD-2026Q3-002', 'TASK-2026-Q3', '保理合同及基础购销协议.md', '已发布', '已确认', '# 保理合同及基础购销协议

> 来源文件：保理合同及基础购销协议.pdf · 解析版本：v1.0

## 核心摘要
基础交易合同 GC-2026-HD009，交易对手宏达国际供应链贸易有限公司，应收账款 4,600 万元。

## 核查要点
- 数据已提取并生成可检索分块（5 个）。
- 关联客户 / 借据 / 产品：CUS-10001 / DEBT-002 / PROD-TF。', '{"id":"MD-2026Q3-002","fileName":"保理合同及基础购销协议.md","rawName":"保理合同及基础购销协议.pdf","category":"合同资料","version":"v1.0","status":"已发布","pages":6,"chunks":5,"matchStatus":"已确认","matchedCustomer":"CUS-10001","matchedDebt":"DEBT-002","matchedProduct":"PROD-TF","synced":true,"updatedAt":"2026-10-03 15:02","summary":"基础交易合同 GC-2026-HD009，交易对手宏达国际供应链贸易有限公司，应收账款 4,600 万元。","body":"# 保理合同及基础购销协议\\n\\n> 来源文件：保理合同及基础购销协议.pdf · 解析版本：v1.0\\n\\n## 核心摘要\\n基础交易合同 GC-2026-HD009，交易对手宏达国际供应链贸易有限公司，应收账款 4,600 万元。\\n\\n## 核查要点\\n- 数据已提取并生成可检索分块（5 个）。\\n- 关联客户 / 借据 / 产品：CUS-10001 / DEBT-002 / PROD-TF。"}');
INSERT INTO markdown_doc (id, task_id, file_name, status, match_status, body, payload_json) VALUES ('MD-2026Q3-003', 'TASK-2026-Q3', '资金支付流水及二级穿透台账.md', '待更新', '待确认', '# 资金支付流水及二级穿透台账

> 来源文件：资金受托支付凭证及流水001.pdf · 解析版本：v1.1

## 一、放款信息 [原始PDF第1页]
- 借据编号：JJ-2026-WC01，放款金额 9,500 万元，放款日 2025-11-18。

## 二、资金支付明细（放款日T+2） [Sheet1 第5–12行]
- 2025-11-19 至 11-20 连续发生 **8 笔 480 万元** 自主支付，划转至商贸过渡户。
- 其中 **1,440 万元** 当日回流至关联方东海装备制造集团。
- 备注：单笔金额均略低于 500 万元受托支付起点，存在化整为零规避受托支付嫌疑。

## 三、待核实项
- [待核实] 第7页右侧手写批注：收款人开户资料待补。', '{"id":"MD-2026Q3-003","fileName":"资金支付流水及二级穿透台账.md","rawName":"资金受托支付凭证及流水001.pdf","category":"资金支付资料","version":"v1.1","status":"待更新","pages":8,"chunks":12,"matchStatus":"待确认","matchedCustomer":"CUS-10001","matchedDebt":"DEBT-001","matchedProduct":"PROD-WC","synced":false,"updatedAt":"2026-10-04 10:20","summary":"放款 9,500 万元后两日内连续 8 笔 480 万元自主支付，其中 1,440 万元回流东海装备制造集团。","body":"# 资金支付流水及二级穿透台账\\n\\n> 来源文件：资金受托支付凭证及流水001.pdf · 解析版本：v1.1\\n\\n## 一、放款信息 [原始PDF第1页]\\n- 借据编号：JJ-2026-WC01，放款金额 9,500 万元，放款日 2025-11-18。\\n\\n## 二、资金支付明细（放款日T+2） [Sheet1 第5–12行]\\n- 2025-11-19 至 11-20 连续发生 **8 笔 480 万元** 自主支付，划转至商贸过渡户。\\n- 其中 **1,440 万元** 当日回流至关联方东海装备制造集团。\\n- 备注：单笔金额均略低于 500 万元受托支付起点，存在化整为零规避受托支付嫌疑。\\n\\n## 三、待核实项\\n- [待核实] 第7页右侧手写批注：收款人开户资料待补。"}');
INSERT INTO markdown_doc (id, task_id, file_name, status, match_status, body, payload_json) VALUES ('MD-2026Q3-005', 'TASK-2026-Q3', '2026Q3贷后检查报告001.md', '已发布', '已确认', '# 2026Q3贷后检查报告001

> 来源文件：2026Q3贷后检查报告001.docx · 解析版本：v1.0

## 核心摘要
保理业务未提供发票与物流单据，回款专户余额 18 万元，对手方实缴资本 0、疑似关联方。

## 核查要点
- 数据已提取并生成可检索分块（7 个）。
- 关联客户 / 借据 / 产品：CUS-10001 / DEBT-001 / DEBT-002 / PROD-WC / PROD-TF。', '{"id":"MD-2026Q3-005","fileName":"2026Q3贷后检查报告001.md","rawName":"2026Q3贷后检查报告001.docx","category":"贷后管理资料","version":"v1.0","status":"已发布","pages":7,"chunks":7,"matchStatus":"已确认","matchedCustomer":"CUS-10001","matchedDebt":"DEBT-001 / DEBT-002","matchedProduct":"PROD-WC / PROD-TF","synced":true,"updatedAt":"2026-10-05 11:30","summary":"保理业务未提供发票与物流单据，回款专户余额 18 万元，对手方实缴资本 0、疑似关联方。","body":"# 2026Q3贷后检查报告001\\n\\n> 来源文件：2026Q3贷后检查报告001.docx · 解析版本：v1.0\\n\\n## 核心摘要\\n保理业务未提供发票与物流单据，回款专户余额 18 万元，对手方实缴资本 0、疑似关联方。\\n\\n## 核查要点\\n- 数据已提取并生成可检索分块（7 个）。\\n- 关联客户 / 借据 / 产品：CUS-10001 / DEBT-001 / DEBT-002 / PROD-WC / PROD-TF。"}');
INSERT INTO markdown_doc (id, task_id, file_name, status, match_status, body, payload_json) VALUES ('MD-2026Q3-006', 'TASK-2026-Q3', '锦绣云庭二期监理及预售资金报告.md', '已发布', '已确认', '# 锦绣云庭二期监理及预售资金报告

> 来源文件：锦绣云庭二期监理及预售资金报告.pdf · 解析版本：v1.0

## 核心摘要
年去化率 36%、资金到位率 62%、缓工 28 天，预售监管账户余额 4,200 万元，资金缺口 3,600 万元。

## 核查要点
- 数据已提取并生成可检索分块（9 个）。
- 关联客户 / 借据 / 产品：CUS-10002 / DEBT-003 / DEBT-004 / PROD-PF / PROD-FA。', '{"id":"MD-2026Q3-006","fileName":"锦绣云庭二期监理及预售资金报告.md","rawName":"锦绣云庭二期监理及预售资金报告.pdf","category":"贷后管理资料","version":"v1.0","status":"已发布","pages":10,"chunks":9,"matchStatus":"已确认","matchedCustomer":"CUS-10002","matchedDebt":"DEBT-003 / DEBT-004","matchedProduct":"PROD-PF / PROD-FA","synced":true,"updatedAt":"2026-10-07 10:25","summary":"年去化率 36%、资金到位率 62%、缓工 28 天，预售监管账户余额 4,200 万元，资金缺口 3,600 万元。","body":"# 锦绣云庭二期监理及预售资金报告\\n\\n> 来源文件：锦绣云庭二期监理及预售资金报告.pdf · 解析版本：v1.0\\n\\n## 核心摘要\\n年去化率 36%、资金到位率 62%、缓工 28 天，预售监管账户余额 4,200 万元，资金缺口 3,600 万元。\\n\\n## 核查要点\\n- 数据已提取并生成可检索分块（9 个）。\\n- 关联客户 / 借据 / 产品：CUS-10002 / DEBT-003 / DEBT-004 / PROD-PF / PROD-FA。"}');
INSERT INTO markdown_doc (id, task_id, file_name, status, match_status, body, payload_json) VALUES ('MD-2026Q3-007', 'TASK-2026-Q3', '企业2026中报财务报表.md', '已发布', '已确认', '# 企业2026中报财务报表

> 来源文件：企业2026中报财务报表.xlsx · 解析版本：v1.0

## 核心摘要
锦绣置业 2026 中报：总资产 412,500 万元、负债 351,800 万元、资产负债率 85.28%、净利润 -6,850 万元、经营现金流 -11,200 万元。

## 核查要点
- 数据已提取并生成可检索分块（10 个）。
- 关联客户 / 借据 / 产品：CUS-10002 / DEBT-003 / DEBT-004 / PROD-PF / PROD-FA。', '{"id":"MD-2026Q3-007","fileName":"企业2026中报财务报表.md","rawName":"企业2026中报财务报表.xlsx","category":"财务资料","version":"v1.0","status":"已发布","pages":4,"chunks":10,"matchStatus":"已确认","matchedCustomer":"CUS-10002","matchedDebt":"DEBT-003 / DEBT-004","matchedProduct":"PROD-PF / PROD-FA","synced":true,"updatedAt":"2026-10-06 16:30","summary":"锦绣置业 2026 中报：总资产 412,500 万元、负债 351,800 万元、资产负债率 85.28%、净利润 -6,850 万元、经营现金流 -11,200 万元。","body":"# 企业2026中报财务报表\\n\\n> 来源文件：企业2026中报财务报表.xlsx · 解析版本：v1.0\\n\\n## 核心摘要\\n锦绣置业 2026 中报：总资产 412,500 万元、负债 351,800 万元、资产负债率 85.28%、净利润 -6,850 万元、经营现金流 -11,200 万元。\\n\\n## 核查要点\\n- 数据已提取并生成可检索分块（10 个）。\\n- 关联客户 / 借据 / 产品：CUS-10002 / DEBT-003 / DEBT-004 / PROD-PF / PROD-FA。"}');
INSERT INTO markdown_doc (id, task_id, file_name, status, match_status, body, payload_json) VALUES ('MD-2026Q3-008', 'TASK-2026-Q3', '华星新能源_江宁产线抵押设备司法查封裁定书.md', '已发布', '已确认', '# 华星新能源_江宁产线抵押设备司法查封裁定书

> 来源文件：华星新能源_江宁产线抵押设备司法查封裁定书及现场贷后报告.pdf · 解析版本：v1.0

## 核心摘要
南京中院首封二期产线核心抵押设备；借据 JJ-2026-FA02 逾期 145 天，资产负债率 96.37%，银行分类仍为关注。

## 核查要点
- 数据已提取并生成可检索分块（8 个）。
- 关联客户 / 借据 / 产品：CUS-10003 / DEBT-005 / PROD-FA。', '{"id":"MD-2026Q3-008","fileName":"华星新能源_江宁产线抵押设备司法查封裁定书.md","rawName":"华星新能源_江宁产线抵押设备司法查封裁定书及现场贷后报告.pdf","category":"外部与司法资料","version":"v1.0","status":"已发布","pages":9,"chunks":8,"matchStatus":"已确认","matchedCustomer":"CUS-10003","matchedDebt":"DEBT-005","matchedProduct":"PROD-FA","synced":true,"updatedAt":"2026-10-08 16:30","summary":"南京中院首封二期产线核心抵押设备；借据 JJ-2026-FA02 逾期 145 天，资产负债率 96.37%，银行分类仍为关注。","body":"# 华星新能源_江宁产线抵押设备司法查封裁定书\\n\\n> 来源文件：华星新能源_江宁产线抵押设备司法查封裁定书及现场贷后报告.pdf · 解析版本：v1.0\\n\\n## 核心摘要\\n南京中院首封二期产线核心抵押设备；借据 JJ-2026-FA02 逾期 145 天，资产负债率 96.37%，银行分类仍为关注。\\n\\n## 核查要点\\n- 数据已提取并生成可检索分块（8 个）。\\n- 关联客户 / 借据 / 产品：CUS-10003 / DEBT-005 / PROD-FA。"}');
INSERT INTO markdown_doc (id, task_id, file_name, status, match_status, body, payload_json) VALUES ('MD-2026Q3-009', 'TASK-2026-Q3', '抵押物重估报告2026.md', '待解析', '未匹配', '# 抵押物重估报告2026

> 来源文件：抵押物重估报告2026.pdf · 解析版本：v1.0

## 核心摘要
待解析：扫描件 14 页，评估基准日 2026-08-31。

## 核查要点
- 数据已提取并生成可检索分块（0 个）。
- 关联客户 / 借据 / 产品：— / — / PROD-FA。', '{"id":"MD-2026Q3-009","fileName":"抵押物重估报告2026.md","rawName":"抵押物重估报告2026.pdf","category":"担保资料","version":"v1.0","status":"待解析","pages":14,"chunks":0,"matchStatus":"未匹配","matchedCustomer":"","matchedDebt":"","matchedProduct":"PROD-FA","synced":false,"updatedAt":"2026-10-08 15:30","summary":"待解析：扫描件 14 页，评估基准日 2026-08-31。","body":"# 抵押物重估报告2026\\n\\n> 来源文件：抵押物重估报告2026.pdf · 解析版本：v1.0\\n\\n## 核心摘要\\n待解析：扫描件 14 页，评估基准日 2026-08-31。\\n\\n## 核查要点\\n- 数据已提取并生成可检索分块（0 个）。\\n- 关联客户 / 借据 / 产品：— / — / PROD-FA。"}');
INSERT INTO data_discrepancy (id, task_id, status, payload_json) VALUES ('DISC-001', 'TASK-2026-Q3', '待核实', '{"id":"DISC-001","entityType":"客户","entityId":"CUS-10001","entityName":"东海精密机械制造有限公司","field":"所属行业","sourceA":"流动资金贷款清单 (行4)","valueA":"通用设备制造业","sourceB":"贸易融资清单 (行5)","valueB":"批发和零售业","status":"待核实","note":"","detectedAt":"2026-10-03 10:15","resolvedBy":""}');
INSERT INTO data_discrepancy (id, task_id, status, payload_json) VALUES ('DISC-002', 'TASK-2026-Q3', '已确认处理', '{"id":"DISC-002","entityType":"借据","entityId":"DEBT-001","entityName":"JJ-2026-WC01","field":"本息逾期天数","sourceA":"银行原始贷款台账","valueA":"0 天","sourceB":"还款流水及欠息明细表","valueB":"38 天（欠息 103.3 万元）","status":"已确认处理","note":"已在审计核实层确认逾期 38 天，保留原始台账记录不覆盖。","detectedAt":"2026-10-08 15:10","resolvedBy":"林思远"}');
INSERT INTO data_discrepancy (id, task_id, status, payload_json) VALUES ('DISC-003', 'TASK-2026-Q3', '待核实', '{"id":"DISC-003","entityType":"客户","entityId":"CUS-10002","entityName":"锦绣置业开发有限公司","field":"资产负债率","sourceA":"2026中报财务报表","valueA":"85.28%","sourceB":"客户经理贷后报告","valueB":"82.81%","status":"待核实","note":"","detectedAt":"2026-10-09 09:30","resolvedBy":""}');
INSERT INTO saved_audit_evidence (id, task_id, debt_id, payload_json) VALUES ('SAV-001', 'TASK-2026-Q3', 'DEBT-001', '{"id":"SAV-001","debtId":"DEBT-001","doc":"资金支付流水及二级穿透台账.xlsx","section":"资金支付明细（放款日T+2）","quote":"连续 8 笔 480 万元自主支付，其中 1,440 万元回流东海装备制造集团。","savedBy":"林思远","savedAt":"2026-10-10 10:20"}');
INSERT INTO saved_audit_evidence (id, task_id, debt_id, payload_json) VALUES ('SAV-002', 'TASK-2026-Q3', 'DEBT-003', '{"id":"SAV-002","debtId":"DEBT-003","doc":"锦绣云庭二期监理及预售资金报告.pdf","section":"关键经营与进度事实","quote":"年去化率 36%、资金到位率 62%，缓工 28 天。","savedBy":"林思远","savedAt":"2026-10-10 11:05"}');
INSERT INTO saved_audit_evidence (id, task_id, debt_id, payload_json) VALUES ('SAV-003', 'TASK-2026-Q3', 'DEBT-005', '{"id":"SAV-003","debtId":"DEBT-005","doc":"抵押设备司法查封裁定书.pdf","section":"押品司法查封事实","quote":"二期产线核心抵押设备已被首封，逾期 145 天。","savedBy":"林思远","savedAt":"2026-10-11 09:40"}');
INSERT INTO risk_profile (debt_id, task_id, profile_status, payload_json) VALUES ('DEBT-001', 'TASK-2026-Q3', '待确认', '{"profileStatus":"待确认","version":"V2","updatedAt":"2026-10-15 15:20","dimensions":[{"code":"01","title":"还款履约与贷款状态","status":"已确认","summary":"台账逾期0天；核实欠息103.3万元、实质逾期38天。","facts":["8月23日应付季息103.3万元至基准日未扣收","银行台账因手工挂账未计入逾期"],"risks":[{"label":"本息实质逾期38天","level":"高","evidence":"《还款流水及欠息明细表》第2页"}]},{"code":"02","title":"征信与外部融资风险","status":"已确认","summary":"他行流贷逾期42天并被划入关注类；对外担保8,500万元。","facts":["他行2笔逾期、1笔关注类","对外担保余额8,500万元"],"risks":[{"label":"他行贷款逾期","level":"中","evidence":"人行征信报告 2026-09-26"}]},{"code":"03","title":"财务状况与偿债能力","status":"已确认","summary":"资产负债率76.42%，经营现金流-2,450万元，净利润-1,180万元。","facts":["资产负债率76.42%（高于70%合同约定）","2026中报净利润-1,180万元"],"risks":[{"label":"经营现金流转负且盈利下滑","level":"高","evidence":"2026中报财务报表"}]},{"code":"04","title":"贷款用途与项目经营风险","status":"已确认","summary":"放款后T+2日拆分8笔480万元自主支付，1,440万元回流关联方。","facts":["拆分支付规避500万元受托支付起点","1,440万元经商贸过渡户回流东海装备"],"risks":[{"label":"资金挪用回流关联方","level":"高","evidence":"资金支付流水第5–12行"}]},{"code":"05","title":"抵质押与第二还款来源","status":"待核实","summary":"厂房评估值11,200万元，覆盖率约82.5%；保证人涉诉。","facts":["抵押厂房评估值11,200万元","保证人东海重工控股集团存在被执行记录"],"risks":[{"label":"第二还款来源保障不足","level":"中","evidence":"抵押物评估报告；执行信息"}]},{"code":"06","title":"债务重组与还款安排调整","status":"已确认","summary":"无展期协议；结息方式为按季结息、到期还本。","facts":["未发现展期或借新还旧"],"risks":[]},{"code":"07","title":"借款人及集团风险特征","status":"已确认","summary":"实控人张建国被限制高消费；集团对外担保不良2,100万元。","facts":["集团对外担保8,500万元，其中不良2,100万元"],"risks":[{"label":"集团关联互保风险","level":"中","evidence":"集团关系图谱"}]},{"code":"08","title":"五级分类标准与风险判断","status":"待确认","summary":"建议下调至次级/第三阶段（审计组拟定，待复核）。","facts":["逾期超90天底线暂未触发（38天）","资金挪用触发风险特征命中"],"risks":[]}]}');
INSERT INTO risk_profile (debt_id, task_id, profile_status, payload_json) VALUES ('DEBT-002', 'TASK-2026-Q3', '待核实', '{"profileStatus":"待核实","version":"V2","updatedAt":"2026-10-15 15:20","dimensions":[{"code":"01","title":"还款履约与贷款状态","status":"待核实","summary":"无逾期欠息记录，还款履约正常。","facts":["无逾期","无欠息"],"risks":[]},{"code":"02","title":"征信与外部融资风险","status":"待核实","summary":"已核查人行征信摘要与他行融资记录。","facts":["他行融资与担保记录已核对"],"risks":[]},{"code":"03","title":"财务状况与偿债能力","status":"已确认","summary":"财务指标已从最新一期报表提取。","facts":["资产负债率、经营现金流、净利润已提取"],"risks":[]},{"code":"04","title":"贷款用途与项目经营风险","status":"已确认","summary":"保理贸易背景资料不完整，交易对手疑似关联方。","facts":[],"risks":[]},{"code":"05","title":"抵质押与第二还款来源","status":"已确认","summary":"担保方式：质押。","facts":["对宏达国际供应链应收账款质押（4,600万元）"],"risks":[]},{"code":"06","title":"债务重组与还款安排调整","status":"已确认","summary":"未发现展期、借新还旧或重组安排。","facts":["无重组标记"],"risks":[]},{"code":"07","title":"借款人及集团风险特征","status":"已确认","summary":"已核查集团关系与关联担保。","facts":["所属集团：东海重工控股集团"],"risks":[{"label":"集团关联风险","level":"中","evidence":"集团关系图谱"}]},{"code":"08","title":"五级分类标准与风险判断","status":"已确认","summary":"审计建议：关注 / 第二阶段。","facts":["拟定结论：分类下调（正常→关注）"],"risks":[]}]}');
INSERT INTO risk_profile (debt_id, task_id, profile_status, payload_json) VALUES ('DEBT-003', 'TASK-2026-Q3', '已确认', '{"profileStatus":"已确认","version":"V2","updatedAt":"2026-10-15 15:20","dimensions":[{"code":"01","title":"还款履约与贷款状态","status":"已确认","summary":"无逾期欠息记录，还款履约正常。","facts":["无逾期","无欠息"],"risks":[]},{"code":"02","title":"征信与外部融资风险","status":"已确认","summary":"已核查人行征信摘要与他行融资记录。","facts":["他行融资与担保记录已核对"],"risks":[]},{"code":"03","title":"财务状况与偿债能力","status":"已确认","summary":"财务指标已从最新一期报表提取。","facts":["资产负债率、经营现金流、净利润已提取"],"risks":[{"label":"偿债能力恶化","level":"高","evidence":"最近一期财务报表"}]},{"code":"04","title":"贷款用途与项目经营风险","status":"已确认","summary":"项目去化率36%、资金到位率62%、缓工28天。","facts":[],"risks":[{"label":"资金用途/项目经营风险","level":"高","evidence":"贷后检查报告；资金支付流水"}]},{"code":"05","title":"抵质押与第二还款来源","status":"已确认","summary":"担保方式：抵押+保证。","facts":["锦绣云庭二期在建工程及土地使用权；锦绣城市建设集团有限公司"],"risks":[]},{"code":"06","title":"债务重组与还款安排调整","status":"已确认","summary":"未发现展期、借新还旧或重组安排。","facts":["无重组标记"],"risks":[]},{"code":"07","title":"借款人及集团风险特征","status":"已确认","summary":"已核查集团关系与关联担保。","facts":["所属集团：锦绣城市建设集团"],"risks":[{"label":"集团关联风险","level":"中","evidence":"集团关系图谱"}]},{"code":"08","title":"五级分类标准与风险判断","status":"已确认","summary":"审计建议：次级 / 第三阶段。","facts":["拟定结论：分类下调（关注→次级）"],"risks":[]}]}');
INSERT INTO risk_profile (debt_id, task_id, profile_status, payload_json) VALUES ('DEBT-004', 'TASK-2026-Q3', '已确认', '{"profileStatus":"已确认","version":"V2","updatedAt":"2026-10-15 15:20","dimensions":[{"code":"01","title":"还款履约与贷款状态","status":"已确认","summary":"无逾期欠息记录，还款履约正常。","facts":["无逾期","无欠息"],"risks":[]},{"code":"02","title":"征信与外部融资风险","status":"已确认","summary":"已核查人行征信摘要与他行融资记录。","facts":["他行融资与担保记录已核对"],"risks":[]},{"code":"03","title":"财务状况与偿债能力","status":"已确认","summary":"财务指标已从最新一期报表提取。","facts":["资产负债率、经营现金流、净利润已提取"],"risks":[]},{"code":"04","title":"贷款用途与项目经营风险","status":"已确认","summary":"用途与合同一致，支付凭证完整。","facts":[],"risks":[]},{"code":"05","title":"抵质押与第二还款来源","status":"已确认","summary":"担保方式：抵押。","facts":["锦绣商业中心已建成写字楼（出租率84%）"],"risks":[]},{"code":"06","title":"债务重组与还款安排调整","status":"已确认","summary":"未发现展期、借新还旧或重组安排。","facts":["无重组标记"],"risks":[]},{"code":"07","title":"借款人及集团风险特征","status":"已确认","summary":"已核查集团关系与关联担保。","facts":["所属集团：锦绣城市建设集团"],"risks":[{"label":"集团关联风险","level":"中","evidence":"集团关系图谱"}]},{"code":"08","title":"五级分类标准与风险判断","status":"已确认","summary":"审计建议：关注 / 第二阶段。","facts":["拟定结论：维持银行分类（关注）"],"risks":[]}]}');
INSERT INTO risk_profile (debt_id, task_id, profile_status, payload_json) VALUES ('DEBT-005', 'TASK-2026-Q3', '已确认', '{"profileStatus":"已确认","version":"V2","updatedAt":"2026-10-15 15:20","dimensions":[{"code":"01","title":"还款履约与贷款状态","status":"已确认","summary":"本息逾期145天，欠息未结清。","facts":["逾期天数 145 天","存在欠息未结清"],"risks":[{"label":"本息逾期145天","level":"高","evidence":"还款流水及欠息明细"}]},{"code":"02","title":"征信与外部融资风险","status":"已确认","summary":"已核查人行征信摘要与他行融资记录。","facts":["他行融资与担保记录已核对"],"risks":[]},{"code":"03","title":"财务状况与偿债能力","status":"已确认","summary":"财务指标已从最新一期报表提取。","facts":["资产负债率、经营现金流、净利润已提取"],"risks":[{"label":"偿债能力恶化","level":"高","evidence":"最近一期财务报表"}]},{"code":"04","title":"贷款用途与项目经营风险","status":"已确认","summary":"用途与合同一致，支付凭证完整。","facts":[],"risks":[{"label":"资金用途/项目经营风险","level":"高","evidence":"贷后检查报告；资金支付流水"}]},{"code":"05","title":"抵质押与第二还款来源","status":"已确认","summary":"担保方式：抵押。","facts":["江宁二期产线专用设备及厂房（已被司法查封）"],"risks":[{"label":"押品覆盖率不足","level":"高","evidence":"抵押物重估报告"}]},{"code":"06","title":"债务重组与还款安排调整","status":"已确认","summary":"未发现展期、借新还旧或重组安排。","facts":["无重组标记"],"risks":[]},{"code":"07","title":"借款人及集团风险特征","status":"已确认","summary":"已核查集团关系与关联担保。","facts":["所属集团：华星能源科技集团"],"risks":[{"label":"集团关联风险","level":"中","evidence":"集团关系图谱"}]},{"code":"08","title":"五级分类标准与风险判断","status":"已确认","summary":"审计建议：次级 / 第三阶段。","facts":["拟定结论：分类下调（关注→次级）"],"risks":[]}]}');
INSERT INTO risk_profile (debt_id, task_id, profile_status, payload_json) VALUES ('DEBT-006', 'TASK-2026-Q3', '已确认', '{"profileStatus":"已确认","version":"V2","updatedAt":"2026-10-15 15:20","dimensions":[{"code":"01","title":"还款履约与贷款状态","status":"已确认","summary":"无逾期欠息记录，还款履约正常。","facts":["无逾期","无欠息"],"risks":[]},{"code":"02","title":"征信与外部融资风险","status":"已确认","summary":"已核查人行征信摘要与他行融资记录。","facts":["他行融资与担保记录已核对"],"risks":[]},{"code":"03","title":"财务状况与偿债能力","status":"已确认","summary":"财务指标已从最新一期报表提取。","facts":["资产负债率、经营现金流、净利润已提取"],"risks":[]},{"code":"04","title":"贷款用途与项目经营风险","status":"已确认","summary":"用途与合同一致，支付凭证完整。","facts":[],"risks":[]},{"code":"05","title":"抵质押与第二还款来源","status":"已确认","summary":"担保方式：信用。","facts":["国有核心企业信用免担保"],"risks":[]},{"code":"06","title":"债务重组与还款安排调整","status":"已确认","summary":"未发现展期、借新还旧或重组安排。","facts":["无重组标记"],"risks":[]},{"code":"07","title":"借款人及集团风险特征","status":"已确认","summary":"独立法人，无集团关联担保。","facts":["所属集团：独立法人"],"risks":[]},{"code":"08","title":"五级分类标准与风险判断","status":"已确认","summary":"审计建议：正常 / 第一阶段。","facts":["拟定结论：维持银行分类（正常）"],"risks":[]}]}');
INSERT INTO profile_extraction_task (id, task_id, name, status, payload_json) VALUES ('EXT-2026Q3-001', 'TASK-2026-Q3', '2026Q3 借据资料 AI 信息提取（第一批）', '部分成功', '{"id":"EXT-2026Q3-001","name":"2026Q3 借据资料 AI 信息提取（第一批）","taskId":"TASK-2026-Q3","scope":"全部在审借据 6 笔","itemCount":9,"total":54,"success":50,"failed":4,"status":"部分成功","startedAt":"2026-10-09 09:00","finishedAt":"2026-10-09 09:18","operator":"林思远","note":"4 条失败：JJ-2026-TF01 保理合同扫描件字迹模糊，未能识别发票号。"}');
INSERT INTO profile_extraction_task (id, task_id, name, status, payload_json) VALUES ('EXT-2026Q3-002', 'TASK-2026-Q3', '2026Q3 财务数据专项提取（2026中报）', '成功', '{"id":"EXT-2026Q3-002","name":"2026Q3 财务数据专项提取（2026中报）","taskId":"TASK-2026-Q3","scope":"4 户客户 · 3 项财务信息项","itemCount":3,"total":12,"success":12,"failed":0,"status":"成功","startedAt":"2026-10-10 14:00","finishedAt":"2026-10-10 14:09","operator":"沈佳宁","note":"全部成功，已写入风险画像待确认。"}');
INSERT INTO profile_extraction_task (id, task_id, name, status, payload_json) VALUES ('EXT-2026Q3-003', 'TASK-2026-Q3', '2026Q3 押品与项目进度提取', '成功', '{"id":"EXT-2026Q3-003","name":"2026Q3 押品与项目进度提取","taskId":"TASK-2026-Q3","scope":"借据 3 笔（PF01/FA01/FA02）","itemCount":5,"total":15,"success":15,"failed":0,"status":"成功","startedAt":"2026-10-11 10:30","finishedAt":"2026-10-11 10:41","operator":"林思远","note":"已关联 MD 文档 CHK 证据引用。"}');
INSERT INTO profile_extraction_task (id, task_id, name, status, payload_json) VALUES ('EXT-2026Q3-004', 'TASK-2026-Q3', '2026Q3 资金用途语义提取', '失败', '{"id":"EXT-2026Q3-004","name":"2026Q3 资金用途语义提取","taskId":"TASK-2026-Q3","scope":"流动资金贷款 2 笔","itemCount":2,"total":4,"success":2,"failed":2,"status":"失败","startedAt":"2026-10-12 15:00","finishedAt":"2026-10-12 15:06","operator":"林思远","note":"模型超时（LLM_TIMEOUT）；已重试 1 次仍失败，建议稍后重试。"}');
INSERT INTO profile_extraction_task (id, task_id, name, status, payload_json) VALUES ('EXT-2026Q3-005', 'TASK-2026-Q3', '2026Q3 外部征信摘要提取', '成功', '{"id":"EXT-2026Q3-005","name":"2026Q3 外部征信摘要提取","taskId":"TASK-2026-Q3","scope":"4 户客户","itemCount":2,"total":8,"success":8,"failed":0,"status":"成功","startedAt":"2026-10-13 09:20","finishedAt":"2026-10-13 09:27","operator":"沈佳宁","note":"已完成并同步至外部数据检索结果。"}');
INSERT INTO profile_extraction_task (id, task_id, name, status, payload_json) VALUES ('EXT-2026Q3-006', 'TASK-2026-Q3', '2026Q3 财务指标复算（草稿配置）', '待执行', '{"id":"EXT-2026Q3-006","name":"2026Q3 财务指标复算（草稿配置）","taskId":"TASK-2026-Q3","scope":"4 户客户 · financials.netProfit","itemCount":1,"total":4,"success":0,"failed":0,"status":"待执行","startedAt":"—","finishedAt":"—","operator":"系统","note":"对应 AI 提取配置 AIC-005 为草稿状态，尚未启用。"}');
INSERT INTO classification_analysis_task (id, task_id, name, status, payload_json) VALUES ('ANA-2026Q3-001', 'TASK-2026-Q3', '流动资金贷款与贸易融资分类分析', '已完成', '{"id":"ANA-2026Q3-001","name":"流动资金贷款与贸易融资分类分析","taskId":"TASK-2026-Q3","scope":"PROD-WC / PROD-TF · 3 笔借据","ruleVersion":"V2.2","ruleCount":16,"debtCount":3,"diffCount":2,"status":"已完成","startedAt":"2026-10-14 09:00","finishedAt":"2026-10-14 09:05","operator":"沈佳宁"}');
INSERT INTO classification_analysis_task (id, task_id, name, status, payload_json) VALUES ('ANA-2026Q3-002', 'TASK-2026-Q3', '固定资产与项目融资分类分析', '已完成', '{"id":"ANA-2026Q3-002","name":"固定资产与项目融资分类分析","taskId":"TASK-2026-Q3","scope":"PROD-FA / PROD-PF · 2 笔借据","ruleVersion":"V2.2","ruleCount":16,"debtCount":2,"diffCount":1,"status":"已完成","startedAt":"2026-10-14 10:20","finishedAt":"2026-10-14 10:26","operator":"沈佳宁"}');
INSERT INTO classification_analysis_task (id, task_id, name, status, payload_json) VALUES ('ANA-2026Q3-003', 'TASK-2026-Q3', '全量借据规则复跑（含 AI 辅助识别）', '已完成', '{"id":"ANA-2026Q3-003","name":"全量借据规则复跑（含 AI 辅助识别）","taskId":"TASK-2026-Q3","scope":"全部 6 笔借据","ruleVersion":"V2.2","ruleCount":16,"debtCount":6,"diffCount":4,"status":"已完成","startedAt":"2026-10-15 14:00","finishedAt":"2026-10-15 14:08","operator":"沈佳宁"}');
INSERT INTO classification_analysis_task (id, task_id, name, status, payload_json) VALUES ('ANA-2026Q3-004', 'TASK-2026-Q3', '规则 V2.2 草稿回归验证（待发布）', '待执行', '{"id":"ANA-2026Q3-004","name":"规则 V2.2 草稿回归验证（待发布）","taskId":"TASK-2026-Q3","scope":"全部 6 笔借据","ruleVersion":"V2.2-draft","ruleCount":16,"debtCount":6,"diffCount":0,"status":"待执行","startedAt":"—","finishedAt":"—","operator":"赵磊"}');
INSERT INTO classification_analysis_task (id, task_id, name, status, payload_json) VALUES ('ANA-2026Q2-001', 'TASK-2026-Q2', '2026Q2 归档分析任务', '已归档', '{"id":"ANA-2026Q2-001","name":"2026Q2 归档分析任务","taskId":"TASK-2026-Q2","scope":"4 笔借据","ruleVersion":"V2.0","ruleCount":14,"debtCount":4,"diffCount":1,"status":"已归档","startedAt":"2026-07-01 09:00","finishedAt":"2026-07-01 09:04","operator":"沈佳宁"}');
INSERT INTO classification_analysis (debt_id, task_id, payload_json) VALUES ('DEBT-001', 'TASK-2026-Q3', '{"debtId":"DEBT-001","debtNo":"JJ-2026-WC01","customerName":"东海精密机械制造有限公司","bankFiveTier":"正常","bankEclStage":"第一阶段","aiClass":"次级","aiStage":"第三阶段","suggestion":"下调至次级 / 第三阶段","confidence":0.93,"hitRules":["R001","R002","RISK_BORROWER_004","HYB_GUAR_001"],"diff":true,"analysisVersion":"ANA-2026Q3-003","updatedAt":"2026-10-15 14:08"}');
INSERT INTO classification_analysis (debt_id, task_id, payload_json) VALUES ('DEBT-002', 'TASK-2026-Q3', '{"debtId":"DEBT-002","debtNo":"JJ-2026-TF01","customerName":"东海精密机械制造有限公司","bankFiveTier":"正常","bankEclStage":"第一阶段","aiClass":"关注","aiStage":"第二阶段","suggestion":"下调至关注 / 第二阶段","confidence":0.81,"hitRules":["RISK_BORROWER_004","AI_OPINION_003"],"diff":true,"analysisVersion":"ANA-2026Q3-003","updatedAt":"2026-10-15 14:08"}');
INSERT INTO classification_analysis (debt_id, task_id, payload_json) VALUES ('DEBT-003', 'TASK-2026-Q3', '{"debtId":"DEBT-003","debtNo":"JJ-2026-PF01","customerName":"锦绣置业开发有限公司","bankFiveTier":"关注","bankEclStage":"第二阶段","aiClass":"次级","aiStage":"第三阶段","suggestion":"下调至次级 / 第三阶段","confidence":0.89,"hitRules":["RISK_PROJECT_005","RISK_FINANCIAL_002","STG_002"],"diff":true,"analysisVersion":"ANA-2026Q3-003","updatedAt":"2026-10-15 14:08"}');
INSERT INTO classification_analysis (debt_id, task_id, payload_json) VALUES ('DEBT-004', 'TASK-2026-Q3', '{"debtId":"DEBT-004","debtNo":"JJ-2026-FA01","customerName":"锦绣置业开发有限公司","bankFiveTier":"关注","bankEclStage":"第二阶段","aiClass":"关注","aiStage":"第二阶段","suggestion":"维持关注 / 第二阶段","confidence":0.76,"hitRules":["STG_001","RISK_GROUP_006"],"diff":false,"analysisVersion":"ANA-2026Q3-003","updatedAt":"2026-10-15 14:08"}');
INSERT INTO classification_analysis (debt_id, task_id, payload_json) VALUES ('DEBT-005', 'TASK-2026-Q3', '{"debtId":"DEBT-005","debtNo":"JJ-2026-FA02","customerName":"华星新能源装备股份有限公司","bankFiveTier":"关注","bankEclStage":"第二阶段","aiClass":"次级","aiStage":"第三阶段","suggestion":"下调至次级 / 第三阶段","confidence":0.96,"hitRules":["R001","R005","RISK_PROJECT_005","RISK_FINANCIAL_002","STG_002"],"diff":true,"analysisVersion":"ANA-2026Q3-003","updatedAt":"2026-10-15 14:08"}');
INSERT INTO classification_analysis (debt_id, task_id, payload_json) VALUES ('DEBT-006', 'TASK-2026-Q3', '{"debtId":"DEBT-006","debtNo":"JJ-2026-WC02","customerName":"恒通冷链物流发展有限公司","bankFiveTier":"正常","bankEclStage":"第一阶段","aiClass":"正常","aiStage":"第一阶段","suggestion":"维持正常 / 第一阶段","confidence":0.88,"hitRules":[],"diff":false,"analysisVersion":"ANA-2026Q3-003","updatedAt":"2026-10-15 14:08"}');
INSERT INTO audit_judgment (debt_id, task_id, review_status, locked, payload_json) VALUES ('DEBT-001', 'TASK-2026-Q3', '待复核', 0, '{"debtId":"DEBT-001","debtNo":"JJ-2026-WC01","customerName":"东海精密机械制造有限公司","bankFiveTier":"正常","auditorClass":"次级","auditorStage":"第三阶段","conclusionType":"分类下调（正常→次级）","reviewStatus":"待复核","assignee":"林思远","reviewer":"陈明轩","submittedAt":"2026-10-15 16:20","reviewedAt":"","locked":false,"conclusionBasis":"本息实质逾期38天、欠息103.3万元；拆分自主支付规避受托支付且资金回流关联方。"}');
INSERT INTO audit_judgment (debt_id, task_id, review_status, locked, payload_json) VALUES ('DEBT-002', 'TASK-2026-Q3', '待补充资料', 0, '{"debtId":"DEBT-002","debtNo":"JJ-2026-TF01","customerName":"东海精密机械制造有限公司","bankFiveTier":"正常","auditorClass":"关注","auditorStage":"第二阶段","conclusionType":"分类下调（正常→关注）","reviewStatus":"待补充资料","assignee":"林思远","reviewer":"陈明轩","submittedAt":"2026-10-15 10:05","reviewedAt":"","locked":false,"conclusionBasis":"未提供增值税发票与物流签收单，交易对手疑似关联方。"}');
INSERT INTO audit_judgment (debt_id, task_id, review_status, locked, payload_json) VALUES ('DEBT-003', 'TASK-2026-Q3', '审阅中', 0, '{"debtId":"DEBT-003","debtNo":"JJ-2026-PF01","customerName":"锦绣置业开发有限公司","bankFiveTier":"关注","auditorClass":"次级","auditorStage":"第三阶段","conclusionType":"分类下调（关注→次级）","reviewStatus":"审阅中","assignee":"林思远","reviewer":"陈明轩","submittedAt":"—","reviewedAt":"","locked":false,"conclusionBasis":"项目去化率36%、资金到位率62%、缓工28天，预售资金缺口3,600万元。"}');
INSERT INTO audit_judgment (debt_id, task_id, review_status, locked, payload_json) VALUES ('DEBT-004', 'TASK-2026-Q3', '已完成', 1, '{"debtId":"DEBT-004","debtNo":"JJ-2026-FA01","customerName":"锦绣置业开发有限公司","bankFiveTier":"关注","auditorClass":"关注","auditorStage":"第二阶段","conclusionType":"维持银行分类（关注）","reviewStatus":"已完成","assignee":"林思远","reviewer":"陈明轩","submittedAt":"2026-10-14 17:00","reviewedAt":"2026-10-14 17:30","locked":true,"conclusionBasis":"借款人评级 BB- 且集团关联风险仍存，维持关注类/第二阶段。"}');
INSERT INTO audit_judgment (debt_id, task_id, review_status, locked, payload_json) VALUES ('DEBT-005', 'TASK-2026-Q3', '待复核', 0, '{"debtId":"DEBT-005","debtNo":"JJ-2026-FA02","customerName":"华星新能源装备股份有限公司","bankFiveTier":"关注","auditorClass":"次级","auditorStage":"第三阶段","conclusionType":"分类下调（关注→次级）","reviewStatus":"待复核","assignee":"林思远","reviewer":"陈明轩","submittedAt":"2026-10-15 17:05","reviewedAt":"","locked":false,"conclusionBasis":"本息逾期145天，抵押设备被首封且评估值缩水44.6%，资产负债率96.37%。"}');
INSERT INTO audit_judgment (debt_id, task_id, review_status, locked, payload_json) VALUES ('DEBT-006', 'TASK-2026-Q3', '已完成', 1, '{"debtId":"DEBT-006","debtNo":"JJ-2026-WC02","customerName":"恒通冷链物流发展有限公司","bankFiveTier":"正常","auditorClass":"正常","auditorStage":"第一阶段","conclusionType":"维持银行分类（正常）","reviewStatus":"已完成","assignee":"林思远","reviewer":"陈明轩","submittedAt":"2026-10-13 10:40","reviewedAt":"2026-10-13 11:00","locked":true,"conclusionBasis":"用途一致、受托支付凭证完整，无逾期欠息，征信良好。"}');
INSERT INTO workpaper_section (id, task_id, name, status, payload_json) VALUES ('WP-01', 'TASK-2026-Q3', '一、借据与客户基本信息', '已完成', '{"id":"WP-01","name":"一、借据与客户基本信息","cols":18,"status":"已完成","filled":18,"updatedAt":"2026-10-15 10:00","owner":"林思远"}');
INSERT INTO workpaper_section (id, task_id, name, status, payload_json) VALUES ('WP-02', 'TASK-2026-Q3', '二、还款履约与逾期核实', '已完成', '{"id":"WP-02","name":"二、还款履约与逾期核实","cols":32,"status":"已完成","filled":32,"updatedAt":"2026-10-15 11:20","owner":"林思远"}');
INSERT INTO workpaper_section (id, task_id, name, status, payload_json) VALUES ('WP-03', 'TASK-2026-Q3', '三、财务与偿债能力分析', '已完成', '{"id":"WP-03","name":"三、财务与偿债能力分析","cols":40,"status":"已完成","filled":38,"updatedAt":"2026-10-15 13:40","owner":"林思远"}');
INSERT INTO workpaper_section (id, task_id, name, status, payload_json) VALUES ('WP-04', 'TASK-2026-Q3', '四、资金用途与项目经营', '进行中', '{"id":"WP-04","name":"四、资金用途与项目经营","cols":36,"status":"进行中","filled":30,"updatedAt":"2026-10-15 15:10","owner":"林思远"}');
INSERT INTO workpaper_section (id, task_id, name, status, payload_json) VALUES ('WP-05', 'TASK-2026-Q3', '五、担保与抵质押核查', '已完成', '{"id":"WP-05","name":"五、担保与抵质押核查","cols":34,"status":"已完成","filled":34,"updatedAt":"2026-10-15 14:20","owner":"林思远"}');
INSERT INTO workpaper_section (id, task_id, name, status, payload_json) VALUES ('WP-06', 'TASK-2026-Q3', '六、五级分类与审计结论', '进行中', '{"id":"WP-06","name":"六、五级分类与审计结论","cols":36,"status":"进行中","filled":26,"updatedAt":"2026-10-15 16:20","owner":"陈明轩"}');
INSERT INTO report_version (id, task_id, version, status, payload_json) VALUES ('RPT-1', 'TASK-2026-Q3', 'V1.2', '草稿', '{"version":"V1.2","status":"草稿","createdAt":"2026-10-15 17:00","author":"沈佳宁","summary":"补充借据 JJ-2026-WC01 / JJ-2026-FA02 分类下调依据与审计发现 2 项。"}');
INSERT INTO report_version (id, task_id, version, status, payload_json) VALUES ('RPT-2', 'TASK-2026-Q3', 'V1.1', '草稿', '{"version":"V1.1","status":"草稿","createdAt":"2026-10-12 15:30","author":"沈佳宁","summary":"首次汇总 6 笔在审借据分类结论与差额。"}');
INSERT INTO report_version (id, task_id, version, status, payload_json) VALUES ('RPT-3', 'TASK-2026-Q3', 'V1.0', '已归档', '{"version":"V1.0","status":"已归档","createdAt":"2026-07-28 10:00","author":"沈佳宁","summary":"2026 年第二季度对公信贷审阅汇总报告（归档版）。"}');
INSERT INTO archive_check_item (task_id, id, label, done, hint) VALUES ('TASK-2026-Q3', 'AC-01', '全部在审借据已完成人工复核并锁定', 0, '当前 2 / 6 笔已锁定');
INSERT INTO archive_check_item (task_id, id, label, done, hint) VALUES ('TASK-2026-Q3', 'AC-02', '审计发现台账已确认并形成正式结论', 1, '4 项发现已确认');
INSERT INTO archive_check_item (task_id, id, label, done, hint) VALUES ('TASK-2026-Q3', 'AC-03', '196 列审阅底稿已导出（完整版 + 脱敏版）', 0, '待导出');
INSERT INTO archive_check_item (task_id, id, label, done, hint) VALUES ('TASK-2026-Q3', 'AC-04', '季度汇总报告已定稿', 0, '当前版本 V1.2 草稿');
INSERT INTO archive_check_item (task_id, id, label, done, hint) VALUES ('TASK-2026-Q3', 'AC-05', '规则版本与配置快照已固定', 1, 'CFG-2026-Q3-V2.1 / RULE-2026.Q3-V2.0');
INSERT INTO archive_check_item (task_id, id, label, done, hint) VALUES ('TASK-2026-Q3', 'AC-06', '本期任务经验已沉淀至团队知识库', 0, '待提交');
INSERT INTO project_kb_doc (id, project_id, name, category, payload_json) VALUES ('PKD-01', 'PRJ-2026-HB', '2026年度对公信贷审计总体工作方案.pdf', '审计方案', '{"id":"PKD-01","name":"2026年度对公信贷审计总体工作方案.pdf","category":"审计方案","version":"v2.0","source":"项目资料","uploadedAt":"2026-01-20","uploader":"周文涛","summary":"明确年度审计目标、抽样口径、四类产品审计程序与质量控制要求。"}');
INSERT INTO project_kb_doc (id, project_id, name, category, payload_json) VALUES ('PKD-02', 'PRJ-2026-HB', '商业银行金融资产风险分类办法（11号令）行内实施细则.pdf', '银行制度与监管', '{"id":"PKD-02","name":"商业银行金融资产风险分类办法（11号令）行内实施细则.pdf","category":"银行制度与监管","version":"v2026.1","source":"项目资料","uploadedAt":"2026-02-05","uploader":"陆清扬","summary":"行内对逾期分类、重组观察期与集团联动规则的实施口径。"}');
INSERT INTO project_kb_doc (id, project_id, name, category, payload_json) VALUES ('PKD-03', 'PRJ-2026-HB', '2026年第二季度对公信贷审阅汇总报告（归档版）.pdf', '历史审计报告', '{"id":"PKD-03","name":"2026年第二季度对公信贷审阅汇总报告（归档版）.pdf","category":"历史审计报告","version":"v1.0","source":"项目资料","uploadedAt":"2026-07-28","uploader":"沈佳宁","summary":"上季度 4 笔借据分类结论与 2 项审计发现汇总。"}');
INSERT INTO project_kb_doc (id, project_id, name, category, payload_json) VALUES ('PKD-04', 'PRJ-2026-HB', '流动资金贷款受托支付拆分识别经验（团队共享）', '团队经验', '{"id":"PKD-04","name":"流动资金贷款受托支付拆分识别经验（团队共享）","category":"团队经验","version":"v1.1","source":"团队共用经验","uploadedAt":"2026-09-20","uploader":"林思远","summary":"总结 8 笔 480 万元拆分支付识别路径与证据固定要点。"}');
INSERT INTO project_kb_doc (id, project_id, name, category, payload_json) VALUES ('PKD-05', 'PRJ-2026-HB', '房地产项目缓工与去化率核查案例（团队共享）', '团队经验', '{"id":"PKD-05","name":"房地产项目缓工与去化率核查案例（团队共享）","category":"团队经验","version":"v1.0","source":"团队共用经验","uploadedAt":"2026-10-02","uploader":"陆清扬","summary":"以锦绣云庭二期为例，说明监理报告与预售资金监管账户核对方法。"}');
INSERT INTO project_kb_doc (id, project_id, name, category, payload_json) VALUES ('PKD-06', 'PRJ-2026-HB', '商业银行金融资产风险分类办法（银保监会11号令）原文', '平台通用资料', '{"id":"PKD-06","name":"商业银行金融资产风险分类办法（银保监会11号令）原文","category":"平台通用资料","version":"V2023","source":"平台通用","uploadedAt":"2025-12-01","uploader":"平台","summary":"监管制度原文（只读）。"}');
INSERT INTO business_log (id, project_id, task_id, at, actor, title, detail) VALUES ('BL-1', 'PRJ-2026-HB', 'TASK-2026-Q3', '2026-10-15 16:40', '赵磊', '修改五级分类规则', '新增 R006_STRICT 并触发发布前冲突校验（阻断）。');
INSERT INTO business_log (id, project_id, task_id, at, actor, title, detail) VALUES ('BL-2', 'PRJ-2026-HB', 'TASK-2026-Q3', '2026-10-15 14:08', '沈佳宁', '执行全量分类分析任务', 'ANA-2026Q3-003 完成：6 笔借据，4 笔存在分类差异。');
INSERT INTO business_log (id, project_id, task_id, at, actor, title, detail) VALUES ('BL-3', 'PRJ-2026-HB', 'TASK-2026-Q3', '2026-10-14 17:30', '陈明轩', '复核通过并锁定借据', 'JJ-2026-FA01 维持关注类/第二阶段，结论已锁定。');
INSERT INTO business_log (id, project_id, task_id, at, actor, title, detail) VALUES ('BL-4', 'PRJ-2026-HB', 'TASK-2026-Q3', '2026-10-13 16:30', '沈佳宁', '保存并启用 AI 提取配置', 'ext.actualPurposeMatched 关联专业知识 PK-002。');
INSERT INTO business_log (id, project_id, task_id, at, actor, title, detail) VALUES ('BL-5', 'PRJ-2026-HB', 'TASK-2026-Q3', '2026-10-12 10:10', '林思远', '调整产品引用配置', 'PROD-WC 新增引用 3 项审计信息项。');
INSERT INTO business_log (id, project_id, task_id, at, actor, title, detail) VALUES ('BL-6', 'PRJ-2026-HB', 'TASK-2026-Q3', '2026-10-02 09:00', '沈佳宁', '发布配置版本 V2.1', '固定第三季度任务配置版本 CFG-2026-Q3-V2.1。');
INSERT INTO audit_experience (id, title, scope, status, payload_json) VALUES ('EXP-001', '拆分自主支付规避受托支付的识别与证据固定', '个人经验库', '已采纳', '{"id":"EXP-001","title":"拆分自主支付规避受托支付的识别与证据固定","scope":"个人经验","category":"资金用途","status":"已采纳","author":"林思远","updatedAt":"2026-10-05","summary":"关注单笔略低于受托支付起点的连续支付，结合 T+7 流水与收款人工商穿透，固定关联回流证据。","adopted":3}');
INSERT INTO audit_experience (id, title, scope, status, payload_json) VALUES ('EXP-002', '银行台账逾期天数与实质逾期的差异核验', '个人经验库', '已采纳', '{"id":"EXP-002","title":"银行台账逾期天数与实质逾期的差异核验","scope":"个人经验","category":"还款履约","status":"已采纳","author":"林思远","updatedAt":"2026-09-28","summary":"手工挂账、延后结息会掩盖欠息；应以还款流水与欠息明细复核真实逾期天数并在审计核实层留痕。","adopted":5}');
INSERT INTO audit_experience (id, title, scope, status, payload_json) VALUES ('EXP-003', '抵押设备司法查封与价值缩水的减值判断', '个人经验库', '审核中', '{"id":"EXP-003","title":"抵押设备司法查封与价值缩水的减值判断","scope":"个人经验","category":"担保与押品","status":"审核中","author":"林思远","updatedAt":"2026-10-11","summary":"首封 + 评估值缩水超40% + 逾期超90天，应同步下调分类至不良并评估处置缺口。","adopted":0}');
INSERT INTO audit_experience (id, title, scope, status, payload_json) VALUES ('EXP-004', '房地产开发贷预售资金监管账户核查清单', '团队共享知识库', '已发布', '{"id":"EXP-004","title":"房地产开发贷预售资金监管账户核查清单","scope":"团队经验","category":"项目融资","status":"已发布","author":"陆清扬","updatedAt":"2026-10-02","summary":"核对监理报告、监管账户流水、剩余建安工程款与去化统计，测算资金缺口。","adopted":8}');
INSERT INTO audit_experience (id, title, scope, status, payload_json) VALUES ('EXP-005', '集团互保与实控人负面舆情交叉验证方法', '团队共享知识库', '已发布', '{"id":"EXP-005","title":"集团互保与实控人负面舆情交叉验证方法","scope":"团队经验","category":"集团风险","status":"已发布","author":"陆清扬","updatedAt":"2026-09-25","summary":"将征信对外担保、股权结构、司法执行与舆情事件按集团口径归集，识别风险传染路径。","adopted":4}');
INSERT INTO audit_experience (id, title, scope, status, payload_json) VALUES ('EXP-006', '贸易融资五流合一核查操作卡', '团队共享知识库', '已发布', '{"id":"EXP-006","title":"贸易融资五流合一核查操作卡","scope":"团队经验","category":"贸易融资","status":"已发布","author":"陆清扬","updatedAt":"2026-09-18","summary":"合同流、发票流、物流、资金流、货物流逐项核对，重点识别实缴资本为0的关联对手方。","adopted":6}');
INSERT INTO ai_experience_discovery (id, title, status, payload_json) VALUES ('DISC-AI-001', '同一实控人控制的两家供应商在资金回流中出现', '待处理', '{"id":"DISC-AI-001","title":"同一实控人控制的两家供应商在资金回流中出现","source":"当前任务 · 东海精密机械","suggestion":"建议沉淀为“隐性关联方识别”经验条目","status":"待处理"}');
INSERT INTO ai_experience_discovery (id, title, status, payload_json) VALUES ('DISC-AI-002', '信用评级下调但未同步下调分类的情形', '待处理', '{"id":"DISC-AI-002","title":"信用评级下调但未同步下调分类的情形","source":"当前任务 · 锦绣置业","suggestion":"建议补充“评级下迁与分类联动”讨论议题","status":"待处理"}');
INSERT INTO ai_experience_discovery (id, title, status, payload_json) VALUES ('DISC-AI-003', '重复提及“缓工但去化率尚可”是否应降级', '已转讨论', '{"id":"DISC-AI-003","title":"重复提及“缓工但去化率尚可”是否应降级","source":"专业讨论","suggestion":"存在观点分歧，建议发起专业讨论","status":"已转讨论"}');
INSERT INTO professional_discussion (id, title, status, payload_json) VALUES ('DS-001', '项目缓工但去化率接近50%时如何把握分类下限？', '讨论中', '{"id":"DS-001","title":"项目缓工但去化率接近50%时如何把握分类下限？","status":"讨论中","author":"陈明轩","comments":4,"updatedAt":"2026-10-14","views":[{"user":"陈明轩","text":"监管底线是去化率低于50%触发重点核查，但还需结合资金缺口与交付风险综合判断。"},{"user":"陆清扬","text":"建议将“停工超过1个月 + 资金缺口为正”作为次级下限的组合条件。"},{"user":"沈佳宁","text":"需补充监管依据引用与审计程序对应。"}]}');
INSERT INTO professional_discussion (id, title, status, payload_json) VALUES ('DS-002', '应收账款保理对手方实缴资本为0是否直接认定为关联交易？', '已形成结论', '{"id":"DS-002","title":"应收账款保理对手方实缴资本为0是否直接认定为关联交易？","status":"已形成结论","author":"林思远","comments":3,"updatedAt":"2026-10-10","views":[{"user":"林思远","text":"实缴资本为0不是充分条件，需结合股权穿透和资金流向。"},{"user":"陆清扬","text":"同意，结论为：作为风险特征识别线索，命中 RISK_BORROWER_004。"}]}');
INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json) VALUES ('DEBT-001', '{"period":"2026中报","rows":[{"label":"总资产","value":"128,500"},{"label":"负债合计","value":"98,200"},{"label":"资产负债率","value":"76.42%"},{"label":"营业收入","value":"54,300"},{"label":"净利润","value":"-1,180"},{"label":"经营活动现金流净额","value":"-2,450"},{"label":"抵押物评估值（万元）","value":"11,200"},{"label":"押品覆盖率（折后）","value":"82.5%"}]}', '[{"field":"本息逾期天数","value":"38 天","source":"还款流水及欠息明细表","page":"第2页","confidence":"高","status":"已采纳"},{"field":"欠息金额","value":"103.3 万元","source":"还款流水及欠息明细表","page":"第2页","confidence":"高","status":"已采纳"},{"field":"支付方式","value":"自主支付（拆分 8 笔 × 480 万元）","source":"资金支付流水及二级穿透台账","page":"Sheet1 第5–12行","confidence":"高","status":"已采纳"},{"field":"资金用途是否与合同一致","value":"否（1,440 万元回流东海装备）","source":"资金支付流水及二级穿透台账","page":"Sheet1 第8–12行","confidence":"高","status":"已采纳"},{"field":"对外担保不良余额占净资产比","value":"24.30%","source":"人行征信报告 / 2026中报","page":"第3页","confidence":"中","status":"待确认"}]', '[{"ruleNo":"R001","name":"本金或利息逾期超过90天","hit":"未命中","detail":"overdueDays = 38，未超过 90","actual":"38 天","outcome":"不触发"},{"ruleNo":"R002","name":"本金或利息逾期1—90天","hit":"命中","detail":"1 ≤ overdueDays ≤ 90","actual":"38 天","outcome":"至少下调至关注类"},{"ruleNo":"RISK_BORROWER_004","name":"资金挪用回流关联方与主营开工不足语义识别","hit":"命中（AI）","detail":"ext.actualPurposeMatched = false；置信度 0.91","actual":"资金回流关联方","outcome":"风险特征命中（建议下调至关注类及以上）"},{"ruleNo":"HYB_GUAR_001","name":"对外担保不良余额占净资产超20%混合研判规则","hit":"命中（混合）","detail":"externalGuaranteeNplRatio = 24.30% > 20%","actual":"24.30%","outcome":"至少下调至次级类（待人工确认）"}]', '[{"id":"EV-001","doc":"授信审批报告001.pdf","md":"MD-2026Q3-001","section":"授信审批方案与限制性条件","page":"原始PDF第3页","quote":"流动资金贷款分项 12,000 万元，用途限定为采购精密数控机床用特种钢材及核心零部件；单笔超过500万元须采取受托支付。","usedFor":"资金用途核查","saved":true},{"id":"EV-002","doc":"资金支付流水及二级穿透台账.xlsx","md":"MD-2026Q3-003","section":"资金支付明细（放款日T+2）","page":"Sheet1 第5–12行","quote":"放款 9,500 万元于 2025-11-18 入账后，2025-11-19 至 11-20 连续发生 8 笔 480 万元自主支付划转至商贸过渡户，其中 1,440 万元当日回流东海装备制造集团。","usedFor":"RISK_BORROWER_004 命中依据","saved":true},{"id":"EV-003","doc":"还款流水及欠息明细表","md":"MD-2026Q3-004","section":"欠息明细","page":"第2页","quote":"2026-08-23 应付季度利息 103.3 万元，截至 2026-09-30 核心流水仍未实际扣收，实质逾期 38 天。","usedFor":"逾期天数核实（审计核实层）","saved":true},{"id":"EV-004","doc":"2026Q3 贷后检查报告001.docx","md":"MD-2026Q3-005","section":"贷后检查发现","page":"第4页","quote":"检查发现：受托支付第二笔资金 1,500 万元未见入库单，次日回流关联方 1,200 万元。","usedFor":"资金回流交叉验证","saved":false}]');
INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json) VALUES ('DEBT-002', '{"period":"2026中报","rows":[{"label":"总资产","value":"128,500"},{"label":"负债合计","value":"98,200"},{"label":"资产负债率","value":"76.42%"},{"label":"应收保理款余额","value":"4,600"},{"label":"回款监管专户余额","value":"18"},{"label":"交易对手实缴资本","value":"0"}]}', '[{"field":"基础贸易合同编号","value":"GC-2026-HD009","source":"保理合同及基础购销协议","page":"第1页","confidence":"高","status":"已采纳"},{"field":"核心交易对手名称","value":"宏达国际供应链贸易有限公司","source":"保理合同","page":"第1页","confidence":"高","status":"已采纳"},{"field":"增值税发票核验","value":"未提供（发票号未识别）","source":"贷后检查报告","page":"第4页","confidence":"低","status":"待补充"}]', '[{"ruleNo":"RISK_BORROWER_004","name":"资金挪用回流关联方与主营开工不足语义识别","hit":"命中（AI）","detail":"贸易背景存疑：交易对手实缴资本为0；回款专户余额18万元","actual":"疑似关联交易","outcome":"风险特征命中"},{"ruleNo":"AI_OPINION_003","name":"外部司法失信、环保停产与实控人负面舆情识别","hit":"未命中","detail":"未发现外部负面事件","actual":"—","outcome":"不触发"}]', '[{"id":"EV-005","doc":"2026Q3 贷后检查报告001.docx","md":"MD-2026Q3-005","section":"保理业务核查","page":"第4页","quote":"保理业务仅提供框架购销协议，未提供增值税专用发票及物流出库单；保理回款监管专户余额仅 18 万元，且对手方宏达国际供应链实缴资本为 0、疑似关联方。","usedFor":"RISK_BORROWER_004 命中依据","saved":true},{"id":"EV-006","doc":"授信审批报告001.pdf","md":"MD-2026Q3-001","section":"授信审批方案与限制性条件","page":"原始PDF第3页","quote":"国内保理贸易融资分项 6,000 万元，放款前须逐笔核验增值税专用发票原件、第三方物流签收单及贸易对手非关联性。","usedFor":"贸易背景核查标准","saved":true},{"id":"EV-007","doc":"保理合同及基础购销协议.pdf","md":"MD-2026Q3-002","section":"保理融资基础交易","page":"第1–2页","quote":"基础交易合同编号 GC-2026-HD009，交易对手宏达国际供应链贸易有限公司，应收账款 4,600 万元。","usedFor":"交易对手与合同要素","saved":true}]');
INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json) VALUES ('DEBT-003', '{"period":"2026中报","rows":[{"label":"总资产","value":"412,500"},{"label":"负债合计","value":"351,800"},{"label":"资产负债率","value":"85.28%"},{"label":"营业收入","value":"26,400"},{"label":"净利润","value":"-6,850"},{"label":"经营活动现金流净额","value":"-11,200"},{"label":"年去化率","value":"36%"},{"label":"资金到位率","value":"62%"},{"label":"预售监管账户余额","value":"4,200"},{"label":"资金缺口","value":"3,600"}]}', '[{"field":"总资产","value":"412,500","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"负债合计","value":"351,800","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"资产负债率","value":"85.28%","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"营业收入","value":"26,400","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"净利润","value":"-6,850","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"}]', '[{"ruleNo":"RISK_PROJECT_005","name":"项目停工缓工或抵押物被司法查封","hit":"命中","detail":"stalledOrDispute = true；年去化率 36% < 50%；资金到位率 62% < 70%","actual":"缓工28天","outcome":"至少下调至次级类"},{"ruleNo":"RISK_FINANCIAL_002","name":"经营现金流转负且盈利显著下滑","hit":"命中","detail":"operatingCashFlow = -11,200 < 0；netProfit = -6,850 < 0","actual":"经营现金流 -11,200 万元","outcome":"风险特征命中"},{"ruleNo":"STG_002","name":"发生信用减值或逾期超90天","hit":"命中（AI辅助）","detail":"项目现金流缺口 3,600 万元，存在减值迹象","actual":"减值迹象","outcome":"转入第三阶段"}]', '[{"id":"EV-008","doc":"锦绣云庭二期_2026Q3项目进度、去化率及预售监管监测报告.pdf","md":"MD-2026Q3-006","section":"关键经营与进度事实","page":"第3页","quote":"锦绣云庭二期（借据 JJ-2026-PF01）年去化率 36%、资金到位率 62%，因总包结算分歧缓工 28 天，存在明显交付延期与现金流压力。","usedFor":"RISK_PROJECT_005 命中依据","saved":true},{"id":"EV-009","doc":"企业2026中报财务报表.xlsx","md":"MD-2026Q3-007","section":"资产负债表 / 利润表","page":"第2–4页","quote":"总资产 412,500 万元，负债总额 351,800 万元，资产负债率 85.28%；净利润 -6,850 万元，经营现金流净额 -11,200 万元。","usedFor":"RISK_FINANCIAL_002 命中依据","saved":true},{"id":"EV-010","doc":"锦绣云庭二期监理及预售资金报告.pdf","md":"MD-2026Q3-006","section":"预售资金监管","page":"第6页","quote":"预售监管账户余额 4,200 万元，剩余建安工程款约 7,800 万元，存在 3,600 万元资金缺口。","usedFor":"第一还款来源与资金缺口","saved":true}]');
INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json) VALUES ('DEBT-004', '{"period":"2026中报","rows":[{"label":"总资产","value":"412,500"},{"label":"负债合计","value":"351,800"},{"label":"资产负债率","value":"85.28%"},{"label":"物业出租率","value":"84%"},{"label":"抵押物评估值（万元）","value":"26,500"}]}', '[{"field":"总资产","value":"412,500","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"负债合计","value":"351,800","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"资产负债率","value":"85.28%","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"物业出租率","value":"84%","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"抵押物评估值（万元）","value":"26,500","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"}]', '[{"ruleNo":"STG_001","name":"逾期超过30天信用风险显著增加","hit":"未命中","detail":"逾期天数 0；借款人评级下调至 BB-，按 AI 辅助判断转入第二阶段","actual":"0 天","outcome":"不触发（已按评级下调转阶段）"},{"ruleNo":"RISK_GROUP_006","name":"集团重大诉讼及关联互保传染评估","hit":"命中","detail":"groupName = 锦绣城市建设集团；集团互保余额 15,000 万元","actual":"集团互保","outcome":"辅助分析参数"}]', '[{"id":"EV-011","doc":"企业2026中报财务报表.xlsx","md":"MD-2026Q3-007","section":"借款人财务概况","page":"第2页","quote":"锦绣置业开发有限公司 2026 年半年度合并口径资产负债率 85.28%，评级下调至 BB-。","usedFor":"维持关注类依据","saved":true},{"id":"EV-012","doc":"锦绣商业中心运营报告2026Q3.pdf","md":"MD-2026Q3-006","section":"物业运营","page":"第2页","quote":"锦绣商业中心已建成写字楼出租率 84%，季度租金收入稳定，抵押物评估值 26,500 万元。","usedFor":"第二还款来源评估","saved":true}]');
INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json) VALUES ('DEBT-005', '{"period":"2026中报","rows":[{"label":"总资产","value":"286,000"},{"label":"负债合计","value":"275,600"},{"label":"资产负债率","value":"96.37%"},{"label":"营业收入","value":"41,200"},{"label":"净利润","value":"-18,600"},{"label":"经营活动现金流净额","value":"-9,400"},{"label":"资本金到位率","value":"55%"},{"label":"实际投资 / 计划投资","value":"32,800 / 26,000"},{"label":"抵押物评估值（万元）","value":"15,000"},{"label":"评估值缩水","value":"44.6%"}]}', '[{"field":"总资产","value":"286,000","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"负债合计","value":"275,600","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"资产负债率","value":"96.37%","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"营业收入","value":"41,200","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"净利润","value":"-18,600","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"}]', '[{"ruleNo":"R001","name":"本金或利息逾期超过90天","hit":"命中","detail":"overdueDays = 145 > 90","actual":"145 天","outcome":"至少下调至次级类"},{"ruleNo":"R005","name":"抵质押物折后覆盖率不足预警","hit":"命中","detail":"抵押设备被首封，评估值缩水 44.6%，覆盖率 54.2% < 100%","actual":"54.2%","outcome":"风险特征命中"},{"ruleNo":"RISK_PROJECT_005","name":"项目停工缓工或抵押物被司法查封","hit":"命中","detail":"collateralSeized = true；资本金到位率 55%","actual":"设备被首封","outcome":"至少下调至次级类"},{"ruleNo":"RISK_FINANCIAL_002","name":"经营现金流转负且盈利显著下滑","hit":"命中","detail":"operatingCashFlow = -9,400；netProfit = -18,600；资产负债率 96.37%","actual":"96.37%","outcome":"风险特征命中"},{"ruleNo":"STG_002","name":"发生信用减值或逾期超90天","hit":"命中","detail":"overdueDays = 145 > 90","actual":"145 天","outcome":"转入第三阶段"}]', '[{"id":"EV-013","doc":"华星新能源_江宁产线抵押设备司法查封裁定书及现场贷后报告.pdf","md":"MD-2026Q3-008","section":"押品司法查封事实","page":"第2页","quote":"南京市中级人民法院民事裁定书显示，华星新能源二期产线核心抵押设备已被首封；企业 2026 中报资产负债率 96.37%，借据 JJ-2026-FA02 逾期已达 145 天，但银行分类仍停留在关注类。","usedFor":"R001 / R005 / RISK_PROJECT_005 命中依据","saved":true},{"id":"EV-014","doc":"抵押物重估报告2026.pdf","md":"MD-2026Q3-009","section":"评估结论","page":"第3页","quote":"重估市场价值 10,800 万元（较放款时原评估值 19,500 万元缩水 44.6%），存在第二顺位司法查封记录。","usedFor":"押品覆盖率与查封顺位","saved":true},{"id":"EV-015","doc":"企业2026中报财务报表.xlsx","md":"MD-2026Q3-010","section":"利润表 / 现金流量表","page":"第4–5页","quote":"净利润 -18,600 万元，经营活动现金流净额 -9,400 万元，资产负债率 96.37%。","usedFor":"RISK_FINANCIAL_002 命中依据","saved":true},{"id":"EV-016","doc":"江宁二期产线进度报告.docx","md":"MD-2026Q3-011","section":"工程进度","page":"第2页","quote":"资本金到位率 55%，实际投资 32,800 万元，超计划投资 26,000 万元；二期产线处于半停工状态。","usedFor":"项目进度与资本金","saved":false}]');
INSERT INTO debt_snapshot (debt_id, financials_json, extractions_json, rules_json, evidences_json) VALUES ('DEBT-006', '{"period":"2026中报","rows":[{"label":"总资产","value":"96,800"},{"label":"负债合计","value":"52,300"},{"label":"资产负债率","value":"54.03%"},{"label":"营业收入","value":"38,500"},{"label":"净利润","value":"2,800"},{"label":"经营活动现金流净额","value":"4,600"},{"label":"信用评级","value":"AA-"}]}', '[{"field":"总资产","value":"96,800","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"负债合计","value":"52,300","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"资产负债率","value":"54.03%","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"营业收入","value":"38,500","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"},{"field":"净利润","value":"2,800","source":"2026中报财务报表","page":"第2–6页","confidence":"高","status":"已采纳"}]', '[]', '[]');
DELETE FROM dict_item;
DELETE FROM dict_type;
INSERT INTO dict_type (code, name, status) VALUES ('audit_type', '审计类型', 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('audit_type-1', 'audit_type', '常规信贷审计', '常规信贷审计', 1, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('audit_type-2', 'audit_type', '专项信贷审计', '专项信贷审计', 2, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('audit_type-3', 'audit_type', '年度审计', '年度审计', 3, 'on');
INSERT INTO dict_type (code, name, status) VALUES ('project_status', '项目状态', 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('project_status-1', 'project_status', '执行中', '执行中', 1, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('project_status-2', 'project_status', '已归档', '已归档', 2, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('project_status-3', 'project_status', '已暂停', '已暂停', 3, 'on');
INSERT INTO dict_type (code, name, status) VALUES ('task_status', '任务状态', 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('task_status-1', 'task_status', '待启动', '待启动', 1, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('task_status-2', 'task_status', '执行中', '执行中', 2, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('task_status-3', 'task_status', '已归档', '已归档', 3, 'on');
INSERT INTO dict_type (code, name, status) VALUES ('five_tier', '五级分类', 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('five_tier-1', 'five_tier', '正常', '正常', 1, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('five_tier-2', 'five_tier', '关注', '关注', 2, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('five_tier-3', 'five_tier', '次级', '次级', 3, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('five_tier-4', 'five_tier', '可疑', '可疑', 4, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('five_tier-5', 'five_tier', '损失', '损失', 5, 'on');
INSERT INTO dict_type (code, name, status) VALUES ('ecl_stage', 'ECL 阶段', 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('ecl_stage-1', 'ecl_stage', '第一阶段', '第一阶段', 1, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('ecl_stage-2', 'ecl_stage', '第二阶段', '第二阶段', 2, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('ecl_stage-3', 'ecl_stage', '第三阶段', '第三阶段', 3, 'on');
INSERT INTO dict_type (code, name, status) VALUES ('guarantee_mode', '担保方式', 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('guarantee_mode-1', 'guarantee_mode', '信用', '信用', 1, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('guarantee_mode-2', 'guarantee_mode', '保证', '保证', 2, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('guarantee_mode-3', 'guarantee_mode', '抵押', '抵押', 3, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('guarantee_mode-4', 'guarantee_mode', '质押', '质押', 4, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('guarantee_mode-5', 'guarantee_mode', '组合担保', '组合担保', 5, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('guarantee_mode-6', 'guarantee_mode', '抵押+保证', '抵押+保证', 6, 'on');
INSERT INTO dict_type (code, name, status) VALUES ('internal_rating', '内部信用评级', 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('internal_rating-1', 'internal_rating', 'AAA', 'AAA', 1, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('internal_rating-2', 'internal_rating', 'AA+', 'AA+', 2, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('internal_rating-3', 'internal_rating', 'AA-', 'AA-', 3, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('internal_rating-4', 'internal_rating', 'A-', 'A-', 4, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('internal_rating-5', 'internal_rating', 'BBB+', 'BBB+', 5, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('internal_rating-6', 'internal_rating', 'BB-', 'BB-', 6, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('internal_rating-7', 'internal_rating', 'CCC', 'CCC', 7, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('internal_rating-8', 'internal_rating', 'D', 'D', 8, 'on');
INSERT INTO dict_type (code, name, status) VALUES ('data_type', '数据标准类型', 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('data_type-1', 'data_type', '文本', '文本', 1, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('data_type-2', 'data_type', '数值', '数值', 2, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('data_type-3', 'data_type', '金额(万元)', '金额(万元)', 3, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('data_type-4', 'data_type', '比例(%)', '比例(%)', 4, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('data_type-5', 'data_type', '日期', '日期', 5, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('data_type-6', 'data_type', '枚举', '枚举', 6, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('data_type-7', 'data_type', '布尔', '布尔', 7, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('data_type-8', 'data_type', '多值', '多值', 8, 'on');
INSERT INTO dict_type (code, name, status) VALUES ('review_status', '审阅状态', 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('review_status-1', 'review_status', '待审阅', '待审阅', 1, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('review_status-2', 'review_status', '审阅中', '审阅中', 2, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('review_status-3', 'review_status', '待补充资料', '待补充资料', 3, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('review_status-4', 'review_status', '待复核', '待复核', 4, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('review_status-5', 'review_status', '已完成', '已完成', 5, 'on');
INSERT INTO dict_type (code, name, status) VALUES ('payment_mode', '支付方式', 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('payment_mode-1', 'payment_mode', '受托支付', '受托支付', 1, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('payment_mode-2', 'payment_mode', '自主支付', '自主支付', 2, 'on');
INSERT INTO dict_type (code, name, status) VALUES ('restructure_flag', '债务重组/展期标记', 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('restructure_flag-1', 'restructure_flag', '无', '无', 1, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('restructure_flag-2', 'restructure_flag', '展期', '展期', 2, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('restructure_flag-3', 'restructure_flag', '借新还旧', '借新还旧', 3, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('restructure_flag-4', 'restructure_flag', '过桥续贷', '过桥续贷', 4, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('restructure_flag-5', 'restructure_flag', '减免本息', '减免本息', 5, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('restructure_flag-6', 'restructure_flag', '合同条款调整', '合同条款调整', 6, 'on');
INSERT INTO dict_type (code, name, status) VALUES ('pay_cycle', '结息周期', 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('pay_cycle-1', 'pay_cycle', '按月', '按月', 1, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('pay_cycle-2', 'pay_cycle', '按季', '按季', 2, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('pay_cycle-3', 'pay_cycle', '按半年', '按半年', 3, 'on');
INSERT INTO dict_item (id, type_code, code, label, sort_no, status) VALUES ('pay_cycle-4', 'pay_cycle', '到期一次', '到期一次', 4, 'on');
INSERT INTO app_role (id, name, description, is_super, status, menus_json) VALUES ('R_PROJECT_LEAD', '项目负责人', '所辖审计项目：项目立项、成员配置、季度任务规划、跨产品复核审批、最终成果归档', 0, 'on', '["home","clients","projects","knowledge"]');
INSERT INTO app_role (id, name, description, is_super, status, menus_json) VALUES ('R_TASK_LEAD', '任务负责人', '所辖季度任务：锁定产品模板与规则版本、清单导入确认、分工派单、任务级汇总导出', 0, 'on', '["home","clients","projects","knowledge"]');
INSERT INTO app_role (id, name, description, is_super, status, menus_json) VALUES ('R_AUDITOR', '审计人员', '分配借据与客户：资料采集与核验、风险事实核实、审计核实层修订、AI 审阅触发、提交底稿与个人经验沉淀', 0, 'on', '["home","clients","projects","knowledge"]');
INSERT INTO app_role (id, name, description, is_super, status, menus_json) VALUES ('R_REVIEWER', '复核人员', '待复核借据与结论：逐笔复核审批、退回修改、结论锁定与解锁、知识分享质量把关', 0, 'on', '["home","clients","projects","knowledge"]');
INSERT INTO app_role (id, name, description, is_super, status, menus_json) VALUES ('R_PRODUCT_ADMIN', '产品模板管理员', '产品与清单模板：维护对公信贷产品目录、扩展字段定义、版本化 Excel 清单导入模板', 0, 'on', '["home","projects"]');
INSERT INTO app_role (id, name, description, is_super, status, menus_json) VALUES ('R_RULE_ADMIN', '规则管理员', '风险维度与规则库：维护 20 个可配置风险维度、通用/产品确定性审计规则、启停与版本迭代', 0, 'on', '["home","projects"]');
INSERT INTO app_role (id, name, description, is_super, status, menus_json) VALUES ('R_KNOW_ADMIN', '知识管理员', '团队共享知识库：经验脱敏合规审核、发布、版本修订、撤回与复用成效评估', 0, 'on', '["home","projects","knowledge"]');
INSERT INTO app_role (id, name, description, is_super, status, menus_json) VALUES ('R_VIEWER', '只读查看人员', '授权任务只读：查看客户档案、审阅底稿、溯源链路与审计汇总报告', 0, 'on', '["home","clients","projects","knowledge"]');
INSERT INTO app_user (id, username, name, role_id, dept, password_hash, status, orgs_json) VALUES ('U_LEAD', 'lead', '周文涛', 'R_PROJECT_LEAD', '项目管理', '5f9ae6827152b4cd4b53c6262b5d1212a106c382f716ed235be6b7975ffebd84', 'on', JSON_ARRAY('demo-org'));
INSERT INTO app_user (id, username, name, role_id, dept, password_hash, status, orgs_json) VALUES ('U_TASK_LEAD', 'shenjianing', '沈佳宁', 'R_TASK_LEAD', '审计组', '5f9ae6827152b4cd4b53c6262b5d1212a106c382f716ed235be6b7975ffebd84', 'on', JSON_ARRAY('demo-org'));
INSERT INTO app_user (id, username, name, role_id, dept, password_hash, status, orgs_json) VALUES ('U_AUDITOR', 'linSiyuan', '林思远', 'R_AUDITOR', '审计组', '5f9ae6827152b4cd4b53c6262b5d1212a106c382f716ed235be6b7975ffebd84', 'on', JSON_ARRAY('demo-org'));
INSERT INTO app_user (id, username, name, role_id, dept, password_hash, status, orgs_json) VALUES ('U_REVIEWER', 'chenmingxuan', '陈明轩', 'R_REVIEWER', '复核组', '5f9ae6827152b4cd4b53c6262b5d1212a106c382f716ed235be6b7975ffebd84', 'on', JSON_ARRAY('demo-org'));
INSERT INTO app_user (id, username, name, role_id, dept, password_hash, status, orgs_json) VALUES ('U_KNOW_ADMIN', 'luqingyang', '陆清扬', 'R_KNOW_ADMIN', '知识管理', '5f9ae6827152b4cd4b53c6262b5d1212a106c382f716ed235be6b7975ffebd84', 'on', JSON_ARRAY('demo-org'));
INSERT INTO app_user (id, username, name, role_id, dept, password_hash, status, orgs_json) VALUES ('U_PROJECT_LEAD2', 'wangjianguo', '王建国', 'R_PROJECT_LEAD', '项目管理', '5f9ae6827152b4cd4b53c6262b5d1212a106c382f716ed235be6b7975ffebd84', 'on', JSON_ARRAY('demo-org'));
INSERT INTO app_user (id, username, name, role_id, dept, password_hash, status, orgs_json) VALUES ('U_VIEWER', 'viewer', '外部督导', 'R_VIEWER', '外部', '5f9ae6827152b4cd4b53c6262b5d1212a106c382f716ed235be6b7975ffebd84', 'off', JSON_ARRAY('demo-org'));

-- ---------- sql/003_more_debts.sql ----------
USE credit_audit;

INSERT INTO credit_debt (id, debt_no, task_id, customer_id, customer_name, product_id, product_name, contract_no, balance_wan, overdue_days, bank_five_tier, bank_ecl_stage, review_status, suggested_class, suggested_stage, locked, group_name, big_loan_type, branch, start_date, maturity_date, rate, guarantee_mode, guarantor, assignee, reviewer, profile_status, risk_level, conclusion_type, conclusion_basis, rules_hit_json, evidence_count, analysis_version, updated_at) VALUES
  ('DEBT-007', 'JJ-2026-WC03', 'TASK-2026-Q3', 'CUS-10001', '东海精密机械制造有限公司', 'PROD-WC', '流动资金贷款', 'HT-SH-2025-0881', 500, 0, '正常', '第一阶段', '审阅中', '关注', '第二阶段', 0, '东海重工控股集团', '一般流动资金贷款', '上海分行嘉定支行', '2026-03-20', '2026-11-14', 4.35, '抵押+保证', '安亭工业园2号标准厂房；东海重工控股集团有限公司', '沈佳宁', '陈明轩', '待提取', '中', '', '', '["RISK_BORROWER_004"]', 0, '', '2026-10-16 09:10'),
  ('DEBT-008', 'JJ-2026-TF02', 'TASK-2026-Q3', 'CUS-10001', '东海精密机械制造有限公司', 'PROD-TF', '贸易融资', 'HT-SH-2026-0219', 500, 0, '正常', '第一阶段', '待补充资料', '关注', '第二阶段', 0, '东海重工控股集团', '保理融资', '上海分行嘉定支行', '2026-06-18', '2026-10-15', 4.1, '质押', '对宏达国际供应链应收账款质押（4,600万元）', '沈佳宁', '陈明轩', '待核实', '中', '分类下调（正常→关注）', '未提供增值税发票与物流签收单，交易对手实缴资本为0且疑似关联方，保理回款专户余额仅18万元。', '["RISK_BORROWER_004","AI_OPINION_003"]', 1, 'ANA-2026Q3-001', '2026-10-16 09:20'),
  ('DEBT-009', 'JJ-2026-PF02', 'TASK-2026-Q3', 'CUS-10002', '锦绣置业开发有限公司', 'PROD-PF', '房地产及项目融资贷款', 'HT-HZ-2024-0312', 5200, 0, '关注', '第二阶段', '审阅中', '次级', '第三阶段', 0, '锦绣城市建设集团', '房地产开发贷款', '杭州分行滨江支行', '2025-06-01', '2027-08-19', 5.15, '抵押+保证', '锦绣云庭二期在建工程及土地使用权；锦绣城市建设集团有限公司', '陆清扬', '陈明轩', '待确认', '高', '', '', '["RISK_PROJECT_005","RISK_FINANCIAL_002"]', 1, '', '2026-10-16 10:00'),
  ('DEBT-010', 'JJ-2026-FA03', 'TASK-2026-Q3', 'CUS-10002', '锦绣置业开发有限公司', 'PROD-FA', '固定资产贷款', 'HT-HZ-2025-0518', 1800, 0, '关注', '第二阶段', '待复核', '关注', '第二阶段', 0, '锦绣城市建设集团', '购置固定资产贷款', '杭州分行滨江支行', '2025-09-12', '2030-02-28', 4.75, '抵押', '锦绣商业中心已建成写字楼（出租率84%）', '陆清扬', '陈明轩', '已确认', '中', '维持银行分类（关注）', '借款人评级 BB- 且集团关联风险仍存，维持关注类/第二阶段；项目进度与资本金到位情况正常。', '["STG_001","RISK_GROUP_006"]', 1, 'ANA-2026Q3-002', '2026-10-16 10:15'),
  ('DEBT-011', 'JJ-2026-FA04', 'TASK-2026-Q3', 'CUS-10003', '华星新能源装备股份有限公司', 'PROD-FA', '固定资产贷款', 'HT-NJ-2024-0190', 3500, 90, '关注', '第二阶段', '审阅中', '次级', '第三阶段', 0, '华星能源科技集团', '技术改造贷款', '南京分行江宁支行', '2025-01-15', '2028-05-11', 4.85, '抵押', '江宁二期产线专用设备及厂房（已被司法查封）', '林思远', '陈明轩', '待确认', '高', '', '', '["R001","R005","STG_002"]', 2, '', '2026-10-16 11:00'),
  ('DEBT-012', 'JJ-2026-PF03', 'TASK-2026-ZX1', 'CUS-10002', '锦绣置业开发有限公司', 'PROD-PF-ZX', '房地产及项目融资贷款', 'HT-HZ-2024-0312', 5200, 0, '关注', '第二阶段', '审阅中', '次级', '第三阶段', 0, '锦绣城市建设集团', '房地产开发贷款', '杭州分行滨江支行', '2025-06-01', '2027-08-19', 5.15, '抵押+保证', '锦绣云庭二期在建工程及土地使用权；锦绣城市建设集团有限公司', '陈明轩', '林思远', '待提取', '高', '', '', '["RISK_PROJECT_005"]', 0, '', '2026-10-16 11:30');

INSERT INTO classification_analysis (debt_id, task_id, payload_json) VALUES
  ('DEBT-008', 'TASK-2026-Q3', '{"debtId":"DEBT-008","debtNo":"JJ-2026-TF02","customerName":"东海精密机械制造有限公司","bankFiveTier":"正常","bankEclStage":"第一阶段","aiClass":"关注","aiStage":"第二阶段","suggestion":"下调至关注 / 第二阶段","confidence":0.81,"hitRules":["RISK_BORROWER_004","AI_OPINION_003"],"diff":true,"analysisVersion":"ANA-2026Q3-001","updatedAt":"2026-10-16 09:20"}'),
  ('DEBT-010', 'TASK-2026-Q3', '{"debtId":"DEBT-010","debtNo":"JJ-2026-FA03","customerName":"锦绣置业开发有限公司","bankFiveTier":"关注","bankEclStage":"第二阶段","aiClass":"关注","aiStage":"第二阶段","suggestion":"维持关注 / 第二阶段","confidence":0.76,"hitRules":["STG_001","RISK_GROUP_006"],"diff":false,"analysisVersion":"ANA-2026Q3-002","updatedAt":"2026-10-16 10:15"}');

INSERT INTO audit_judgment (debt_id, task_id, review_status, locked, payload_json) VALUES
  ('DEBT-008', 'TASK-2026-Q3', '待补充资料', 0, '{"debtId":"DEBT-008","debtNo":"JJ-2026-TF02","customerName":"东海精密机械制造有限公司","bankFiveTier":"正常","auditorClass":"关注","auditorStage":"第二阶段","conclusionType":"分类下调（正常→关注）","reviewStatus":"待补充资料","assignee":"沈佳宁","reviewer":"陈明轩","submittedAt":"2026-10-16 09:20","reviewedAt":"","locked":false,"conclusionBasis":"未提供增值税发票与物流签收单，交易对手疑似关联方。"}'),
  ('DEBT-010', 'TASK-2026-Q3', '待复核', 0, '{"debtId":"DEBT-010","debtNo":"JJ-2026-FA03","customerName":"锦绣置业开发有限公司","bankFiveTier":"关注","auditorClass":"关注","auditorStage":"第二阶段","conclusionType":"维持银行分类（关注）","reviewStatus":"待复核","assignee":"陆清扬","reviewer":"陈明轩","submittedAt":"2026-10-16 10:15","reviewedAt":"","locked":false,"conclusionBasis":"借款人评级 BB- 且集团关联风险仍存，维持关注类/第二阶段。"}');

INSERT INTO raw_file (id, task_id, name, parse_status, payload_json) VALUES
  ('FILE-2026Q3-009', 'TASK-2026-Q3', '东海精密机械补充受托支付凭证.pdf', '待解析', '{"id":"FILE-2026Q3-009","name":"东海精密机械补充受托支付凭证.pdf","path":"2026Q3信贷审计资料/东海精密机械/资金支付资料/","format":"PDF","sizeKb":920,"pages":4,"uploadedBy":"沈佳宁","uploadedAt":"2026-10-16 09:40","parseStatus":"待解析","method":"","mdId":"","note":"对应 JJ-2026-WC03"}'),
  ('FILE-2026Q3-010', 'TASK-2026-Q3', '锦绣云庭二期补充监理月报.pdf', '解析成功', '{"id":"FILE-2026Q3-010","name":"锦绣云庭二期补充监理月报.pdf","path":"2026Q3信贷审计资料/锦绣置业/贷后管理资料/","format":"PDF","sizeKb":1100,"pages":6,"uploadedBy":"陆清扬","uploadedAt":"2026-10-16 10:05","parseStatus":"解析成功","method":"文本提取","mdId":"MD-2026Q3-010","note":"对应 JJ-2026-PF02"}');

INSERT INTO markdown_doc (id, task_id, file_name, status, match_status, body, payload_json) VALUES
  ('MD-2026Q3-010', 'TASK-2026-Q3', '锦绣云庭二期补充监理月报.md', '已发布', '已确认', '# 锦绣云庭二期补充监理月报\n\n> 来源文件：锦绣云庭二期补充监理月报.pdf\n\n## 核心摘要\n年去化率 36%、资金到位率 62%、缓工 28 天，预售监管账户余额 4,200 万元，资金缺口 3,600 万元。\n\n## 核查要点\n- 关联客户 / 借据 / 产品：CUS-10002 / DEBT-009 / PROD-PF。', '{"id":"MD-2026Q3-010","fileName":"锦绣云庭二期补充监理月报.md","rawName":"锦绣云庭二期补充监理月报.pdf","category":"贷后管理资料","version":"v1.0","status":"已发布","pages":6,"chunks":4,"matchStatus":"已确认","matchedCustomer":"CUS-10002","matchedDebt":"DEBT-009","matchedProduct":"PROD-PF","synced":true,"updatedAt":"2026-10-16 10:10"}');

INSERT INTO import_batch (id, task_id, name, status, payload_json) VALUES
  ('IMP-2026Q3-004', 'TASK-2026-Q3', '补充导入 · 合同余额分期', '已确认', '{"id":"IMP-2026Q3-004","name":"补充导入 · 合同余额分期","status":"已确认","added":5,"updated":0}');

-- ---------- sql/004_fill_empty.sql ----------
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

-- ---------- sql/005_rules_products_import.sql ----------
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

-- ---------- sql/006_clone_config_library.sql ----------
USE credit_audit;

-- 把 PRJ-2026-HB 公共配置库 + 信贷产品复制到江苏银行 / 专项 / 2025。主键加后缀。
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
