-- 流动性规则编辑器一期：结构化条件、结果和规则修订。
-- 只加结构，不改存量规则文本、不改规则语义。
-- 存量规则默认 condition_mode = TEXT_FALLBACK，保持只读；迁移脚本另行执行。

SET @has_condition_json := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_rule'
     AND COLUMN_NAME = 'condition_json'
);
SET @sql := IF(@has_condition_json = 0,
  'ALTER TABLE liquidity_rule ADD COLUMN condition_json JSON NULL AFTER condition_text',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_condition_mode := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_rule'
     AND COLUMN_NAME = 'condition_mode'
);
SET @sql := IF(@has_condition_mode = 0,
  'ALTER TABLE liquidity_rule ADD COLUMN condition_mode VARCHAR(16) NOT NULL DEFAULT ''TEXT_FALLBACK'' AFTER condition_json',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_condition_version := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_rule'
     AND COLUMN_NAME = 'condition_version'
);
SET @sql := IF(@has_condition_version = 0,
  'ALTER TABLE liquidity_rule ADD COLUMN condition_version SMALLINT NOT NULL DEFAULT 1 AFTER condition_mode',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_condition_hash := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_rule'
     AND COLUMN_NAME = 'condition_hash'
);
SET @sql := IF(@has_condition_hash = 0,
  'ALTER TABLE liquidity_rule ADD COLUMN condition_hash CHAR(64) NOT NULL DEFAULT '''' AFTER condition_version',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_condition_text_original := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_rule'
     AND COLUMN_NAME = 'condition_text_original'
);
SET @sql := IF(@has_condition_text_original = 0,
  'ALTER TABLE liquidity_rule ADD COLUMN condition_text_original TEXT NULL AFTER condition_hash',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_result_json := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_rule'
     AND COLUMN_NAME = 'result_json'
);
SET @sql := IF(@has_result_json = 0,
  'ALTER TABLE liquidity_rule ADD COLUMN result_json JSON NULL AFTER result_text',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_status := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_rule'
     AND COLUMN_NAME = 'status'
);
SET @sql := IF(@has_status = 0,
  'ALTER TABLE liquidity_rule ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT ''ACTIVE'' AFTER products_json',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_revision := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_rule'
     AND COLUMN_NAME = 'revision'
);
SET @sql := IF(@has_revision = 0,
  'ALTER TABLE liquidity_rule ADD COLUMN revision INT NOT NULL DEFAULT 1 AFTER status',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_updated_by := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_rule'
     AND COLUMN_NAME = 'updated_by'
);
SET @sql := IF(@has_updated_by = 0,
  'ALTER TABLE liquidity_rule ADD COLUMN updated_by VARCHAR(64) NOT NULL DEFAULT '''' AFTER revision',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_updated_at := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_rule'
     AND COLUMN_NAME = 'updated_at'
);
SET @sql := IF(@has_updated_at = 0,
  'ALTER TABLE liquidity_rule ADD COLUMN updated_at VARCHAR(32) NOT NULL DEFAULT '''' AFTER updated_by',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_mode_index := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_rule'
     AND INDEX_NAME = 'idx_liquidity_rule_mode'
);
SET @sql := IF(@has_mode_index = 0,
  'ALTER TABLE liquidity_rule ADD KEY idx_liquidity_rule_mode (jurisdiction, rule_version, condition_mode, status)',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS liquidity_rule_revision (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  jurisdiction CHAR(2) NOT NULL,
  rule_version VARCHAR(40) NOT NULL,
  rule_id VARCHAR(64) NOT NULL,
  revision_no INT NOT NULL,
  action VARCHAR(24) NOT NULL,
  actor VARCHAR(64) NOT NULL DEFAULT '',
  created_at VARCHAR(32) NOT NULL DEFAULT '',
  changed_fields_json JSON NULL,
  before_json LONGTEXT NULL,
  after_json LONGTEXT NULL,
  condition_hash_before CHAR(64) NOT NULL DEFAULT '',
  condition_hash_after CHAR(64) NOT NULL DEFAULT '',
  UNIQUE KEY uk_liquidity_rule_revision (jurisdiction, rule_version, rule_id, revision_no),
  KEY idx_liquidity_rule_revision_time (jurisdiction, rule_version, rule_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
