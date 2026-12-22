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
